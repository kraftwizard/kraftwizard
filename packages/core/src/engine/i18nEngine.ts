/**
 * Internationalization (i18n) Engine
 * Handles localization and translation of form content
 */

import { shared } from '../utils/singleton';
import { languageOf, locales, normaliseCode, setLocales } from './localeRegistry';

/**
 * Translation dictionary structure
 */
export interface TranslationDictionary {
  [key: string]: string | TranslationDictionary;
}

/**
 * Locale configuration
 */
export interface LocaleConfig {
  /** Locale code (e.g., 'en-US', 'es-ES') */
  code: string;
  /** Display name */
  name: string;
  /** Text direction */
  direction: 'ltr' | 'rtl';
  /** Date format pattern */
  dateFormat: string;
  /** Time format pattern */
  timeFormat: string;
  /** Number format */
  numberFormat: {
    decimalSeparator: string;
    thousandsSeparator: string;
    currencySymbol: string;
    currencyPosition: 'before' | 'after';
  };
  /** Translations */
  translations: TranslationDictionary;
}

/**
 * Built-in English locale
 */
const englishLocale: LocaleConfig = {
  code: 'en-US',
  name: 'English (US)',
  direction: 'ltr',
  dateFormat: 'MM/DD/YYYY',
  timeFormat: 'hh:mm A',
  numberFormat: {
    decimalSeparator: '.',
    thousandsSeparator: ',',
    currencySymbol: '$',
    currencyPosition: 'before',
  },
  translations: {
    common: {
      submit: 'Submit',
      cancel: 'Cancel',
      reset: 'Reset',
      save: 'Save',
      delete: 'Delete',
      edit: 'Edit',
      add: 'Add',
      remove: 'Remove',
      search: 'Search',
      loading: 'Loading...',
      noResults: 'No results found',
      selectOption: 'Select an option',
      required: 'Required',
      optional: 'Optional',
    },
    validation: {
      required: 'This field is required',
      email: 'Please enter a valid email address',
      url: 'Please enter a valid URL',
      minLength: 'Must be at least {min} characters',
      maxLength: 'Must be no more than {max} characters',
      min: 'Must be at least {min}',
      max: 'Must be no more than {max}',
      pattern: 'Please match the requested format',
      number: 'Please enter a valid number',
      date: 'Please enter a valid date',
      phone: 'Please enter a valid phone number',
      minDate: 'Choose a date on or after {date}',
      maxDate: 'Choose a date on or before {date}',
      unchecked: 'This field could not be checked',
      invalid: 'This value is not valid',
      notAnOption: 'Choose one of the options',
      minItems: 'Choose at least {min}',
      maxItems: 'Choose no more than {max}',
    },
    ui: {
      selectDate: 'Select date…',
      selectTime: 'Select time…',
      selectDateTime: 'Select date and time…',
      selectDateRange: 'Select date range…',
      select: 'Select…',
      previousMonth: 'Previous month',
      nextMonth: 'Next month',
      month: 'Month',
      year: 'Year',
      today: 'Today',
      now: 'Now',
      clear: 'Clear',
      close: 'Close',
      next: 'Next',
      previous: 'Previous',
      finish: 'Finish',
      addItem: 'Add item',
      remove: 'Remove',
      moveUp: 'Move up',
      moveDown: 'Move down',
      collapse: 'Collapse',
      expand: 'Expand',
      item: 'Item',
      row: 'Row',
      addRow: 'Add row',
      total: 'Total',
      documentNumber: 'Document no.',
      revision: 'Revision',
      issued: 'Issued',
      removeRow: 'Remove row',
      chooseFile: 'Click to upload or drag and drop',
      search: 'Search…',
      clearAll: 'Clear all',
      selectAll: 'Select all',
      selected: { one: '{count} selected', other: '{count} selected' },
      showPassword: 'Show password',
      hidePassword: 'Hide password',
      fieldsNeedAttention: '{count} fields need attention',
      fieldNeedsAttention: '1 field needs attention',
      loadingOptions: 'Loading options…',
      optionsFailed: 'Could not load options',
      start: 'Start',
      end: 'End',
      moreInfo: 'More information',
      showSuggestions: 'Show suggestions',
      hideSuggestions: 'Close suggestions',
      minimum: 'Minimum',
      maximum: 'Maximum',
      reorder: 'Reorder',
      moveItemUp: 'Move {item} up',
      moveItemDown: 'Move {item} down',
      expandItem: 'Expand {item}',
      collapseItem: 'Collapse {item}',
      anyFileType: 'Any file type',
      maxFileSize: 'Max {size}',
      maxFiles: '{count} files',
      typeTag: 'Type and press Enter…',
      chooseColour: 'Choose colour. Current value {value}',
      noColour: 'none',
      colourPicker: 'Colour picker',
      customColour: 'Custom colour',
      signatureArea: 'Signature drawing area. Use the text field below to sign with a keyboard.',
      mapKeyRequired: 'Google Maps API key required',
      mapFailed: 'Google Maps could not be loaded.',
      loadingMap: 'Loading map…',
      searchLocation: 'Search for a location…',
      searching: 'Searching…',
      latitude: 'Latitude',
      longitude: 'Longitude',
      openInMaps: 'Open in Google Maps',
      qrText: 'Enter text or URL…',
      downloadQr: 'Download QR code',
      completed: 'completed',
      dismiss: 'Dismiss',
      alertInfo: 'Information',
      alertSuccess: 'Success',
      alertWarning: 'Warning',
      alertError: 'Error',
      opensInNewTab: 'opens in a new tab',
      containsErrors: 'Contains errors',
      wizardSteps: 'Steps',
      stepNumber: 'Step {n}',
      breadcrumb: 'Breadcrumb',
      home: 'Home',
      progress: 'Progress',
      dialog: 'Dialog',
      yes: 'Yes',
      no: 'No',
    },
    richText: {
      formatting: 'Formatting',
      bold: 'Bold (Ctrl+B)',
      italic: 'Italic (Ctrl+I)',
      underline: 'Underline (Ctrl+U)',
      strike: 'Strikethrough',
      heading: 'Heading',
      list: 'Bullet List',
      orderedList: 'Numbered List',
      link: 'Insert Link',
      quote: 'Quote',
      code: 'Code Block',
      image: 'Insert Image',
      undo: 'Undo',
      redo: 'Redo',
      insertImage: 'Insert image',
      insertLink: 'Insert link',
      imageAddress: 'Image address',
      linkAddress: 'Link address',
    },
    fields: {
      firstName: 'First Name',
      lastName: 'Last Name',
      email: 'Email',
      phone: 'Phone',
      address: 'Address',
      city: 'City',
      state: 'State',
      zip: 'ZIP Code',
      country: 'Country',
      date: 'Date',
      time: 'Time',
      comments: 'Comments',
    },
    dateTime: {
      today: 'Today',
      last7Days: 'Last 7 days',
      last30Days: 'Last 30 days',
      thisMonth: 'This month',
      lastMonth: 'Last month',
      presets: 'Presets',
      yesterday: 'Yesterday',
      tomorrow: 'Tomorrow',
      now: 'Now',
      clear: 'Clear',
      am: 'AM',
      pm: 'PM',
      months: {
        january: 'January',
        february: 'February',
        march: 'March',
        april: 'April',
        may: 'May',
        june: 'June',
        july: 'July',
        august: 'August',
        september: 'September',
        october: 'October',
        november: 'November',
        december: 'December',
      },
      weekdays: {
        sunday: 'Sunday',
        monday: 'Monday',
        tuesday: 'Tuesday',
        wednesday: 'Wednesday',
        thursday: 'Thursday',
        friday: 'Friday',
        saturday: 'Saturday',
      },
      weekdaysShort: {
        sun: 'Sun',
        mon: 'Mon',
        tue: 'Tue',
        wed: 'Wed',
        thu: 'Thu',
        fri: 'Fri',
        sat: 'Sat',
      },
    },
    file: {
      dropzone: 'Drop files here or click to upload',
      maxSize: 'Maximum file size: {size}',
      invalidType: 'File type not allowed',
      tooLarge: 'File is too large',
      uploading: 'Uploading...',
      uploaded: 'Uploaded',
      failed: 'Upload failed',
    },
    signature: {
      clear: 'Clear',
      signHere: 'Sign here',
    },
  },
};

