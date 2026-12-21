/**
 * The icons the ops screens use, so their entry doesn't carry the editor's
 * whole set (a test keeps them equal to ui/iconData.ts).
 */
export const OPS_ICONS: Record<string, string> = {
 "download": "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3\"/>",
 "plus": "<path d=\"M12 5v14M5 12h14\"/>",
 "trash": "<path d=\"M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6\"/>",
};

/** A 24px stroke icon from {@link OPS_ICONS}. */
export function OpsIcon({ name, className = '' }: { name: keyof typeof OPS_ICONS & string; className?: string }) {
  return <svg className={`kw-i ${className}`.trim()} viewBox="0 0 24 24" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: OPS_ICONS[name] ?? '' }} />;
}
