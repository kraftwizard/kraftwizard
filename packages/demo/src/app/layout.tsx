import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Geist, Geist_Mono } from 'next/font/google';
import { IconSprite, SiteProvider, ThemeProvider, themeInitScript } from '@kraftwizard/site-kit';
// The design kit the two product sites share, then this site's own styles.
import '@kraftwizard/site-kit/kit.css';
import './globals.css';
// The published packages ship their stylesheets separately rather than
// importing them as a side effect of the JS entry, so a consumer imports them
// explicitly. The demo consumes the packages from source, so it points at the
// same CSS the build turns into `dist/styles.css`.
import '../../../components/src/styles/globals.css';

// The brand's three faces (internal/brand/): Bricolage Grotesque for display,
// Geist for the interface, Geist Mono for code. Self-hosted by next/font, so
// the CSP's `font-src 'self'` holds, and handed to the kit as variables. The
// display face has its optical-size axis, as the design kit loads it: it
// tightens at large sizes.
const display = Bricolage_Grotesque({ subsets: ['latin'], axes: ['opsz'], variable: '--font-display', display: 'swap' });
const ui = Geist({ subsets: ['latin'], variable: '--font-ui', display: 'swap' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });

const DESCRIPTION =
  'JSON-schema forms for React: an MIT renderer with 64 accessible field types, and a drag-and-drop designer you license once, per domain.';

/**
 * Site-wide metadata. Each route adds its own title and canonical URL in its
 * segment layout — the pages are client components, which cannot export
 * metadata. `metadataBase` comes from `NEXT_PUBLIC_SITE_URL` in a deployment.
 * The icons and the social card are the brand's (app/icon.svg,
 * app/opengraph-image.png).
 */
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: { default: 'KraftWizard Forms — JSON-schema forms for React, with a designer', template: '%s — KraftWizard Forms' },
  description: DESCRIPTION,
  alternates: { canonical: '/' },
  openGraph: { type: 'website', siteName: 'KraftWizard Forms', title: 'KraftWizard Forms', description: DESCRIPTION, url: '/' },
  twitter: { card: 'summary_large_image', title: 'KraftWizard Forms', description: DESCRIPTION },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F6F5F2' },
    { media: '(prefers-color-scheme: dark)', color: '#0D0C11' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-product="forms" className={`${display.variable} ${ui.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        {/* Sets the theme before the first paint. Left to React this lands a
            frame late and every visitor sees a flash of the wrong background. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="site" suppressHydrationWarning>
        <IconSprite />
        <ThemeProvider>
          <SiteProvider product="forms">{children}</SiteProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
