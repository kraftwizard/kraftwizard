'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { BrandMark } from './BrandMark';
import { Icon } from './Icon';
import { ctaFor, PAGES, PRODUCT_LINKS, PRODUCTS, isCurrent, type Product } from './products';
import { useProduct } from './SiteContext';
import { useTheme } from './ThemeContext';

/** One of the developer products in the Products menu: the current one links home. */
function ProductItem({ product, current }: { product: Product; current: boolean }) {
  return (
    <a className={`kw-menu-item${current ? ' is-current' : ''}`} role="menuitem" href={current ? '/' : product.url} aria-current={current ? 'page' : undefined}>
      <span className="site-app-tile" style={{ background: `var(--kw-${product.tone}-soft)`, color: `var(--kw-${product.tone})` }}>
        <Icon name={product.icon} />
      </span>
      <span className="site-menu-meta">
        <b>{product.name}</b>
        <span>{product.blurb}</span>
      </span>
    </a>
  );
}

/**
 * The site's top navigation, as the design kit draws it (kit/site-pages.js):
 * an announcement, the brand, the pages, the products menu, the theme toggle
 * and the licence button; a menu button and drawer below 900px.
 */
export function SiteNav({ announce = true, wide = false }: { announce?: boolean; wide?: boolean }) {
  const product = useProduct();
  const cta = ctaFor(product.id);
  const other = product.id === 'forms' ? PRODUCTS.workflow : PRODUCTS.forms;
  const pathname = usePathname() ?? '/';
  const { resolvedTheme, toggleTheme } = useTheme();
  const [scrolled, setScrolled] = useState(false);
  const [productsOpen, setProductsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const productsButton = useRef<HTMLButtonElement>(null);
  const productsMenu = useRef<HTMLDivElement>(null);
  const burger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // The products menu closes on a click outside it, and on Escape back to its button.
  useEffect(() => {
    if (!productsOpen) return;
    const first = productsMenu.current?.querySelector<HTMLElement>('.kw-menu-item');
    const timer = setTimeout(() => first?.focus({ preventScroll: true }), 30);
    const onClick = (e: MouseEvent) => {
      if (!productsMenu.current?.contains(e.target as Node) && !productsButton.current?.contains(e.target as Node)) setProductsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      setProductsOpen(false);
      productsButton.current?.focus();
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [productsOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMobileOpen(false);
      burger.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  // Leaving the page closes the drawer.
  useEffect(() => setMobileOpen(false), [pathname]);

  const dark = resolvedTheme === 'dark';

  return (
    <>
      {announce ? (
        <div className="site-announce" role="region" aria-label="Announcement">
          <div className="site-wrap">
            <span className="site-announce-pill">{product.announce.pill}</span>
            <span>{product.announce.text}</span>
            <a href={PRODUCT_LINKS.app}>
              {product.announce.link} <Icon name="arrow-right" className="kw-i-sm" />
            </a>
          </div>
        </div>
      ) : null}
      <header className={`site-nav kws-nav${scrolled ? ' is-scrolled' : ''}`} id="siteNav">
        <div className={`site-wrap${wide ? ' site-wrap-wide' : ''} site-nav-inner`}>
          <Link className="kw-brand" href="/" aria-label={`KraftWizard ${product.name} home`}>
            <BrandMark />
            <span className="kw-brand-word">KraftWizard</span>
          </Link>
          <span className="kw-brand-product">{product.name}</span>
          <nav className="site-links" aria-label="Primary">
            {PAGES.map((page) => (
              <Link key={page.href} className="site-link" href={page.href} aria-current={isCurrent(pathname, page.href) ? 'page' : undefined}>
                {page.label}
              </Link>
            ))}
          </nav>
          <div className="site-nav-actions">
            <div className="kw-menu-wrap site-products is-desk">
              <button
                ref={productsButton}
                type="button"
                className="kw-btn kw-btn-ghost"
                aria-haspopup="menu"
                aria-expanded={productsOpen}
                onClick={() => setProductsOpen((open) => !open)}
              >
                Products <Icon name="chev-down" className="kw-i-sm" />
              </button>
              <div
                ref={productsMenu}
                className={`kw-menu kw-menu-right${productsOpen ? ' kw-open' : ''}`}
                role="menu"
                aria-label="KraftWizard products"
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest('.kw-menu-item')) setProductsOpen(false);
                }}
              >
                <div className="kw-menu-head">Developer products</div>
                <ProductItem product={PRODUCTS.forms} current={product.id === 'forms'} />
                <ProductItem product={PRODUCTS.workflow} current={product.id === 'workflow'} />
                <div className="kw-menu-sep" />
                <div className="kw-menu-head">Hosted, no code</div>
                <a className="kw-menu-item" role="menuitem" href={PRODUCT_LINKS.app}>
                  <span className="site-app-tile" style={{ background: 'var(--kw-sunken)', color: 'var(--kw-text)' }}>
                    <Icon name="home" />
                  </span>
                  <span className="site-menu-meta">
                    <b>KraftWizard</b>
                    <span>Forms and workflows, hosted for you</span>
                  </span>
                </a>
              </div>
            </div>
            <button
              type="button"
              className="kw-btn kw-btn-ghost kw-btn-icon"
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={toggleTheme}
            >
              <Icon name={dark ? 'sun' : 'moon'} />
            </button>
            <Link className="kw-btn kw-btn-primary is-desk" href={cta.href}>
              {cta.label}
            </Link>
            <button
              ref={burger}
              type="button"
              className="kw-btn kw-btn-ghost kw-btn-icon site-burger"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              aria-controls="kwsMobile"
              onClick={() => setMobileOpen((open) => !open)}
            >
              <Icon name={mobileOpen ? 'x' : 'menu'} />
            </button>
          </div>
        </div>
        <nav
          className={`site-mobile${mobileOpen ? ' is-open' : ''}`}
          id="kwsMobile"
          aria-label="Mobile"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest('a')) setMobileOpen(false);
          }}
        >
          {PAGES.map((page) => (
            <Link key={page.href} href={page.href} aria-current={isCurrent(pathname, page.href) ? 'page' : undefined}>
              {page.label}
            </Link>
          ))}
          <div className="site-mobile-sep" />
          <a href={other.url}>{other.name} — the other developer product</a>
          <a href={PRODUCT_LINKS.app}>KraftWizard — hosted, no code</a>
          <div className="site-mobile-sep" />
          <Link href={cta.href} className="kw-btn kw-btn-primary kw-btn-lg">
            {cta.label}
          </Link>
        </nav>
      </header>
    </>
  );
}
