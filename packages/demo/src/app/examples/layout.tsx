import type { Metadata } from 'next';

// The page is a client component, so its title, description and canonical
// URL are set here.
export const metadata: Metadata = {
  title: 'Examples',
  description: 'Working forms built with KraftWizard: sign-up, survey, multi-step and more, each with its JSON.',
  alternates: { canonical: '/examples' },
  openGraph: { title: 'Examples — KraftWizard Forms', description: 'Working forms built with KraftWizard: sign-up, survey, multi-step and more, each with its JSON.', url: '/examples' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
