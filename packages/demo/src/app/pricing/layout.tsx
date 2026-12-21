import type { Metadata } from 'next';

// The page is a client component, so its title, description and canonical
// URL are set here.
export const metadata: Metadata = {
  title: 'Pricing',
  description: 'The form renderer is MIT and free. License the visual designer once, per domain: StartUp $399, Business $799, each with 12 months of updates; Enterprise through sales.',
  alternates: { canonical: '/pricing' },
  openGraph: { title: 'Pricing — KraftWizard Forms', description: 'The form renderer is MIT and free. License the visual designer once, per domain: StartUp $399, Business $799, each with 12 months of updates; Enterprise through sales.', url: '/pricing' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
