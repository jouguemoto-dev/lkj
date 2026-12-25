import React, { useMemo } from 'react';
import { parseChordSheetLine } from '../utils/chords';

interface ChordSheetRendererProps {
  content: string;
  fontSize?: number;
  className?: string;
}

export const ChordSheetRenderer: React.FC<ChordSheetRendererProps> = ({
  content,
  fontSize = 16,
  className = '',
}) => {
  const parsedLines = useMemo(() => {
    const lines = content.split(/\r?\n/);
    return lines.map((line) => parseChordSheetLine(line));
  }, [content]);

  return (
    <div
      className={`font-mono overflow-x-auto select-text ${className}`}
      style={{ fontSize: `${fontSize}px`, lineHeight: 1.35 }}
    >
      <div className="min-w-max pb-4">
        {parsedLines.map((parsed, idx) => {
          if (parsed.kind === 'empty') {
            return (
              <div key={idx} className="h-[0.55em] sm:h-[0.75em]" aria-hidden="true">
                {' '}
              </div>
            );
          }

          if (parsed.kind === 'section') {
            return (
              <div
                key={idx}
                className="whitespace-pre text-zinc-500 dark:text-zinc-400 font-semibold tracking-wide mt-2 sm:mt-3 first:mt-0 mb-0.5"
              >
                {parsed.segments[0]?.text}
              </div>
            );
          }

          if (parsed.kind === 'chord') {
            return (
              <div
                key={idx}
                className="whitespace-pre font-semibold leading-[1.2] sm:leading-[1.35]"
              >
                {parsed.segments.map((seg, sIdx) => {
                  if (seg.type === 'chord') {
                    return (
                      <span key={sIdx} className="text-amber-600 dark:text-amber-400">
                        {seg.text}
                      </span>
                    );
                  }
                  if (seg.type === 'section') {
                    return (
                      <span key={sIdx} className="text-zinc-500 dark:text-zinc-400">
                        {seg.text}
                      </span>
                    );
                  }
                  return (
                    <span key={sIdx} className="text-zinc-400 dark:text-zinc-500">
                      {seg.text}
                    </span>
                  );
                })}
              </div>
            );
          }

          return (
            <div
              key={idx}
              className="whitespace-pre text-zinc-900 dark:text-zinc-100 leading-[1.3] sm:leading-[1.45]"
            >
              {parsed.segments[0]?.text}
            </div>
          );
        })}
      </div>
    </div>
  );
};
