import { useId, useState } from 'react';
import type { FieldDefinition, FieldTranslation, FormSchema, FormTranslation } from '@kraftwizard/forms-core';
import { componentRegistry, getAvailableLocales, normalizeOptions } from '@kraftwizard/forms-core';
import { useBuilderState } from '../store';
import { flattenFields } from '../store/paths';
import { useT, type MessageKey, type Translate } from '../i18n';

/**
 * The form's text in other languages: each field's `translations` and the
 * form's `settings.translations`, in core's shape, which the form reads for
 * its locale. A chunk of its own, loaded the first time it opens.
 *
 * Only text is written: a value cleared removes its key, an entry left empty
 * is removed, and a language with no text in it writes nothing.
 */

/** One string to translate: where it goes in the entry, what it says now, and what it is. */
interface Source {
  /** `label`, `options.<value>`, `messages.<rule>`. */
  path: string;
  base: string;
  name: string;
}

/**
 * Text settings that are not words: a pattern, a mask, a code, an address, a
 * size. Offered for translation, a translator could break the form without
 * knowing: a regex that no longer matches, an input mask or a currency that
 * is no longer one, a link to nowhere.
 */
const NOT_WORDS = new Set([
  'pattern', 'format', 'mask', 'patternChar', 'currency', 'countryCode', 'locale', 'accept',
  'href', 'homeHref', 'src', 'formUrl', 'width', 'height', 'name',
]);

/** The text props a field shows: the inspector's own, then its type's text settings. */
function sourcesOf(field: FieldDefinition, t: Translate): Source[] {
  const descriptor = componentRegistry.get(field.type);
  const supports = descriptor?.supports ?? {};
  const props = { ...descriptor?.defaultProps, ...field.props } as Record<string, unknown>;
  const out: Source[] = [];
  const text = (key: string, name: string) => {
    const base = props[key];
    if (typeof base === 'string' && base.trim()) out.push({ path: key, base, name });
  };
  if (supports.label !== false) text('label', t('insp.label'));
  if (supports.placeholder) text('placeholder', t('insp.placeholder'));
  if (supports.helperText) text('helperText', t('insp.helperText'));
  if (supports.tooltip) text('tooltip', t('insp.tooltip'));
  for (const spec of descriptor?.properties ?? []) {
    if ((spec.kind === 'text' || spec.kind === 'textarea') && !NOT_WORDS.has(spec.key) && !out.some((s) => s.path === spec.key)) {
      text(spec.key, t(`prop.${field.type}.${spec.key}`, null, '') || t(`prop.${spec.key}`, null, spec.label));
    }
  }
  if (Array.isArray(props.options)) {
    for (const option of normalizeOptions(props.options as never)) {
      if (option.label) out.push({ path: `options.${String(option.value)}`, base: option.label, name: option.label });
    }
  }
  for (const rule of field.validation ?? []) {
    if (rule.message) {
      const key = String(rule.validator ?? rule.type);
      out.push({ path: `messages.${key}`, base: rule.message, name: t(`rule.${rule.type}` as MessageKey, null, key) });
    }
  }
  return out;
}

/** The translated text at `path` in an entry, or ''. */
function read(entry: FieldTranslation | undefined, path: string): string {
  const [head, key] = splitPath(path);
  const value = key === undefined ? entry?.[head] : (entry?.[head] as Record<string, string> | undefined)?.[key];
  return typeof value === 'string' ? value : '';
}

const splitPath = (path: string): [string, string | undefined] => {
  const at = path.indexOf('.');
  return at < 0 ? [path, undefined] : [path.slice(0, at), path.slice(at + 1)];
};

/**
 * `table` with `text` at `locale` → `path`: a cleared value removes its key,
 * an emptied group, entry or table goes too. `undefined` when nothing is left.
 */
