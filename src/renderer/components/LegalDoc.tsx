import type { ReactNode } from 'react';

/**
 * Shows PRIVACY.md or TERMS.md inside ORBIS, so the policies a user agrees to
 * are the same text that ships in the repository, not a copy that can drift.
 *
 * A deliberately small reader for the plain Markdown those files use:
 * headings, paragraphs, bullet lists, simple tables, **bold** and `code`.
 * Everything becomes React text, never HTML, so nothing in the file can run.
 */
export function LegalDoc({ source }: { source: string }) {
  const blocks: ReactNode[] = [];
  const lines = source.split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    if (line.startsWith('# ')) {
      // The panel already names the document; its own title is skipped.
      i += 1;
      continue;
    }
    if (line.startsWith('## ')) {
      blocks.push(
        <h3 key={i} className="mt-5 text-base font-semibold text-text first:mt-0">
          {inline(line.slice(3))}
        </h3>,
      );
      i += 1;
      continue;
    }
    if (line.startsWith('- ')) {
      const items: string[] = [];
      while (i < lines.length && lines[i].startsWith('- ')) {
        let item = lines[i].slice(2);
        i += 1;
        while (i < lines.length && lines[i].startsWith('  ') && lines[i].trim()) {
          item += ` ${lines[i].trim()}`;
          i += 1;
        }
        items.push(item);
      }
      blocks.push(
        <ul key={i} className="mt-2 list-disc space-y-1 pl-5">
          {items.map((t, k) => (
            <li key={k}>{inline(t)}</li>
          ))}
        </ul>,
      );
      continue;
    }
    if (line.startsWith('|')) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].startsWith('|')) {
        const cells = lines[i]
          .slice(1, -1)
          .split('|')
          .map((c) => c.trim());
        if (!cells.every((c) => /^-+$/.test(c))) rows.push(cells);
        i += 1;
      }
      const [head, ...body] = rows;
      blocks.push(
        <table key={i} className="mt-2 w-full text-left">
          <thead>
            <tr className="text-text-faint">
              {head.map((c, k) => (
                <th key={k} className="py-1 pr-4 font-medium">
                  {inline(c)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line-soft">
            {body.map((r, k) => (
              <tr key={k}>
                {r.map((c, n) => (
                  <td key={n} className="py-1.5 pr-4 align-top">
                    {inline(c)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }
    let para = line;
    i += 1;
    while (i < lines.length && lines[i].trim() && !/^(#|- |\|)/.test(lines[i])) {
      para += ` ${lines[i].trim()}`;
      i += 1;
    }
    blocks.push(
      <p key={i} className="mt-2">
        {inline(para)}
      </p>,
    );
  }
  return <div className="text-small leading-relaxed text-text-dim">{blocks}</div>;
}

/** **bold** and `code`; everything else is plain text. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, k) => {
    if (part.startsWith('**') && part.endsWith('**'))
      return (
        <strong key={k} className="font-semibold text-text">
          {part.slice(2, -2)}
        </strong>
      );
    if (part.startsWith('`') && part.endsWith('`'))
      return (
        <code key={k} className="rounded bg-surface px-1 text-tiny text-text">
          {part.slice(1, -1)}
        </code>
      );
    return part;
  });
}
