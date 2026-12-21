'use client';

import Link from 'next/link';
import { BrandMark } from './BrandMark';
import { PAGES, PRODUCT_LINKS, PRODUCTS, SALES_EMAIL, type Product } from './products';
import { useProduct } from './SiteContext';

/** A product in the footer's Products column: the site's own links home. */
function ProductLink({ product, current }: { product: Product; current: boolean }) {
  return <li>{current ? <Link href="/">{product.name}</Link> : <a href={product.url}>{product.name}</a>}</li>;
}

/** The site footer, as the design kit draws it. */
export function SiteFooter() {
  const product = useProduct();
  return (
    <footer className="site-footer">
      <div className="site-wrap">
        <div className="site-footer-grid kws-footer-grid">
          <div className="site-footer-brand">
            <Link className="kw-brand" href="/" aria-label={`KraftWizard ${product.name} home`}>
              <BrandMark />
              <span className="kw-brand-word">KraftWizard</span>
            </Link>
            <p>Open-core forms and workflows. Run free, design with a licence — or use them hosted in KraftWizard.</p>
          </div>
          <div>
            <h4>{product.name}</h4>
            <ul>
              {PAGES.map((page) => (
                <li key={page.href}>
                  <Link href={page.href}>{page.label}</Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>Products</h4>
            <ul>
              <ProductLink product={PRODUCTS.forms} current={product.id === 'forms'} />
              <ProductLink product={PRODUCTS.workflow} current={product.id === 'workflow'} />
              <li>
                <a href={PRODUCT_LINKS.app}>KraftWizard app</a>
              </li>
            </ul>
          </div>
          <div>
            <h4>Company</h4>
            <ul>
              <li>
                <Link href="/pricing#pfaq">Licence terms</Link>
              </li>
              <li>
                <Link href="/docs#csp">Security</Link>
              </li>
              <li>
                <a href={`mailto:${SALES_EMAIL}`}>Contact</a>
              </li>
            </ul>
          </div>
        </div>
        <div className="site-footer-base">
          <span>© 2026 KraftWizard</span>
          <span className="kw-mono">{product.domain}</span>
        </div>
      </div>
    </footer>
  );
}