// English is always registered, first; Spanish and French come from
// `../locales` (`registerShippedLocales`), and any a host registers.
for (const key of ['en-US', 'en']) if (!locales.has(key)) locales.set(key, englishLocale);

/**
 * Process-wide default locale.
 *
 * This used to be plain module state mutated by `setLocale`, which meant two
 * forms on one page could not use different locales, and on a server the
 * locale leaked between concurrent requests. It is now only a *default*:
 * per-form locale is resolved from `KraftFormProvider`, and every translation
 * helper accepts an explicit locale.
 */
const defaults = shared('default-locale', () => ({ locale: englishLocale as LocaleConfig }));

/**
 * Resolve a locale by code: the exact tag, else its language, else any
 * registered locale of that language, else the process default.
 *
 * Only the exact tag and a bare language were tried, so a locale registered
 * as `de-DE` was not reached from `de` or `de-AT`, and `es_ES` fell back to
 * English.
 */
export function resolveLocale(localeCode?: string): LocaleConfig {
  if (!localeCode) return defaults.locale;
  const code = normaliseCode(localeCode);
  const language = languageOf(code);
  const found =
    locales.get(code) ?? locales.get(language) ?? [...locales.values()].find((locale) => languageOf(locale.code) === language);
  if (!found) fetchShipped?.(language);
  return found ?? defaults.locale;
}

