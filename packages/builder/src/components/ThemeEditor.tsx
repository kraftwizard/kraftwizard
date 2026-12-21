import { useId, useMemo } from 'react';
import { useBuilderState } from '../store';
import { cn } from '../utils';
import { useT, type MessageKey } from '../i18n';

/**
 * Visual theme editor.
 *
 * Writes `--kwf-*` custom properties into `schema.settings.theme`, which the
 * provider applies as inline custom properties on its root. That is the same
 * mechanism `@kraftwizard/forms-themes` uses, so a theme designed here is a plain CSS
 * object with no KraftWizard-specific machinery — it can be lifted into a
 * stylesheet verbatim.
 *
 * Only tokens that visibly change something are exposed. A token list scraped
 * from the stylesheet would include a dozen internals nobody should be editing.
 */

interface Token {
  /** Custom property name without the `--kwf-` prefix. */
  key: string;
  kind: 'color' | 'length' | 'text';
  fallback: string;
  /** A message key. */
  hint?: MessageKey;
}

/** The editor's groups, each named by a message key. */
const GROUPS: Array<{ group: MessageKey; tokens: Token[] }> = [
  {
    group: 'theme.group.brand',
    tokens: [
      { key: 'primary', kind: 'color', fallback: '#1976d2' },
      { key: 'primary-hover', kind: 'color', fallback: '#1565c0' },
      { key: 'secondary', kind: 'color', fallback: '#9c27b0' },
      // Unset, these follow Primary (darkened in dark themes). Set them when
      // the brand colour is too light to carry white text.
      { key: 'primary-solid', kind: 'color', fallback: '#6844e6' },
      { key: 'on-primary', kind: 'color', fallback: '#ffffff' },
      { key: 'rating', kind: 'color', fallback: '#f5a524' },
    ],
  },
  {
    group: 'theme.group.surface',
    tokens: [
      { key: 'background', kind: 'color', fallback: '#ffffff' },
      { key: 'surface', kind: 'color', fallback: '#f5f5f5' },
      { key: 'border', kind: 'color', fallback: '#e0e0e0' },
    ],
  },
  {
    group: 'theme.group.text',
    tokens: [
      { key: 'text', kind: 'color', fallback: '#212121' },
      { key: 'text-secondary', kind: 'color', fallback: '#757575' },
      { key: 'disabled', kind: 'color', fallback: '#bdbdbd' },
    ],
  },
  {
    group: 'theme.group.status',
    tokens: [
      { key: 'error', kind: 'color', fallback: '#d32f2f' },
      { key: 'success', kind: 'color', fallback: '#2e7d32' },
      { key: 'warning', kind: 'color', fallback: '#ed6c02' },
      { key: 'info', kind: 'color', fallback: '#0288d1' },
    ],
  },
  {
    group: 'theme.group.shape',
    tokens: [
      { key: 'radius', kind: 'length', fallback: '4px' },
      { key: 'spacing', kind: 'length', fallback: '8px' },
      {
        key: 'font-family',
        kind: 'text',
        fallback: 'Inter, system-ui, sans-serif',
        hint: 'theme.hint.font-family',
      },
    ],
  },
];

/** Presets, so the first click produces a visible result. */
const PRESETS: Array<{ name: MessageKey; tokens: Record<string, string> }> = [
  {
    name: 'theme.preset.default',
    tokens: {},
  },
  {
    name: 'theme.preset.violet',
    tokens: {
      primary: '#6d28d9',
      'primary-hover': '#5b21b6',
      secondary: '#db2777',
      border: '#e9d5ff',
      surface: '#faf5ff',
      radius: '10px',
    },
  },
  {
    name: 'theme.preset.forest',
    tokens: {
      primary: '#047857',
      'primary-hover': '#065f46',
      secondary: '#0d9488',
      border: '#d1fae5',
      surface: '#f0fdf4',
      radius: '6px',
    },
  },
  {
    name: 'theme.preset.slate',
    tokens: {
      primary: '#334155',
      'primary-hover': '#1e293b',
      secondary: '#64748b',
      border: '#e2e8f0',
      surface: '#f8fafc',
      radius: '2px',
    },
  },
];

/** Every token the editor offers, by key: the only keys it writes or exports. */
const TOKENS = /* @__PURE__ */ new Map(GROUPS.flatMap(({ tokens }) => tokens.map((token) => [token.key, token] as const)));

