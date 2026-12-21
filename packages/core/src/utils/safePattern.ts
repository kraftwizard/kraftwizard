/**
 * Regular expressions written in a schema.
 *
 * A `pattern` rule and a `matches` condition compile a string from the schema
 * and test live input with it on the main thread, on every keystroke, and the
 * same pattern goes into the browser's own `pattern` attribute and into
 * generated Zod schemas. A pattern with a nested quantifier — `^(a+)+$`, easy
 * to paste from the web — backtracks exponentially: 26 characters took 315 ms
 * and every two more quadrupled it, freezing the tab while the user typed.
 *
 * So a schema pattern is used only if it cannot backtrack like that, it is
 * tested against at most {@link MAX_PATTERN_INPUT} characters, and each
 * compiles once. The check is the "star height" test of safe-regex, a little
 * stricter: no repetition inside a repeated group unless both are bounded and
 * small, and no alternatives inside a repeated group at all — `(a|aa){1,500}`
 * is exponential though bounded. Nor may two repeats of overlapping
 * characters stand side by side with nothing that must be consumed between
 * them (`\d*\d*x`, `\w+\s*\w*`): polynomial, and `\s*\s*x` took minutes
 * on 5,000 characters. `[\d\s-]` says what `(\d|\s|-)` did, without the
 * alternatives.
 */

import { shared } from './singleton';

/** The longest input a schema pattern is tested against; longer input does not match. */
export const MAX_PATTERN_INPUT = 5_000;

/** The longest pattern accepted. */
const MAX_SOURCE = 1_000;

/** The most repetitions a pattern may allow in total, multiplied through nesting. */
const MAX_REPEAT = 1_000;

/** Why a pattern is not used. */
export type PatternProblem = 'invalid' | 'too-long' | 'nested-quantifier' | 'overlapping-repeats' | 'large-repeat';

/**
 * The characters a stretch of pattern can match, as a bit set over
 * {@link SAMPLE}: enough to tell `\d` from `\s` or `[a-z]` from `-`, and so
 * whether two repeats side by side could take turns over the same input.
 */
type Chars = bigint;

/** ASCII, and one character from each wider class a pattern might name. */
const SAMPLE = [
  ...Array.from({ length: 128 }, (_, code) => String.fromCharCode(code)),
  ' ', 'é', 'ß', 'Ω', 'ж', '中', ' ', '​',
];
const ALL: Chars = (1n << BigInt(SAMPLE.length)) - 1n;

/** The characters one atom (`a`, `\d`, `[^<>]`, `.`) matches, ignoring case. */
function charsOf(atom: string): Chars {
  let regex: RegExp;
  try {
    regex = new RegExp(`^(?:${atom})$`, 'is');
  } catch {
    return ALL;
  }
  let chars = 0n;
  SAMPLE.forEach((ch, i) => {
    if (regex.test(ch)) chars |= 1n << BigInt(i);
  });
  return chars;
}

/** What a stretch of pattern repeats, as far as backtracking is concerned. */
interface Repeats {
  /** It contains `*`, `+` or `{n,}`. */
  unbounded: boolean;
  /** It can match different lengths: a range quantifier or alternatives. */
  variable: boolean;
  /** It holds alternatives (`a|b`), at any depth. */
  alternation: boolean;
  /** It can match the empty string. */
  nullable: boolean;
  /** It matches no characters at all: a lookaround, `\b`. */
  zeroWidth: boolean;
  /** The characters it can match. */
  chars: Chars;
  /** The repetitions it allows, multiplied through nesting (bounded ones). */
  weight: number;
}

const ATOM = (chars: Chars): Repeats => ({
  unbounded: false,
  variable: false,
  alternation: false,
  nullable: false,
  zeroWidth: false,
  chars,
  weight: 1,
});

/** One open group, and the branch of it being read. */
interface Frame {
  /** Everything seen in the group so far. */
  seen: Omit<Repeats, 'nullable' | 'zeroWidth'>;
  /** A lookahead or lookbehind: it consumes nothing. */
  lookaround: boolean;
  /**
   * The characters of the unbounded repeats in this branch that nothing
   * consuming has come between since: a next repeat overlapping one of them
   * splits the same input between the two in every possible way.
   */
  pending: Chars[];
  /** The branch so far can match the empty string. */
  branchNullable: boolean;
  /** An earlier branch could. */
  anyNullable: boolean;
}

const frame = (lookaround = false): Frame => ({
  seen: { unbounded: false, variable: false, alternation: false, chars: 0n, weight: 1 },
  lookaround,
  pending: [],
  branchNullable: true,
  anyNullable: false,
});

/** The quantifier at `source[i]`, if one starts there. */
function quantifierAt(source: string, i: number): { length: number; min: number; max: number } | null {
  const ch = source[i];
  if (ch === '*') return { length: 1, min: 0, max: Infinity };
  if (ch === '+') return { length: 1, min: 1, max: Infinity };
  if (ch === '?') return { length: 1, min: 0, max: 1 };
  if (ch !== '{') return null;
  const match = /^\{(\d+)(?:(,)(\d*))?\}/.exec(source.slice(i));
  if (!match) return null;
  const min = Number(match[1]);
  const max = match[2] === undefined ? min : match[3] === '' ? Infinity : Number(match[3]);
  return { length: match[0].length, min, max };
}

