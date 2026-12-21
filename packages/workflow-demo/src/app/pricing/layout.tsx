import type { Metadata } from 'next';

// The page is a client component, so its title, description and canonical
// URL are set here.
export const metadata: Metadata = {
  title: 'Pricing',
  description: 'The workflow runtime is MIT and free. The builder is a perpetual licence priced by where it’s deployed: internal use, one SaaS app, or OEM.',
  alternates: { canonical: '/pricing' },
  openGraph: { title: 'Pricing — KraftWizard Workflow', description: 'The workflow runtime is MIT and free. The builder is a perpetual licence priced by where it’s deployed: internal use, one SaaS app, or OEM.', url: '/pricing' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
