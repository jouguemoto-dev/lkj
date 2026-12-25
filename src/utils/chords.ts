const NOTE_TO_SEMITONE: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const SHARP_SCALE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_SCALE = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const NATURAL_MAJOR_SCALE = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const NATURAL_MINOR_SCALE = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

const CANONICAL_MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const CANONICAL_MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];

const FLAT_KEYS = new Set([
  'F',
  'Bb',
  'Eb',
  'Ab',
  'Db',
  'Gb',
  'Cb',
  'Dm',
  'Gm',
  'Cm',
  'Fm',
  'Bbm',
  'Ebm',
  'Abm',
]);

export const ALL_KEYS: string[] = [
  'C',
  'C#',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
  'Am',
  'A#m',
  'Bbm',
  'Bm',
  'Cm',
  'C#m',
  'Dm',
  'D#m',
  'Ebm',
  'Em',
  'Fm',
  'F#m',
  'Gm',
  'G#m',
];

/**
 * Matches a valid musical chord token (without outer wrapping parens).
 * Supports:
 * - Root [A-G][#b]?
 * - Qualities: m, min, maj, dim, aug, sus2, sus4, sus, add, M, °, º, ø, +, -
 * - Extensions: 2, 4, 5, 6, 7, 9, 11, 13, 7M, 7+, maj7, b5, #5, b9, #9, #11, b13
 * - Parenthesized alterations/extensions: Bm7(11), E7(9), Am7(b5), G7(#9/b13)
 * - Slash bass: D/F#, F#11/A#, G#m/D#
 */
const SINGLE_CHORD_CORE_REGEX =
  /^([A-G](?:#|b)?)(?:(?:maj|min|dim|aug|sus|add|m|M|°|º|ø|\+|-|[0-9]+|b(?=[0-9])|#(?=[0-9])|\/(?![A-G]))*(?:\([#b0-9Mmajdimaugsusaddø°º+\/\-,\s]+\))?)*(?:\/([A-G](?:#|b)?))?$/;

const REPEAT_OR_BAR_REGEX =
  /^(?:\|+|\/+|\\+|-+|–+|•+|\.+|\(?[xX×]?\d+[xX×]?\)?|\(?\d+[xX×]\)?|bis|BIS|x\d+|\(\d+x\))$/;

const SECTION_LINE_REGEX = /^\[[^\]]+\]$/;
const SECTION_PREFIX_REGEX = /^(\[[^\]]+\])(\s+.*)$/;
const TEXT_SECTION_HEADER_REGEX =
  /^(?:intro(?:dução)?|verso(?:\s*\d+)?|estrofe(?:\s*\d+)?|pré-refrão|pre-refrao|refrão|refrao|coro|ponte|bridge|solo|final|outro|interlúdio|interludio|instrumental|coda|parte\s*\d+)\s*:?$/i;

function mod12(n: number): number {
  return ((n % 12) + 12) % 12;
}

