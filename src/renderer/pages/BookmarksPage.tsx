import { Bookmark as BookmarkIcon, Check, Pencil, Search, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Bookmark } from '../../shared/types';
import type { BookmarksPayload } from '../../shared/ipc';
import { domainOf } from '../lib/derive';
import { Button, EmptyState, IconButton } from '../components/ui';
import { PageShell } from '../components/PageShell';
import { SiteIcon } from '../components/Brand';

/**
 * Every saved page, newest first. Pages are saved with the star in the address
 * bar; here they can be searched, opened, renamed and deleted.
 */
export function BookmarksPage({
  bookmarks,
  onChanged,
  onOpen,
}: {
  bookmarks: Bookmark[];
  onChanged: (p: BookmarksPayload) => void;
  onOpen: (url: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  // Deleting can't be undone, so it takes a second click on the same row.
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return bookmarks;
    return bookmarks.filter(
      (b) => b.title.toLowerCase().includes(q) || b.url.toLowerCase().includes(q),
    );
  }, [bookmarks, query]);

  const saveRename = (id: string) => {
    setEditing(null);
    void window.orbis.renameBookmark(id, draft).then(onChanged);
  };

  return (
    <PageShell
      title="Bookmarks"
      subtitle={`${bookmarks.length} saved ${bookmarks.length === 1 ? 'page' : 'pages'}`}
      toolbar={
        <div className="flex h-8 w-64 items-center gap-2 rounded-[var(--radius-control)] bg-raised px-2.5 ring-1 ring-line focus-within:ring-accent/60">
          <Search size={13} className="shrink-0 text-text-faint" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search bookmarks"
            aria-label="Search bookmarks"
            className="min-w-0 flex-1 bg-transparent text-tiny text-text outline-none placeholder:text-text-faint/80"
          />
        </div>
      }
    >
      {bookmarks.length === 0 ? (
        <EmptyState
          icon={<BookmarkIcon size={22} />}
          title="No bookmarks yet"
          body="Open a page and click the star in the address bar to save it here."
        />
      ) : filtered.length === 0 ? (
        <EmptyState title="No matches" body={`No bookmark matches “${query}”.`} />
      ) : (
        <ul className="overflow-hidden rounded-[var(--radius-panel)] bg-surface ring-1 ring-line-soft">
          {filtered.map((b, i) => (
            <li
              key={b.id}
              className={[
                'group flex items-center gap-3 px-3.5 py-2 hover:bg-raised',
                i > 0 ? 'border-t border-line-soft' : '',
              ].join(' ')}
            >
              <SiteIcon domain={domainOf(b.url)} size={26} />
              {editing === b.id ? (
                <form
                  className="flex min-w-0 flex-1 items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveRename(b.id);
                  }}
                >
                  <input
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
                    aria-label="Bookmark name"
                    className="h-7 min-w-0 flex-1 rounded-[var(--radius-control)] bg-raised px-2 text-tiny text-text outline-none ring-1 ring-accent/60"
                  />
                  <IconButton label="Save name" size="sm" onClick={() => saveRename(b.id)}>
                    <Check size={14} />
                  </IconButton>
                  <IconButton label="Cancel" size="sm" onClick={() => setEditing(null)}>
                    <X size={14} />
                  </IconButton>
                </form>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onOpen(b.url)}
                    title={`Open ${b.url}`}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="block truncate text-tiny text-text">{b.title}</span>
                    <span className="block truncate text-micro text-text-faint">{domainOf(b.url)}</span>
                  </button>
                  {confirmDelete === b.id ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-micro text-text-dim">Delete?</span>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setConfirmDelete(null);
                          void window.orbis.removeBookmark(b.id).then(onChanged);
                        }}
                      >
                        Delete
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(null)}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <IconButton
                        label="Rename"
                        size="sm"
                        onClick={() => {
                          setDraft(b.title);
                          setEditing(b.id);
                        }}
                      >
                        <Pencil size={13} />
                      </IconButton>
                      <IconButton label="Delete" size="sm" onClick={() => setConfirmDelete(b.id)}>
                        <Trash2 size={13} />
                      </IconButton>
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}