/**
 * Fetches a language core ships beside English, when one is asked for and
 * not registered: installed by the main entry (./shippedLocales), so a
 * server entry that registers them up front doesn't carry the fetch.
 */
let fetchShipped: ((language: string) => void) | null = null;

export function setShippedLocaleLoader(load: (language: string) => void): void {
  fetchShipped = load;
}

/**
 * Set the process-wide default locale.
 *
 * Prefer passing `locale` to `KraftFormProvider`, which scopes it to one form.
 * Note this does not touch `document`: mutating `documentElement.dir` from a
 * component is a side effect on the whole page, and the provider now sets
 * `dir` on its own root element instead.
 */
export function setLocale(localeCode: string): boolean {
  const locale = locales.get(localeCode);
  if (locale) {
    defaults.locale = locale;
    return true;
  }
  console.warn(`[KraftWizard] Locale not found: ${localeCode}`);
  return false;
}

/**
 * Get the current locale
 */
export function getLocale(localeCode?: string): LocaleConfig {
  return resolveLocale(localeCode);
}

/**
 * Get the current locale code
 */
export function getLocaleCode(): string {
  return defaults.locale.code;
}

/**
 * Register a new locale
 */
export function registerLocale(locale: LocaleConfig): void {
  setLocales([locale.code], locale);
}


/**
 * Get all available locales
 */
export function getAvailableLocales(): Array<{ code: string; name: string }> {
  const result: Array<{ code: string; name: string }> = [];
  const seen = new Set<string>();

  for (const locale of locales.values()) {
    if (!seen.has(locale.code)) {
      result.push({ code: locale.code, name: locale.name });
      seen.add(locale.code);
    }
  }

  return result;
}

/**
 * Get a translation by key (dot notation supported)
 */
