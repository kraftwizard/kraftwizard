/** A package shipped with the workflow packages (TRU-12). */
export interface Shipped {
  name: string;
  version: string;
  licence: string;
  via: string;
  missing?: boolean;
}
/** Whether an SPDX expression lets the package ship under permissive terms. */
export function permissive(expression: string): boolean;
/** Every package shipped with workflow-core and workflow-builder. */
export function shipped(): Shipped[];
/** The shipped packages whose licence isn't permissive, or can't be found. */
export function licenceProblems(list?: Shipped[]): Shipped[];
