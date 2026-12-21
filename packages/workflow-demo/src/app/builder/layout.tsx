import type { Metadata } from 'next';

// The page is a client component, so its title, description and canonical
// URL are set here.
export const metadata: Metadata = {
  title: 'Workflow builder',
  description: 'The KraftWizard workflow builder, full screen, to try before you buy: build a workflow and test-run it with the MIT runtime in your browser.',
  alternates: { canonical: '/builder' },
  openGraph: { title: 'Workflow builder — KraftWizard Workflow', description: 'The KraftWizard workflow builder, full screen, to try before you buy: build a workflow and test-run it with the MIT runtime in your browser.', url: '/builder' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
