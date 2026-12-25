import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { detectOriginalKey, isChordLine, normalizeKey } from './chords';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PositionedItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface VisualRow {
  y: number;
  pageIndex: number;
  items: PositionedItem[];
  text: string;
}

export interface ImportedPdfSong {
  title: string;
  artist: string;
  originalKey: string;
  content: string;
  pageCount: number;
}

export class ScannedPdfError extends Error {
  constructor() {
    super(
      'Este PDF parece conter apenas imagens escaneadas (sem texto selecionável). Use um PDF gerado por texto, como a exportação oficial do Cifra Club, ou cole a cifra manualmente.'
    );
    this.name = 'ScannedPdfError';
  }
}

const NOISE_LINE_PATTERNS: RegExp[] = [
  /^composição\s*de\s*:/i,
  /^composicao\s*de\s*:/i,
  /^afinação\s*:/i,
  /^afinacao\s*:/i,
  /^capotraste\s*na\s*/i,
  /^\[?ritmo(\s+padrão|\s+padrao)?\]?$/i,
  /^ritmo\s*:/i,
  /^batida\s*:/i,
  /^dedilhado\s*:/i,
  /^cifraclub\.com\.br/i,
  /^https?:\/\/(www\.)?cifraclub/i,
  /^página\s+\d+\s+de\s+\d+$/i,
  /^pagina\s+\d+\s+de\s+\d+$/i,
  /^\d+\s*\/\s*\d+$/,
  /^[↓↑▼▲←→\s\-–·•]+$/,
  /^tom\s*:\s*[A-Ga-g][#b]?m?$/i,
  /^acordes\s*:?$/i,
];

function isFretboardOrTabNoise(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;

  // Strum arrow lines containing mostly arrows
  const arrowCount = (trimmed.match(/[↓↑▼▲]/g) || []).length;
  if (arrowCount >= 2 && arrowCount >= trimmed.replace(/\s+/g, '').length * 0.4) {
    return true;
  }

  // Guitar chord diagram fret numbers / string rows at bottom (e.g. "1 2 3 4", "X O 2 2 1 O", "3ª", "5ª")
  if (/^(?:[XO0-9]{1,2}\s+){4,}[XO0-9]{1,2}$/i.test(trimmed)) return true;
  if (/^[EADGBE][|\-─]+$/i.test(trimmed)) return true;
  if (/^\d+ª(\s+\d+ª)*$/.test(trimmed)) return true;
  if (/^[|\-─\sXO0-9●○x]+$/.test(trimmed) && /[|─●○]/.test(trimmed) && trimmed.length < 40) {
    return true;
  }

  return false;
}

function reconstructRowText(items: PositionedItem[]): string {
  if (items.length === 0) return '';
  const sorted = [...items].sort((a, b) => a.x - b.x);

  // Estimate average monospace character width across items on all pages or this row
  const charWidths: number[] = [];
  for (const item of sorted) {
    if (item.str.trim().length > 0 && item.width > 0) {
      charWidths.push(item.width / item.str.length);
    }
  }
  const avgCharWidth =
    charWidths.length > 0
      ? charWidths.reduce((sum, w) => sum + w, 0) / charWidths.length
      : 6.2;

  const baseX = Math.min(...sorted.map((i) => i.x));
  const leftMarginOffset = baseX > 45 ? Math.max(0, Math.round((baseX - 45) / avgCharWidth)) : 0;

  let line = leftMarginOffset > 0 ? ' '.repeat(Math.min(leftMarginOffset, 12)) : '';
  let currentX = baseX;

  for (const item of sorted) {
    if (!item.str) continue;
    const gap = item.x - currentX;
    if (gap > avgCharWidth * 0.45) {
      const spaces = Math.max(1, Math.round(gap / avgCharWidth));
      line += ' '.repeat(spaces);
    }
    line += item.str;
    currentX = Math.max(currentX, item.x + item.width);
  }

  return line.replace(/\s+$/g, '');
}

function groupPageItemsIntoRows(items: PositionedItem[], pageIndex: number): VisualRow[] {
  if (items.length === 0) return [];
  // Sort top-to-bottom (descending PDF y), then left-to-right
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3.5) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: VisualRow[] = [];
  const yTolerance = 4.2;

  for (const item of sorted) {
    if (!item.str) continue;
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow.y - item.y) <= yTolerance) {
      lastRow.items.push(item);
    } else {
      rows.push({
        y: item.y,
        pageIndex,
        items: [item],
        text: '',
      });
    }
  }

  for (const row of rows) {
    row.text = reconstructRowText(row.items);
  }

  return rows;
}

function extractTitleFromFilename(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTrailingChordDiagrams(lines: string[]): string[] {
  // Cifra Club PDFs typically end with a block of chord names + diagram grids/fret numbers.
  // Detect and strip trailing chord-legend blocks cleanly while preserving actual song sections.
  let endIndex = lines.length;

  for (let i = lines.length - 1; i >= 0; i--) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      endIndex = i;
      continue;
    }

    if (isFretboardOrTabNoise(trimmed) || /^acordes\s*:?$/i.test(trimmed)) {
      endIndex = i;
      continue;
    }

    // If a trailing isolated chord-only line appears after fretboard noise was already stripped,
    // or looks like a diagram label row (e.g., "A    Bm7    D    E/G#" at the very bottom with no lyrics below)
    if (endIndex < lines.length && isChordLine(trimmed)) {
      // Check if previous non-empty line above it is a section header or lyric;
      // if it is preceded by blank lines or "Acordes", it's a footer chord label!
      const prevNonEmpty = [...lines.slice(0, i)].reverse().find((l) => l.trim().length > 0)?.trim() || '';
      if (!prevNonEmpty || /^acordes\s*:?$/i.test(prevNonEmpty) || isFretboardOrTabNoise(prevNonEmpty)) {
        endIndex = i;
        continue;
      }
    }

    break;
  }

  return lines.slice(0, endIndex);
}

