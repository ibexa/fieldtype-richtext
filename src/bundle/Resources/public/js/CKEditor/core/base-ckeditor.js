import 'regenerator-runtime';

import IbexaCharacterCounter from '../plugins/character-counter';
import IbexaElementsPath from '../plugins/elements-path';
import IbexaEmbed from '../embed/embed';
import IbexaCustomTags from '../custom-tags/custom-tags';
import IbexaCustomStylesInline from '../custom-styles/inline/custom-styles-inline';
import IbexaCustomAttributes from '../custom-attributes/custom-attributes';
import IbexaLink from '../link/link';
import IbexaAnchor from '../anchor/anchor';
import IbexaFormatted from '../formatted/formatted';
import IbexaMove from '../move/move';
import IbexaRemoveElement from '../remove-element/remove-element';
import IbexaBlockAlignment from '../block-alignment/block-alignment';
import IbexaUploadImage from '../upload-image/upload-image';
import IbexaSpecialCharacters from '../special-characters/special-characters';
import IbexaTable from '../table/table';

import {
    InlineEditor,
    Essentials,
    Alignment,
    Heading,
    ListProperties,
    Table,
    TableToolbar,
    Bold,
    Italic,
    Underline,
    Subscript,
    Superscript,
    Strikethrough,
    BlockQuote,
    SpecialCharactersEssentials,
    ContextualBalloon,
} from 'ckeditor5';

import enTranslations from 'ckeditor5/dist/translations/en.js';
import deTranslations from 'ckeditor5/dist/translations/de.js';
import elTranslations from 'ckeditor5/dist/translations/el.js';
import esTranslations from 'ckeditor5/dist/translations/es.js';
import frTranslations from 'ckeditor5/dist/translations/fr.js';
import hrTranslations from 'ckeditor5/dist/translations/hr.js';
import huTranslations from 'ckeditor5/dist/translations/hu.js';
import itTranslations from 'ckeditor5/dist/translations/it.js';
import jaTranslations from 'ckeditor5/dist/translations/ja.js';
import nbTranslations from 'ckeditor5/dist/translations/nb.js';
import plTranslations from 'ckeditor5/dist/translations/pl.js';
import ptTranslations from 'ckeditor5/dist/translations/pt.js';
import ruTranslations from 'ckeditor5/dist/translations/ru.js';
import zhTranslations from 'ckeditor5/dist/translations/zh.js';

const CKEDITOR_TRANSLATIONS = [
    enTranslations,
    deTranslations,
    elTranslations,
    esTranslations,
    frTranslations,
    hrTranslations,
    huTranslations,
    itTranslations,
    jaTranslations,
    nbTranslations,
    plTranslations,
    ptTranslations,
    ruTranslations,
    zhTranslations,
];

const VIEWPORT_TOP_OFFSET = 102;
const VIEWPORT_TOP_OFFSET_DISTRACTION_FREE_MODE = 0;

