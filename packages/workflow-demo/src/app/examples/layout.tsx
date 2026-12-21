import type { Metadata } from 'next';

// The page is a client component, so its title, description and canonical
// URL are set here.
export const metadata: Metadata = {
  title: 'Examples',
  description: 'Workflow recipes by the job they do — lead routing, approvals, a welcome email, app events, a custom step and a Postgres worker — each a real definition you can test-run.',
  alternates: { canonical: '/examples' },
  openGraph: { title: 'Examples — KraftWizard Workflow', description: 'Workflow recipes by the job they do — lead routing, approvals, a welcome email, app events, a custom step and a Postgres worker — each a real definition you can test-run.', url: '/examples' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
