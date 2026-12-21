/** How co-editors look: their colour and initials. */

/** A collaborator's colour: theirs, or one picked from their ID. */
export function colorFor(user: { id: string; color?: string }): string {
  if (user.color) return user.color;
  let h = 0;
  for (const ch of user.id) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return `hsl(${h} 65% 45%)`;
}

/** Up to two initials from a name. */
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
