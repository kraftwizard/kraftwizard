import type { StepManifest } from '@kraftwizard/workflow-core';
import { Icon } from '../../ui/Icon';
import { useBuilder } from '../context';
import { colorOf } from '../steps';
import { STEP_MIME } from '../canvas/Canvas';

/** A step in the library: click to add it after the selection, or drag it onto the canvas. */
export function StepButton({ manifest, disabled, reason, onPick }: { manifest: StepManifest; disabled?: boolean; reason?: string; onPick: () => void }) {
  const { t } = useBuilder();
  return (
    <button
      type="button"
      className="kwwb-lib-item"
      draggable={!disabled}
      style={{ ['--c' as string]: colorOf(manifest) }}
      aria-disabled={disabled || undefined}
      title={disabled ? reason : undefined}
      data-type={manifest.type}
      onClick={() => !disabled && onPick()}
      onDragStart={(e) => {
        if (disabled) return e.preventDefault();
        e.dataTransfer.setData(STEP_MIME, manifest.type);
        e.dataTransfer.effectAllowed = 'copy';
      }}
    >
      <span className="kwwb-lib-tile" aria-hidden="true">
        <Icon name={manifest.icon} className="kw-i-sm" />
      </span>
      <span className="kwwb-lib-text">
        <b>{t(`step.${manifest.type}`, null, manifest.label)}</b>
        <small>{t(`step.${manifest.type}.d`, null, manifest.description)}</small>
      </span>
    </button>
  );
}
