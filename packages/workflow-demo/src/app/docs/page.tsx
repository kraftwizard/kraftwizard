import { DocsLayout, SitePage } from '@kraftwizard/site-kit';
import { DocsSections } from './sections';

/** The docs, laid out as the design kit draws them: sidebar, article, contents. */
export default function DocsPage() {
  return (
    <SitePage>
      <section className="kws-pagehead">
        <div className="site-wrap site-wrap-wide">
          <p className="site-eyebrow">Docs</p>
          <h1 className="site-h1">Workflow documentation</h1>
          <p className="site-lede">Run workflows in your backend with the MIT runtime, and give your users the builder to design them.</p>
        </div>
      </section>
      <div className="site-wrap site-wrap-wide">
        <DocsLayout
          hint={
            <>
              Try a prop name such as <code>allowedSteps</code>, or a word like <em>retry</em>.
            </>
          }
        >
          <DocsSections />
        </DocsLayout>
      </div>
    </SitePage>
  );
}
