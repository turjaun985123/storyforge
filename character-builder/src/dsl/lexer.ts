// UNVERIFIED — CI pending
// storyforge / character-builder — DSL lexer (SPEC-DSL.md, Batch 10).
//
// The first stage of the .story compiler: raw script text in, tokenised
// lines out. The parser consumes these lines and the compiler turns the
// resulting AST into a StorySpec; this file knows nothing about
// statements, verbs or stories — only characters.
//
// Lexical law (SPEC-DSL.md, "Grammar"):
//
//   - Line-based: one statement per line. `#` starts a comment that
//     runs to the end of the line. Blank lines and comment-only lines
//     produce NO output line, but line numbers always refer to the
//     original script, comments and blanks included.
//   - Indentation is insignificant. Tokens are separated by whitespace,
//     except the colon, which is always its own token even when glued
//     to a neighbour: `at 0: kid ...` and `at 0 : kid ...` lex the same.
//   - A WORD is [A-Za-z0-9_-]+ not starting with a digit. Keywords
//     (story, scene, at, pose, move, to, over, cycles, walk, face,
//     scale, place, facing, smooth, left, right, duration), member
//     names (adult), pose ids (wave-right) and scene ids
//     (first-meeting) are ALL words at this level — hyphens live inside
//     words, never between tokens. The parser matches words by text.
//   - A NUMBER is an optional `-`, digits, and an optional single `.`
//     plus digits: `6`, `1.5`, `0.5`, `-20`. The leading-dot form `.5`
//     is also accepted. A valid number token carries its parsed value.
//   - A STRING (Batch 13, SPEC-DIALOGUE) is a double-quoted literal on
//     ONE line: `say "hello" for 2`. Only two escapes exist — `\"` and
//     `\\`; any other backslash sequence is an error. A valid string
//     token carries its DECODED text in `stringValue` (escapes
//     resolved) alongside the raw source in `text`. `#` inside a
//     string is an ordinary character, never a comment. A string that
//     reaches end-of-line unclosed is an `invalid` token plus an
//     "unterminated string" diagnostic.
//   - A COLOR (Batch 15, SPEC-PROPS) is `#` followed by EXACTLY six
//     hex digits, `#RRGGBB`, used by the scene-block lines (`sky`,
//     `groundcolor`, `sun`). COLOUR-LEXING DECISION: `#` is ALSO the
//     comment character, so the rule is purely lexical and strict —
//     a `#` starts a COLOR token only when the next six characters
//     are all hex digits AND the character after them (if any) is
//     not a word character (letter, digit, `_`, `-`): the colour
//     ends at whitespace, a colon, or end-of-line. In EVERY other
//     case `#` starts a comment, exactly as before (so `#FFF`,
//     `#GGGGGG`, `#deadbeef` (eight hex digits) and ordinary prose
//     comments all stay comments). A valid color token's `text` is
//     the raw source, case preserved (`#FFD93D`). Caveat, pinned:
//     a comment whose first word is exactly six hex digits (e.g.
//     `# facade`) is lexed as a colour token, not a comment — no
//     such comment exists in the corpus, and scene colours are the
//     only place the token is grammatical, so everywhere else the
//     parser diagnoses it like any other unexpected token.
//   - Anything else — a stray `@`, `=`, a malformed number
//     like `1.2.3` or `12abc` — becomes an `invalid` token AND an error
//     diagnostic, and scanning continues with the rest of the line, so
//     one bad character never hides the rest of the script.
//
// Never throws: tokenize() accepts any string (including the empty
// string) and always returns. Problems are data — diagnostics plus
// invalid tokens — so the compiler can collect ALL the errors in a
// script instead of failing on the first one (SPEC-DSL.md, "Rules").

/** The kind of a lexed token. Keywords are words; see the header. */
export type LexTokenKind = 'word' | 'number' | 'colon' | 'string' | 'color' | 'invalid';

/** One token: its exact source text and where it came from. */
export interface LexToken {
  kind: LexTokenKind;
  /** The exact source characters of the token, unmodified. */
  text: string;
  /** 1-based line number in the original script. */
  line: number;
  /** 1-based column of the token's first character within its line. */
  column: number;
  /**
   * The parsed numeric value. Present ONLY when kind is 'number';
   * malformed numbers are 'invalid' tokens and carry no value.
   */
  value?: number;
  /**
   * The decoded string text (escapes `\"` and `\\` resolved). Present
   * ONLY when kind is 'string'; unterminated or bad-escape strings are
   * 'invalid' tokens and carry no stringValue.
   */
  stringValue?: string;
}

