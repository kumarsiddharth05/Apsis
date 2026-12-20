import React from 'react';
import Markdown from 'react-markdown';
import gfm from 'remark-gfm';
import math from 'remark-math';
import katex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import './answer.css';

// Some models continue the last cell after a display equation and a blank line.
function repairTables(source: string) {
  const lines = source.split('\n');
  let inTable = false;
  for (let i = 0; i < lines.length; i++) {
    const row = lines[i].trim();
    if (!row.startsWith('|')) {
      inTable = false;
      continue;
    }
    if (/^\|[\s:|-]+\|$/.test(row)) inTable = true;
    if (!inTable || row.endsWith('|')) continue;
    let j = i + 1;
    while (j < lines.length && !lines[j].trimStart().startsWith('|')) j++;
    const rest = lines.slice(i + 1, j).join('\n').trim();
    if (/^(\\\[|\$\$)/.test(rest) && rest.endsWith('|')) {
      lines.splice(i, j - i, row + ' ' + rest.replace(/\s*\n\s*/g, ' '));
    }
  }
  return lines.join('\n');
}

function normalize(source: string) {
  const code = /(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`[^`\n]*`)/g;
  return repairTables(source).split(code).map((part, index) => {
    if (index % 2) return part;
    return part.replace(/\\\(([\s\S]*?)\\\)/g, (_, tex) => '$' + tex.trim() + '$')
      .replace(/\\\[([\s\S]*?)\\\]|\$\$([\s\S]*?)\$\$/g, (match, bracket, dollar, offset, input) => {
        const tex = (bracket ?? dollar).trim();
        const prefix = input.slice(0, offset).split('\n').pop() ?? '';
        if (prefix.trim()) return '$\\displaystyle ' + tex.replace(/\n/g, ' ') + '$';
        return '~~~math\n' + prefix + tex + '\n' + prefix + '~~~';
      });
  }).join('');
}

function AnswerImage({src, alt}: {src?: string; alt?: string}) {
  const [failed, setFailed] = React.useState(false);
  if (failed || !src?.startsWith('https://')) return <span>{alt}</span>;
  return <img src={src} alt={alt || 'Astronomy illustration'} loading="lazy"
    referrerPolicy="no-referrer" onError={() => setFailed(true)}
    className="my-4 max-h-96 max-w-full rounded-xl object-contain" />;
}

export const MarkdownBlock = React.memo(function MarkdownBlock({content}: {content: string}) {
  return <div className="answer">
    <Markdown remarkPlugins={[gfm, math]} rehypePlugins={[[katex, {trust: false, maxSize: 20}]]}
      components={{
        table: ({children}) => <div className="table-scroll"><table>{children}</table></div>,
        img: ({src, alt}) => <AnswerImage key={src} src={src} alt={alt}/>,
      }}>
      {normalize(content)}
    </Markdown>
  </div>;
});