(function (global, doc, ibexa) {
    class BaseRichText {
        constructor(config) {
            this.ezNamespace = 'http://ibexa.co/namespaces/ezpublish5/xhtml5/edit';
            this.xhtmlNamespace = 'http://www.w3.org/1999/xhtml';

            this.editor = null;
            this.viewportTopOffset = config?.viewportTopOffset ?? VIEWPORT_TOP_OFFSET;
            this.hasConfiguredViewportTopOffset = config?.viewportTopOffset !== undefined;

            this.xhtmlify = this.xhtmlify.bind(this);
            this.getData = this.getData.bind(this);
        }

        getData() {
            if (!this.editor) {
                return '';
            }
            
            const notTrimmedData = this.editor.getData({ trim: 'none' });
            const isDataEmpty = notTrimmedData === '<p>&nbsp;</p>';

            return isDataEmpty ? this.editor.getData() : notTrimmedData;
        }

        getHTMLDocumentFragment(data) {
            const fragment = doc.createDocumentFragment();
            const div = fragment.ownerDocument.createElement('div');
            const parsedHTML = new DOMParser().parseFromString(data, 'text/xml');
            const importChildNodes = (parent, element, skipElement) => {
                let i;
                let newElement;

                if (skipElement) {
                    newElement = parent;
                } else {
                    if (element.nodeType === Node.ELEMENT_NODE) {
                        newElement = parent.ownerDocument.createElement(element.localName);

                        for (i = 0; i !== element.attributes.length; i++) {
                            importChildNodes(newElement, element.attributes[i], false);
                        }

                        if (element.localName === 'a' && parent.dataset.ezelement === 'ezembed') {
                            element.setAttribute('data-cke-survive', '1');
                        }

                        parent.appendChild(newElement);
                    } else if (element.nodeType === Node.TEXT_NODE) {
                        parent.appendChild(parent.ownerDocument.createTextNode(element.nodeValue));

                        return;
                    } else if (element.nodeType === Node.ATTRIBUTE_NODE) {
                        parent.setAttribute(element.localName, element.value);

                        return;
                    } else {
                        return;
                    }
                }

                for (i = 0; i !== element.childNodes.length; i++) {
                    importChildNodes(newElement, element.childNodes[i], false);
                }
            };

            if (!parsedHTML || !parsedHTML.documentElement || parsedHTML.querySelector('parsererror')) {
                console.warn('Unable to parse the content of the RichText field');

                return fragment;
            }

            fragment.appendChild(div);

            importChildNodes(div, parsedHTML.documentElement, true);

            return fragment;
        }

        xhtmlify(data) {
            const xmlDocument = doc.implementation.createDocument(this.xhtmlNamespace, 'html', null);
            const htmlDoc = doc.implementation.createHTMLDocument('');
            const section = htmlDoc.createElement('section');
            let body = htmlDoc.createElement('body');

            section.innerHTML = data;
            body.appendChild(section);
            body = xmlDocument.importNode(body, true);
            xmlDocument.documentElement.appendChild(body);

            return body.innerHTML;
        }

        init(container) {
            const viewportTopOffsetNode = container.closest('[data-richtext-viewport-top-offset]');
            const viewportTopOffsetFromDom = Number.parseInt(viewportTopOffsetNode?.dataset.richtextViewportTopOffset, 10);

            if (!this.hasConfiguredViewportTopOffset && Number.isFinite(viewportTopOffsetFromDom)) {
                this.viewportTopOffset = viewportTopOffsetFromDom;
            }

            const wrapper = this.getHTMLDocumentFragment(container.closest('.ibexa-data-source').querySelector('textarea').value);
            const section = wrapper.childNodes[0];
            const { toolbar, extraPlugins = [], extraConfig = {} } = window.ibexa.richText.CKEditor;
            let ckEditorUiLanguage;
            let locale;

            try {
                ckEditorUiLanguage = new Intl.Locale(doc.documentElement.lang.replace('_', '-')).language;
            } catch (e) {
                console.warn(`Unsupported UI language '${doc.documentElement.lang}' - using fallback 'en'.`);
                ckEditorUiLanguage = 'en';
            }

            try {
                locale = new Intl.Locale(doc.querySelector('meta[name="LanguageCode"]').content);
            } catch (e) {
                console.warn(
                    `Unsupported LanguageCode '${doc.querySelector('meta[name="LanguageCode"]').content}' - using fallback 'eng-GB'.`,
                );
                locale = new Intl.Locale('eng-GB');
            }

            const blockCustomStyles = Object.entries(ibexa.richText.customStyles)
                .filter(([, customStyleConfig]) => !customStyleConfig.inline)
                .map(([customStyleName, customStyleConfig]) => {
                    return {
                        model: customStyleName,
                        view: {
                            name: 'div',
                            attributes: {
                                'data-ezelement': 'eztemplate',
                                'data-eztype': 'style',
                                'data-ezname': customStyleName,
                            },
                        },
                        title: customStyleConfig.label,
                    };
                });

            if (!section.hasChildNodes()) {
                section.appendChild(doc.createElement('p'));
            }

            const config = {
                licenseKey: 'GPL',
                initialData: section.innerHTML,
                plugins: [
                    Essentials,
                    Heading,
                    Alignment,
                    ListProperties,
                    Table,
                    TableToolbar,
                    Bold,
                    Italic,
                    Underline,
                    Subscript,
                    Superscript,
                    Strikethrough,
                    BlockQuote,
                    SpecialCharactersEssentials,
                    ContextualBalloon,
                    IbexaCharacterCounter,
                    IbexaElementsPath,
                    IbexaEmbed,
                    IbexaCustomTags,
                    IbexaFormatted,
                    IbexaCustomStylesInline,
                    IbexaCustomAttributes,
                    IbexaSpecialCharacters,
                    IbexaLink,
                    IbexaAnchor,
                    IbexaMove,
                    IbexaRemoveElement,
                    IbexaBlockAlignment,
                    IbexaUploadImage,
                    IbexaTable,
                    ...extraPlugins,
                ],
                toolbar: {
                    items: toolbar,
                    shouldNotGroupWhenFull: true,
                },
                ui: {
                    viewportOffset: {
                        top: this.viewportTopOffset,
                    },
                },
                embedImage: {
                    toolbar: [
                        'imageVarations',
                        '|',
                        'ibexaBlockLeftAlignment',
                        'ibexaBlockCenterAlignment',
                        'ibexaBlockRightAlignment',
                        '|',
                        'imageGoTo',
                        'imageGoToEdit',
                        'ibexaRemoveElement',
                    ],
                },
                customTag: {
                    toolbar: [
                        'ibexaBlockLeftAlignment',
                        'ibexaBlockCenterAlignment',
                        'ibexaBlockRightAlignment',
                        '|',
                        'ibexaCustomTagSettings',
                        'ibexaRemoveElement',
                    ],
                },
                heading: {
                    options: [
                        { model: 'paragraph', title: 'Paragraph', class: 'ck-heading_paragraph' },
                        { model: 'heading1', view: { name: 'h1' }, title: 'Heading 1', class: 'ck-heading_heading1' },
                        { model: 'heading2', view: { name: 'h2' }, title: 'Heading 2', class: 'ck-heading_heading2' },
                        { model: 'heading3', view: { name: 'h3' }, title: 'Heading 3', class: 'ck-heading_heading3' },
                        { model: 'heading4', view: { name: 'h4' }, title: 'Heading 4', class: 'ck-heading_heading4' },
                        { model: 'heading5', view: { name: 'h5' }, title: 'Heading 5', class: 'ck-heading_heading5' },
                        { model: 'heading6', view: { name: 'h6' }, title: 'Heading 6', class: 'ck-heading_heading6' },
                        ...blockCustomStyles,
                    ],
                },
                table: {
                    contentToolbar: ['tableColumn', 'tableRow', 'mergeTableCells'],
                },
                translations: CKEDITOR_TRANSLATIONS,
                language: {
                    ui: ckEditorUiLanguage,
                    content: locale.language,
                },
                ...extraConfig,
            };

            const customEvent = new CustomEvent('ibexa-ckeditor:configure', {
                detail: { container, config },
            });
            const createCKEditor = () => {
                InlineEditor.create(container, config).then((editor) => {
                    this.editor = editor;

                    const editableUIView = editor.ui.view.editable;
                    const editableElement = this.editor.editing.view.getDomRoot();
                    const editorToolbarPanelInstance = this.editor.ui.view.panel;
                    const initialData = this.getData();
                    const updateInput = (data, shouldFireInputEvent = true) => {
                        const textarea = container.closest('.ibexa-data-source').querySelector('textarea');

                        textarea.value = this.xhtmlify(data).replace(this.xhtmlNamespace, this.ezNamespace);

                        if (shouldFireInputEvent) {
                            textarea.dispatchEvent(new Event('input'));
                        }
                    };
                    const setDataSourceHeight = (toolbarNode, fieldEditNode) => {
                        const dataSourceNode = fieldEditNode.querySelector('.ibexa-data-source');
                        const { height: toolbarHeight } = toolbarNode.getBoundingClientRect();
                        const { top: dataSourceTop } = dataSourceNode.getBoundingClientRect();

                        if (toolbarHeight > dataSourceTop) {
                            const positionDiff = toolbarHeight - dataSourceTop;

                            dataSourceNode.style.height = `calc(100% - ${positionDiff}px)`;
                            dataSourceNode.style.marginTop = `${positionDiff}px`;
                        }
                    };
                    const clearDataSourceHeight = () => {
                        const fieldEditNode = editableElement.closest('.ibexa-field-edit');
                        const dataSourceNode = fieldEditNode.querySelector('.ibexa-data-source');

                        dataSourceNode.style.removeProperty('height');
                        dataSourceNode.style.removeProperty('margin-top');
                    };
                    const setToolbarMaxWidth = (toolbarNode, fieldEditNode) => {
                        const distractionFreeModeControlNodeBtn = fieldEditNode.querySelector(
                            '.ibexa-field-edit__distraction-free-mode-control-container .ibexa-field-edit__distraction-free-mode-btns',
                        );

                        const dataSourceNode = fieldEditNode.querySelector('.ibexa-data-source');
                        const { offsetWidth: dataSourceNodeWidth } = dataSourceNode;
                        let toolbarNodeMaxWidth = dataSourceNodeWidth;

                        if (distractionFreeModeControlNodeBtn !== null) {
                            const { offsetWidth: distractionFreeModeControlNodeBtnWidth } = distractionFreeModeControlNodeBtn;

                            toolbarNodeMaxWidth = dataSourceNodeWidth - distractionFreeModeControlNodeBtnWidth;
                        }

                        toolbarNode.style.maxWidth = `${toolbarNodeMaxWidth}px`;
                    };

                    updateInput(initialData, false);

                    this.editor.model.document.on('change:data', (eventInfo) => {
                        const data = this.getData();
                        const changes = Array.from(eventInfo.source.differ.getChanges());
                        const shouldFireInputEventAttribute = changes.find(
                            (change) => change.type === 'attribute' && change.attributeKey === 'shouldFireInputEvent',
                        );
                        if (shouldFireInputEventAttribute && typeof shouldFireInputEventAttribute.attributeNewValue === 'boolean') {
                            updateInput(data, shouldFireInputEventAttribute.attributeNewValue);

                            return;
                        }

                        updateInput(data);
                    });

                    global.setTimeout(() => {
                        if (this.editor.isReadOnly) {
                            this.editor.destroy();

                            const customEventFallback = new CustomEvent('ibexa-ckeditor:fallback-configuration', {
                                detail: { container, config },
                            });

                            doc.body.dispatchEvent(customEventFallback);

                            createCKEditor();
                        }
                    }, 2000);

                    this.editor.on('set:distractionFreeModeActive', ({ source: eventEditorInstance }, name, value) => {
                        const { ui: eventEditorUiInstance } = eventEditorInstance;
                        const { panel: eventEditorToolbarPanelInstance } = eventEditorUiInstance.view;
                        const toolbarPanelNode = eventEditorToolbarPanelInstance.element;
                        const toolbarPanelsContainer = toolbarPanelNode.closest('.ck-body');

                        eventEditorUiInstance.viewportOffset = {
                            top: value ? VIEWPORT_TOP_OFFSET_DISTRACTION_FREE_MODE : this.viewportTopOffset,
                        };

                        toolbarPanelsContainer.classList.toggle('ck-body--distraction-free-mode-active');

                        if (!value) {
                            eventEditorToolbarPanelInstance.hide();
                            clearDataSourceHeight();
                        }
                    });

                    editableUIView.on('change:isFocused', (event) => {
                        const containerDataSource =
                            container.closest('.ibexa-field-edit--ibexa_richtext .ibexa-data-source') ??
                            container.closest('.ibexa-data-source--richtext');

                        containerDataSource.classList.toggle('ibexa-data-source--focused', event.source.isFocused);
                    });

                    editorToolbarPanelInstance.on('change:isVisible', ({ source: eventBalloonPanelViewInstance }) => {
                        const fieldEditNode = editableElement.closest('.ibexa-field-edit');

                        setToolbarMaxWidth(eventBalloonPanelViewInstance.element, fieldEditNode);

                        if (editor?.distractionFreeModeActive) {
                            setDataSourceHeight(eventBalloonPanelViewInstance.element, fieldEditNode);
                        }
                    });

                    const instanceReadyEvent = new CustomEvent('ibexa-ckeditor:instance-ready', {
                        detail: { editor },
                    });

                    container.dispatchEvent(instanceReadyEvent);
                });
            };

            doc.body.dispatchEvent(customEvent);

            createCKEditor();
        }
    }

    ibexa.BaseRichText = BaseRichText;
})(window, window.document, window.ibexa);