/** Escapes that match no character: word boundaries. */
const ZERO_WIDTH_ESCAPE = /^\\[bB]$/;
/** A back-reference matches whatever its group did: any characters. */
const BACK_REFERENCE = /^\\(?:[1-9]|k<)/;

/** Why `source` is not used as a schema pattern, or `null` when it is fine. */
export function patternProblem(source: string): PatternProblem | null {
  if (source.length > MAX_SOURCE) return 'too-long';
  try {
    new RegExp(source);
  } catch {
    return 'invalid';
  }

  const frames: Frame[] = [frame()];
  // The atom just read (a character, a class, a group), which a quantifier
  // would repeat; `null` where a quantifier would have nothing to repeat.
  let atom: Repeats | null = null;
  let problem: PatternProblem | null = null;
  const top = () => frames[frames.length - 1];

  /** Add the atom just read to its group's current branch. */
  const settle = () => {
    if (!atom) return;
    const f = top();
    f.seen = {
      unbounded: f.seen.unbounded || atom.unbounded,
      variable: f.seen.variable || atom.variable,
      alternation: f.seen.alternation || atom.alternation,
      chars: f.seen.chars | atom.chars,
      weight: Math.max(f.seen.weight, atom.weight),
    };
    if (!atom.zeroWidth) {
      // `\d*\d*x`, `\w+\s*\w*`: two repeats of overlapping characters with
      // nothing that must be consumed between them. Polynomial: `\s*\s*x`
      // took minutes on 5,000 spaces.
      if (atom.unbounded && f.pending.some((chars) => (chars & atom!.chars) !== 0n)) problem ??= 'overlapping-repeats';
      if (!atom.nullable) f.pending = [];
      if (atom.unbounded) f.pending.push(atom.chars);
    }
    f.branchNullable &&= atom.nullable;
    atom = null;
  };

  for (let i = 0; i < source.length && !problem; i++) {
    const ch = source[i];
    const quantifier: ReturnType<typeof quantifierAt> = atom ? quantifierAt(source, i) : null;
    if (quantifier && atom) {
      const min: number = quantifier.min;
      const max: number = quantifier.max;
      const repeated: Repeats = atom;
      // Repeating something that itself repeats without bound, or repeating
      // without bound something of variable length: exponential backtracking.
      if (max > 1 && repeated.unbounded) return 'nested-quantifier';
      if (max === Infinity && repeated.variable) return 'nested-quantifier';
      // Alternatives repeated even a bounded number of times: `(a|aa){1,500}`
      // tries every way of splitting the input between them.
      if (max > 1 && repeated.alternation) return 'nested-quantifier';
      const weight: number = repeated.weight * (max === Infinity ? 1 : Math.max(max, 1));
      if (weight > MAX_REPEAT) return 'large-repeat';
      atom = {
        ...repeated,
        unbounded: repeated.unbounded || max === Infinity,
        variable: repeated.variable || min !== max,
        nullable: repeated.nullable || min === 0,
        weight,
      };
      i += quantifier.length - 1;
      if (source[i + 1] === '?') i += 1; // lazy
      settle();
      continue;
    }
    settle();

    if (ch === '\\') {
      const escape = source.slice(i, i + 2);
      if (BACK_REFERENCE.test(source.slice(i))) {
        atom = { ...ATOM(ALL), variable: true };
        if (source[i + 1] === 'k') i = source.indexOf('>', i);
        else while (/\d/.test(source[i + 2] ?? '')) i += 1;
      } else if (ZERO_WIDTH_ESCAPE.test(escape)) {
        atom = { ...ATOM(0n), nullable: true, zeroWidth: true };
      } else {
        // `\u{…}`, `\p{…}`, `\x41`, `A`, `\cX`: read the whole escape.
        let end = i + 2;
        if (/[uxpPc]/.test(source[i + 1] ?? '')) {
          const rest = source.slice(i);
          const whole = /^\\(?:u\{[^}]*\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|[pP]\{[^}]*\}|c[A-Za-z])/.exec(rest);
          if (whole) end = i + whole[0].length;
        }
        atom = ATOM(charsOf(source.slice(i, end)));
        i = end - 1;
      }
    } else if (ch === '[') {
      const start = i;
      i += 1;
      if (source[i] === '^') i += 1;
      if (source[i] === ']') i += 1;
      while (i < source.length && source[i] !== ']') i += source[i] === '\\' ? 2 : 1;
      atom = ATOM(charsOf(source.slice(start, i + 1)));
    } else if (ch === '(') {
      let lookaround = false;
      if (source[i + 1] === '?') {
        // (?:  (?=  (?!  (?<=  (?<!  (?<name>
        const named = source[i + 2] === '<' && source[i + 3] !== '=' && source[i + 3] !== '!';
        lookaround = !named && source[i + 2] !== ':';
        i = named ? source.indexOf('>', i) : i + (source[i + 2] === '<' ? 3 : 2);
      }
      frames.push(frame(lookaround));
    } else if (ch === ')') {
      if (frames.length > 1) {
        const closed = frames.pop() as Frame;
        atom = closed.lookaround
          ? { ...ATOM(0n), nullable: true, zeroWidth: true, weight: closed.seen.weight }
          : { ...closed.seen, nullable: closed.anyNullable || closed.branchNullable, zeroWidth: false };
      } else {
        atom = ATOM(ALL);
      }
    } else if (ch === '|') {
      const f = top();
      f.anyNullable ||= f.branchNullable;
      f.branchNullable = true;
      f.pending = [];
      f.seen = { ...f.seen, variable: true, alternation: true };
    } else if (ch !== '^' && ch !== '$') {
      atom = ATOM(charsOf(ch === '.' ? '.' : ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    }
  }
  settle();
  return problem;
}

const compiled = new Map<string, RegExp | null>();
const CACHE_LIMIT = 500;

/**
 * Flags a schema pattern may carry: `i`, `m`, `s` and `u`, each once. `g`
 * and `y` would make a test depend on the one before it.
 */
export const isPatternFlags = (flags: string): boolean => /^(?!.*(.).*\1)[imsu]*$/.test(flags);

/**
 * `source` compiled once with `flags`, or `null` when it is invalid, could
 * backtrack exponentially, or has flags other than {@link isPatternFlags}'.
 */
export function compilePattern(source: string, flags = ''): RegExp | null {
  const key = `${flags}/${source}`;
  const cached = compiled.get(key);
  if (cached !== undefined) return cached;
  const regex = patternProblem(source) === null && isPatternFlags(flags) ? new RegExp(source, flags) : null;
  if (compiled.size >= CACHE_LIMIT) compiled.clear();
  compiled.set(key, regex);
  return regex;
}

/** A regular-expression engine that runs in linear time, such as re2-wasm. */
export type PatternEngine = (source: string, flags: string) => { test(value: string): boolean };

/**
 * The installed engine, shared by every entry of this package in the process
 * (the main entry, `/server` and `/server/validate` are bundled apart), with
 * the patterns it compiled.
 */
const engine = shared('patternEngine', () => ({
  run: null as PatternEngine | null,
  compiled: new Map<string, { test(value: string): boolean } | null>(),
}));

/**
 * Run schema patterns on `next`, a linear-time engine, instead of the
 * built-in `RegExp`; `null` goes back to it. For a server checking
 * submissions against patterns other people wrote:
 *
 * ```ts
 * import { RE2 } from 're2-wasm';
 * setPatternEngine((source, flags) => new RE2(source, `${flags}u`));
 * ```
 *
 * Which patterns are used does not change: a pattern {@link patternProblem}
 * refuses checks nothing here either, so a server agrees with the browser.
 * A pattern the engine cannot compile (re2 has no lookarounds or
 * back-references) runs on `RegExp`, as before.
 */
export function setPatternEngine(next: PatternEngine | null): void {
  engine.run = next;
  engine.compiled.clear();
}

/**
 * Whether `value` matches the schema pattern `source`: `undefined` when the
 * pattern is not used (see {@link compilePattern}), `false` for input longer
 * than {@link MAX_PATTERN_INPUT}.
 */
export function testPattern(source: string, value: string, flags?: string): boolean | undefined {
  const regex = compilePattern(source, flags);
  if (!regex) return undefined;
  if (value.length > MAX_PATTERN_INPUT) return false;
  return (engine.run ? linear(source, flags ?? '') : null)?.test(value) ?? regex.test(value);
}

/** `source` compiled by the installed engine, or `null` where it cannot be. */
function linear(source: string, flags: string) {
  const key = `${flags}/${source}`;
  if (!engine.compiled.has(key)) {
    let compiledByEngine: { test(value: string): boolean } | null = null;
    try {
      compiledByEngine = engine.run!(source, flags);
    } catch {
      // Not in the engine's dialect: RegExp, behind the guard, runs it.
    }
    if (engine.compiled.size >= CACHE_LIMIT) engine.compiled.clear();
    engine.compiled.set(key, compiledByEngine);
  }
  return engine.compiled.get(key) ?? null;
}

/** What to tell an author about a pattern that is not used. */
export function describePatternProblem(problem: PatternProblem): string {
  switch (problem) {
    case 'invalid':
      return 'This is not a valid regular expression.';
    case 'too-long':
      return `Patterns are limited to ${MAX_SOURCE} characters.`;
    case 'nested-quantifier':
      return 'A repeated group holding a repeat or alternatives, like (a+)+ or (a|ab){1,9}, can take exponential time on some inputs. A character class, like [ab], often says the same safely.';
    case 'overlapping-repeats':
      return 'Two repeats next to each other that can match the same characters, like \\d*\\d* or \\w+\\s*\\w*, can take a very long time on some inputs. Join them, or put a required character between them.';
    case 'large-repeat':
      return `This pattern allows more than ${MAX_REPEAT} repetitions.`;
  }
}
