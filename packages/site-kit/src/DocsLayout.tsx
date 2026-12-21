'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

interface DocItem {
  id: string;
  title: string;
  text: string;
}
interface DocGroup {
  name: string;
  items: DocItem[];
}
interface TocItem {
  id: string;
  title: string;
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * The docs layout from the design kit (KWSite.docs): a sidebar built from the
 * article's `<section id data-group>`s, a search that filters the sidebar and
 * the sections themselves, and on-page contents for the section in view.
 * Sections are addressed by hash, so `/docs#theming` is a real link.
 */
export function DocsLayout({ children, hint }: { children: React.ReactNode; hint?: React.ReactNode }) {
  const article = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const [groups, setGroups] = useState<DocGroup[]>([]);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [toc, setToc] = useState<TocItem[]>([]);
  const [tocOn, setTocOn] = useState<string | null>(null);

  const sections = useCallback(
    () => [...(article.current?.querySelectorAll<HTMLElement>(':scope > section[id]') ?? [])],
    []
  );

  // Read the sections once: give every <h3> an id and build the sidebar.
  useEffect(() => {
    const found: DocGroup[] = [];
    for (const sec of sections()) {
      sec.querySelectorAll('h3').forEach((h) => {
        if (!h.id) h.id = `${sec.id}-${slug(h.textContent ?? '')}`;
      });
      const name = sec.dataset.group || 'Docs';
      let group = found.find((g) => g.name === name);
      if (!group) found.push((group = { name, items: [] }));
      group.items.push({ id: sec.id, title: sec.querySelector('h2')?.textContent || sec.id, text: (sec.textContent ?? '').toLowerCase() });
    }
    setGroups(found);
    if (location.hash) {
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) setTimeout(() => target.scrollIntoView(), 200);
    }
  }, [sections]);

  const q = query.trim().toLowerCase();
  const hit = useCallback(
    (item: DocItem) => !q || q.split(/\s+/).every((w) => item.text.includes(w) || item.title.toLowerCase().includes(w)),
    [q]
  );
  const matches = groups.reduce((n, g) => n + g.items.filter(hit).length, 0);

  // Search hides the sections that don't match.
  useEffect(() => {
    for (const g of groups) for (const item of g.items) {
      const sec = document.getElementById(item.id);
      if (sec) sec.hidden = !hit(item);
    }
  }, [groups, hit]);

  // The section in view, and the heading in view inside it.
  useEffect(() => {
    const spy = () => {
      const visible = sections().filter((s) => !s.hidden);
      let id = visible[0]?.id ?? null;
      const line = Math.max(200, innerHeight * 0.3);
      visible.forEach((s) => {
        if (s.getBoundingClientRect().top < line) id = s.id;
      });
      setCurrent(id);
      const sec = id ? document.getElementById(id) : null;
      const hs = sec ? [...sec.querySelectorAll('h3')] : [];
      let on: string | null = null;
      hs.forEach((h) => {
        if (h.getBoundingClientRect().top < Math.max(220, innerHeight * 0.3)) on = h.id;
      });
      setTocOn(on);
    };
    spy();
    addEventListener('scroll', spy, { passive: true });
    return () => removeEventListener('scroll', spy);
  }, [sections, groups, q]);

  useEffect(() => {
    const sec = current ? document.getElementById(current) : null;
    setToc(sec && !sec.hidden ? [...sec.querySelectorAll('h3')].map((h) => ({ id: h.id, title: h.textContent ?? '' })) : []);
  }, [current, q]);

  // "/" focuses the search, as in the kit.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')) return;
      e.preventDefault();
      if (toggle.current && getComputedStyle(toggle.current).display !== 'none') setOpen(true);
      input.current?.focus();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  const shown = query.trim();
  return (
    <div className="kws-docs">
      <aside className={`kws-docs-side${open ? ' is-open' : ''}`} aria-label="Docs navigation">
        <button
          ref={toggle}
          type="button"
          className="kws-docs-toggle"
          aria-expanded={open}
          aria-controls="kwsDocsNav"
          onClick={() => setOpen((o) => !o)}
        >
          <Icon name="list" className="kw-i-sm" />
          <span>Contents</span>
          <Icon name="chev-down" className="kw-i-sm" />
        </button>
        <div
          className="kws-docs-nav"
          id="kwsDocsNav"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('a[data-doc]')) setOpen(false);
          }}
        >
          <label className="kws-docs-search">
            <Icon name="search" className="kw-i-sm" />
            <span className="kw-sr-only">Search the docs</span>
            <input
              ref={input}
              className="kw-input"
              type="search"
              placeholder="Search the docs"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && query) {
                  e.stopPropagation();
                  setQuery('');
                }
              }}
            />
            <span className="kw-kbd" aria-hidden="true">
              /
            </span>
          </label>
          <p className="kws-docs-count" role="status" aria-live="polite">
            {shown ? (matches ? `${matches} ${matches === 1 ? 'section matches' : 'sections match'} “${shown}”` : `Nothing matches “${shown}”`) : ''}
          </p>
          {groups.map((g) =>
            g.items.some(hit) ? (
              <div className="kws-docs-group" key={g.name}>
                <div className="kws-docs-gtitle">{g.name}</div>
                <ul>
                  {g.items.filter(hit).map((item) => (
                    <li key={item.id}>
                      <a href={`#${item.id}`} data-doc={item.id} aria-current={item.id === current ? 'location' : undefined}>
                        {item.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null
          )}
        </div>
      </aside>
      <article className="kws-prose" ref={article}>
        {shown && !matches ? (
          <p className="kws-docs-empty">
            No section mentions “{shown}”.{hint ? <> {hint}</> : null}
          </p>
        ) : null}
        {children}
      </article>
      <aside className="kws-docs-toc" aria-label="On this page">
        {toc.length ? (
          <>
            <div className="kws-docs-gtitle">On this page</div>
            <ul>
              {toc.map((h) => (
                <li key={h.id}>
                  <a href={`#${h.id}`} className={h.id === tocOn ? 'is-on' : undefined}>
                    {h.title}
                  </a>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </aside>
    </div>
  );
}
