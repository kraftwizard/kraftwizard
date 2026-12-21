/**
 * KraftWizard Core
 * JSON schema parser and form renderer for React
 */

import { installShippedLocaleLoader } from './engine/shippedLocales';

// Spanish and French, fetched the first time a form asks for one (./locales).
installShippedLocaleLoader();

// Main component
export { KraftForm } from './components';
export type { KraftFormProps } from './components';

// Context and provider
export {
  KraftFormProvider,
  useKraftFormContext,
  useFormStore,
  useFormState,
  useFormSchema,
  usePortalContainer,
  PortalContainerProvider,
  StyleNonceProvider,
  useStyleNonce,
  useTextDirection,
} from './context';
export type { KraftFormProviderProps, FormHandle } from './context';

// Renderer
export { FormRenderer, FormSection, useSectionScope } from './renderer';
export type { FormRendererProps, FormSectionProps, SectionScope } from './renderer';

// Checking and upgrading schema JSON that arrives at run time.
export { isFormSchema, isFieldList } from './utils/schemaShape';
export { validateSchema } from './utils/validateSchema';
export type {
  SchemaIssue,
  SchemaIssueCode,
  SchemaValidation,
  ValidateSchemaOptions,
} from './utils/validateSchema';
export { migrateSchema, SCHEMA_FORMAT_VERSION } from './utils/migrateSchema';
export {
  compilePattern,
  testPattern,
  patternProblem,
  describePatternProblem,
  isPatternFlags,
  setPatternEngine,
  MAX_PATTERN_INPUT,
} from './utils/safePattern';
export type { PatternEngine, PatternProblem } from './utils/safePattern';

// Layout helpers — the single source of truth for row/columnSpan layout,
// shared by the renderer, the builder canvas/preview, and the PDF exporter.
export {
  groupFieldsByRow,
  isExplicitRow,
  getColumnSpan,
  getFieldWidthStyle,
  getRowStyle,
  getFieldStyleOverrides,
} from './renderer/layout';

// Render modes — lets the builder decorate the real renderer instead of
// maintaining a second copy of it.
export {
  RenderModeProvider,
  useRenderMode,
  useIsDesignMode,
  useSanitizer,
} from './renderer';
export type {
  RenderMode,
  RenderModeContextValue,
  RenderModeProviderProps,
  DecorateFieldArgs,
} from './renderer';

// Security helpers — schema JSON is data, so any URL it carries is untrusted.
export { safeUrl, safeRel, safeImageSrc, DEFAULT_URL_SCHEMES } from './security/url';

// Calendar dates without time zones — every date component goes through these.
export {
  parseLocalDate,
  formatLocalDate,
  parseLocalDateTime,
  formatLocalDateTime,
  todayLocal,
  addDays,
  dateBounds,
  formatDatePattern,
} from './utils/date';

// Typed option values.
export {
  sameOptionValue,
  findOption,
  optionKey,
  keyForValue,
  valueForKey,
  normalizeOptions,
} from './utils/options';

// Component hooks.
export { useEditable } from './hooks/useEditable';
export { useT, useLocale } from './hooks/useT';
export { useDescendantHasError, useRevealOnFailedSubmit } from './hooks/useDescendantHasError';
export { useChildConditions } from './hooks/useChildConditions';
export { useRemoteOptions } from './hooks/useRemoteOptions';
export type { RemoteOptionsMapping } from './hooks/useRemoteOptions';
export type { SafeUrlOptions } from './security/url';

// Accessibility primitives — shared label/error/helper wiring so every
// component (and every future UI adapter) emits the same semantics.
export { useFieldA11y, getFieldGroupA11y } from './a11y';
export type { FieldA11y, FieldA11yOptions, FieldGroupA11y } from './a11y';

// Hooks
export {
  useKraftForm,
  useFormValue,
  useFormValues,
  useFormValid,
  useFormDirty,
  useFormSubmitting,
  useField,
} from './hooks';
export type { UseFieldReturn } from './hooks';

// Registry
export {
  componentRegistry,
  registerFieldType,
  FieldTypeRegistry,
  resolveDefaultValue,
  isInputType,
  builtInTypeFacts,
} from './registry';
export type {
  BuiltInTypeFacts,
  ValueKind,
  FieldTypeDescriptor,
  FieldCategory,
  PropertySpec,
  PropertyKind,
  SharedPropertySupport,
} from './registry';

// Store
export { createFormStore, registerValidator } from './store';
export type { FormStoreInstance } from './store';
export type { CreateFormStoreOptions } from './store/formStore';

// Field key helpers — `name ?? id` is the key a value is stored and submitted
// under. Every surface must agree on this.
export {
  getFieldKey,
  walkFields,
  walkValueFields,
  itemFieldPath,
  buildRefToKeyMap,
} from './utils/fieldKey';
export type { ValueFieldLookup } from './utils/fieldKey';

// The sensitive-field rule, shared with the server entry.
export { stripSensitiveValues, isSensitiveField, builtInValueTypes, valueTypeOf } from './utils/sensitiveValues';
export { translateSchema, translationFor } from './utils/translations';
export { blankTableRow, tableHeaderRows, tableItemFields, tableRows, tableTotal, type TableColumn } from './utils/tableColumns';
export type { StripSensitiveOptions, ValueTypeLookup, ValueTypeShape } from './utils/sensitiveValues';

// Engine - Conditional Logic, Computed Fields, Actions, i18n
export {
  // Conditional Logic
  evaluateFieldConditions,
  resolveFieldState,
  // Computed Fields
  evaluateExpression,
  computedValue,
  setExpressionEvaluator,
  hasExpressionEvaluator,
  // Actions
  registerAction,
  unregisterAction,
  getRegisteredActionNames,
  setAllowedApiHosts,
  getAllowedApiHosts,
  // i18n
  setLocale,
  getLocale,
  getLocaleCode,
  registerLocale,
  getAvailableLocales,
  t,
  formatDate,
  formatNumber,
  getTextDirection,
  resolveLocale,
} from './engine';

export type {
  ConditionResult,
  FieldState,
  ComputedContext,
  ExpressionEvaluator,
  ActionContext,
  ActionHandler,
  FieldAction,
  FieldActionType,
  TranslationDictionary,
  LocaleConfig,
} from './engine';

// Types
export * from './types';

