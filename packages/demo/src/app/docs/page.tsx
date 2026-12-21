import { DocsLayout, SitePage } from '@kraftwizard/site-kit';
import { DocsSections } from './sections';

/** The docs, laid out as the design kit draws them: sidebar, article, contents. */
export default function DocsPage() {
  return (
    <SitePage>
      <section className="kws-pagehead">
        <div className="site-wrap site-wrap-wide">
          <p className="site-eyebrow">Docs</p>
          <h1 className="site-h1">Forms documentation</h1>
          <p className="site-lede">Render forms from JSON with the MIT renderer, and give your users the designer to build them.</p>
        </div>
      </section>
      <div className="site-wrap site-wrap-wide">
        <DocsLayout
          hint={
            <>
              Try a prop name such as <code>initialSchema</code>, or a word like <em>theme</em>.
            </>
          }
        >
          <DocsSections />
        </DocsLayout>
      </div>
    </SitePage>
  );
}
