import { Plugin, clickOutsideHandler } from 'ckeditor5';

import IbexaAnchorFormView from './ui/anchor-form-view';
import IbexaButtonView from '../common/button-view/button-view';
import { fitBalloonContentHeight, getFittedBalloonPositions } from '../helpers/balloon-position-helper';

const { Translator } = window;
const ANCHOR_PATTERN = /^[A-Za-z][A-Za-z0-9\-_.]*$/;

class IbexaAnchorUI extends Plugin {
    constructor(props) {
        super(props);

        this.balloon = this.editor.plugins.get('ContextualBalloon');
        this.formView = this.createFormView();

        this.showForm = this.showForm.bind(this);
    }

    getModelElement() {
        return this.editor.model.document.selection.getSelectedElement() || this.editor.model.document.selection.anchor.parent;
    }

    removeAnchorFromSiblings(modelElement, writer) {
        let { previousSibling, nextSibling } = modelElement;

        while (previousSibling?.name === 'listItem') {
            writer.removeAttribute('anchor', previousSibling);

            previousSibling = previousSibling.previousSibling;
        }

        while (nextSibling?.name === 'listItem') {
            writer.removeAttribute('anchor', nextSibling);

            nextSibling = nextSibling.nextSibling;
        }
    }

    createFormView() {
        const formView = new IbexaAnchorFormView({ locale: this.editor.locale });

        this.listenTo(formView, 'save-anchor', () => {
            const { anchor } = this.formView.getValues();
            const modelElement = this.getModelElement();
            const isValueValid = this.isValueValid(anchor);

            if (!isValueValid) {
                this.formView.setError(
                    Translator.trans(/*@Desc("A valid anchor link is needed.")*/ 'anchor_btn.error.valid', {}, 'ck_editor'),
                );

                return;
            }

            const isValueUnique = this.isValueUnique(anchor);

            if (!isValueUnique) {
                this.formView.setError(
                    Translator.trans(/*@Desc("Anchor name must be unique.")*/ 'anchor_btn.error.unique', {}, 'ck_editor'),
                );

                return;
            }

            this.editor.model.change((writer) => {
                writer.setAttribute('anchor', anchor, modelElement);
            });

            this.hideForm();
        });

        this.listenTo(formView, 'remove-anchor', () => {
            const modelElement = this.getModelElement();
            const isListItem = modelElement.name === 'listItem';

            this.editor.model.change((writer) => {
                writer.removeAttribute('anchor', modelElement);

                if (isListItem) {
                    this.removeAnchorFromSiblings(modelElement, writer);
                }
            });

            this.hideForm();
        });

        return formView;
    }

    showForm() {
        const parentElement = this.getModelElement();
        const values = {};

        if (this.balloon.hasView(this.formView)) {
            return;
        }

        if (parentElement) {
            values.anchor = parentElement.getAttribute('anchor') || '';
        }

        this.formView.setValues(values);

        this.balloon.add({
            view: this.formView,
            position: this.getBalloonPositionData(),
        });

        fitBalloonContentHeight(this.formView.element, this.editor.ui.viewportOffset.visualTop);

        this.balloon.updatePosition(this.getBalloonPositionData());
    }

    hideForm() {
        this.balloon.remove(this.formView);
        this.editor.editing.view.focus();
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
        clickOutsideHandler({
            emitter: this.formView,
            activator: () => this.balloon.hasView(this.formView),
            contextElements: [this.balloon.view.element],
            callback: () => this.hideForm(),
        });
    }

    isValueUnique(value) {
        const anchorHTML = this.getModelElement();
        const richtexts = document.getElementsByClassName('ibexa-data-source__richtext');
        const isSameAsBefore = anchorHTML.getAttribute('anchor') === value;
        let countElementsWithSameId = 0;

        Array.from(richtexts).every((richtext) => {
            countElementsWithSameId += richtext.querySelectorAll(`[id="${value}"]`).length;

            return countElementsWithSameId < 1;
        });

        return (isSameAsBefore && countElementsWithSameId === 1) || (!isSameAsBefore && countElementsWithSameId === 0);
    }

    isValueValid(value) {
        return ANCHOR_PATTERN.test(value);
    }

    init() {
        this.editor.ui.componentFactory.add('ibexaAnchor', (locale) => {
            const buttonView = new IbexaButtonView(locale);

            buttonView.set({
                label: Translator.trans(/*@Desc("Anchor")*/ 'anchor_btn.label', {}, 'ck_editor'),
                icon: window.ibexa.helpers.icon.getIconPath('link-anchor'),
                tooltip: true,
            });

            this.listenTo(buttonView, 'execute', this.showForm);

            return buttonView;
        });

        this.editor.model.schema.extend('$block', {
            allowAttributes: ['id'],
        });

        this.enableUserBalloonInteractions();
    }
}

export default IbexaAnchorUI;
