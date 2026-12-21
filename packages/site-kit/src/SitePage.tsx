import { Reveal } from './Reveal';
import { SiteFooter } from './SiteFooter';
import { SiteNav } from './SiteNav';

/**
 * A page of the site: the skip link, the nav, the page's own content in
 * `<main id="content">`, and the footer.
 */
export function SitePage({ children, mainClassName }: { children: React.ReactNode; mainClassName?: string }) {
  return (
    <>
      <a className="site-skip" href="#content">
        Skip to content
      </a>
      <SiteNav />
      <main id="content" tabIndex={-1} className={mainClassName} style={{ outline: 'none' }}>
        {children}
      </main>
      <SiteFooter />
      <Reveal />
    </>
  );
}
