import type { Metadata } from 'next';

// The page is a client component, so its title, description and canonical
// URL are set here.
export const metadata: Metadata = {
  title: 'Documentation',
  description: 'Install the MIT runtime, embed the licensed workflow editor, write custom steps, run workers on Postgres, and the API reference for the editor and the runtime.',
  alternates: { canonical: '/docs' },
  openGraph: { title: 'Documentation — KraftWizard Workflow', description: 'Install the MIT runtime, embed the licensed workflow editor, write custom steps, run workers on Postgres, and the API reference for the editor and the runtime.', url: '/docs' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
