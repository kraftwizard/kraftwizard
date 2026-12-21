import { useBuilder } from '../context';
import { Pop } from './Pop';
import { addMessages } from '../../i18n';
import { shortcutsMessages } from './Shortcuts.messages';

addMessages(shortcutsMessages);

export function Shortcuts() {
  const { t } = useBuilder();
  const k = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform ?? '') ? '⌘' : 'Ctrl';
  const rows: Array<[string, string[]]> = [
    [t('keys.run'), [k, '↵']],
    [t('keys.undo'), [k, 'Z']],
    [t('keys.del'), ['⌫']],
    [t('keys.dup'), [k, 'D']],
    [t('keys.move'), ['↑', '↓', '←', '→']],
    [t('keys.addAfter'), ['↵']],
    [t('keys.multi'), ['⇧', t('keys.click')]],
    [t('keys.copy'), [k, 'C', 'V']],
    [t('keys.zoom'), [k, 'scroll']],
    [t('tb.zoomIn'), ['+']],
    [t('tb.zoomOut'), ['−']],
    [t('tb.zoomReset'), ['0']],
    [t('keys.fit'), ['⇧', '1']],
    [t('keys.search'), ['/']],
    [t('pal.title'), [k, 'K']],
  ];
  return (
    <Pop title={t('keys.title')} icon="help" width={320}>
      <div className="kwwb-pop-body">
        <div className="kwwb-keys">
          {rows.map(([label, keys]) => (
            <div key={label}>
              <span>{label}</span>
              <span>
                {keys.map((x) => (
                  <span key={x} className="kw-kbd">
                    {x}
                  </span>
                ))}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Pop>
  );
}
