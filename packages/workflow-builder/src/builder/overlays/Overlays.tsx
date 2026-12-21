import { useUi, type UiState } from '../context';
import { Guard } from '../Guard';
import { ConnectTo, HostOverlays, Later, Palette, Problems, QuickAdd, SaveSnippet, Shortcuts } from '../lazy';

/** The open overlay, if any, behind an error boundary. Save conflicts show in the banner instead. */
export function Overlays() {
  const o = useUi((s) => s.overlay);
  if (!o || o.kind === 'conflict') return null;
  return (
    <Guard area="panel" id={o.kind} key={o.kind}>
      <Overlay o={o} />
    </Guard>
  );
}

/** Every overlay loads with its first use (the build splits them out), behind `Overlays`' error boundary. */
function Overlay({ o }: { o: NonNullable<UiState['overlay']> }) {
  return (
    <Later>
      {o.kind === 'problems' ? (
        <Problems />
      ) : o.kind === 'shortcuts' ? (
        <Shortcuts />
      ) : o.kind === 'quickAdd' ? (
        <QuickAdd from={o.from} port={o.port} edgeId={o.edgeId} branch={o.branch} />
      ) : o.kind === 'connectTo' ? (
        <ConnectTo from={o.from} port={o.port} />
      ) : o.kind === 'palette' ? (
        <Palette />
      ) : o.kind === 'snippet' ? (
        <SaveSnippet />
      ) : (
        <HostOverlays overlay={o} />
      )}
    </Later>
  );
}
