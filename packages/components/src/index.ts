/**
 * KraftWizard Components
 * 65 React form components across fields, layout and display
 */

// Styles are NOT imported here.
//
// A side-effect CSS import in the JS entry forces every consumer's bundler to
// handle CSS just to import a component, emits an unprocessed `index.css`
// alongside the JS, and makes the entry point unsafe to tree-shake. Consumers
// import the built stylesheet explicitly, which is what Radix, React Aria and
// react-day-picker all do:
//
//   import '@kraftwizard/forms-components/styles.css';

// Registration
export {
  registerAllComponents,
  componentMap,
  builtInDescriptors,
  builtInFieldTypes,
} from './register';

// Shared internals worth exposing to custom components
export { FieldWrapper } from './internal/FieldWrapper';
export type { FieldWrapperProps } from './internal/FieldWrapper';

// Field components - Input
export {
  TextField,
  TextareaField,
  NumberField,
  EmailField,
  PasswordField,
  SearchField,
  PhoneField,
  UrlField,
} from './fields';

// Field components - Selection
export {
  SelectField,
  CheckboxField,
  RadioGroupField,
  SwitchField,
  AutocompleteField,
  TagsField,
  MultiSelectField,
  CheckboxGroupField,
} from './fields';

// Field components - Date/Time
export {
  DatePickerField,
  TimePickerField,
  DateTimeField,
  DateRangeField,
} from './fields';

// Field components - Advanced
export {
  FileUploadField,
  SliderField,
  RangeField,
  RatingField,
  ColorField,
  SignatureField,
  RichTextField,
  NumberFormatField,
  PatternFormatField,
} from './fields';

// Field components - Data
export {
  MatrixField,
  TableField,
  RepeaterField,
} from './fields';

// Field components - Display
//
// `GoogleMapField` is NOT exported here. It imports `@react-google-maps/api`,
// an optional peer, so a consumer who has not installed it would get a hard
// bundler resolution error just for importing this package. It lives behind
// the `@kraftwizard/forms-components/google-map` subpath instead, which keeps it out
// of the module graph entirely — `React.lazy` would not, since that defers
// execution, not resolution.
export {
  QRCodeField,
} from './fields';

// Field components - Actions
export {
  ButtonField,
  ResetField,
} from './fields';

// Layout components
export {
  PanelField,
  DividerField,
  LabelField,
  HeadingField,
  SpacerField,
  TabsField,
  TabField,
  WizardField,
  WizardStepField,
  ColumnGroupField,
  ColumnField,
  CellField,
  HeaderCellField,
  CardField,
  ContainerField,
  ModalField,
  SlotField,
  EmbeddedFormField,
} from './layout';

// Display components
export {
  AlertField,
  ImageField,
  StaticTextField,
  LinkField,
  ProgressField,
  ProgressCircleField,
  TooltipField,
  HTMLField,
  BreadcrumbField,
  MenuField,
  PlaceholderField,
} from './display';

// Utilities
export { cn } from './utils';

// Files: post a form's values with its files in them.
export { toFormData } from './toFormData';
export { parseByteSize } from './fields/FileUploadField';
export type { FileInfo } from './fields/FileUploadField';
