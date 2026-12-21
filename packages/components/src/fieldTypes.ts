import type { FieldTypeDescriptor } from '@kraftwizard/forms-core';

/** A built-in type's descriptor, without what needs React: its component, and the behaviour beside it in `./register`. */
export type FieldTypeData = Omit<FieldTypeDescriptor, 'component'>;

/**
 * What each built-in type is, as data: the half of its descriptor a server
 * can read. No component, so no React, and nothing from core's main entry,
 * which is a client module. `./register` adds the components and the rest.
 *
 * `as` erases each entry's narrow value and type parameters, as the registry
 * does: it stores the permissive form.
 */
export const FIELD_TYPES: FieldTypeData[] = [
  // ---------------------------------------------------------------- inputs
  { type: 'text', label: 'Text', category: 'field', defaultProps: { label: 'Text Field' }, icon: 'text', defaultValue: '', aliases: ['input'], a11yFixture: { label: 'Text' } },
  { type: 'textarea', label: 'Text Area', category: 'field', defaultProps: { label: 'Description', rows: 4 }, icon: 'textarea', defaultValue: '', a11yFixture: { label: 'Text Area' } },
  { type: 'number', label: 'Number', category: 'field', defaultProps: { label: 'Number' }, icon: 'number', defaultValue: null, a11yFixture: { label: 'Number' } },
  { type: 'email', label: 'Email', category: 'field', defaultProps: { label: 'Email', placeholder: 'you@example.com' }, icon: 'email', defaultValue: '', a11yFixture: { label: 'Email' } },
  { type: 'password', label: 'Password', category: 'field', defaultProps: { label: 'Password', placeholder: '\u2022\u2022\u2022\u2022\u2022\u2022\u2022\u2022' }, icon: 'password', defaultValue: '', a11yFixture: { label: 'Password' } },
  { type: 'search', label: 'Search', category: 'field', defaultProps: { label: 'Search' }, icon: 'search', defaultValue: '', a11yFixture: { label: 'Search' } },
  { type: 'phone', label: 'Phone', category: 'field', defaultProps: { label: 'Phone', placeholder: '(555) 000-0000' }, icon: 'phone', defaultValue: '', a11yFixture: { label: 'Phone' } },
  { type: 'url', label: 'URL', category: 'field', defaultProps: { label: 'Website', placeholder: 'https://example.com' }, icon: 'url', defaultValue: '', a11yFixture: { label: 'Website' } },
  { type: 'numberFormat', label: 'Formatted Number', category: 'field', defaultProps: { label: 'Amount', format: 'currency', currency: 'USD' }, icon: 'number', defaultValue: null, a11yFixture: { label: 'Amount' } },
  { type: 'patternFormat', label: 'Pattern Input', category: 'field', defaultProps: { label: 'Formatted', format: '(###) ###-####' }, icon: 'pattern', defaultValue: '', a11yFixture: { label: 'Phone Number' } },

  // ------------------------------------------------------------- selection
  { type: 'select', label: 'Select', category: 'field', defaultProps: { label: 'Select', options: [{ value: 'opt1', label: 'Option 1' }, { value: 'opt2', label: 'Option 2' }, { value: 'opt3', label: 'Option 3' }] }, icon: 'select', defaultValue: '', aliases: ['dropdown'], a11yFixture: { label: 'Select', options: [{ value: 'a', label: 'A' }] } },
  { type: 'checkbox', label: 'Checkbox', category: 'field', defaultProps: { label: 'I agree to the terms' }, icon: 'checkbox', defaultValue: false, labelPlacement: 'inline', a11yFixture: { label: 'Accept terms' } },
  { type: 'checkboxGroup', label: 'Checkbox Group', category: 'field', defaultProps: { label: 'Select multiple', options: [{ value: 'opt1', label: 'Option 1' }, { value: 'opt2', label: 'Option 2' }] }, icon: 'checkboxGroup', a11yFixture: { label: 'Pick some', options: [{ value: 'a', label: 'A' }] } },
  { type: 'radio', label: 'Radio Group', category: 'field', defaultProps: { label: 'Choose One', options: [{ value: 'opt1', label: 'Option 1' }, { value: 'opt2', label: 'Option 2' }] }, icon: 'radio', defaultValue: '', aliases: ['radioGroup'], a11yFixture: { label: 'Pick one', options: [{ value: 'a', label: 'A' }] } },
  { type: 'switch', label: 'Switch', category: 'field', defaultProps: { label: 'Enabled' }, icon: 'switch', defaultValue: false, aliases: ['toggle'], labelPlacement: 'inline', a11yFixture: { label: 'Enabled' } },
  { type: 'autocomplete', label: 'Autocomplete', category: 'field', defaultProps: { label: 'Autocomplete' }, icon: 'autocomplete', defaultValue: '', a11yFixture: { label: 'Search', options: [{ value: 'a', label: 'A' }] } },
  { type: 'tags', label: 'Tags', category: 'field', defaultProps: { label: 'Tags' }, icon: 'tags', aliases: ['tagPicker'], a11yFixture: { label: 'Tags' } },
  { type: 'multiselect', label: 'Multi Select', category: 'field', defaultProps: { label: 'Multi-Select', options: [{ value: 'opt1', label: 'Option 1' }, { value: 'opt2', label: 'Option 2' }] }, icon: 'multiselect', a11yFixture: { label: 'Choose', options: [{ value: 'a', label: 'A' }] } },

  // ---------------------------------------------------------- date & time
  { type: 'date', label: 'Date', category: 'field', defaultProps: { label: 'Date' }, icon: 'date', defaultValue: '', aliases: ['datePicker', 'calendar'], a11yFixture: { label: 'Date' } },
  { type: 'time', label: 'Time', category: 'field', defaultProps: { label: 'Time' }, icon: 'time', defaultValue: '', aliases: ['timePicker'], a11yFixture: { label: 'Time' } },
  { type: 'datetime', label: 'Date & Time', category: 'field', defaultProps: { label: 'Date & Time' }, icon: 'datetime', defaultValue: '', a11yFixture: { label: 'When' } },
  { type: 'dateRange', label: 'Date Range', category: 'field', defaultProps: { label: 'Date Range' }, icon: 'dateRange', a11yFixture: { label: 'Period' } },

  // ------------------------------------------------------------ numeric &c
  { type: 'slider', label: 'Slider', category: 'field', defaultProps: { label: 'Slider', min: 0, max: 100 }, icon: 'slider', a11yFixture: { label: 'Volume' } },
  { type: 'range', label: 'Range', category: 'field', defaultProps: { label: 'Range', min: 0, max: 100 }, icon: 'range', a11yFixture: { label: 'Price range' } },
  { type: 'rating', label: 'Rating', category: 'field', defaultProps: { label: 'Rating' }, icon: 'rating', defaultValue: null, a11yFixture: { label: 'Rating' } },
  { type: 'color', label: 'Colour', category: 'field', defaultProps: { label: 'Colour' }, icon: 'color', defaultValue: '', aliases: ['colorPicker'], a11yFixture: { label: 'Colour' } },
  { type: 'file', label: 'File Upload', category: 'field', defaultProps: { label: 'Upload File', multiple: false }, icon: 'file', aliases: ['uploader'], a11yFixture: { label: 'Attachment' } },

  // -------------------------------------------------------------- advanced
  { type: 'signature', label: 'Signature', category: 'advanced', defaultProps: { label: 'Signature', canvasWidth: 400, canvasHeight: 150 }, icon: 'signature', defaultValue: '', a11yFixture: { label: 'Signature' } },
  { type: 'richtext', label: 'Rich Text', category: 'advanced', defaultProps: { label: 'Rich Text' }, icon: 'richtext', defaultValue: '', aliases: ['richTextEditor'], a11yFixture: { label: 'Description' } },
  { type: 'matrix', label: 'Matrix', category: 'advanced', defaultProps: { label: 'Matrix', rows: ['Row 1', 'Row 2', 'Row 3'], columns: ['Col 1', 'Col 2', 'Col 3'], inputType: 'radio' }, icon: 'matrix', a11yFixture: { label: 'Survey', rows: ['Row 1'], columns: ['Col 1'] } },
  { type: 'table', label: 'Table', category: 'advanced', defaultProps: { label: 'Table', columns: [{ id: 'col1', header: 'Column 1', type: 'text' }, { id: 'col2', header: 'Column 2', type: 'text' }], minRows: 1, maxRows: 10, allowAdd: true, allowDelete: true }, icon: 'table', a11yFixture: { label: 'Rows', columns: [{ id: 'a', header: 'Column A', type: 'text' }] } },
  { type: 'repeater', label: 'Repeater', category: 'advanced', defaultProps: { label: 'Items', minItems: 1, maxItems: 10 }, icon: 'repeater', isContainer: true, ownsChildLayout: true, a11yFixture: { label: 'Items' } },
  { type: 'qrcode', label: 'QR Code', category: 'advanced', defaultProps: { label: 'QR Code', size: 128 }, icon: 'qrcode', defaultValue: '', a11yFixture: { label: 'QR value' } },

  // ---------------------------------------------------------------- static
  { type: 'button', label: 'Button', category: 'static', defaultProps: { label: 'Submit', variant: 'primary', buttonType: 'submit' }, icon: 'button', isInput: false, submitsForm: (props) => props.buttonType === 'submit', a11yFixture: { label: 'Submit' } },
  { type: 'reset', label: 'Reset Button', category: 'static', defaultProps: { label: 'Reset', variant: 'secondary' }, icon: 'reset', isInput: false, a11yFixture: { label: 'Reset' } },
  { type: 'divider', label: 'Divider', category: 'static', icon: 'divider', isInput: false, a11yFixture: {} },
  { type: 'label', label: 'Label', category: 'static', defaultProps: { label: 'Label' }, icon: 'label', isInput: false, a11yFixture: { label: 'A label' } },
  { type: 'heading', label: 'Heading', category: 'static', defaultProps: { label: 'Heading', level: 2 }, icon: 'heading', isInput: false, aliases: ['header'], a11yFixture: { label: 'Section' } },
  { type: 'spacer', label: 'Spacer', category: 'static', icon: 'spacer', isInput: false, a11yFixture: {} },
  { type: 'alert', label: 'Alert', category: 'static', defaultProps: { label: 'Info', content: 'This is an info message', alertType: 'info' }, icon: 'alert', isInput: false, aliases: ['message'], a11yFixture: { label: 'Heads up', alertType: 'info' } },
  { type: 'image', label: 'Image', category: 'static', defaultProps: {}, icon: 'image', isInput: false, a11yFixture: { src: 'about:blank', alt: 'Example' } },
  { type: 'staticText', label: 'Static Text', category: 'static', defaultProps: { label: 'Static text' }, icon: 'text', isInput: false, aliases: ['staticContent'], a11yFixture: { label: 'Some text' } },
  { type: 'html', label: 'HTML', category: 'static', defaultProps: { content: '<p>HTML content</p>' }, icon: 'html', isInput: false, a11yFixture: { label: 'Markup', content: 'hello' } },
  { type: 'link', label: 'Link', category: 'static', defaultProps: { label: 'Link', href: '#' }, icon: 'link', isInput: false, a11yFixture: { label: 'Docs', href: '#' } },
  { type: 'progress', label: 'Progress Bar', category: 'static', defaultProps: { label: 'Progress', value: 0 }, icon: 'progress', isInput: false, aliases: ['progressLine'], a11yFixture: { label: 'Progress' } },
  { type: 'progressCircle', label: 'Progress Ring', category: 'static', defaultProps: { label: 'Progress', value: 0 }, icon: 'progressCircle', isInput: false, a11yFixture: { label: 'Progress' } },
  { type: 'tooltip', label: 'Tooltip', category: 'static', defaultProps: { label: 'Tooltip' }, icon: 'tooltip', isInput: false, a11yFixture: { label: 'Hint' } },
  { type: 'breadcrumb', label: 'Breadcrumb', category: 'static', defaultProps: { items: [{ label: 'Home', href: '/' }] }, icon: 'breadcrumb', isInput: false, a11yFixture: { items: [{ label: 'Home', href: '#' }, { label: 'Here' }] } },
  { type: 'menu', label: 'Menu', category: 'static', defaultProps: { label: 'Menu', triggerLabel: 'Open', items: [{ label: 'Item 1' }] }, icon: 'menu', isInput: false, a11yFixture: { triggerLabel: 'Open', items: [{ label: 'One' }] } },
  { type: 'placeholder', label: 'Placeholder', category: 'static', defaultProps: {}, icon: 'placeholder', isInput: false, aliases: ['placeholderGraph', 'placeholderGrid', 'placeholderParagraph'], a11yFixture: { type: 'text' } },

  // ------------------------------------------------------------- structure
  { type: 'panel', label: 'Panel', category: 'structure', defaultProps: { label: 'Panel' }, icon: 'panel', isInput: false, isContainer: true, a11yFixture: { label: 'Panel' } },
  { type: 'tabs', label: 'Tabs', category: 'structure', defaultProps: { label: 'Tabs' }, icon: 'tabs', isInput: false, isContainer: true, ownsChildLayout: true, allowedChildTypes: ['tab'], starterChildren: () => [{ type: 'tab', props: { label: 'Tab 1' } }], a11yFixture: { label: 'Tabs' } },
  { type: 'tab', label: 'Tab', category: 'structure', defaultProps: { label: 'Tab' }, icon: 'tab', isInput: false, isContainer: true, allowedParentTypes: ['tabs'], a11yFixture: { label: 'Tab' } },
  { type: 'wizard', label: 'Wizard', category: 'structure', defaultProps: { label: 'Wizard' }, icon: 'wizard', isInput: false, submitsForm: () => true, isContainer: true, ownsChildLayout: true, allowedChildTypes: ['wizardStep'], starterChildren: () => [{ type: 'wizardStep', props: { label: 'Step 1' } }], a11yFixture: { label: 'Wizard' } },
  { type: 'wizardStep', label: 'Wizard Step', category: 'structure', defaultProps: { label: 'Step' }, icon: 'wizardStep', isInput: false, isContainer: true, allowedParentTypes: ['wizard'], a11yFixture: { label: 'Step' } },
  { type: 'columnGroup', label: 'Columns', category: 'structure', defaultProps: { columns: 2 }, icon: 'columns', isInput: false, isContainer: true, ownsChildLayout: true, allowedChildTypes: ['column', 'cell', 'headerCell'], aliases: ['columns'], starterChildren: (props) => Array.from({ length: Math.min(Math.max(Number(props.columns) || 2, 1), 6) }, () => ({ type: 'column' })), a11yFixture: {} },
  { type: 'column', label: 'Column', category: 'structure', defaultProps: {}, icon: 'column', isInput: false, isContainer: true, allowedParentTypes: ['columnGroup'], a11yFixture: {} },
  { type: 'cell', label: 'Cell', category: 'structure', defaultProps: {}, icon: 'cell', isInput: false, isContainer: true, allowedParentTypes: ['columnGroup'], a11yFixture: {} },
  { type: 'headerCell', label: 'Header Cell', category: 'structure', defaultProps: { label: 'Column' }, icon: 'headerCell', isInput: false, allowedParentTypes: ['columnGroup'], a11yFixture: { label: 'Column' } },
  { type: 'card', label: 'Card', category: 'structure', defaultProps: { label: 'Card' }, icon: 'card', isInput: false, isContainer: true, a11yFixture: { label: 'Card' } },
  { type: 'container', label: 'Container', category: 'structure', defaultProps: { layout: 'column' }, icon: 'container', isInput: false, isContainer: true, ownsChildLayout: true, a11yFixture: {} },
  { type: 'modal', label: 'Modal', category: 'structure', defaultProps: { title: 'Dialog', triggerLabel: 'Open dialog' }, icon: 'modal', isInput: false, isContainer: true, aliases: ['modalLayout'], a11yFixture: { title: 'Dialog', triggerLabel: 'Open', defaultOpen: true } },

  // -------------------------------------------------------------- templates
  { type: 'slot', label: 'Slot', category: 'template', defaultProps: { name: 'default' }, icon: 'slot', isInput: false, isContainer: true, ownsChildLayout: true, a11yFixture: {} },
  // Its fields are a section of this form, held under its own key. Inline ones
  // are compiled with the store; a fetched one registers itself on arrival.
  { type: 'embeddedForm', label: 'Embedded Form', category: 'template', defaultProps: { label: 'Embedded Form' }, icon: 'embeddedForm', isInput: false, a11yFixture: { label: 'Embedded' } },
] as FieldTypeData[];
