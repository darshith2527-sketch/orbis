// A small Markdown-to-HTML converter for the website's document pages
// (INSTALL.md, PRIVACY.md, TERMS.md), so the site shows the same text that
// ships in the repository. It handles what those files use: headings,
// paragraphs, bullet and numbered lists, tables, fenced code, **bold**,
// `code` and [links](url). All text is escaped; nothing in a file becomes
// markup it did not ask for.

export function escapeHtml(s) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** A heading's anchor: "Where your data is kept" → "where-your-data-is-kept". */
export function slug(text) {
  return text
    .toLowerCase()
    .replace(/[`*]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function safeHref(url, rewrite) {
  const target = rewrite ? rewrite(url) : url;
  if (/^(https?:|mailto:|#|\.{0,2}\/|[\w.-]+\.html)/i.test(target)) return target;
  return null;
}

export function inline(text, rewrite) {
  // Code spans first, so their contents are never read as other markup.
  const parts = text.split(/(`[^`]+`)/);
  return parts
    .map((part) => {
      if (part.startsWith('`') && part.endsWith('`') && part.length > 1) {
        return `<code>${escapeHtml(part.slice(1, -1))}</code>`;
      }
      let out = escapeHtml(part);
      out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
        const href = safeHref(url.replace(/&amp;/g, '&'), rewrite);
        if (!href) return label;
        const external = /^https?:/i.test(href);
        return `<a href="${escapeHtml(href)}"${external ? ' rel="noopener"' : ''}>${label}</a>`;
      });
      // A bare web address becomes a link too (not one already inside a link).
      out = out.replace(/(^|[\s(])(https:\/\/[^\s<)]+[^\s<).,;:])/g, (m, pre, url) => {
        return `${pre}<a href="${url}" rel="noopener">${url}</a>`;
      });
      out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      return out;
    })
    .join('');
}

/**
 * Convert Markdown to HTML. `rewrite` maps link targets (for example
 * PRIVACY.md → privacy.html). `stopAt` ends the document at a heading whose
 * text starts with it (used to leave maintainer notes out of INSTALL.md).
 */
export function markdownToHtml(source, { rewrite, stopAt, skipTitle = true } = {}) {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;
  const isBlockStart = (l) => /^(#{1,6} |- |\d+\. |\||```)/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }
    const heading = /^(#{1,6}) (.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2].trim();
      if (stopAt && level > 1 && text.startsWith(stopAt)) break;
      i += 1;
      if (level === 1 && skipTitle) continue;
      out.push(`<h${level} id="${slug(text)}">${inline(text, rewrite)}</h${level}>`);
      continue;
    }
    if (line.startsWith('```')) {
      const body = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) body.push(lines[i++]);
      i += 1;
      out.push(`<pre><code>${escapeHtml(body.join('\n'))}</code></pre>`);
      continue;
    }
    const listKind = line.startsWith('- ') ? 'ul' : /^\d+\. /.test(line) ? 'ol' : null;
    if (listKind) {
      const items = [];
      const marker = listKind === 'ul' ? /^- / : /^\d+\. /;
      while (i < lines.length && marker.test(lines[i])) {
        let item = lines[i].replace(marker, '');
        i += 1;
        const nested = [];
        while (i < lines.length && (/^ {2,}\S/.test(lines[i]) || lines[i] === '')) {
          if (lines[i] === '' && !/^ {2,}\S/.test(lines[i + 1] ?? '')) break;
          nested.push(lines[i].replace(/^ {2,3}/, ''));
          i += 1;
        }
        // Continuation lines join the item; an indented block (code, list) is converted.
        const text = [];
        let rest = [];
        for (let k = 0; k < nested.length; k += 1) {
          if (!nested[k].trim() || isBlockStart(nested[k])) {
            rest = nested.slice(k);
            break;
          }
          text.push(nested[k].trim());
        }
        item = [item, ...text].join(' ');
        const inner = rest.length ? markdownToHtml(rest.join('\n'), { rewrite }) : '';
        items.push(`<li>${inline(item, rewrite)}${inner}</li>`);
      }
      out.push(`<${listKind}>${items.join('')}</${listKind}>`);
      continue;
    }
    if (line.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) {
        const cells = lines[i]
          .trim()
          .slice(1, -1)
          .split(/(?<!\\)\|/)
          .map((c) => c.trim().replace(/\\\|/g, '|'));
        if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
        i += 1;
      }
      const [head, ...body] = rows;
      out.push(
        `<div class="table"><table><thead><tr>${head
          .map((c) => `<th>${inline(c, rewrite)}</th>`)
          .join('')}</tr></thead><tbody>${body
          .map((r) => `<tr>${r.map((c) => `<td>${inline(c, rewrite)}</td>`).join('')}</tr>`)
          .join('')}</tbody></table></div>`,
      );
      continue;
    }
    const para = [line.trim()];
    i += 1;
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) {
      para.push(lines[i].trim());
      i += 1;
    }
    out.push(`<p>${inline(para.join(' '), rewrite)}</p>`);
  }
  return out.join('\n');
}
