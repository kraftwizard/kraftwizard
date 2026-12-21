'use client';

import { useTheme } from '@kraftwizard/site-kit';
import './forms';
import { KraftForm, type FieldDefinition } from '@kraftwizard/forms-core';
import { CUSTOM_STEP_SETTINGS } from '../../data/home';

/**
 * The custom step's settings, drawn by the MIT forms renderer from the same
 * `settings` array as the code beside it — what the editor's inspector does
 * with every step's settings.
 */
export function CustomStepSettings() {
  const { resolvedTheme } = useTheme();
  return (
    <div className="ws-kwf ws-settings">
      <KraftForm
        schema={{ id: 'orbit-create-ticket', version: '1.0.0', fields: CUSTOM_STEP_SETTINGS as FieldDefinition[] }}
        initialValues={{ queue: 'Onboarding', priority: 'Normal', notify: true }}
        colorScheme={resolvedTheme}
        submitLabel={false}
      />
    </div>
  );
}