/** Characters no colour, length or font list contains: they end the declaration or load something. */
const UNSAFE = /url\s*\(|[;{}<>\\]/i;

/** Whether the browser reads `value` as the token's kind; anything when it cannot say. */
function isValidToken(token: Token, value: string): boolean {
  if (UNSAFE.test(value)) return false;
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return true;
  if (token.kind === 'color') return CSS.supports('color', value);
  if (token.kind === 'length') return CSS.supports('width', value);
  return true;
}

export function ThemeEditor({ className }: { className?: string }) {
  const { schema, updateSchema } = useBuilderState('schema', 'updateSchema');
  const theme = schema.settings?.theme;
  const t = useT();
  const ids = useId();

  // A named theme (`'dark'`) and its overrides are kept apart: the name goes
  // in `base`. Spreading the name as if it were a map wrote `{0: 'd', 1: 'a', …}`.
  const { base, tokens } = useMemo(() => {
    if (typeof theme === 'string') return { base: theme, tokens: {} as Record<string, string> };
    const { base: named, ...rest } = (theme ?? {}) as Record<string, string>;
    return { base: typeof named === 'string' ? named : undefined, tokens: rest };
  }, [theme]);

  const write = (next: Record<string, string>, key: string) => {
    const value = Object.keys(next).length ? (base ? { base, ...next } : next) : base;
    updateSchema({ settings: { ...schema.settings, theme: value } }, key);
  };

  const setToken = (key: string, value: string) => {
    // Never a value that closes the declaration or loads a resource: it
    // reached the form's inline style and the exported stylesheet as typed.
    if (UNSAFE.test(value)) return;
    const next = { ...tokens };
    // An empty value removes the override rather than writing '' — otherwise
    // the token resolves to nothing and the element loses its colour entirely.
    if (value) next[key] = value;
    else delete next[key];

    // One undo step per token, however many ticks a colour drag sends.
    write(next, `theme:${key}`);
  };

  const applyPreset = (preset: Record<string, string>) => {
    write({ ...preset }, 'theme:preset');
  };

  const overrideCount = Object.keys(tokens).length;

  /**
   * The theme as a stylesheet, ready to paste into a real CSS file: the
   * editor's own tokens with values the browser accepts for them, and
   * nothing else.
   */
  const asCss = useMemo(() => {
    const body = Object.entries(tokens)
      .filter(([key, value]) => {
        const token = TOKENS.get(key);
        return token !== undefined && isValidToken(token, value);
      })
      .map(([key, value]) => `  --kwf-${key}: ${value};`)
      .join('\n');
    return body ? `[data-kwf-theme="${base ?? 'custom'}"] {\n${body}\n}` : '';
  }, [tokens, base]);

  return (
    <div className={cn('kwf-builder-palette', className)}>
      <div className="kwf-palette-search">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-[var(--kwfb-text-muted)]">
            {t('theme.title')}
          </span>
          {overrideCount > 0 && (
            <button
              type="button"
              onClick={() => applyPreset({})}
              className="text-[10px] text-[var(--kwfb-text-secondary)] hover:text-[var(--kwfb-accent)]"
            >
              {t('theme.reset', { n: overrideCount })}
            </button>
          )}
        </div>
      </div>

      <div className="kwf-palette-content">
        <div className="px-3 py-2">
          <label className="block text-[10px] font-semibold uppercase tracking-wide text-[var(--kwfb-text-muted)] mb-2">
            {t('theme.presets')}
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => applyPreset(preset.tokens)}
                className="flex items-center gap-2 px-2 py-1.5 text-[11px] rounded border border-[var(--kwfb-border)] bg-[var(--kwfb-bg-surface)] text-[var(--kwfb-text-secondary)] hover:border-[var(--kwfb-accent)] hover:text-[var(--kwfb-text-primary)] transition-colors"
              >
                <span
                  aria-hidden="true"
                  className="w-3 h-3 rounded-full border border-black/10 shrink-0"
                  style={{ background: preset.tokens.primary ?? '#1976d2' }}
                />
                {t(preset.name)}
              </button>
            ))}
          </div>
        </div>

        {GROUPS.map(({ group, tokens: groupTokens }) => (
          <div key={group} className="kwf-palette-category">
            <div className="kwf-palette-category-header">{t(group)}</div>
            <div className="px-3 pb-2 space-y-2">
              {groupTokens.map((token) => {
                const value = tokens[token.key] ?? '';
                const inputId = `${ids}${token.key}`;

                return (
                  <div key={token.key}>
                    <label
                      htmlFor={inputId}
                      className="block text-[11px] text-[var(--kwfb-text-secondary)] mb-1"
                    >
                      {t(`theme.token.${token.key}` as MessageKey)}
                    </label>

                    {token.kind === 'color' ? (
                      <div className="flex items-center gap-2">
                        <input
                          id={inputId}
                          type="color"
                          value={value || token.fallback}
                          onChange={(e) => setToken(token.key, e.target.value)}
                          className="w-8 h-8 rounded border border-[var(--kwfb-border-control)] bg-transparent cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          aria-label={t('theme.tokenValue', { token: t(`theme.token.${token.key}` as MessageKey) })}
                          value={value}
                          placeholder={token.fallback}
                          onChange={(e) => setToken(token.key, e.target.value)}
                          className="kwf-properties-input text-xs"
                        />
                      </div>
                    ) : (
                      <input
                        id={inputId}
                        type="text"
                        value={value}
                        placeholder={token.fallback}
                        onChange={(e) => setToken(token.key, e.target.value)}
                        className="kwf-properties-input text-xs"
                      />
                    )}

                    {token.hint && (
                      <p className="mt-1 text-[10px] text-[var(--kwfb-text-muted)]">{t(token.hint)}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {asCss && (
          <div className="kwf-palette-category">
            <div className="kwf-palette-category-header">{t('theme.asCss')}</div>
            <div className="px-3 pb-3">
              <p className="text-[10px] text-[var(--kwfb-text-muted)] mb-1.5">
                {t('theme.asCssNote')}
              </p>
              <textarea
                readOnly
                value={asCss}
                rows={Math.min(overrideCount + 2, 12)}
                onFocus={(e) => e.currentTarget.select()}
                className="kwf-properties-input text-[10px] font-mono leading-relaxed"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default ThemeEditor;
