import React from 'react';

export interface TocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

function slugifyHeading(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

export function extractTocHeadings(markdown: string): TocHeading[] {
  const lines = (markdown || '').replace(/\r\n/g, '\n').split('\n');
  const headings: TocHeading[] = [];
  let inCodeBlock = false;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line.startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;
    const m2 = line.match(/^##\s+(.+)/);
    const m3 = line.match(/^###\s+(.+)/);
    if (m2) {
      const text = m2[1].trim().replace(/\*\*/g, '');
      headings.push({ id: slugifyHeading(text), text, level: 2 });
    } else if (m3) {
      const text = m3[1].trim().replace(/\*\*/g, '');
      headings.push({ id: slugifyHeading(text), text, level: 3 });
    }
  }
  return headings;
}

function renderInline(text: string): React.ReactNode[] {
  // Supports **bold**, `code`, and *italic*
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-semibold text-[#25221e]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={i}
          className="font-mono-num rounded bg-[#f9f7f6] border border-[#e4e4e4] px-1.5 py-0.5 text-[0.9em] text-[#25221e]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={i} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function isTableRow(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.includes('|') && (trimmed.startsWith('|') || trimmed.endsWith('|') || trimmed.split('|').length >= 3);
}

function isTableSeparator(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return false;
  const cleaned = trimmed.replace(/^\|/, '').replace(/\|$/, '');
  const cells = cleaned.split('|').map((c) => c.trim());
  return cells.length >= 1 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function parseAlignments(sepLine: string): Array<'left' | 'center' | 'right'> {
  return parseTableRow(sepLine).map((cell) => {
    const starts = cell.startsWith(':');
    const ends = cell.endsWith(':');
    if (starts && ends) return 'center';
    if (ends) return 'right';
    return 'left';
  });
}

export function MarkdownView({
  content,
  compact = false,
  className = '',
}: {
  content: string;
  compact?: boolean;
  className?: string;
}) {
  const lines = (content || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i++;
      continue;
    }

    // 1. Fenced code block
    if (line.startsWith('```')) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      blocks.push(
        <pre
          key={`code-${i}`}
          className={`${compact ? 'my-2.5 p-3 text-xs' : 'my-4 p-4 text-[13.5px]'} overflow-x-auto rounded-xl bg-[#25221e] text-[#fefdfc] font-mono-num leading-relaxed`}
        >
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // 2. GFM Table (header row + separator row + body rows)
    if (isTableRow(line) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableRow(line);
      const aligns = parseAlignments(lines[i + 1]);
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length) {
        const nextLine = lines[i].trim();
        if (!nextLine || !isTableRow(nextLine)) break;
        bodyRows.push(parseTableRow(nextLine));
        i++;
      }

      blocks.push(
        <div
          key={`tbl-${i}`}
          className={`${compact ? 'my-3' : 'my-5'} overflow-x-auto rounded-xl border border-[#e4e4e4] bg-white`}
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="bg-[#f9f7f6] border-b border-[#e4e4e4]">
                {headers.map((h, ci) => (
                  <th
                    key={ci}
                    style={{ textAlign: aligns[ci] || 'left' }}
                    className={`${compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-[13px]'} font-bold text-[#25221e]`}
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f0efef]">
              {bodyRows.map((row, ri) => (
                <tr key={ri} className="hover:bg-[#fefdfc] transition-colors">
                  {headers.map((_, ci) => (
                    <td
                      key={ci}
                      style={{ textAlign: aligns[ci] || 'left' }}
                      className={`${compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-[14px]'} text-[#3a3733] align-top`}
                    >
                      {renderInline(row[ci] || '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // 3. Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      blocks.push(<hr key={`hr-${i}`} className="my-5 border-0 border-t border-[#e4e4e4]" />);
      i++;
      continue;
    }

    // 4. Headings (#, ##, ###, ####)
    const h1 = line.match(/^#\s+(.+)/);
    if (h1) {
      const text = h1[1].trim();
      blocks.push(
        <h2
          key={`h1-${i}`}
          className={`${compact ? 'mt-3 mb-1.5 text-base' : 'mt-7 mb-3 text-[23px]'} font-bold text-[#25221e]`}
        >
          {renderInline(text)}
        </h2>
      );
      i++;
      continue;
    }

    const h2 = line.match(/^##\s+(.+)/);
    if (h2) {
      const text = h2[1].trim();
      blocks.push(
        <h2
          key={`h2-${i}`}
          id={slugifyHeading(text.replace(/\*\*/g, ''))}
          className={`${
            compact
              ? 'mt-3 mb-1.5 text-[15px] font-bold'
              : 'mt-8 mb-3 scroll-mt-28 text-[21px] font-semibold pb-2 border-b border-[#e4e4e4]'
          } text-[#25221e]`}
        >
          {renderInline(text)}
        </h2>
      );
      i++;
      continue;
    }

    const h3 = line.match(/^###\s+(.+)/);
    if (h3) {
      const text = h3[1].trim();
      blocks.push(
        <h3
          key={`h3-${i}`}
          id={slugifyHeading(text.replace(/\*\*/g, ''))}
          className={`${compact ? 'mt-2.5 mb-1 text-sm' : 'mt-6 mb-2 scroll-mt-28 text-[17px]'} font-semibold text-[#25221e]`}
        >
          {renderInline(text)}
        </h3>
      );
      i++;
      continue;
    }

    const h4 = line.match(/^####\s+(.+)/);
    if (h4) {
      const text = h4[1].trim();
      blocks.push(
        <h4
          key={`h4-${i}`}
          className={`${compact ? 'mt-2 mb-1 text-sm' : 'mt-5 mb-1.5 text-[15.5px]'} font-semibold text-[#25221e]`}
        >
          {renderInline(text)}
        </h4>
      );
      i++;
      continue;
    }

    // 5. Blockquote (> ...)
    if (line.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push(
        <blockquote
          key={`bq-${i}`}
          className={`${
            compact ? 'my-2.5 px-3.5 py-2 text-xs' : 'my-4 px-4 py-3 text-[15px]'
          } rounded-r-xl border-l-4 border-[#0f766e] bg-[#ebf5f0]/50 text-[#25221e] leading-relaxed`}
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi} className={qi > 0 ? 'mt-1.5' : ''}>
              {renderInline(ql)}
            </p>
          ))}
        </blockquote>
      );
      continue;
    }

    // 6. Unordered list (- / * / •)
    if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i++;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          className={`${
            compact ? 'my-2 pl-5 space-y-1 text-sm' : 'my-3 pl-5 space-y-1.5 text-[15.5px]'
          } list-disc leading-[1.7] text-[#3a3733]`}
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      continue;
    }

    // 7. Ordered list (1. 2. ...)
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i++;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className={`${
            compact ? 'my-2 pl-5 space-y-1 text-sm' : 'my-3 pl-5 space-y-1.5 text-[15.5px]'
          } list-decimal leading-[1.7] text-[#3a3733]`}
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInline(item)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // 8. Normal paragraph
    blocks.push(
      <p
        key={`p-${i}`}
        className={
          compact
            ? 'my-1.5 leading-[1.68] text-inherit'
            : 'my-3 text-[15.5px] leading-[1.75] text-[#3a3733]'
        }
      >
        {renderInline(line)}
      </p>
    );
    i++;
  }

  return <div className={`${compact ? '' : 'max-w-[72ch]'} ${className}`}>{blocks}</div>;
}
