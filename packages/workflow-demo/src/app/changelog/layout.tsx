import type { Metadata } from 'next';

// The page is a client component, so its title, description and canonical
// URL are set here.
export const metadata: Metadata = {
  title: 'Changelog',
  description: 'What changed in each release of @kraftwizard/workflow-core and @kraftwizard/workflow-builder.',
  alternates: { canonical: '/changelog' },
  openGraph: { title: 'Changelog — KraftWizard Workflow', description: 'What changed in each release of @kraftwizard/workflow-core and @kraftwizard/workflow-builder.', url: '/changelog' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