/** One source line that contained at least one token. */
export interface LexedLine {
  /** 1-based line number in the original script. */
  line: number;
  /** The original line text, comment included, terminator removed. */
  source: string;
  /** The line's tokens, in source order. Never empty. */
  tokens: LexToken[];
}

/**
 * A lexical problem, reported as data. The lexer only ever produces
 * severity 'error': a script with any diagnostic must not compile.
 * (The parser/compiler report their own diagnostics in the same shape.)
 */
export interface LexDiagnostic {
  severity: 'error';
  message: string;
  /** 1-based line number in the original script. */
  line: number;
  /** 1-based column within the line. */
  column: number;
}

/** The result of tokenizing a whole script. */
export interface LexResult {
  /** Lines with at least one token, in source order. */
  lines: LexedLine[];
  /** Every lexical problem found, in source order. */
  diagnostics: LexDiagnostic[];
}

/**
 * The DSL's keywords, for reference. The lexer does NOT distinguish
 * them — they lex as ordinary words and the parser matches by text —
 * but the list is pinned here, next to the grammar it comes from.
 */
export const DSL_KEYWORDS: readonly string[] = [
  'story',
  'duration',
  'scene',
  'new',
  'ground',
  'sky',
  'groundcolor',
  'horizon',
  'sun',
  'prop',
  'cast',
  'as',
  'front',
  'camera',
  'zoom',
  'cut',
  'at',
  'pose',
  'move',
  'to',
  'over',
  'cycles',
  'walk',
  'face',
  'scale',
  'place',
  'facing',
  'smooth',
  'left',
  'right',
  'hold',
  'in',
  'say',
  'for',
  'jump',
  'height',
];

function isDigit(ch: string): boolean {
  return ch >= '0' && ch <= '9';
}

function isHexDigit(ch: string): boolean {
  return isDigit(ch) || (ch >= 'a' && ch <= 'f') || (ch >= 'A' && ch <= 'F');
}

/**
 * True when a COLOR token (`#RRGGBB`, Batch 15) starts at index `i`
 * of `source` (source[i] must be '#'): exactly six hex digits follow,
 * and the character after them — if any — is not a word character,
 * so the colour is a whole token, never the head of a longer word.
 * Every other `#` is a comment (see the header's colour-lexing
 * decision).
 */
function isColorStart(source: string, i: number): boolean {
  for (let k = 1; k <= 6; k++) {
    if (!isHexDigit(source[i + k] ?? '')) return false;
  }
  const after = source[i + 7];
  return after === undefined || !isWordChar(after);
}

function isWordStart(ch: string): boolean {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
}

/** Characters that may continue a word (the first char is isWordStart). */
function isWordChar(ch: string): boolean {
  return isWordStart(ch) || isDigit(ch) || ch === '-';
}

/**
 * Tokenize a whole .story script.
 *
 * Splits on any line terminator (\n, \r\n, \r), lexes each line, and
 * returns the token-bearing lines plus every diagnostic. Never throws.
 */
export function tokenize(script: string): LexResult {
  const lines: LexedLine[] = [];
  const diagnostics: LexDiagnostic[] = [];
  const rawLines = script.split(/\r\n|\r|\n/);
  for (let i = 0; i < rawLines.length; i++) {
    const lineNo = i + 1;
    const source = rawLines[i];
    const tokens = lexLine(source, lineNo, diagnostics);
    if (tokens.length > 0) {
      lines.push({ line: lineNo, source, tokens });
    }
  }
  return { lines, diagnostics };
}

/** Lex one line, appending any diagnostics found. Returns its tokens. */
function lexLine(
  source: string,
  lineNo: number,
  diagnostics: LexDiagnostic[],
): LexToken[] {
  const tokens: LexToken[] = [];
  let i = 0;
  while (i < source.length) {
    const ch = source[i];

    if (ch === ' ' || ch === '\t') {
      i++;
      continue;
    }

    const column = i + 1;

    // '#' is a comment — UNLESS it starts a #RRGGBB colour token
    // (Batch 15; see isColorStart and the header decision). A colour
    // runs exactly 7 characters; a comment runs to end-of-line.
    if (ch === '#') {
      if (isColorStart(source, i)) {
        tokens.push({
          kind: 'color',
          text: source.slice(i, i + 7),
          line: lineNo,
          column,
        });
        i += 7;
        continue;
      }
      break;
    }

    if (ch === ':') {
      tokens.push({ kind: 'colon', text: ':', line: lineNo, column });
      i++;
      continue;
    }

    if (ch === '"') {
      i = lexString(source, i, lineNo, tokens, diagnostics);
      continue;
    }

    if (
      isDigit(ch) ||
      (ch === '-' && isDigit(source[i + 1] ?? '')) ||
      (ch === '.' && isDigit(source[i + 1] ?? ''))
    ) {
      i = lexNumber(source, i, lineNo, tokens, diagnostics);
      continue;
    }

    if (isWordStart(ch)) {
      let j = i + 1;
      while (j < source.length && isWordChar(source[j])) {
        j++;
      }
      tokens.push({
        kind: 'word',
        text: source.slice(i, j),
        line: lineNo,
        column,
      });
      i = j;
      continue;
    }

    // Anything else is a lexical error: one invalid token for the
    // character, a diagnostic, and scanning continues after it.
    tokens.push({ kind: 'invalid', text: ch, line: lineNo, column });
    diagnostics.push({
      severity: 'error',
      message: `unexpected character '${ch}'`,
      line: lineNo,
      column,
    });
    i++;
  }
  return tokens;
}

