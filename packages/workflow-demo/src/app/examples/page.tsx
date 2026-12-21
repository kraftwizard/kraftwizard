'use client';

import { useState } from 'react';
import { SitePage } from '@kraftwizard/site-kit';
import { RecipeCard } from '../../components/workflow/RecipeCard';
import { FILTERS, RECIPES, type RecipeFilter } from '../../data/recipes';

/**
 * The examples, as the design prototype draws them (internal/prototypes/
 * kraftwizard/workflow-examples.html): recipes by the job they do, each a
 * real definition on the real editor, test-run in the browser.
 */
export default function ExamplesPage() {
  const [filter, setFilter] = useState<'all' | RecipeFilter>('all');
  const shows = (r: (typeof RECIPES)[number]) => filter === 'all' || r.filters.includes(filter);
  const count = RECIPES.filter(shows).length;
  return (
    <SitePage>
      <section className="kws-pagehead">
        <div className="site-wrap">
          <p className="site-eyebrow">Examples</p>
          <h1 className="site-h1">Recipes, by the job they do.</h1>
          <p className="site-lede">Each recipe is a real workflow: test-run it in your browser, read its definition, and copy the code your backend needs.</p>
        </div>
      </section>
      <div className="site-wrap kws-main">
        <div className="kws-filterbar" role="group" aria-label="Filter recipes by job">
          {[{ id: 'all' as const, label: 'All' }, ...FILTERS].map((f) => (
            <button key={f.id} type="button" className="kw-chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
          <span data-kws-filter-status role="status" aria-live="polite">
            {count} {count === 1 ? 'recipe' : 'recipes'}
          </span>
        </div>
        <div className="kws-examples">
          {RECIPES.map((recipe) => (
            <RecipeCard key={recipe.id} recipe={recipe} hidden={!shows(recipe)} />
          ))}
        </div>
      </div>
    </SitePage>
  );
}
