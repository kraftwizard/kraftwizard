import type { StepManifest } from './types';

/**
 * Run code: a short JavaScript function the workflow's author writes,
 * run by the `./sandbox` entry in a separate process, inside a WebAssembly
 * interpreter with no network, files, timers or host objects. Not a built-in:
 * a host that runs the sandbox registers it (`createStepRegistry([CODE_STEP])`),
 * and a definition with it requires the `customCode` feature. Its own module,
 * so neither the editor nor the sandbox loads the built-in manifests for it.
 */
export const CODE_STEP: StepManifest = {
  type: 'code.run',
  version: 1,
  label: 'Run code',
  group: 'Utilities',
  icon: 'code',
  external: true,
  description: 'Runs a short JavaScript function on its input, in a sandbox with no network, files or host access.',
  ports: [{ id: 'out', label: '' }],
  settings: [
    {
      id: 'wf-input',
      name: 'input',
      type: 'code',
      props: { label: 'Input', rows: 4, placeholder: '{ "amount": "{{form.amount}}" }', helperText: 'A JSON object, given to the code as input. Values are JSON-encoded, so they can’t add fields.' },
    },
    {
      id: 'wf-code',
      name: 'code',
      type: 'code',
      template: false,
      props: { label: 'Code', required: true, rows: 10, placeholder: 'return { total: input.amount * 1.2 };', helperText: 'The body of an async function of input: return the result; await works. No network, files, timers or imports.' },
    },
    { id: 'wf-timeout', name: 'timeout', type: 'number', props: { label: 'Time limit (seconds)', min: 1, max: 30 }, defaultValue: 2 },
  ],
  output: { type: 'object', properties: { result: { description: 'What the code returned, as JSON.' } }, required: ['result'] },
};
