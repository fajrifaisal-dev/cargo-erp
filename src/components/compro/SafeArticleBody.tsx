import React from 'react';

/* Renderer aman anti-XSS untuk konten artikel blog (tanpa dangerouslySetInnerHTML): mendukung H2 (##), H3 (###), daftar poin (- ), kutipan (> ), dan teks tebal (**...**). */
function renderInlineBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function SafeArticleBody({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let listBuffer: string[] = [];

  const flushList = (keyPrefix: string) => {
    if (listBuffer.length === 0) return;
    blocks.push(
      <ul
        key={`ul-${keyPrefix}`}
        className="list-disc pl-6 space-y-1.5 text-slate-700 leading-relaxed my-4"
      >
        {listBuffer.map((item, idx) => (
          <li key={idx}>{renderInlineBold(item)}</li>
        ))}
      </ul>
    );
    listBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(String(idx));
      return;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      listBuffer.push(line.slice(2).trim());
      return;
    }

    flushList(String(idx));

    if (line.startsWith('### ')) {
      blocks.push(
        <h3
          key={`h3-${idx}`}
          className="text-lg font-extrabold text-slate-900 mt-6 mb-2"
        >
          {line.slice(4).trim()}
        </h3>
      );
      return;
    }

    if (line.startsWith('## ')) {
      blocks.push(
        <h2
          key={`h2-${idx}`}
          className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-8 mb-3"
        >
          {line.slice(3).trim()}
        </h2>
      );
      return;
    }

    if (line.startsWith('> ')) {
      blocks.push(
        <blockquote
          key={`bq-${idx}`}
          className="my-5 pl-4 py-2 border-l-4 border-[#DC2626] bg-red-50/50 text-slate-800 italic rounded-r-xl"
        >
          {renderInlineBold(line.slice(2).trim())}
        </blockquote>
      );
      return;
    }

    blocks.push(
      <p key={`p-${idx}`} className="text-slate-700 leading-relaxed my-3.5">
        {renderInlineBold(line)}
      </p>
    );
  });

  flushList('end');

  return <div className="text-base">{blocks}</div>;
}
