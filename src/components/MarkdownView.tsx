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
  const lines = (markdown || '').split('\n');
  const headings: TocHeading[] = [];
  for (const line of lines) {
    const m2 = line.match(/^##\s+(.+)/);
    const m3 = line.match(/^###\s+(.+)/);
    if (m2) {
      const text = m2[1].trim();
      headings.push({ id: slugifyHeading(text), text, level: 2 });
    } else if (m3) {
      const text = m3[1].trim();
      headings.push({ id: slugifyHeading(text), text, level: 3 });
    }
  }
  return headings;
}

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-[#25221e]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          className="font-mono-num rounded bg-[#f9f7f6] border border-[#e4e4e4] px-1.5 py-0.5 text-[0.9em] text-[#25221e]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export function MarkdownView({ content }: { content: string }) {
  const lines = (content || '').split('\n');
  const blocks: React.ReactNode[] = [];
  let listBuffer: { ordered: boolean; items: string[] } | null = null;

  const flushList = (key: string) => {
    if (!listBuffer) return;
    const Tag = listBuffer.ordered ? 'ol' : 'ul';
    blocks.push(
      <Tag
        key={key}
        className={`my-3 pl-5 space-y-1.5 text-[15.5px] leading-[1.7] text-[#3a3733] ${
          listBuffer.ordered ? 'list-decimal' : 'list-disc'
        }`}
      >
        {listBuffer.items.map((item, idx) => (
          <li key={idx}>{renderInline(item)}</li>
        ))}
      </Tag>
    );
    listBuffer = null;
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(`list-${idx}`);
      return;
    }

    const h2 = line.match(/^##\s+(.+)/);
    if (h2) {
      flushList(`list-${idx}`);
      const text = h2[1].trim();
      blocks.push(
        <h2
          key={`h2-${idx}`}
          id={slugifyHeading(text)}
          className="mt-8 mb-3 scroll-mt-24 text-[21px] font-semibold text-[#25221e] pb-2 border-b border-[#e4e4e4]"
        >
          {text}
        </h2>
      );
      return;
    }

    const h3 = line.match(/^###\s+(.+)/);
    if (h3) {
      flushList(`list-${idx}`);
      const text = h3[1].trim();
      blocks.push(
        <h3
          key={`h3-${idx}`}
          id={slugifyHeading(text)}
          className="mt-6 mb-2 scroll-mt-24 text-[17px] font-semibold text-[#25221e]"
        >
          {text}
        </h3>
      );
      return;
    }

    const ul = line.match(/^[-*]\s+(.+)/);
    if (ul) {
      if (!listBuffer || listBuffer.ordered) {
        flushList(`list-${idx}`);
        listBuffer = { ordered: false, items: [] };
      }
      listBuffer.items.push(ul[1].trim());
      return;
    }

    const ol = line.match(/^\d+\.\s+(.+)/);
    if (ol) {
      if (!listBuffer || !listBuffer.ordered) {
        flushList(`list-${idx}`);
        listBuffer = { ordered: true, items: [] };
      }
      listBuffer.items.push(ol[1].trim());
      return;
    }

    flushList(`list-${idx}`);
    blocks.push(
      <p key={`p-${idx}`} className="my-3 text-[15.5px] leading-[1.75] text-[#3a3733]">
        {renderInline(line)}
      </p>
    );
  });

  flushList('list-end');
  return <div className="max-w-[72ch]">{blocks}</div>;
}
