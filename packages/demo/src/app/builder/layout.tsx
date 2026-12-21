import type { Metadata } from 'next';

// The page is a client component, so its title, description and canonical
// URL are set here.
export const metadata: Metadata = {
  title: 'Form builder',
  description: 'Build a form by dragging fields onto a canvas, and preview it with the real renderer.',
  alternates: { canonical: '/builder' },
  openGraph: { title: 'Form builder — KraftWizard Forms', description: 'Build a form by dragging fields onto a canvas, and preview it with the real renderer.', url: '/builder' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
