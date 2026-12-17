import { Plugin, clickOutsideHandler, ClickObserver, findAttributeRange } from 'ckeditor5';

import IbexaLinkFormView from './ui/link-form-view';
import IbexaButtonView from '../common/button-view/button-view';
import { getCustomAttributesConfig, getCustomClassesConfig } from '../custom-attributes/helpers/config-helper';
import { fitBalloonContentHeight, getFittedBalloonPositions } from '../helpers/balloon-position-helper';

const { Translator } = window;

class IbexaLinkUI extends Plugin {
    constructor(props) {
        super(props);

        this.balloon = this.editor.plugins.get('ContextualBalloon');
        this.formView = this.createFormView();

        this.showForm = this.showForm.bind(this);
        this.addLink = this.addLink.bind(this);
        this.getLinkRange = this.getLinkRange.bind(this);
        this.watchKeyboardLinkExit = this.watchKeyboardLinkExit.bind(this);

        this.isNew = false;
    }

    getLinkRange() {
        return findAttributeRange(
            this.editor.model.document.selection.getFirstPosition(),
            'ibexaLinkHref',
            this.editor.model.document.selection.getAttribute('ibexaLinkHref'),
            this.editor.model,
        );
    }

    createFormView() {
        const formView = new IbexaLinkFormView({ locale: this.editor.locale, editor: this.editor });

        this.listenTo(formView, 'save-link', () => {
            const { url, title, target, ibexaLinkClasses, ibexaLinkAttributes, siteaccess } = this.formView.getValues();
            const { path: firstPosition } = this.editor.model.document.selection.getFirstPosition();
            const { path: lastPosition } = this.editor.model.document.selection.getLastPosition();
            const originalSelectionLastPosition = this.editor.model.document.selection.getLastPosition();
            const noRangeSelection = firstPosition[0] === lastPosition[0] && firstPosition[1] === lastPosition[1];

            const isValueValid = this.isValueValid(url);

            if (!isValueValid) {
                this.formView.setError(Translator.trans(/*@Desc("A valid link is needed.")*/ 'link_btn.error.valid', {}, 'ck_editor'));

                return;
            }

            const isSingleObjectSelected = !!this.editor.model.document.selection.getSelectedElement();

            if (!isSingleObjectSelected && (noRangeSelection || !this.isNew)) {
                const range = this.getLinkRange();

                this.editor.model.change((writer) => {
                    writer.setSelection(range);
                });
            }

            this.stopListening(this.editor.ui, 'update');
            this.isNew = false;

            this.editor.execute('insertIbexaLink', { href: url, title, target, siteaccess, ibexaLinkClasses, ibexaLinkAttributes });

            this.editor.model.change((writer) => {
                writer.setSelection(writer.createPositionFromPath(originalSelectionLastPosition.root, originalSelectionLastPosition.path));
                writer.removeSelectionAttribute('ibexaLinkHref');
            });

            this.hideForm();
        });

        this.listenTo(formView, 'remove-link', () => {
            this.stopListening(this.editor.ui, 'update');
            this.removeLink();
            this.hideForm();
        });

        return formView;
    }

    removeAttributes(writer, element) {
        const { link: customAttributesLinkConfig } = getCustomAttributesConfig();
        const { link: customClassesLinkConfig } = getCustomClassesConfig();

        writer.removeAttribute('ibexaLinkHref', element);
        writer.removeAttribute('ibexaLinkTitle', element);
        writer.removeAttribute('ibexaLinkTarget', element);
        writer.removeAttribute('ibexaLinkSiteaccess', element);

        if (customClassesLinkConfig) {
            writer.removeAttribute('ibexaLinkClasses', element);
        }

        if (customAttributesLinkConfig) {
            const attributes = Object.keys(customAttributesLinkConfig);

            attributes.forEach((attribute) => {
                writer.removeAttribute(`ibexaLink${attribute}`, element);
            });
        }
    }

    removeLink() {
        const modelElement = this.editor.model.document.selection.getSelectedElement();
        const range = this.getLinkRange();

        if (modelElement) {
            if (this.editor.model.schema.checkAttribute(modelElement, 'ibexaLinkHref')) {
                this.editor.model.change((writer) => {
                    this.removeAttributes(writer, modelElement);
                });
            }
        } else {
            this.editor.model.change((writer) => {
                this.removeAttributes(writer, range);

                writer.setSelection(range);
            });
        }
    }

