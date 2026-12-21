import type { Metadata } from 'next';

// The page's title, description and canonical URL.
export const metadata: Metadata = {
  title: 'Changelog',
  description: 'Release notes for the KraftWizard Forms packages: the MIT renderer, components, themes, expressions and sanitizer, and the licensed designer.',
  alternates: { canonical: '/changelog' },
  openGraph: {
    title: 'Changelog — KraftWizard Forms',
    description: 'Release notes for the KraftWizard Forms packages: the MIT renderer, components, themes, expressions and sanitizer, and the licensed designer.',
    url: '/changelog',
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