function write<T extends Record<string, unknown>>(table: Record<string, T> | undefined, locale: string, path: string, text: string) {
  const entry: Record<string, unknown> = { ...table?.[locale] };
  const [head, key] = splitPath(path);
  if (key === undefined) {
    if (text) entry[head] = text;
    else delete entry[head];
  } else {
    const group: Record<string, string> = { ...(entry[head] as Record<string, string> | undefined) };
    if (text) group[key] = text;
    else delete group[key];
    if (Object.keys(group).length) entry[head] = group;
    else delete entry[head];
  }
  const next: Record<string, T> = { ...table };
  if (Object.keys(entry).length) next[locale] = entry as T;
  else delete next[locale];
  return Object.keys(next).length ? next : undefined;
}

/** Strings with text in the form's language and none in `locale`. */
const missing = (field: FieldDefinition, locale: string, t: Translate) =>
  sourcesOf(field, t).filter((s) => !read(field.translations?.[locale], s.path)).length;

function formSources(schema: FormSchema, t: Translate): Source[] {
  return (['title', 'description'] as const)
    .filter((key) => typeof schema[key] === 'string' && schema[key]!.trim())
    .map((key) => ({ path: key, base: schema[key]!, name: t(key === 'title' ? 'form.title' : 'form.description') }));
}

/** Untranslated strings in the whole form, its own title and description included. */
function formMissing(schema: FormSchema, locale: string, t: Translate) {
  const own = schema.settings?.translations?.[locale] as Record<string, string> | undefined;
  return (
    formSources(schema, t).filter((s) => !own?.[s.path]).length +
    flattenFields(schema.fields).reduce((n, field) => n + missing(field, locale, t), 0)
  );
}

/** The languages on offer: those registered, and those the form already has text in. */
function languagesOf(schema: FormSchema): string[] {
  const tags = new Set<string>(getAvailableLocales().map((l) => l.code));
  for (const field of flattenFields(schema.fields)) for (const tag of Object.keys(field.translations ?? {})) tags.add(tag);
  for (const tag of Object.keys(schema.settings?.translations ?? {})) tags.add(tag);
  return [...tags];
}