    showForm() {
        const customAttributesConfig = getCustomAttributesConfig();
        const customClassesConfig = getCustomClassesConfig();
        const customAttributesLinkConfig = customAttributesConfig.link;
        const customClassesLinkConfig = customClassesConfig.link;
        const link = this.findLinkElement();
        const values = {
            url: link?.getAttribute('href') ?? '',
            title: link?.getAttribute('title') ?? '',
            target: link?.getAttribute('target') ?? '',
            siteaccess: link?.getAttribute('siteaccess') ?? '',
        };

        if (customClassesLinkConfig) {
            const defaultCustomClasses = this.isNew ? customClassesLinkConfig.defaultValue : '';
            const classesValue = link?.getAttribute('class') ?? defaultCustomClasses;

            values.ibexaLinkClasses = classesValue;
        }

        if (customAttributesLinkConfig) {
            const attributesValues = Object.entries(customAttributesLinkConfig).reduce((output, [name, config]) => {
                const defaultCustomAttributeValue = this.isNew ? config.defaultValue : '';

                output[name] = link?.getAttribute(`data-ezattribute-${name}`) ?? defaultCustomAttributeValue;

                return output;
            }, {});

            values.ibexaLinkAttributes = attributesValues;
        }

        this.formView.setValues(values);

        this.balloon.add({
            view: this.formView,
            position: this.getBalloonPositionData(),
        });

        fitBalloonContentHeight(this.formView.element, this.editor.ui.viewportOffset.visualTop);

        this.balloon.updatePosition(this.getBalloonPositionData());
        this.watchKeyboardLinkExit();
    }

    hideForm() {
        this.stopListening(this.editor.ui, 'update');

        if (this.isNew) {
            this.editor.model.change((writer) => {
                const ranges = this.editor.model.schema.getValidRanges(this.editor.model.document.selection.getRanges(), 'ibexaLinkHref');

                for (const range of ranges) {
                    this.removeAttributes(writer, range);
                }
            });
        }

        this.balloon.remove(this.formView);
        this.editor.editing.view.focus();
    }

    addLink() {
        const link = this.findLinkElement();

        if (!link) {
            this.editor.focus();
            this.editor.execute('insertIbexaLink', { href: '', title: '', target: '', siteaccess: '' });

            this.isNew = true;
        }

        this.showForm();
    }

    getBalloonPositionData() {
        const { view } = this.editor.editing;
        const viewDocument = view.document;
        const range = viewDocument.selection.getFirstRange();

        return {
            target: view.domConverter.viewRangeToDom(range),
            positions: getFittedBalloonPositions(),
        };
    }

    enableUserBalloonInteractions() {
        const viewDocument = this.editor.editing.view.document;

        this.listenTo(viewDocument, 'click', () => {
            if (this.isLinkSelected() && !this.checkIsImageSelected()) {
                this.showForm();
            }
        });

        clickOutsideHandler({
            emitter: this.formView,
            activator: () => this.balloon.hasView(this.formView),
            contextElements: [this.balloon.view.element, document.querySelector('#react-udw')],
            callback: () => this.hideForm(),
        });
    }

    watchKeyboardLinkExit() {
        let prevSelectedLink = this.findLinkElement();

        this.listenTo(this.editor.ui, 'update', () => {
            const selectedLink = this.findLinkElement();
            const hasLeftLinkByKeyboard = prevSelectedLink && !selectedLink;

            if (hasLeftLinkByKeyboard) {
                this.hideForm();

                return;
            }

            prevSelectedLink = selectedLink;
        });
    }

    isLinkElement(element) {
        return element.is('attributeElement') && !!element.hasAttribute('href');
    }

    findLinkElement() {
        const viewElement = this.editor.editing.view.document.selection.getSelectedElement();

        if (viewElement && this.isLinkElement(viewElement)) {
            return viewElement;
        }

        const position = this.editor.editing.view.document.selection.getFirstPosition();
        const ancestors = position.getAncestors();
        const link = ancestors.find(this.isLinkElement);

        return link;
    }

    isLinkSelected() {
        return !!this.findLinkElement();
    }

    checkIsImageSelected() {
        const modelElement = this.editor.model.document.selection.getSelectedElement();

        return modelElement && modelElement.is('element', 'embedImage');
    }

    isValueValid(url) {
        return typeof url !== 'undefined' && url !== '';
    }

    init() {
        this.editor.ui.componentFactory.add('ibexaLink', (locale) => {
            const buttonView = new IbexaButtonView(locale);
            const insertIbexaLinkCommand = this.editor.commands.get('insertIbexaLink');

            buttonView.set({
                label: Translator.trans(/*@Desc("Link")*/ 'link_btn.label', {}, 'ck_editor'),
                icon: window.ibexa.helpers.icon.getIconPath('link'),
                tooltip: true,
            });

            buttonView.bind('isEnabled').to(insertIbexaLinkCommand);

            this.listenTo(buttonView, 'execute', this.addLink);

            return buttonView;
        });

        this.editor.editing.view.addObserver(ClickObserver);

        this.enableUserBalloonInteractions();
    }
}

export default IbexaLinkUI;
