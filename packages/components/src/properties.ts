import type { PropertySpec, SharedPropertySupport } from '@kraftwizard/forms-core';

/**
 * What the designer can edit for each built-in type, and which shared
 * settings apply. Data, with no React: a server reads it through
 * `@kraftwizard/forms-components/catalogue`.
 *
 * Every key here is one the component reads. The designer's properties panel
 * used to be a hand-written switch that wrote keys nothing read (Image width
 * as `imgWidth`, Link "new tab" as `openInNewTab`, Button action as
 * `actionType`), and many options components did read had no editor at all.
 * A test renders each type with each property changed and fails if the
 * change has no visible effect.
 */

const DATE_FORMATS = [
  { value: '', label: 'Locale default (15 Jan 2026)' },
  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
  { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY' },
  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
  { value: 'DD-MMM-YYYY', label: 'DD-MMM-YYYY' },
  { value: 'DD MMMM YYYY', label: 'DD MMMM YYYY' },
];

const DATE_LIMITS: PropertySpec[] = [
  { key: 'minDate', label: 'Earliest date', kind: 'date', group: 'Limits', hint: 'A date, or "today".' },
  { key: 'maxDate', label: 'Latest date', kind: 'date', group: 'Limits', hint: 'A date, or "today".' },
  { key: 'disablePast', label: 'No past dates', kind: 'boolean', group: 'Limits' },
  { key: 'disableFuture', label: 'No future dates', kind: 'boolean', group: 'Limits' },
];

const TEXT_LIMITS: PropertySpec[] = [
  { key: 'minLength', label: 'Minimum length', kind: 'number', min: 0, group: 'Limits' },
  { key: 'maxLength', label: 'Maximum length', kind: 'number', min: 1, group: 'Limits' },
];

const NUMBER_LIMITS: PropertySpec[] = [
  { key: 'min', label: 'Minimum', kind: 'number', group: 'Limits' },
  { key: 'max', label: 'Maximum', kind: 'number', group: 'Limits' },
];

const OPTIONS: PropertySpec = { key: 'options', label: 'Options', kind: 'options' };

const BUTTON_VARIANTS = [
  { value: 'primary', label: 'Primary' },
  { value: 'secondary', label: 'Secondary' },
  { value: 'outline', label: 'Outline' },
  { value: 'ghost', label: 'Ghost' },
  { value: 'danger', label: 'Danger' },
];

const TARGETS = [
  { value: '_self', label: 'Same tab' },
  { value: '_blank', label: 'New tab' },
];

// Built inside a function marked pure, so a bundler drops the table when
// nothing that registers components is imported. As a plain literal its
// spreads (`...TEXT_LIMITS`) and `.map` calls count as side effects (ARCH-01).
/** The level of a container's title, for the page the form sits in (LAY-25). */
function headingLevel(fallback: number): PropertySpec {
  return {
    key: 'headingLevel',
    label: 'Heading level',
    kind: 'select',
    choices: [2, 3, 4, 5, 6].map((n) => ({ value: n, label: `H${n}` })),
    hint: `H${fallback} unless set. Match the page around the form.`,
  };
}

export const PROPERTIES: Record<string, PropertySpec[]> = /* @__PURE__ */ (() => ({
  text: [
    {
      // Lets browsers and password managers fill the field (WCAG 1.3.5).
      key: 'autoComplete',
      label: 'Autofill as',
      kind: 'select',
      choices: [
        { value: 'off', label: 'Nothing' },
        { value: 'name', label: 'Full name' },
        { value: 'given-name', label: 'First name' },
        { value: 'family-name', label: 'Last name' },
        { value: 'organization', label: 'Company' },
        { value: 'street-address', label: 'Street address' },
        { value: 'address-level2', label: 'City' },
        { value: 'postal-code', label: 'Postal code' },
        { value: 'country-name', label: 'Country' },
      ],
    },
    ...TEXT_LIMITS,
    { key: 'pattern', label: 'Pattern (regex)', kind: 'text', group: 'Limits', placeholder: '^[A-Z]{3}$' },
    { key: 'unit', label: 'Unit', kind: 'text', placeholder: 'mm' },
    { key: 'displayOnly', label: 'Show as a result, not an input', kind: 'boolean' },
  ],
  textarea: [
    { key: 'rows', label: 'Rows', kind: 'number', min: 1, max: 30 },
    { key: 'showCounter', label: 'Show character count', kind: 'boolean' },
    {
      key: 'resize',
      label: 'Resizing',
      kind: 'select',
      choices: [
        { value: 'vertical', label: 'Height' },
        { value: 'both', label: 'Height and width' },
        { value: 'horizontal', label: 'Width' },
        { value: 'none', label: 'None' },
      ],
    },
    ...TEXT_LIMITS,
  ],
  number: [
    ...NUMBER_LIMITS,
    { key: 'step', label: 'Step', kind: 'number', min: 0 },
    { key: 'unit', label: 'Unit', kind: 'text', placeholder: 'mm' },
    { key: 'decimals', label: 'Decimals shown', kind: 'number', min: 0, max: 20 },
    { key: 'displayOnly', label: 'Show as a result, not an input', kind: 'boolean' },
  ],
  email: [],
  password: [
    {
      key: 'autoComplete',
      label: 'Purpose',
      kind: 'select',
      choices: [
        { value: 'current-password', label: 'Sign in (existing password)' },
        { value: 'new-password', label: 'Sign up (new password)' },
      ],
    },
    ...TEXT_LIMITS,
  ],
  search: [],
  phone: [{ key: 'countryCode', label: 'Country calling code', kind: 'text', placeholder: '+91', hint: 'Stored with the number, e.g. +919876543210.' }],
  url: [
    {
      key: 'protocol',
      label: 'Scheme added when missing',
      kind: 'select',
      choices: [
        { value: 'https://', label: 'https://' },
        { value: 'http://', label: 'http://' },
      ],
    },
  ],
  numberFormat: [
    {
      key: 'format',
      label: 'Format',
      kind: 'select',
      choices: [
        { value: 'decimal', label: 'Decimal' },
        { value: 'currency', label: 'Currency' },
        { value: 'percentage', label: 'Percentage' },
        { value: 'integer', label: 'Whole number' },
        { value: 'custom', label: 'Custom prefix / suffix' },
      ],
    },
    { key: 'currency', label: 'Currency code', kind: 'text', placeholder: 'INR', hint: 'Three letters, e.g. INR or EUR. Shown as a plain number until complete.', showWhen: (p) => p.format === 'currency' },
    {
      key: 'currencyDisplay',
      label: 'Currency shown as',
      kind: 'select',
      choices: [
        { value: 'symbol', label: 'Symbol (₹)' },
        { value: 'code', label: 'Code (INR)' },
        { value: 'name', label: 'Name (Indian rupees)' },
      ],
      showWhen: (p) => p.format === 'currency',
    },
    { key: 'decimalPlaces', label: 'Decimal places', kind: 'number', min: 0, max: 6 },
    { key: 'locale', label: 'Number locale', kind: 'text', placeholder: 'en-IN', hint: 'Defaults to the form language.' },
    { key: 'prefix', label: 'Prefix', kind: 'text', showWhen: (p) => p.format === 'custom' },
    { key: 'suffix', label: 'Suffix', kind: 'text', showWhen: (p) => p.format === 'custom' },
    { key: 'thousandSeparator', label: 'Group thousands', kind: 'boolean' },
    ...NUMBER_LIMITS,
  ],
  patternFormat: [
    { key: 'format', label: 'Pattern', kind: 'text', placeholder: '(###) ###-####', hint: '# is a character position.' },
    { key: 'patternChar', label: 'Position character', kind: 'text', placeholder: '#' },
    {
      key: 'accept',
      label: 'Positions accept',
      kind: 'select',
      choices: [
        { value: 'digits', label: 'Digits' },
        { value: 'alphanumeric', label: 'Letters and digits' },
      ],
    },
    { key: 'mask', label: 'Mask character', kind: 'text', placeholder: '_' },
    { key: 'allowEmptyFormatting', label: 'Show pattern when empty', kind: 'boolean' },
  ],
  select: [OPTIONS],
  checkbox: [],
  checkboxGroup: [
    OPTIONS,
    {
      key: 'layout',
      label: 'Layout',
      kind: 'select',
      choices: [
        { value: 'vertical', label: 'Stacked' },
        { value: 'horizontal', label: 'In a row' },
        { value: 'grid', label: 'Grid' },
      ],
    },
    { key: 'columns', label: 'Grid columns', kind: 'number', min: 2, max: 4, showWhen: (p) => p.layout === 'grid' },
    { key: 'showSelectAll', label: 'Show "Select all"', kind: 'boolean' },
  ],
  radio: [
    OPTIONS,
    {
      key: 'layout',
      label: 'Layout',
      kind: 'select',
      choices: [
        { value: 'vertical', label: 'Stacked' },
        { value: 'horizontal', label: 'In a row' },
      ],
    },
  ],
  switch: [],
  autocomplete: [
    OPTIONS,
    { key: 'allowCustomValue', label: 'Allow values not in the list', kind: 'boolean', hint: 'Off: only listed options are accepted.' },
  ],
  tags: [
    { key: 'maxTags', label: 'Maximum tags', kind: 'number', min: 1 },
    { key: 'suggestions', label: 'Suggestions', kind: 'list' },
    { key: 'delimiters', label: 'Keys that add a tag', kind: 'list' },
    { key: 'allowDuplicates', label: 'Allow repeated tags', kind: 'boolean' },
  ],
  multiselect: [
    OPTIONS,
    { key: 'searchable', label: 'Searchable', kind: 'boolean' },
    { key: 'clearable', label: 'Show "Clear all"', kind: 'boolean' },
    { key: 'showSelectAll', label: 'Show "Select all"', kind: 'boolean' },
    { key: 'maxSelections', label: 'Maximum selections', kind: 'number', min: 1 },
    {
      key: 'chipVariant',
      label: 'Chip style',
      kind: 'select',
      choices: [
        { value: 'default', label: 'Soft' },
        { value: 'outline', label: 'Outline' },
        { value: 'filled', label: 'Filled' },
      ],
    },
  ],
  date: [{ key: 'dateFormat', label: 'Display format', kind: 'select', choices: DATE_FORMATS }, ...DATE_LIMITS],
  time: [
    { key: 'use24Hour', label: '24-hour clock', kind: 'boolean' },
    {
      key: 'minuteStep',
      label: 'Minute step',
      kind: 'select',
      choices: [1, 5, 10, 15, 30].map((n) => ({ value: n, label: `${n} min` })),
    },
  ],
  datetime: [
    {
      key: 'timeFormat',
      label: 'Clock',
      kind: 'select',
      choices: [
        { value: '24h', label: '24-hour' },
        { value: '12h', label: '12-hour' },
      ],
    },
    { key: 'showSeconds', label: 'Include seconds', kind: 'boolean' },
    ...DATE_LIMITS,
  ],
  dateRange: [
    { key: 'dateFormat', label: 'Display format', kind: 'select', choices: DATE_FORMATS },
    ...DATE_LIMITS,
    {
      key: 'presets',
      label: 'Presets',
      kind: 'records',
      itemFields: [
        { key: 'label', label: 'Label' },
        { key: 'days', label: 'Last N days', kind: 'number' },
      ],
      hint: 'Leave empty for the built-in presets.',
    },
  ],
  slider: [
    ...NUMBER_LIMITS,
    { key: 'step', label: 'Step', kind: 'number', min: 0 },
    { key: 'showValue', label: 'Show value', kind: 'boolean' },
    { key: 'unit', label: 'Unit', kind: 'text' },
    { key: 'showMarks', label: 'Show tick marks', kind: 'boolean' },
  ],
  range: [
    ...NUMBER_LIMITS,
    { key: 'step', label: 'Step', kind: 'number', min: 0 },
    { key: 'showLabels', label: 'Show bounds', kind: 'boolean' },
    { key: 'showInputs', label: 'Show number inputs', kind: 'boolean' },
  ],
  rating: [
    { key: 'max', label: 'Number of stars', kind: 'number', min: 1, max: 10 },
    {
      key: 'icon',
      label: 'Icon',
      kind: 'select',
      choices: [
        { value: 'star', label: 'Star' },
        { value: 'heart', label: 'Heart' },
      ],
    },
  ],
  color: [
    {
      key: 'format',
      label: 'Value format',
      kind: 'select',
      choices: [
        { value: 'hex', label: 'Hex (#3366ff)' },
        { value: 'rgb', label: 'RGB' },
        { value: 'hsl', label: 'HSL' },
      ],
    },
    { key: 'showInput', label: 'Show text input', kind: 'boolean' },
    { key: 'presetColors', label: 'Preset colours', kind: 'list' },
  ],
  file: [
    { key: 'accept', label: 'Accepted types', kind: 'text', placeholder: '.pdf,image/*' },
    { key: 'multiple', label: 'Allow several files', kind: 'boolean' },
    { key: 'maxFiles', label: 'Maximum files', kind: 'number', min: 1, showWhen: (p) => Boolean(p.multiple) },
    { key: 'maxSize', label: 'Maximum size (bytes)', kind: 'number', min: 1, hint: '10485760 = 10 MB' },
    { key: 'showPreview', label: 'Show image previews', kind: 'boolean' },
  ],
  signature: [
    { key: 'canvasWidth', label: 'Pad width (px)', kind: 'number', min: 100 },
    { key: 'canvasHeight', label: 'Pad height (px)', kind: 'number', min: 60 },
    { key: 'penWidth', label: 'Pen width', kind: 'number', min: 1, max: 10 },
    { key: 'penColor', label: 'Ink colour', kind: 'color' },
    { key: 'allowTypedSignature', label: 'Allow typing a name', kind: 'boolean', hint: 'Needed for keyboard-only users.' },
  ],
  richtext: [
    { key: 'minHeight', label: 'Minimum height (px)', kind: 'number', min: 60 },
    { key: 'maxHeight', label: 'Maximum height (px)', kind: 'number', min: 60 },
    { key: 'toolbar', label: 'Toolbar buttons', kind: 'list', hint: 'bold, italic, underline, heading, list, orderedList, link, quote, code, undo, redo' },
  ],
  matrix: [
    { key: 'rows', label: 'Rows and columns', kind: 'matrix' },
    {
      key: 'inputType',
      label: 'Answer type',
      kind: 'select',
      choices: [
        { value: 'radio', label: 'One per row' },
        { value: 'checkbox', label: 'Several per row' },
        { value: 'text', label: 'Text' },
        { value: 'number', label: 'Number' },
        { value: 'select', label: 'Dropdown' },
      ],
    },
    { key: 'selectOptions', label: 'Dropdown options', kind: 'options', showWhen: (p) => p.inputType === 'select' },
  ],
  table: [
    { key: 'columns', label: 'Columns', kind: 'tableColumns' },
    { key: 'fixedRows', label: 'Fixed rows', kind: 'tableRows' },
    { key: 'columnGroups', label: 'Column groups', kind: 'tableGroups' },
    { key: 'totalLabel', label: 'Total label', kind: 'text', placeholder: 'Total' },
    { key: 'minRows', label: 'Minimum rows', kind: 'number', min: 0 },
    { key: 'maxRows', label: 'Maximum rows', kind: 'number', min: 1 },
    { key: 'allowAdd', label: 'Allow adding rows', kind: 'boolean' },
    { key: 'allowDelete', label: 'Allow removing rows', kind: 'boolean' },
    { key: 'allowReorder', label: 'Allow reordering rows', kind: 'boolean' },
  ],
  repeater: [
    { key: 'minItems', label: 'Minimum items', kind: 'number', min: 0 },
    { key: 'maxItems', label: 'Maximum items', kind: 'number', min: 1 },
    { key: 'itemLabel', label: 'Item name', kind: 'text', placeholder: 'Item' },
    { key: 'addLabel', label: 'Add button text', kind: 'text', placeholder: 'Add item' },
    { key: 'removeLabel', label: 'Remove button text', kind: 'text', placeholder: 'Remove' },
    { key: 'collapsible', label: 'Items can collapse', kind: 'boolean' },
    { key: 'defaultCollapsed', label: 'Start collapsed', kind: 'boolean', showWhen: (p) => p.collapsible !== false },
  ],
  qrcode: [
    { key: 'size', label: 'Size (px)', kind: 'number', min: 64, max: 512 },
    {
      key: 'level',
      label: 'Error correction',
      kind: 'select',
      choices: [
        { value: 'L', label: 'Low' },
        { value: 'M', label: 'Medium' },
        { value: 'Q', label: 'Quartile' },
        { value: 'H', label: 'High' },
      ],
    },
    { key: 'fgColor', label: 'Foreground', kind: 'color' },
    { key: 'bgColor', label: 'Background', kind: 'color' },
    { key: 'includeMargin', label: 'Quiet margin', kind: 'boolean' },
    { key: 'downloadable', label: 'Offer a download', kind: 'boolean' },
  ],
  button: [
    {
      key: 'buttonType',
      label: 'Action',
      kind: 'select',
      choices: [
        { value: 'submit', label: 'Submit the form' },
        { value: 'reset', label: 'Reset the form' },
        { value: 'button', label: 'Run field actions' },
        { value: 'link', label: 'Go to a link' },
      ],
    },
    { key: 'href', label: 'Link', kind: 'text', placeholder: 'https://', showWhen: (p) => p.buttonType === 'link' },
    { key: 'target', label: 'Open in', kind: 'select', choices: TARGETS, showWhen: (p) => p.buttonType === 'link' },
    { key: 'variant', label: 'Style', kind: 'select', choices: BUTTON_VARIANTS },
  ],
  reset: [
    { key: 'variant', label: 'Style', kind: 'select', choices: BUTTON_VARIANTS },
    { key: 'fullWidth', label: 'Full width', kind: 'boolean' },
    { key: 'confirmReset', label: 'Ask before resetting', kind: 'boolean' },
    { key: 'confirmMessage', label: 'Confirmation text', kind: 'textarea', showWhen: (p) => Boolean(p.confirmReset) },
  ],
  divider: [
    {
      key: 'style',
      label: 'Line',
      kind: 'select',
      choices: [
        { value: 'solid', label: 'Solid' },
        { value: 'dashed', label: 'Dashed' },
        { value: 'dotted', label: 'Dotted' },
      ],
    },
    { key: 'thickness', label: 'Thickness (px)', kind: 'number', min: 1, max: 8 },
    {
      key: 'orientation',
      label: 'Direction',
      kind: 'select',
      choices: [
        { value: 'horizontal', label: 'Horizontal' },
        { value: 'vertical', label: 'Vertical' },
      ],
    },
  ],
  label: [],
  heading: [
    {
      key: 'level',
      label: 'Level',
      kind: 'select',
      choices: [1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: `Heading ${n}` })),
    },
  ],
  spacer: [
    { key: 'height', label: 'Height', kind: 'text', placeholder: '16px' },
    { key: 'width', label: 'Width', kind: 'text', placeholder: '100%' },
  ],
  alert: [
    {
      key: 'alertType',
      label: 'Kind',
      kind: 'select',
      choices: [
        { value: 'info', label: 'Information' },
        { value: 'success', label: 'Success' },
        { value: 'warning', label: 'Warning' },
        { value: 'error', label: 'Error' },
      ],
    },
    { key: 'content', label: 'Message', kind: 'textarea' },
    { key: 'dismissible', label: 'Can be dismissed', kind: 'boolean' },
  ],
  image: [
    { key: 'src', label: 'Image URL', kind: 'text', placeholder: 'https://' },
    { key: 'alt', label: 'Alt text', kind: 'text', hint: 'Describe the image; leave empty if decorative.' },
    { key: 'width', label: 'Width', kind: 'text', placeholder: '100% or 300px' },
    { key: 'height', label: 'Height', kind: 'text', placeholder: 'auto or 200px' },
    {
      key: 'objectFit',
      label: 'Fit',
      kind: 'select',
      choices: [
        { value: 'cover', label: 'Cover' },
        { value: 'contain', label: 'Contain' },
        { value: 'fill', label: 'Stretch' },
      ],
    },
  ],
  staticText: [
    { key: 'content', label: 'Text', kind: 'textarea' },
    { key: 'bold', label: 'Bold', kind: 'boolean' },
    { key: 'html', label: 'Content is HTML', kind: 'boolean', hint: 'Rendered only when a sanitizer is configured.' },
  ],
  html: [{ key: 'content', label: 'HTML', kind: 'textarea', hint: 'Rendered only when a sanitizer is configured.' }],
  link: [
    { key: 'href', label: 'Link', kind: 'text', placeholder: 'https://' },
    { key: 'target', label: 'Open in', kind: 'select', choices: TARGETS },
  ],
  progress: [
    { key: 'value', label: 'Value', kind: 'number', min: 0 },
    // The bar's colour. Declared here so the form does not also take it as
    // the field's text colour, as it does on other fields (LAY-26).
    { key: 'color', label: 'Bar colour', kind: 'color' },
    { key: 'max', label: 'Maximum', kind: 'number', min: 1 },
    { key: 'showValue', label: 'Show percentage', kind: 'boolean' },
    {
      key: 'size',
      label: 'Thickness',
      kind: 'select',
      choices: [
        { value: 'sm', label: 'Thin' },
        { value: 'md', label: 'Medium' },
        { value: 'lg', label: 'Thick' },
      ],
    },
  ],
  googleMap: [
    { key: 'lat', label: 'Start latitude', kind: 'number', min: -90, max: 90 },
    { key: 'lng', label: 'Start longitude', kind: 'number', min: -180, max: 180 },
    { key: 'zoom', label: 'Zoom', kind: 'number', min: 1, max: 20 },
    { key: 'height', label: 'Height (px)', kind: 'number', min: 120 },
    { key: 'showSearch', label: 'Search box', kind: 'boolean' },
    { key: 'draggable', label: 'Drag the marker', kind: 'boolean' },
  ],
  progressCircle: [
    { key: 'value', label: 'Value', kind: 'number', min: 0 },
    { key: 'color', label: 'Ring colour', kind: 'color' },
    { key: 'max', label: 'Maximum', kind: 'number', min: 1 },
    { key: 'size', label: 'Diameter (px)', kind: 'number', min: 40, max: 400 },
    { key: 'strokeWidth', label: 'Ring width', kind: 'number', min: 2, max: 40 },
    { key: 'showValue', label: 'Show value', kind: 'boolean' },
    {
      key: 'valueFormat',
      label: 'Value shown as',
      kind: 'select',
      choices: [
        { value: 'percentage', label: 'Percentage' },
        { value: 'value', label: 'Number' },
        { value: 'fraction', label: 'Fraction (3/5)' },
      ],
    },
  ],
  tooltip: [
    { key: 'content', label: 'Tooltip text', kind: 'textarea' },
    {
      key: 'side',
      label: 'Position',
      kind: 'select',
      choices: ['top', 'right', 'bottom', 'left'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })),
    },
  ],
  breadcrumb: [
    {
      key: 'items',
      label: 'Links',
      kind: 'records',
      itemFields: [
        { key: 'label', label: 'Label' },
        { key: 'href', label: 'Link' },
      ],
    },
    { key: 'showHome', label: 'Start with Home', kind: 'boolean' },
    { key: 'homeHref', label: 'Home link', kind: 'text', placeholder: '/', showWhen: (p) => Boolean(p.showHome) },
    { key: 'separator', label: 'Separator', kind: 'text', placeholder: '/' },
    { key: 'maxItems', label: 'Collapse after', kind: 'number', min: 2 },
  ],
  menu: [
    { key: 'triggerLabel', label: 'Button text', kind: 'text' },
    {
      key: 'items',
      label: 'Items',
      kind: 'records',
      itemFields: [
        { key: 'label', label: 'Label' },
        { key: 'href', label: 'Link' },
      ],
    },
    {
      key: 'placement',
      label: 'Opens',
      kind: 'select',
      choices: [
        { value: 'bottom', label: 'Below' },
        { value: 'top', label: 'Above' },
        { value: 'right', label: 'Right' },
        { value: 'left', label: 'Left' },
      ],
    },
  ],
  placeholder: [
    {
      key: 'type',
      label: 'Shape',
      kind: 'select',
      choices: ['text', 'graph', 'image', 'card', 'avatar', 'table'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })),
    },
    { key: 'lines', label: 'Lines', kind: 'number', min: 1, max: 12, showWhen: (p) => (p.type ?? 'text') === 'text' },
    { key: 'rows', label: 'Rows', kind: 'number', min: 1, showWhen: (p) => p.type === 'table' },
    { key: 'cols', label: 'Columns', kind: 'number', min: 1, showWhen: (p) => p.type === 'table' },
    { key: 'animated', label: 'Animated', kind: 'boolean' },
  ],
  panel: [
    { key: 'collapsible', label: 'Can collapse', kind: 'boolean' },
    { key: 'defaultOpen', label: 'Start open', kind: 'boolean', showWhen: (p) => p.collapsible !== false },
    headingLevel(3),
  ],
  tabs: [
    { key: 'tabs', label: 'Tabs', kind: 'childItems', childType: 'tab' },
    { key: 'defaultTab', label: 'Open first', kind: 'childIndex', childType: 'tab' },
    headingLevel(3),
  ],
  tab: [],
  wizard: [
    { key: 'steps', label: 'Steps', kind: 'childItems', childType: 'wizardStep' },
    { key: 'showProgress', label: 'Show step indicator', kind: 'boolean' },
    { key: 'validateOnStep', label: 'Check each step before moving on', kind: 'boolean' },
    { key: 'allowSkip', label: 'Allow jumping ahead', kind: 'boolean' },
    { key: 'nextLabel', label: 'Next button', kind: 'text', placeholder: 'Next' },
    { key: 'prevLabel', label: 'Back button', kind: 'text', placeholder: 'Previous' },
    { key: 'finishLabel', label: 'Finish button', kind: 'text', placeholder: 'Finish' },
    headingLevel(3),
  ],
  wizardStep: [{ key: 'description', label: 'Description', kind: 'textarea' }, headingLevel(4)],
  columnGroup: [
    { key: 'columns', label: 'Columns', kind: 'childItems', childType: 'column' },
    { key: 'gap', label: 'Gap', kind: 'number', min: 0, max: 8 },
  ],
  column: [{ key: 'span', label: 'Relative width', kind: 'number', min: 1, max: 12 }],
  cell: [
    { key: 'colSpan', label: 'Column span', kind: 'number', min: 1 },
    { key: 'rowSpan', label: 'Row span', kind: 'number', min: 1 },
    {
      key: 'align',
      label: 'Align',
      kind: 'select',
      choices: ['left', 'center', 'right'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })),
    },
    {
      key: 'valign',
      label: 'Vertical align',
      kind: 'select',
      choices: ['top', 'middle', 'bottom'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })),
    },
  ],
  headerCell: [
    { key: 'colSpan', label: 'Column span', kind: 'number', min: 1 },
    { key: 'rowSpan', label: 'Row span', kind: 'number', min: 1 },
    {
      key: 'align',
      label: 'Align',
      kind: 'select',
      choices: ['left', 'center', 'right'].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })),
    },
  ],
  card: [
    { key: 'description', label: 'Description', kind: 'textarea' },
    { key: 'bordered', label: 'Border', kind: 'boolean' },
    { key: 'shadow', label: 'Shadow', kind: 'boolean' },
    headingLevel(3),
  ],
  container: [
    {
      key: 'layout',
      label: 'Direction',
      kind: 'select',
      choices: [
        { value: 'column', label: 'Stacked' },
        { value: 'row', label: 'Side by side' },
      ],
    },
    {
      key: 'gap',
      label: 'Gap',
      kind: 'select',
      choices: ['none', 'sm', 'md', 'lg'].map((v) => ({ value: v, label: v === 'none' ? 'None' : v.toUpperCase() })),
      // Stacked children are spaced by the form's own rhythm.
      showWhen: (p) => p.layout === 'row',
    },
    {
      key: 'padding',
      label: 'Padding',
      kind: 'select',
      choices: [0, 2, 4, 6, 8].map((n) => ({ value: n, label: `${n * 4}px` })),
    },
    { key: 'border', label: 'Border', kind: 'boolean' },
    { key: 'background', label: 'Background', kind: 'color' },
  ],
  modal: [
    { key: 'triggerLabel', label: 'Button text', kind: 'text' },
    { key: 'title', label: 'Title', kind: 'text' },
    { key: 'description', label: 'Description', kind: 'textarea' },
    {
      key: 'size',
      label: 'Width',
      kind: 'select',
      choices: ['sm', 'md', 'lg', 'xl'].map((v) => ({ value: v, label: v.toUpperCase() })),
    },
    { key: 'defaultOpen', label: 'Open on load', kind: 'boolean' },
    { key: 'showCloseButton', label: 'Close button', kind: 'boolean' },
    { key: 'closeOnOverlayClick', label: 'Close on outside click', kind: 'boolean' },
    { key: 'closeOnEscape', label: 'Close on Escape', kind: 'boolean' },
  ],
  slot: [
    { key: 'name', label: 'Slot name', kind: 'text' },
    { key: 'fallbackText', label: 'Text when empty', kind: 'text' },
  ],
  embeddedForm: [
    { key: 'formUrl', label: 'Form JSON URL', kind: 'text', placeholder: 'https://' },
    { key: 'showBorder', label: 'Border', kind: 'boolean' },
  ],
}))();

const TEXT_LIKE = new Set([
  'text', 'textarea', 'number', 'email', 'password', 'search', 'phone', 'url', 'numberFormat',
  'patternFormat', 'select', 'autocomplete', 'tags', 'multiselect', 'date', 'time', 'datetime',
  'dateRange', 'color', 'richtext', 'qrcode',
]);
const SIZED = new Set([
  'text', 'textarea', 'number', 'email', 'password', 'search', 'phone', 'url', 'numberFormat',
  'patternFormat', 'select', 'autocomplete', 'date', 'time', 'button', 'reset',
]);
const UNLABELLED = new Set([
  'spacer', 'container', 'columnGroup', 'column', 'cell', 'slot', 'image', 'breadcrumb',
  'menu', 'placeholder', 'modal',
]);

/** Shared settings per type, derived from what the type is. */
export function supportsFor(type: string, isInput: boolean): SharedPropertySupport {
  const button = type === 'button' || type === 'reset';
  return {
    label: !UNLABELLED.has(type),
    placeholder: TEXT_LIKE.has(type) && type !== 'richtext' ? true : type === 'richtext',
    helperText: isInput,
    tooltip: isInput,
    size: SIZED.has(type),
    disabled: isInput || button,
    readOnly: isInput,
  };
}
