/**
 * KraftWizard Engine
 * Core logic engines for form functionality
 */

// Conditional Logic Engine
export {
  evaluateFieldConditions,
  isFieldVisible,
  isFieldDisabled,
  getConditionalProps,
  getConditionalValue,
  type ConditionResult,
} from './conditionalEngine';

// The field as conditions leave it, shared by the renderer and the store
export { resolveFieldState, type FieldState } from './effectiveField';

// Computed Fields Engine
export {
  evaluateExpression,
  setExpressionEvaluator,
  hasExpressionEvaluator,
  computeFieldValue,
  computedValue,
  type ComputedContext,
  type ExpressionEvaluator,
  type ComputedFieldConfig,
} from './computedEngine';

// Actions Engine
export {
  registerAction,
  unregisterAction,
  getActionHandler,
  executeAction,
  executeDebouncedAction,
  getRegisteredActionNames,
  setAllowedApiHosts,
  getAllowedApiHosts,
  clearAllDebounceTimers,
  builtInActions,
  ActionRegistry,
  globalActionRegistry,
  type FieldActionType,
  type ActionContext,
  type ActionHandler,
  type FieldAction,
} from './actionsEngine';

// i18n Engine
export {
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
  englishLocale,
  type TranslationDictionary,
  type LocaleConfig,
} from './i18nEngine';