/** A tag's name in the designer's language: "Spanish (Mexico)" for `es-MX`. */
function languageName(tag: string, t: Translate) {
  try {
    return new Intl.DisplayNames([t.locale], { type: 'language' }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

/** One string: its name, its text in the form's language as the hint, and its translation. */
function Row({ source, value, language, onChange }: { source: Source; value: string; language: string; onChange: (text: string) => void }) {
  const t = useT();
  const id = useId();
  return (
    <div className={value ? 'kwf-properties-field' : 'kwf-properties-field kwf-tr-missing'}>
      <label htmlFor={id} className="kwf-properties-label">
        {source.name}
      </label>
      <input
        id={id}
        type="text"
        value={value}
        placeholder={source.base}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={value ? undefined : `${id}missing`}
        title={t('tr.inLanguage', { name: source.name, language })}
        className="kwf-properties-input"
      />
      {value ? null : (
        <p id={`${id}missing`} className="kwf-tr-flag">
          {t('tr.untranslated', { base: source.base })}
        </p>
      )}
    </div>
  );
}

/** The language picker, with a way to add one. */
function LanguagePicker({ schema, locale, onLocale }: { schema: FormSchema; locale: string; onLocale: (tag: string) => void }) {
  const t = useT();
  const id = useId();
  const [adding, setAdding] = useState('');
  const [problem, setProblem] = useState(false);
  const tags = languagesOf(schema);
  if (locale && !tags.includes(locale)) tags.push(locale);
  const add = () => {
    try {
      const [tag] = Intl.getCanonicalLocales(adding.trim());
      if (!tag) throw new RangeError();
      onLocale(tag);
      setAdding('');
      setProblem(false);
    } catch {
      setProblem(true);
    }
  };
  return (
    <>
      <div className="kwf-properties-field">
        <label htmlFor={`${id}pick`} className="kwf-properties-label">
          {t('tr.language')}
        </label>
        <select id={`${id}pick`} value={locale} onChange={(e) => onLocale(e.target.value)} className="kwf-properties-input">
          <option value="">{t('tr.choose')}</option>
          {tags.map((tag) => (
            <option key={tag} value={tag}>
              {languageName(tag, t)}
            </option>
          ))}
        </select>
      </div>
      <div className="kwf-properties-field">
        <label htmlFor={`${id}add`} className="kwf-properties-label">
          {t('tr.add')}
        </label>
        <div className="flex gap-2">
          <input
            id={`${id}add`}
            type="text"
            value={adding}
            placeholder={t('tr.addPh')}
            aria-invalid={problem || undefined}
            aria-describedby={problem ? `${id}bad` : undefined}
            onChange={(e) => {
              setAdding(e.target.value);
              setProblem(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                add();
              }
            }}
            className="kwf-properties-input"
          />
          <button type="button" onClick={add} disabled={!adding.trim()} className="kwf-option-btn">
            {t('tr.addBtn')}
          </button>
        </div>
        {problem ? (
          <p id={`${id}bad`} className="kwf-tr-flag">
            {t('tr.badTag', { tag: adding })}
          </p>
        ) : null}
      </div>
    </>
  );
}

/**
 * Translations: the selected field's text, or — with none selected — the
 * form's title and description, in the chosen language, with what is left
 * to translate counted for the field and the whole form.
 */
export function TranslationsEditor({
  field,
  locale: chosen,
  onLocale,
}: {
  field: FieldDefinition | null;
  /**
   * The language being translated into, kept by the inspector between the
   * Translate tab and the form's settings; `null` until one is chosen, when
   * the first the form has text in, or the first registered, is offered.
   */
  locale: string | null;
  onLocale: (tag: string) => void;
}) {
  const t = useT();
  const { schema, updateField, updateSchema } = useBuilderState('schema', 'updateField', 'updateSchema');
  const locale = chosen ?? languagesOf(schema).find((tag) => tag !== schema.settings?.locale) ?? '';
  const language = locale ? languageName(locale, t) : '';
  const left = locale ? formMissing(schema, locale, t) : 0;

  const formEntry = schema.settings?.translations?.[locale] as FormTranslation | undefined;
  const setForm = (path: string, text: string) => {
    const translations = write(schema.settings?.translations as Record<string, FormTranslation & Record<string, unknown>> | undefined, locale, path, text);
    const settings = { ...schema.settings };
    if (translations) settings.translations = translations;
    else delete settings.translations;
    updateSchema({ settings }, `translate:form:${locale}`);
  };

  const sources = field ? sourcesOf(field, t) : formSources(schema, t);
  const valueOf = (path: string) =>
    field ? read(field.translations?.[locale], path) : ((formEntry as Record<string, string> | undefined)?.[path] ?? '');
  const set = (path: string, text: string) =>
    field ? updateField(field.id, { translations: write(field.translations, locale, path, text) }) : setForm(path, text);
  const fieldLeft = field && locale ? missing(field, locale, t) : 0;

  return (
    <div className="kwf-properties-section kwf-translations">
      <div className="kwf-properties-section-header">{t('tr.title')}</div>
      <LanguagePicker schema={schema} locale={locale} onLocale={onLocale} />
      {!locale ? (
        <p className="px-4 pb-3 text-xs text-[var(--kwfb-text-muted)]">{t('tr.none')}</p>
      ) : (
        <>
          <p role="status" className="px-4 pb-2 text-xs text-[var(--kwfb-text-secondary)]">
            {left ? t.n('tr.formLeft', left, { language }) : t('tr.formDone', { language })}
          </p>
          {field ? (
            <p className="px-4 pb-2 text-xs text-[var(--kwfb-text-secondary)]">
              {fieldLeft ? t.n('tr.fieldLeft', fieldLeft) : t('tr.fieldDone')}
            </p>
          ) : null}
          {sources.length === 0 ? (
            <p className="px-4 pb-3 text-xs text-[var(--kwfb-text-muted)]">{t('tr.nothing')}</p>
          ) : (
            sources.map((source) => (
              <Row key={source.path} source={source} value={valueOf(source.path)} language={language} onChange={(text) => set(source.path, text)} />
            ))
          )}
        </>
      )}
    </div>
  );
}
