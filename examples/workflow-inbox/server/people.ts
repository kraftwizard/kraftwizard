/**
 * Who works at Acme, and what each may do. This stands in for your own
 * session and roles: take the person from the session, never from anything
 * the browser sends.
 */
export interface Person {
  id: string;
  name: string;
  tenantId: string;
  /** May submit expense claims. */
  submit: boolean;
  /** May decide a request on its approver's behalf: recorded as an override. */
  decideForOthers: boolean;
}

export const PEOPLE: Person[] = [
  { id: 'ada@acme.example', name: 'Ada, engineer', tenantId: 'acme', submit: true, decideForOthers: false },
  { id: 'max@acme.example', name: 'Max, engineering manager', tenantId: 'acme', submit: true, decideForOthers: false },
  { id: 'lee@acme.example', name: 'Lee, operations manager', tenantId: 'acme', submit: true, decideForOthers: false },
  { id: 'fin@acme.example', name: 'Fin, finance admin', tenantId: 'acme', submit: false, decideForOthers: true },
];

/** The signed-in person: a cookie standing in for your session. */
export function currentPerson(request: Request): Person {
  const id = /(?:^|;\s*)inbox_user=([^;]+)/.exec(request.headers.get('cookie') ?? '')?.[1];
  return PEOPLE.find((p) => p.id === decodeURIComponent(id ?? '')) ?? PEOPLE[0];
}