export async function importPdfChordSheet(file: File): Promise<ImportedPdfSong> {
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: buffer });
  const pdf = await loadingTask.promise;

  const allRows: VisualRow[] = [];
  let totalCharacters = 0;

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const textContent = await page.getTextContent();

    const items: PositionedItem[] = [];
    for (const rawItem of textContent.items) {
      if (!('str' in rawItem)) continue;
      const str = rawItem.str;
      if (!str || !str.trim()) {
        if (str === ' ') {
          // Keep space width info if needed, skip isolated spaces
        }
        continue;
      }
      totalCharacters += str.trim().length;
      const tx = rawItem.transform;
      items.push({
        str,
        x: tx[4],
        y: tx[5],
        width: rawItem.width || str.length * 6,
        height: rawItem.height || Math.abs(tx[3]) || 10,
      });
    }

    const pageRows = groupPageItemsIntoRows(items, p);
    allRows.push(...pageRows);
  }

  if (totalCharacters < 15 || allRows.length === 0) {
    throw new ScannedPdfError();
  }

  // Extract metadata from the top rows
  let title = '';
  let artist = '';
  let detectedTom = '';

  const nonEmptyTopRows = allRows.filter((r) => r.text.trim().length > 0).slice(0, 10);

  // Look for explicit "Tom: X" anywhere in the first 12 rows
  for (const row of allRows.slice(0, 15)) {
    const tomMatch = row.text.match(/Tom\s*:\s*([A-Ga-g][#b]?m?)/i);
    if (tomMatch) {
      detectedTom = normalizeKey(tomMatch[1]);
      break;
    }
  }

  // Heuristic for Cifra Club / standard PDF headers:
  // Often row 0 is Title (largest font height) and row 1 is Artist, or "Title - Artist"
  const topCandidateRows = nonEmptyTopRows.filter((r) => {
    const t = r.text.trim();
    return (
      !NOISE_LINE_PATTERNS.some((pat) => pat.test(t)) &&
      !isFretboardOrTabNoise(t) &&
      !/^\[.+\]$/.test(t) &&
      !isChordLine(t)
    );
  });

  const rowsToSkipInBody = new Set<VisualRow>();

  if (topCandidateRows.length > 0) {
    const first = topCandidateRows[0];
    const firstText = first.text.trim();
    const firstMaxHeight = Math.max(...first.items.map((i) => i.height));

    // Check "Title - Artist" on one line
    const dashSplit = firstText.split(/\s+[-–—]\s+/);
    if (dashSplit.length === 2 && dashSplit[0].length > 1 && dashSplit[1].length > 1) {
      title = dashSplit[0].trim();
      artist = dashSplit[1].trim();
      rowsToSkipInBody.add(first);
    } else if (firstText.length <= 80) {
      title = firstText;
      rowsToSkipInBody.add(first);

      if (topCandidateRows.length > 1) {
        const second = topCandidateRows[1];
        const secondText = second.text.trim();
        const secondMaxHeight = Math.max(...second.items.map((i) => i.height));
        const isCloseInPosition =
          second.pageIndex === first.pageIndex &&
          secondText.length <= 65 &&
          secondMaxHeight <= firstMaxHeight * 1.05 &&
          !/^(\[|intro|verso|estrofe|refrão|tom)/i.test(secondText);

        if (isCloseInPosition) {
          artist = secondText;
          rowsToSkipInBody.add(second);
        }
      }
    }
  }

  if (!title) {
    title = extractTitleFromFilename(file.name) || 'Cifra Importada';
  }

  // Filter body lines and insert clean blank lines when vertical Y gap is large
  const bodyLines: string[] = [];
  let prevRow: VisualRow | null = null;

  for (const row of allRows) {
    if (rowsToSkipInBody.has(row)) continue;
    const trimmed = row.text.trim();
    if (!trimmed) continue;

    if (NOISE_LINE_PATTERNS.some((pat) => pat.test(trimmed))) continue;
    if (isFretboardOrTabNoise(trimmed)) continue;

    if (prevRow && prevRow.pageIndex === row.pageIndex) {
      const avgHeight = Math.max(
        9,
        row.items.reduce((s, it) => s + it.height, 0) / Math.max(1, row.items.length)
      );
      const yGap = prevRow.y - row.y;
      if (yGap > avgHeight * 1.85 && bodyLines[bodyLines.length - 1] !== '') {
        bodyLines.push('');
      }
    } else if (prevRow && prevRow.pageIndex !== row.pageIndex) {
      if (bodyLines[bodyLines.length - 1] !== '') {
        bodyLines.push('');
      }
    }

    bodyLines.push(row.text);
    prevRow = row;
  }

  const cleanedLines = stripTrailingChordDiagrams(bodyLines);

  // Collapse consecutive empty lines to max 1 empty line
  const normalizedLines: string[] = [];
  for (const line of cleanedLines) {
    if (line.trim() === '') {
      if (normalizedLines.length > 0 && normalizedLines[normalizedLines.length - 1] !== '') {
        normalizedLines.push('');
      }
    } else {
      normalizedLines.push(line);
    }
  }

  const content = normalizedLines.join('\n').trim();
  const originalKey = detectedTom || detectOriginalKey(content) || 'C';

  return {
    title,
    artist,
    originalKey,
    content,
    pageCount: pdf.numPages,
  };
}