export function t(
  key: string,
  params?: Record<string, string | number>,
  localeCode?: string
): string {
  const locale = resolveLocale(localeCode);
  const keys = key.split('.');
  let value: string | TranslationDictionary | undefined = locale.translations;

  for (const k of keys) {
    if (typeof value === 'object' && value !== null) {
      value = value[k];
    } else {
      value = undefined;
      break;
    }
  }

  // Fall back to English if not found
  if (value === undefined && locale.code !== 'en-US') {
    value = englishLocale.translations;
    for (const k of keys) {
      if (typeof value === 'object' && value !== null) {
        value = value[k];
      } else {
        value = undefined;
        break;
      }
    }
  }

  // A message with plural forms — `{ one, other }`, and `few`, `many` …
  // where a language has them — takes the one its count calls for. A single
  // string read "1 seleccionados".
  if (typeof value === 'object' && value !== null && typeof params?.count === 'number') {
    const forms = value as TranslationDictionary;
    let category = 'other';
    try {
      category = new Intl.PluralRules(locale.code).select(params.count);
    } catch {
      // An engine without the locale's rules: the general form.
    }
    value = forms[category] ?? forms.other;
  }

  // Return key if translation not found
  if (typeof value !== 'string') {
    return key;
  }

  // Replace parameters
  if (params) {
    return value.replace(/\{(\w+)\}/g, (match, paramKey) => {
      return params[paramKey] !== undefined ? String(params[paramKey]) : match;
    });
  }

  return value;
}

/**
 * Format a date according to the current locale
 */
export function formatDate(
  date: Date | string,
  format?: string,
  localeCode?: string
): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  if (isNaN(d.getTime())) return '';

  const locale = resolveLocale(localeCode);
  const pattern = format || locale.dateFormat;
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const day = d.getDate();
  const monthName = (width: 'long' | 'short') => {
    try {
      return new Intl.DateTimeFormat(locale.code, { month: width }).format(d);
    } catch {
      return String(month);
    }
  };

  // One pass over the tokens, longest first: replacing them one after
  // another let "MM" eat the first two letters of "MMM", so "DD MMM YYYY"
  // came out "05 033 2026".
  return pattern.replace(/YYYY|YY|MMMM|MMM|MM|M|DD|D/g, (token) => {
    switch (token) {
      case 'YYYY':
        return String(year);
      case 'YY':
        return String(year).slice(-2);
      case 'MMMM':
        return monthName('long');
      case 'MMM':
        return monthName('short');
      case 'MM':
        return String(month).padStart(2, '0');
      case 'M':
        return String(month);
      case 'DD':
        return String(day).padStart(2, '0');
      default:
        return String(day);
    }
  });
}

/**
 * Format a number according to the current locale
 */
export function formatNumber(
  num: number,
  options?: { decimals?: number; currency?: boolean },
  localeCode?: string
): string {
  const { decimalSeparator, thousandsSeparator, currencySymbol, currencyPosition } =
    resolveLocale(localeCode).numberFormat;

  const decimals = options?.decimals ?? 2;
  // The digits of the size; the sign goes in front of everything, symbol
  // included — it was placed after the symbol: "$-1,234.50".
  const parts = Math.abs(num).toFixed(decimals).split('.');
  const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousandsSeparator);
  const decPart = parts[1];

  let result = decPart ? `${intPart}${decimalSeparator}${decPart}` : intPart;

  if (options?.currency) {
    result =
      currencyPosition === 'before'
        ? `${currencySymbol}${result}`
        : `${result} ${currencySymbol}`;
  }

  return num < 0 && Number(parts.join('.')) !== 0 ? `-${result}` : result;
}

/** Languages written right to left. */
const RTL_LANGUAGES = new Set(['ar', 'arc', 'ckb', 'dv', 'fa', 'he', 'iw', 'ks', 'ku', 'ps', 'sd', 'syr', 'ug', 'ur', 'yi']);

/**
 * The direction a locale is written in: a registered locale of that tag or
 * language says so itself; any other follows its language.
 *
 * It read the resolved locale's direction only, and with no Arabic or Hebrew
 * locale registered `ar`, `he` and `ar-EG` resolved to English: left to right,
 * although the provider lays out an Arabic or Hebrew form by this.
 */
export function getTextDirection(localeCode?: string): 'ltr' | 'rtl' {
  if (!localeCode) return defaults.locale.direction;
  const code = normaliseCode(localeCode);
  const language = languageOf(code);
  const registered =
    locales.get(code) ?? locales.get(language) ?? [...locales.values()].find((l) => languageOf(l.code) === language);
  if (registered) return registered.direction;
  return RTL_LANGUAGES.has(language) ? 'rtl' : 'ltr';
}

export { englishLocale };

