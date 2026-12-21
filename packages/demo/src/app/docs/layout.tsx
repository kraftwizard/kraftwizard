import type { Metadata } from 'next';

// The page is a client component, so its title, description and canonical
// URL are set here.
export const metadata: Metadata = {
  title: 'Documentation',
  description: 'Install the MIT form renderer, render a form from JSON, embed the licensed designer, and the guides and API reference for every package.',
  alternates: { canonical: '/docs' },
  openGraph: { title: 'Documentation — KraftWizard Forms', description: 'Install the MIT form renderer, render a form from JSON, embed the licensed designer, and the guides and API reference for every package.', url: '/docs' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
