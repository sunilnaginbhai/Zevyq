import { useState } from 'react';

function inline(text) {
  return text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|~~[^~\n]+~~|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/g).map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>;
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('*') && part.endsWith('*')) return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.startsWith('~~') && part.endsWith('~~')) return <del key={index}>{part.slice(2, -2)}</del>;
    const link = /^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/.exec(part);
    if (link) return <a key={index} href={link[2]} target="_blank" rel="noopener noreferrer">{link[1]}</a>;
    return part;
  });
}

function CodeBlock({ code, language }) {
  const [copyStatus, setCopyStatus] = useState('');
  async function copy() {
    try { await navigator.clipboard.writeText(code); setCopyStatus('Copied'); }
    catch { setCopyStatus('Copy failed. Select the code to copy it.'); }
  }
  const highlighted = language.toLowerCase() === 'json'
    ? code.split(/("(?:\\.|[^"\\])*"\s*:|"(?:\\.|[^"\\])*")/g).map((token, index) => token.startsWith('"')
      ? <span key={index} className={token.trimEnd().endsWith(':') ? 'chat-code-key' : 'chat-code-string'}>{token}</span> : token)
    : code;
  return (
    <div className="chat-code-block">
      <div className="chat-code-toolbar">
        <span>{language || 'Code'}</span>
        <button type="button" onClick={copy} aria-label={`Copy ${language || 'code'} block`}>{copyStatus === 'Copied' ? 'Copied' : 'Copy'}</button>
      </div>
      <pre tabIndex={0}><code>{highlighted}</code></pre>
      <span role="status" className="sr-only">{copyStatus}</span>
    </div>
  );
}

// A small, safe text renderer. Model output is never interpreted as HTML.
export function MessageContent({ content }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  for (let index = 0; index < lines.length;) {
    const line = lines[index];
    if (!line.trim()) { index++; continue; }
    if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) { blocks.push(<hr key={index++} />); continue; }
    if (line.startsWith('>')) {
      const key = index;
      const quote = [];
      while (index < lines.length && lines[index].startsWith('>')) quote.push(lines[index++].replace(/^>\s?/, ''));
      blocks.push(<blockquote key={key}>{inline(quote.join('\n'))}</blockquote>);
      continue;
    }
    if (line.includes('|') && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[index + 1] || '')) {
      const key = index;
      const cells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
      const headers = cells(line);
      index += 2;
      const rows = [];
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) rows.push(cells(lines[index++]));
      blocks.push(<div key={key} className="chat-table-scroll" role="region" aria-label="Response table" tabIndex={0}><table>
        <thead><tr>{headers.map((header, cell) => <th key={cell} scope="col">{inline(header)}</th>)}</tr></thead>
        <tbody>{rows.map((row, number) => <tr key={number}>{headers.map((_, cell) => <td key={cell}>{inline(row[cell] || '')}</td>)}</tr>)}</tbody>
      </table></div>);
      continue;
    }
    if (line.startsWith('```')) {
      const language = line.slice(3).trim();
      const code = [];
      const key = index++;
      while (index < lines.length && !lines[index].startsWith('```')) code.push(lines[index++]);
      if (index < lines.length) index++;
      blocks.push(<CodeBlock key={key} code={code.join('\n')} language={language} />);
      continue;
    }
    const heading = /^(#{1,6})\s+(.+)/.exec(line);
    if (heading) {
      blocks.push(heading[1].length > 2 ? <h3 key={index}>{inline(heading[2])}</h3> : <h2 key={index}>{inline(heading[2])}</h2>);
      index++; continue;
    }
    const list = /^(\d+[.)]|[-*])\s+/.exec(line);
    if (list) {
      const key = index;
      const ordered = /^\d/.test(list[1]);
      const pattern = ordered ? /^\d+[.)]\s+/ : /^[-*]\s+/;
      const items = [];
      while (index < lines.length && pattern.test(lines[index])) {
        items.push(<li key={index}>{inline(lines[index].replace(pattern, ''))}</li>);
        index++;
        if (!lines[index]?.trim() && pattern.test(lines[index + 1] || '')) index++;
      }
      const start = parseInt(list[1], 10);
      blocks.push(ordered ? <ol key={key} start={start} style={{ counterReset: `chat-step ${start - 1}` }}>{items}</ol> : <ul key={key}>{items}</ul>);
      continue;
    }
    const key = index;
    const paragraph = [lines[index++]];
    while (index < lines.length && lines[index].trim() && !/^(#{1,6}\s|```|>|\d+[.)]\s|[-*]\s)/.test(lines[index])) paragraph.push(lines[index++]);
    blocks.push(<p key={key}>{inline(paragraph.join('\n'))}</p>);
  }
  return <div className="chat-prose">{blocks}</div>;
}