/**
 * Lex a number starting at `start` (a digit, a `-` before a digit, or
 * a `.` before a digit). Pushes exactly one token — 'number' with its
 * parsed value, or 'invalid' plus a diagnostic when the digits are
 * glued to more number/word characters (`1.2.3`, `12abc`, `1e3` are
 * each ONE malformed token, never a number plus trailing junk).
 * Returns the index just past the token.
 */
function lexNumber(
  source: string,
  start: number,
  lineNo: number,
  tokens: LexToken[],
  diagnostics: LexDiagnostic[],
): number {
  const column = start + 1;
  let j = start;
  if (source[j] === '-') {
    j++;
  }
  while (j < source.length && isDigit(source[j])) {
    j++;
  }
  if (source[j] === '.') {
    j++;
    while (j < source.length && isDigit(source[j])) {
      j++;
    }
  }

  if (j < source.length && (isWordChar(source[j]) || source[j] === '.')) {
    let k = j;
    while (k < source.length && (isWordChar(source[k]) || source[k] === '.')) {
      k++;
    }
    const text = source.slice(start, k);
    tokens.push({ kind: 'invalid', text, line: lineNo, column });
    diagnostics.push({
      severity: 'error',
      message: `malformed number '${text}'`,
      line: lineNo,
      column,
    });
    return k;
  }

  const text = source.slice(start, j);
  tokens.push({
    kind: 'number',
    text,
    line: lineNo,
    column,
    value: Number(text),
  });
  return j;
}

/**
 * Lex a string starting at the opening `"` at `start` (Batch 13,
 * SPEC-DIALOGUE). Pushes exactly one token and returns the index just
 * past it:
 *
 * - well-formed: a 'string' token whose `text` is the raw source
 *   (quotes and escapes included) and whose `stringValue` is the
 *   decoded text. Only `\"` and `\\` escapes exist.
 * - unterminated (end of line before the closing quote, a trailing
 *   backslash included): an 'invalid' token spanning the rest of the
 *   line plus an "unterminated string" diagnostic.
 * - bad escape (a backslash before anything but `"` or `\`): an
 *   'invalid' token spanning the whole literal plus a diagnostic;
 *   scanning still runs to the closing quote so the literal stays
 *   ONE token and the rest of the line lexes normally.
 *
 * `#` inside the literal is an ordinary character — the comment rule
 * never fires mid-string.
 */
function lexString(
  source: string,
  start: number,
  lineNo: number,
  tokens: LexToken[],
  diagnostics: LexDiagnostic[],
): number {
  const column = start + 1;
  let decoded = '';
  let badEscape: string | null = null;
  let j = start + 1;
  while (j < source.length) {
    const ch = source[j];
    if (ch === '"') {
      const text = source.slice(start, j + 1);
      if (badEscape !== null) {
        tokens.push({ kind: 'invalid', text, line: lineNo, column });
        diagnostics.push({
          severity: 'error',
          message:
            `invalid escape '\\${badEscape}' in string ` +
            `(only \\" and \\\\ are allowed)`,
          line: lineNo,
          column,
        });
      } else {
        tokens.push({
          kind: 'string',
          text,
          line: lineNo,
          column,
          stringValue: decoded,
        });
      }
      return j + 1;
    }
    if (ch === '\\') {
      const next = source[j + 1];
      if (next === '"' || next === '\\') {
        decoded += next;
        j += 2;
        continue;
      }
      if (next === undefined) {
        break; // trailing backslash: the string is unterminated
      }
      if (badEscape === null) badEscape = next;
      decoded += next;
      j += 2;
      continue;
    }
    decoded += ch;
    j++;
  }
  const text = source.slice(start);
  tokens.push({ kind: 'invalid', text, line: lineNo, column });
  diagnostics.push({
    severity: 'error',
    message: `unterminated string (missing closing '"')`,
    line: lineNo,
    column,
  });
  return source.length;
}
