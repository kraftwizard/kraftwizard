'use client';

import { createContext, useContext } from 'react';
import { PRODUCTS, type Product, type ProductId } from './products';

const SiteContext = createContext<ProductId | null>(null);

/** Says which product this site is, for the nav, footer and Products menu. Rendered once, in the root layout. */
export function SiteProvider({ product, children }: { product: ProductId; children: React.ReactNode }) {
  return <SiteContext.Provider value={product}>{children}</SiteContext.Provider>;
}

/** The product the site is for. */
export function useProduct(): Product {
  const id = useContext(SiteContext);
  if (!id) throw new Error('The site kit needs <SiteProvider product="forms" | "workflow"> in the root layout');
  return PRODUCTS[id];
}