export function normalizeKey(rawKey: string): string {
  const cleaned = rawKey.trim().replace(/♭/g, 'b').replace(/♯/g, '#');
  const match = cleaned.match(/^([A-Ga-g])([#b]?)(m?)$/);
  if (!match) return 'C';
  const root = match[1].toUpperCase() + match[2];
  const minor = match[3] === 'm' ? 'm' : '';
  return `${root}${minor}`;
}

export function parseKeyParts(key: string): { semitone: number; isMinor: boolean } | null {
  const norm = normalizeKey(key);
  const isMinor = norm.endsWith('m');
  const root = isMinor ? norm.slice(0, -1) : norm;
  const semitone = NOTE_TO_SEMITONE[root];
  if (semitone === undefined) return null;
  return { semitone, isMinor };
}

export function transposeKeyName(originalKey: string, semitones: number): string {
  if (semitones === 0) return normalizeKey(originalKey);
  const parsed = parseKeyParts(originalKey);
  if (!parsed) return originalKey;
  const nextSemi = mod12(parsed.semitone + semitones);
  return parsed.isMinor ? CANONICAL_MINOR_KEYS[nextSemi] : CANONICAL_MAJOR_KEYS[nextSemi];
}

function getScaleForTargetKey(targetKey?: string): string[] {
  if (!targetKey) return SHARP_SCALE;
  const norm = normalizeKey(targetKey);
  if (norm === 'C') return NATURAL_MAJOR_SCALE;
  if (norm === 'Am') return NATURAL_MINOR_SCALE;
  if (FLAT_KEYS.has(norm)) return FLAT_SCALE;
  return SHARP_SCALE;
}

export function transposeNote(note: string, semitones: number, targetKey?: string): string {
  const semitone = NOTE_TO_SEMITONE[note];
  if (semitone === undefined) return note;
  const nextSemi = mod12(semitone + semitones);
  const scale = getScaleForTargetKey(targetKey);
  return scale[nextSemi];
}

interface UnwrappedToken {
  prefix: string;
  core: string;
  suffix: string;
}

function unwrapOuterParens(token: string): UnwrappedToken {
  let prefix = '';
  let suffix = '';
  let core = token;

  // Unwrap matching outer parentheses like (C#m7) or ((Bm7))
  while (core.startsWith('(') && core.endsWith(')')) {
    // Check if the opening '(' at index 0 closes at index core.length - 1
    let depth = 0;
    let closesAtEnd = true;
    for (let i = 0; i < core.length; i++) {
      if (core[i] === '(') depth++;
      else if (core[i] === ')') depth--;
      if (depth === 0 && i < core.length - 1) {
        closesAtEnd = false;
        break;
      }
    }
    if (closesAtEnd && depth === 0) {
      prefix += '(';
      suffix = ')' + suffix;
      core = core.slice(1, -1);
    } else {
      break;
    }
  }

  // Handle unbalanced leading '(' from multi-chord parenthesized groups like "(G/B"
  while (core.startsWith('(')) {
    const openCount = (core.match(/\(/g) || []).length;
    const closeCount = (core.match(/\)/g) || []).length;
    if (openCount > closeCount) {
      prefix += '(';
      core = core.slice(1);
    } else {
      break;
    }
  }

  // Handle unbalanced trailing ')' or punctuation like "C#m7)" or "D,"
  while (core.endsWith(')') || core.endsWith(',') || core.endsWith(';')) {
    if (core.endsWith(',') || core.endsWith(';')) {
      suffix = core[core.length - 1] + suffix;
      core = core.slice(0, -1);
      continue;
    }
    const openCount = (core.match(/\(/g) || []).length;
    const closeCount = (core.match(/\)/g) || []).length;
    if (closeCount > openCount) {
      suffix = ')' + suffix;
      core = core.slice(0, -1);
    } else {
      break;
    }
  }

  return { prefix, core, suffix };
}

export function isValidChordToken(token: string): boolean {
  const trimmed = token.trim();
  if (!trimmed) return false;
  const { core } = unwrapOuterParens(trimmed);
  if (!core) return false;

  // Guard against normal words that happen to start with A-G (e.g. "Amém", "Eu", "Deus", "Em" handled by line classifier)
  const match = core.match(SINGLE_CHORD_CORE_REGEX);
  if (!match) return false;

  // Verify the entire matched string equals core and check for invalid alphabetic suffixes
  const root = match[1];
  const bass = match[2];
  const restStart = root.length;
  const restEnd = bass ? core.length - (bass.length + 1) : core.length;
  const middle = core.slice(restStart, restEnd);

  // Middle must only contain valid chord suffix tokens (no arbitrary English/Portuguese letters)
  if (middle.length > 0) {
    const stripped = middle
      .replace(/maj|min|dim|aug|sus|add/g, '')
      .replace(/[mM°ºø+\-0-9b#()/,\s]/g, '');
    if (stripped.length > 0) return false;
  }

  return true;
}

export function transposeChordToken(
  token: string,
  semitones: number,
  targetKey?: string
): string {
  if (semitones === 0) return token;
  const { prefix, core, suffix } = unwrapOuterParens(token);
  if (!isValidChordToken(core)) return token;

  const match = core.match(SINGLE_CHORD_CORE_REGEX);
  if (!match) return token;

  const root = match[1];
  const bass = match[2];
  const middle = bass
    ? core.slice(root.length, core.length - (bass.length + 1))
    : core.slice(root.length);

  const newRoot = transposeNote(root, semitones, targetKey);
  const newBass = bass ? `/${transposeNote(bass, semitones, targetKey)}` : '';

  return `${prefix}${newRoot}${middle}${newBass}${suffix}`;
}

export function isSectionHeaderLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (SECTION_LINE_REGEX.test(trimmed)) return true;
  if (TEXT_SECTION_HEADER_REGEX.test(trimmed)) return true;
  return false;
}

export function isChordLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (isSectionHeaderLine(trimmed)) return false;

  // Strip optional leading section tag like "[Intro] G  D/F#  Em"
  let contentToCheck = trimmed;
  const prefixMatch = trimmed.match(SECTION_PREFIX_REGEX);
  if (prefixMatch) {
    contentToCheck = prefixMatch[2].trim();
  }

  const tokens = contentToCheck.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return false;

  let chordCount = 0;
  for (const tok of tokens) {
    if (REPEAT_OR_BAR_REGEX.test(tok)) {
      continue;
    }
    if (isValidChordToken(tok)) {
      chordCount++;
    } else {
      return false;
    }
  }

  return chordCount > 0;
}

/**
 * Transposes a single chord line while preserving column positions of chords
 * relative to the lyric line below, ensuring at least 1 space between chords.
 */
function transposeChordLinePreserveColumns(
  line: string,
  semitones: number,
  targetKey?: string
): string {
  if (semitones === 0) return line;

  // Handle optional leading [Section] prefix cleanly
  let prefixPart = '';
  let workLine = line;
  const prefixMatch = line.match(/^(\s*\[[^\]]+\]\s*)(.*)$/);
  if (prefixMatch) {
    prefixPart = prefixMatch[1];
    workLine = prefixMatch[2];
  }

  const tokenRegex = /\S+/g;
  let match: RegExpExecArray | null;
  let result = '';
  let cursor = 0;
  let isFirstToken = true;

  while ((match = tokenRegex.exec(workLine)) !== null) {
    const rawToken = match[0];
    const origStart = match.index;

    const transposed = isValidChordToken(rawToken)
      ? transposeChordToken(rawToken, semitones, targetKey)
      : rawToken;

    let targetStart: number;
    if (isFirstToken) {
      targetStart = origStart;
      isFirstToken = false;
    } else {
      // Preserve column alignment while guaranteeing at least 1 space separation
      targetStart = Math.max(origStart, cursor + 1);
    }

    const spacesNeeded = Math.max(0, targetStart - cursor);
    result += ' '.repeat(spacesNeeded) + transposed;
    cursor = targetStart + transposed.length;
  }

  return prefixPart + result;
}

export function transposeChordSheet(
  content: string,
  semitones: number,
  originalKey?: string
): string {
  if (!content || semitones === 0) return content;

  const detectedOriginal = originalKey || detectOriginalKey(content) || 'C';
  const targetKey = transposeKeyName(detectedOriginal, semitones);

  const lines = content.split(/\r?\n/);
  const transposedLines = lines.map((line) => {
    // Check explicit "Tom: X" line if still inside text
    const tomMatch = line.match(/^(\s*Tom\s*:\s*)([A-Ga-g][#b]?m?)(.*)$/i);
    if (tomMatch) {
      const nextTom = transposeKeyName(tomMatch[2], semitones);
      return `${tomMatch[1]}${nextTom}${tomMatch[3]}`;
    }

    if (isChordLine(line)) {
      return transposeChordLinePreserveColumns(line, semitones, targetKey);
    }
    return line;
  });

  return transposedLines.join('\n');
}

export function detectOriginalKey(content: string): string | null {
  if (!content) return null;

  // 1. Check explicit "Tom: X" declaration
  const tomMatch = content.match(/^\s*Tom\s*:\s*([A-Ga-g][#b]?m?)/im);
  if (tomMatch) {
    return normalizeKey(tomMatch[1]);
  }

  // 2. Otherwise inspect first chord on the first chord line
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    if (!isChordLine(line)) continue;
    let body = line.trim();
    const prefixMatch = body.match(SECTION_PREFIX_REGEX);
    if (prefixMatch) body = prefixMatch[2].trim();

    const tokens = body.split(/\s+/);
    for (const tok of tokens) {
      if (REPEAT_OR_BAR_REGEX.test(tok)) continue;
      const { core } = unwrapOuterParens(tok);
      const m = core.match(SINGLE_CHORD_CORE_REGEX);
      if (m) {
        const root = m[1];
        const bass = m[2];
        const middle = bass
          ? core.slice(root.length, core.length - (bass.length + 1))
          : core.slice(root.length);
        // If minor chord (starts with 'm' not 'maj'), suggest minor key
        const isMinor = /^m(?!aj)/i.test(middle);
        return normalizeKey(`${root}${isMinor ? 'm' : ''}`);
      }
    }
  }

  return null;
}

export interface LineSegment {
  text: string;
  type: 'chord' | 'section' | 'text';
}

export interface ParsedLine {
  kind: 'empty' | 'section' | 'chord' | 'lyric';
  segments: LineSegment[];
}

export function parseChordSheetLine(line: string): ParsedLine {
  if (!line.trim()) {
    return { kind: 'empty', segments: [{ text: '', type: 'text' }] };
  }

  if (isSectionHeaderLine(line)) {
    return {
      kind: 'section',
      segments: [{ text: line, type: 'section' }],
    };
  }

  if (isChordLine(line)) {
    const segments: LineSegment[] = [];
    const regex = /(\[[^\]]+\]|\S+|\s+)/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      const part = match[0];
      if (/^\s+$/.test(part)) {
        segments.push({ text: part, type: 'text' });
      } else if (SECTION_LINE_REGEX.test(part)) {
        segments.push({ text: part, type: 'section' });
      } else if (isValidChordToken(part)) {
        segments.push({ text: part, type: 'chord' });
      } else {
        segments.push({ text: part, type: 'text' });
      }
    }
    return { kind: 'chord', segments };
  }

  return {
    kind: 'lyric',
    segments: [{ text: line, type: 'text' }],
  };
}

export function normalizePastedChordText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\t/g, '    ')
    .replace(/[ \t]+$/gm, '')
    .trim();
}
