import { isChordLine, isSectionHeaderLine } from './chords';

export function isValidHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function slugToTitle(slug: string): string {
  return slug
    .replace(/\.html?$/i, '')
    .replace(/[-_]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Extracts song title and artist from reference URLs (e.g. cifraclub.com.br/ministerio-morada/emaus/)
 */
export function extractMetadataFromReferenceUrl(url: string): {
  title?: string;
  artist?: string;
} {
  if (!isValidHttpUrl(url)) return {};
  try {
    const parsed = new URL(url.trim());
    const segments = parsed.pathname
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);

    if (segments.length >= 2) {
      const artistSlug = segments[segments.length - 2];
      const songSlug = segments[segments.length - 1];
      return {
        artist: slugToTitle(artistSlug),
        title: slugToTitle(songSlug),
      };
    }

    if (segments.length === 1) {
      return {
        title: slugToTitle(segments[0]),
      };
    }
  } catch {
    // Ignore parse error
  }
  return {};
}

export function buildCifraClubSearchUrl(title: string, artist?: string): string {
  const q = [title, artist].filter(Boolean).join(' ').trim();
  return `https://www.cifraclub.com.br/?q=${encodeURIComponent(q)}`;
}

/**
 * Determines whether a chord sheet appears to contain only chord progressions
 * and section headers without full lyrics yet.
 */
export function hasOnlyChordProgressions(content: string): boolean {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return false;

  let lyricLineCount = 0;
  let chordLineCount = 0;

  for (const line of lines) {
    if (isSectionHeaderLine(line)) continue;
    if (isChordLine(line)) {
      chordLineCount++;
      continue;
    }
    if (/^Tom\s*:/i.test(line)) continue;
    lyricLineCount++;
  }

  return chordLineCount > 0 && lyricLineCount === 0;
}
