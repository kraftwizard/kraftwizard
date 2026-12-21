import type { Overlay } from '../context';
import { TestInput } from './TestInput';
import { Outcomes } from './Outcomes';
import { LiveConfirm } from './LiveConfirm';
import { Publish } from './Publish';
import { Export, Import } from './ImportExport';
import { Diff } from './Diff';
import { ConnectionDialog } from './ConnectionDialog';
import { addMessages } from '../../i18n';
import { dialogsMessages } from './HostOverlays.messages';

addMessages(dialogsMessages);

/** Test input, outcomes, live-run confirmation, publish, import and export, and New connection. */
export function HostOverlays({ overlay }: { overlay: NonNullable<Overlay> }) {
  switch (overlay.kind) {
    case 'testInput':
      return <TestInput />;
    case 'outcomes':
      return <Outcomes />;
    case 'liveConfirm':
      return <LiveConfirm resolve={overlay.resolve} />;
    case 'publish':
      return <Publish />;
    case 'import':
      return <Import />;
    case 'export':
      return <Export />;
    case 'diff':
      return <Diff from={overlay.from} versions={overlay.versions} />;
    case 'connection':
      return <ConnectionDialog type={overlay.type} stepId={overlay.stepId} field={overlay.field} reconnect={overlay.reconnect} />;
    default:
      return null;
  }
}
