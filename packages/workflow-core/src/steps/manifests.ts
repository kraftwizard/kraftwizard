/**
 * The built-in steps (Q1): settings as form fields, outputs as JSON
 * Schema. `spec/steps.md` is generated from this file (`npm run spec:steps`),
 * and a test fails when the two differ.
 */
import type { JsonSchema, SettingsField, StepManifest, StepPort } from './types';

const DOCS = 'https://workflow.kraftwizard.com/docs/steps/';

type FieldOpts = Partial<Omit<SettingsField, 'id' | 'name' | 'type' | 'props'>> & Partial<SettingsField['props']>;

function field(type: string, name: string, label: string, opts: FieldOpts = {}): SettingsField {
  const { defaultValue, template, source, connection, ...props } = opts;
  const f: SettingsField = { id: `wf-${name}`, name, type, props: { label, ...props } };
  if (defaultValue !== undefined) f.defaultValue = defaultValue;
  if (template !== undefined) f.template = template;
  if (source) f.source = source;
  if (connection) f.connection = connection;
  return f;
}
const text = (name: string, label: string, o?: FieldOpts) => field('text', name, label, o);
const textarea = (name: string, label: string, o?: FieldOpts) => field('textarea', name, label, { rows: 4, ...o });
const number = (name: string, label: string, o?: FieldOpts) => field('number', name, label, o);
const select = (name: string, label: string, options: Array<string | { label: string; value: string }>, o?: FieldOpts) =>
  field('select', name, label, { options, template: false, ...o });
const toggle = (name: string, label: string, o?: FieldOpts) => field('switch', name, label, { template: false, ...o });

/* ---- output schema helpers ---- */
const S = (type: string | string[], description?: string, extra: Partial<JsonSchema> = {}): JsonSchema => ({ type, ...(description ? { description } : {}), ...extra });
const obj = (properties: Record<string, JsonSchema>, required?: string[], extra: Partial<JsonSchema> = {}): JsonSchema => ({
  type: 'object',
  properties,
  ...(required ? { required } : {}),
  ...extra,
});
const anyObject = (description: string): JsonSchema => ({ type: 'object', description, additionalProperties: true });
const list = (items: JsonSchema, description?: string): JsonSchema => ({ type: 'array', items, ...(description ? { description } : {}) });
const time = (description: string) => S('string', description, { format: 'date-time' });

const OUT: StepPort[] = [{ id: 'out', label: '' }];
const UNITS = [
  'minutes',
  'hours',
  'days',
  // Counted in the workflow's business calendar (FLW-13).
  { label: 'working hours', value: 'workingHours' },
  { label: 'working days', value: 'workingDays' },
];
const CONDITIONS_HELP = 'Each row compares a value, usually a {{ }} reference, with another.';

const conditions = (): SettingsField[] => [
  select('logic', 'Match', [
    { label: 'All conditions', value: 'all' },
    { label: 'Any condition', value: 'any' },
  ], { defaultValue: 'all', columnSpan: 6 }),
  field('conditions', 'conditions', 'Conditions', { required: true, helperText: CONDITIONS_HELP, defaultValue: [{ left: '', op: 'eq', right: '' }] }),
];

/** Switch's outputs: one per case — a line of `cases`, or a case of `rules` when it matches by conditions — plus Other. */
export function switchPorts(settings: Record<string, unknown>): StepPort[] {
  const cases =
    settings.mode === 'conditions'
      ? (Array.isArray(settings.rules) ? settings.rules : []).map((r, i) => String((r as { label?: unknown })?.label ?? '').trim() || `Case ${i + 1}`)
      : String(settings.cases ?? '')
          .split('\n')
          .map((c) => c.trim())
          .filter(Boolean);
  return [...cases.map((c, i) => ({ id: `case${i}`, label: c })), { id: 'default', label: 'Other' }];
}

/** The manifests of the built-in steps. */
export const BUILT_IN_STEPS: StepManifest[] = [
  /* ------------------------------ Triggers ------------------------------ */
  {
    type: 'trigger.form', version: 1, label: 'Form submitted', group: 'Triggers', icon: 'form', trigger: true,
    description: 'Starts a run when a form is submitted. Its answers are {{<id>.<field>}}.',
    ports: OUT,
    settings: [
      select('form', 'Form', [], { required: true, source: 'forms' }),
      toggle('skipTests', 'Ignore preview submissions', { defaultValue: true }),
    ],
    output: anyObject('The submission’s answers, by field name. The editor reads their types from the form’s schema.'),
  },
  {
    type: 'trigger.webhook', version: 1, label: 'Webhook', group: 'Triggers', icon: 'webhook', trigger: true,
    description: 'Starts a run when your app or another service sends an HTTP request.',
    ports: OUT,
    settings: [
      select('method', 'Method', ['POST', 'PUT', 'GET'], { defaultValue: 'POST', columnSpan: 4 }),
      // Optional: a host that gives each workflow its own address has nothing to put here.
      text('path', 'Path', { placeholder: '/hooks/new-lead', template: false, columnSpan: 8 }),
      select('auth', 'Verify requests with', [
        { label: 'HMAC signature', value: 'hmac' },
        { label: 'Header token', value: 'token' },
        { label: 'Nothing', value: 'none' },
      ], { defaultValue: 'hmac' }),
      select('respond', 'Answer the caller', [
        { label: 'At once, with the run ID', value: 'accepted' },
        { label: 'With a step’s output', value: 'step' },
      ], { defaultValue: 'accepted', helperText: 'With a step’s output, the request waits for that step.' }),
      select('respondStep', 'Step', [], { source: 'steps', columnSpan: 8 }),
      number('respondTimeout', 'Wait at most (seconds)', { min: 1, max: 30, defaultValue: 10, columnSpan: 4 }),
    ],
    output: obj({
      method: S('string'),
      deliveryId: S('string', 'The sender’s delivery ID; a repeat starts nothing new.'),
      headers: { type: 'object', additionalProperties: { type: 'string' } },
      query: { type: 'object', additionalProperties: { type: 'string' } },
      body: S('object', 'The parsed JSON or form body.', { additionalProperties: true }),
    }, ['method', 'headers', 'body']),
  },
  {
    type: 'trigger.schedule', version: 1, label: 'Schedule', group: 'Triggers', icon: 'clock', trigger: true,
    description: 'Starts runs on a cron schedule, in an explicit time zone.',
    ports: OUT,
    settings: [
      field('cron', 'cron', 'Cron expression', { required: true, placeholder: '0 9 * * 1-5', template: false, defaultValue: '0 9 * * 1-5' }),
      select('timezone', 'Time zone', [], { source: 'timezones', defaultValue: 'UTC' }),
    ],
    output: obj({
      firedAt: time('When this tick was due, in UTC.'),
      cron: S('string'),
      timezone: S('string'),
    }, ['firedAt', 'cron', 'timezone']),
  },
  {
    type: 'trigger.manual', version: 1, label: 'Manual start', group: 'Triggers', icon: 'click', trigger: true,
    description: 'Starts a run from a Run now button or your code, with the inputs you name.',
    ports: OUT,
    settings: [
      textarea('inputs', 'Inputs', { helperText: 'One name per line. Each becomes {{<id>.<name>}}.', template: false, rows: 3 }),
      field('decisionForm', 'form', 'Input form', {
        template: false,
        helperText: 'Asked when a run starts, and in test runs. Answers are {{<id>.<name>}}.',
      }),
    ],
    output: anyObject('The inputs, by name, plus `_start` with who started the run and how.'),
  },
  {
    type: 'trigger.event', version: 1, label: 'App event', group: 'Triggers', icon: 'broadcast', trigger: true,
    description: 'Starts a run when your app emits an event it registered, such as deal.stageChanged.',
    ports: OUT,
    settings: [select('event', 'Event', [], { required: true, source: 'events' })],
    output: obj({
      type: S('string'),
      payload: anyObject('The event’s payload, as registered with registerEvent().'),
      emittedAt: time('When the app emitted it.'),
    }, ['type', 'payload', 'emittedAt']),
  },
  {
    type: 'trigger.record', version: 1, label: 'Record changed', group: 'Triggers', icon: 'database', trigger: true, partner: true,
    description: 'Polls a connected app and starts a run for each new or changed record.',
    ports: OUT,
    settings: [
      field('connection', 'connection', 'App', { connection: 'partner', required: true }),
      select('source', 'Records', [], { required: true, source: 'partner.sources' }),
      select('event', 'When a record is', ['created', 'updated', 'deleted'], { defaultValue: 'updated' }),
    ],
    output: obj({
      event: S('string', undefined, { enum: ['created', 'updated', 'deleted'] }),
      record: anyObject('The record as the app returns it; `id` is always present.'),
      previous: anyObject('The record before the change, when the app provides it.'),
    }, ['event', 'record']),
  },
  {
    type: 'trigger.email', version: 1, label: 'Email received', group: 'Triggers', icon: 'at-sign', trigger: true,
    description: 'Starts a run for mail sent to an inbound address your app provides.',
    ports: OUT,
    settings: [
      text('address', 'Address', { required: true, template: false, placeholder: 'leads@inbound.example.com' }),
      text('subjectContains', 'Only when the subject contains', { template: false }),
    ],
    output: obj({
      from: S('string'),
      to: list(S('string')),
      subject: S('string'),
      text: S('string'),
      html: S('string'),
      attachments: list(obj({ name: S('string'), size: S('number'), contentType: S('string'), ref: S('string', 'Stored by reference.') })),
      receivedAt: time('When the mail arrived.'),
    }, ['from', 'subject', 'text', 'receivedAt']),
  },

  /* -------------------------------- Logic -------------------------------- */
  {
    type: 'logic.if', version: 1, label: 'If / else', group: 'Logic', icon: 'branch',
    description: 'Sends the run down Yes or No depending on conditions.',
    ports: [{ id: 'true', label: 'Yes' }, { id: 'false', label: 'No' }],
    settings: conditions(),
    output: obj({ result: S('boolean') }, ['result']),
  },
  {
    type: 'logic.switch', version: 1, label: 'Switch', group: 'Logic', icon: 'split',
    description: 'Sends the run to the first case that matches a value or conditions, or to Other.',
    ports: switchPorts,
    settings: [
      select('mode', 'Match', [
        { label: 'A value', value: 'value' },
        { label: 'Conditions', value: 'conditions' },
      ], { defaultValue: 'value' }),
      text('value', 'Value', { required: true, placeholder: '{{form.teamSize}}' }),
      textarea('cases', 'Cases', { required: true, template: false, helperText: 'One per line. Each becomes an output.' }),
      field('cases', 'rules', 'Cases', { helperText: 'A label and conditions each. The first match wins.' }),
    ],
    output: obj({ value: { description: 'The value compared; null with conditions.' }, matched: S(['string', 'null'], 'The matching case, or null for Other.') }, ['value', 'matched']),
  },
  {
    type: 'logic.filter', version: 1, label: 'Filter', group: 'Logic', icon: 'filter',
    description: 'Continues only when conditions match; otherwise the run ends as filtered.',
    ports: OUT,
    settings: conditions(),
    output: obj({ passed: S('boolean') }, ['passed']),
  },
  {
    type: 'logic.delay', version: 1, label: 'Delay', group: 'Logic', icon: 'timer', wait: 'delay',
    description: 'Waits before the next step, without holding a worker.',
    ports: OUT,
    settings: [
      number('amount', 'Wait', { required: true, min: 1, defaultValue: 10, columnSpan: 6 }),
      select('unit', 'Unit', UNITS, { defaultValue: 'minutes', columnSpan: 6 }),
    ],
    output: obj({ resumedAt: time('When the wait ended.') }, ['resumedAt']),
  },
  {
    type: 'logic.waitUntil', version: 1, label: 'Wait until', group: 'Logic', icon: 'calendar-clock', wait: 'delay',
    description: 'Waits until a date and time taken from your data. A time already past continues at once.',
    ports: OUT,
    settings: [text('until', 'Date and time', { required: true, placeholder: '{{form.startDate}} 09:00', helperText: 'ISO 8601, or a date and time in the workflow’s time zone.' })],
    output: obj({ until: time('The time waited for.'), resumedAt: time('When the wait ended.') }, ['until', 'resumedAt']),
  },
  {
    type: 'logic.waitForEvent', version: 1, label: 'Wait for event', group: 'Logic', icon: 'hourglass', wait: 'event',
    description: 'Pauses until a matching app event arrives, or the timeout passes.',
    ports: [{ id: 'received', label: 'Received' }, { id: 'timeout', label: 'Timed out' }],
    settings: [
      select('event', 'Event', [], { required: true, source: 'events' }),
      text('matchKey', 'Payload field', { required: true, template: false, placeholder: 'invoiceId', columnSpan: 6 }),
      text('matchValue', 'Must equal', { required: true, placeholder: '{{invoice.id}}', columnSpan: 6 }),
      number('timeout', 'Time out after', { required: true, min: 1, defaultValue: 7, columnSpan: 6 }),
      select('unit', 'Unit', UNITS, { defaultValue: 'days', columnSpan: 6 }),
    ],
    output: obj({
      received: S('boolean'),
      event: obj({ type: S('string'), payload: anyObject('The event’s payload.'), receivedAt: time('When it arrived.') }),
    }, ['received']),
  },
  {
    type: 'logic.loop', version: 1, label: 'For each', group: 'Logic', icon: 'repeat',
    description: 'Runs the steps on Each item once per item of a list, one at a time, then continues on Done.',
    ports: [{ id: 'each', label: 'Each item' }, { id: 'done', label: 'Done' }],
    settings: [
      text('items', 'Items', { required: true, placeholder: '{{form.goals}}', helperText: 'A list. Inside the loop, {{item}} and {{index}} are the current item and its position.' }),
      select('onItemError', 'If an item fails', [
        { label: 'Stop the run', value: 'stop' },
        { label: 'Skip it and continue', value: 'continue' },
      ], { defaultValue: 'stop' }),
      number('cap', 'At most', { min: 1, max: 1000, defaultValue: 1000, helperText: 'A longer list fails the step.' }),
    ],
    output: obj({
      count: S('number'),
      results: list(obj({ index: S('number'), status: S('string', undefined, { enum: ['succeeded', 'failed'] }), output: anyObject('The last step’s output for this item.') })),
      failed: S('number'),
    }, ['count', 'results', 'failed']),
  },
  {
    type: 'logic.while', version: 1, label: 'Repeat', group: 'Logic', icon: 'refresh',
    description: 'Runs the steps on Repeat again and again while, or until, conditions match — never more than its limit — then continues on Done.',
    ports: [{ id: 'each', label: 'Repeat' }, { id: 'done', label: 'Done' }],
    settings: [
      select('mode', 'Repeat', [
        { label: 'While the conditions match (checked before each pass)', value: 'while' },
        { label: 'Until the conditions match (checked after each pass)', value: 'until' },
      ], { defaultValue: 'while' }),
      ...conditions(),
      number('cap', 'At most (passes)', { required: true, min: 1, max: 1000, defaultValue: 100, columnSpan: 6, helperText: 'Inside the loop, {{index}} is the pass, from 0; in the conditions, the passes run so far.' }),
      select('atCap', 'At the limit', [
        { label: 'Fail the step', value: 'fail' },
        { label: 'Continue on Done', value: 'done' },
      ], { defaultValue: 'fail', columnSpan: 6 }),
    ],
    output: obj({
      count: S('number', 'Passes run.'),
      capped: S('boolean', 'Whether it stopped at its limit.'),
      results: list(obj({ index: S('number'), status: S('string', undefined, { enum: ['succeeded', 'failed'] }), output: anyObject('The last step’s output for this pass.') })),
      failed: S('number'),
    }, ['count', 'capped', 'results', 'failed']),
  },
  {
    type: 'logic.merge', version: 1, label: 'Merge', group: 'Logic', icon: 'merge',
    description: 'Brings branches back onto one path.',
    ports: OUT,
    settings: [select('mode', 'Continue', [
      { label: 'With the branch that arrives', value: 'first' },
      { label: 'When every branch arrives', value: 'all' },
    ], { defaultValue: 'first', helperText: 'With parallel branches, “When every branch arrives” waits for each branch that can still get here; otherwise the first branch continues and later ones end here.' })],
    output: obj({
      from: S('string', 'The step the run arrived from.'),
      joined: list(S('string'), 'When it waited for every branch: the steps the branches arrived from.'),
    }, ['from']),
  },
  {
    type: 'flow.subworkflow', version: 1, label: 'Run workflow', group: 'Logic', icon: 'workflow',
    description: 'Runs another workflow with the input you give it, waits for it to finish, and continues with its output.',
    ports: OUT,
    settings: [
      select('workflow', 'Workflow', [], { required: true, source: 'workflows' }),
      text('version', 'Version', { template: false, defaultValue: 'active', columnSpan: 6, helperText: '“active” — the version live when this step runs — or a version number. The run it starts stays on that version.' }),
      number('timeout', 'Give up after (hours)', { min: 1, max: 720, defaultValue: 24, columnSpan: 6 }),
      textarea('input', 'Input', { rows: 4, placeholder: 'email: {{form.email}}\ncompany: {{form.company}}', helperText: 'One name: value per line. The other workflow’s trigger receives these.' }),
      toggle('wait', 'Wait for it to finish', { defaultValue: true }),
    ],
    output: obj({
      runId: S('string', 'The run it started.'),
      status: S('string', 'How that run ended — or started, when this step doesn’t wait.', { enum: ['succeeded', 'filtered', 'started'] }),
      version: S(['number', 'null'], 'The version it ran.'),
      output: anyObject('That run’s output: the last step’s.'),
    }, ['runId', 'status']),
  },
  {
    type: 'flow.end', version: 1, label: 'End', group: 'Logic', icon: 'end-dot',
    description: 'Ends the run with a status and a message.',
    ports: [],
    settings: [
      select('status', 'End as', [
        { label: 'Succeeded', value: 'succeeded' },
        { label: 'Failed', value: 'failed' },
      ], { defaultValue: 'succeeded' }),
      text('message', 'Message'),
    ],
    output: obj({ status: S('string', undefined, { enum: ['succeeded', 'failed'] }), message: S('string') }, ['status']),
  },

  /* ------------------------------- Actions ------------------------------- */
  {
    type: 'email.send', version: 1, label: 'Send email', group: 'Actions', icon: 'mail', external: true,
    description: 'Sends an email through the mail transport your app provides.',
    ports: OUT,
    settings: [
      text('to', 'To', { required: true, placeholder: '{{form.email}}' }),
      text('cc', 'Cc'),
      text('subject', 'Subject', { required: true }),
      textarea('body', 'Message', { required: true, rows: 6, helperText: 'Values are HTML-escaped.' }),
      text('replyTo', 'Reply to'),
    ],
    output: obj({ messageId: S('string'), accepted: list(S('string')), rejected: list(S('string')) }, ['messageId', 'accepted']),
  },
  {
    type: 'slack.message', version: 1, label: 'Slack message', group: 'Actions', icon: 'hash', external: true,
    description: 'Posts a message to a Slack channel.',
    ports: OUT,
    settings: [
      field('connection', 'connection', 'Slack workspace', { connection: 'slack', required: true }),
      select('channel', 'Channel', [], { required: true, source: 'slack.channels' }),
      textarea('message', 'Message', { required: true, helperText: 'Slack formatting: *bold*, _italic_, <url|text>.' }),
      toggle('unfurl', 'Show link previews', { defaultValue: false }),
    ],
    output: obj({ ok: S('boolean'), channel: S('string'), ts: S('string', 'Slack’s message timestamp, its ID.'), permalink: S('string') }, ['ok', 'channel', 'ts']),
  },
  {
    type: 'http.request', version: 1, label: 'HTTP request', group: 'Actions', icon: 'globe', external: true,
    description: 'Calls any HTTP API — the fallback when there’s no dedicated step.',
    ports: OUT,
    settings: [
      select('method', 'Method', ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], { defaultValue: 'GET', columnSpan: 4 }),
      text('url', 'URL', { required: true, placeholder: 'https://api.example.com/v1/…', columnSpan: 8, helperText: 'Private and cloud-metadata addresses are refused.' }),
      select('auth', 'Authentication', [
        { label: 'None', value: 'none' },
        { label: 'A saved connection', value: 'connection' },
      ], { defaultValue: 'none' }),
      field('connection', 'connection', 'Connection', { connection: 'http' }),
      field('code', 'query', 'Query parameters', { helperText: 'One name=value per line.', rows: 3 }),
      field('code', 'headers', 'Headers', { helperText: 'One Name: value per line.', rows: 3 }),
      select('bodyType', 'Body', [
        { label: 'JSON', value: 'json' },
        { label: 'Form', value: 'form' },
        { label: 'Raw text', value: 'raw' },
      ], { defaultValue: 'json', columnSpan: 6 }),
      number('timeout', 'Timeout (seconds)', { min: 1, max: 300, defaultValue: 30, columnSpan: 6 }),
      field('code', 'body', 'Body', { rows: 6, helperText: 'Values in a JSON body are JSON-encoded, so they can’t add fields.' }),
      toggle('sendIdempotencyKey', 'Send an Idempotency-Key header', { defaultValue: false, helperText: 'The run’s key for this step, the same on every retry.' }),
      toggle('allowErrors', 'Continue on 4xx and 5xx responses', { defaultValue: false }),
      text('errorWhen', 'Fail when the body says', { template: false, placeholder: 'ok = false', helperText: 'For APIs that answer 200 with an error: a body field that is set, or = or != a value.' }),
    ],
    output: obj({
      status: S('number'),
      statusText: S('string'),
      headers: { type: 'object', additionalProperties: { type: 'string' } },
      body: { description: 'Parsed JSON when the response is JSON, otherwise text. Large bodies are stored by reference.' },
    }, ['status', 'headers', 'body']),
  },
  {
    type: 'crm.create', version: 1, label: 'Create CRM record', group: 'Actions', icon: 'briefcase', external: true, partner: true,
    description: 'Creates a deal, contact or company in a connected CRM.',
    ports: OUT,
    settings: [
      field('connection', 'connection', 'CRM', { connection: 'partner', required: true }),
      select('object', 'Record', ['deal', 'contact', 'company'], { defaultValue: 'deal', columnSpan: 6 }),
      select('pipeline', 'Pipeline', [], { source: 'partner.crm.pipelines', columnSpan: 6 }),
      select('stage', 'Stage', [], { source: 'partner.crm.stages', columnSpan: 6 }),
      text('owner', 'Owner', { columnSpan: 6 }),
      text('title', 'Title or name', { required: true }),
      field('code', 'fields', 'More fields', { helperText: 'One name: value per line.', rows: 3 }),
    ],
    output: obj({ id: S('string'), url: S('string'), record: anyObject('The record as the CRM returned it.') }, ['id']),
  },
  {
    type: 'sheets.append', version: 1, label: 'Add row', group: 'Actions', icon: 'sheet', external: true, partner: true,
    description: 'Appends a row to a spreadsheet, such as Google Sheets.',
    ports: OUT,
    settings: [
      field('connection', 'connection', 'Spreadsheet app', { connection: 'partner', required: true }),
      select('spreadsheet', 'Spreadsheet', [], { required: true, source: 'partner.sheets.files', columnSpan: 8 }),
      text('sheet', 'Tab', { defaultValue: 'Sheet1', columnSpan: 4 }),
      text('row', 'Values', { required: true, helperText: 'Comma-separated, in column order.' }),
    ],
    output: obj({ row: S('number', 'The new row’s number.'), range: S('string'), values: list({}) }, ['row', 'values']),
  },
  {
    type: 'task.create', version: 1, label: 'Create task', group: 'Actions', icon: 'list-checks', external: true, partner: true,
    description: 'Creates a task in a connected task app.',
    ports: OUT,
    settings: [
      field('connection', 'connection', 'Task app', { connection: 'partner', required: true }),
      text('title', 'Task', { required: true }),
      text('assignee', 'Assignee', { columnSpan: 6 }),
      text('due', 'Due', { columnSpan: 6, placeholder: '{{form.startDate}}', helperText: 'A date, or a number of days from now.' }),
      textarea('notes', 'Notes', { rows: 3 }),
    ],
    output: obj({ id: S('string'), url: S('string'), due: S(['string', 'null']) }, ['id']),
  },
  {
    type: 'approval.request', version: 1, label: 'Request approval', group: 'Actions', icon: 'user-check', wait: 'approval',
    description: 'Pauses until someone approves or rejects, or the request expires.',
    ports: [
      { id: 'approved', label: 'Approved' },
      { id: 'rejected', label: 'Rejected' },
      { id: 'expired', label: 'Expired' },
    ],
    settings: [
      text('approver', 'Approver', { required: true, placeholder: '{{form.managerEmail}}', helperText: 'An email address or a user ID your app understands.' }),
      textarea('message', 'Request', { rows: 3, placeholder: 'Approve €{{form.amount}} for {{form.employee}}?' }),
      number('timeout', 'Expires after', { min: 1, max: 720, defaultValue: 48, columnSpan: 6 }),
      select('timeoutUnit', 'Unit', [
        'hours',
        { label: 'working hours', value: 'workingHours' },
        { label: 'working days', value: 'workingDays' },
      ], { defaultValue: 'hours', columnSpan: 6 }),
      toggle('links', 'Include approve and reject links', { defaultValue: true }),
      field('decisionForm', 'form', 'Decision form', {
        template: false,
        helperText: 'Questions the approver answers with the decision, such as an adjusted amount or a reason. Their answers are {{<step>.values.<name>}}.',
      }),
      textarea('approvers', 'More approvers', { rows: 2, placeholder: '{{form.financeEmail}}', helperText: 'One per line. With the approver above, everyone who can decide.' }),
      select('rule', 'Decided by', [
        { label: 'Any one approver', value: 'any' },
        { label: 'Every approver', value: 'all' },
        { label: 'A number of approvers', value: 'count' },
      ], { defaultValue: 'any', columnSpan: 6 }),
      number('required', 'Approvals needed', { min: 1, max: 50, defaultValue: 2, columnSpan: 6, helperText: 'For “A number of approvers”.' }),
      number('remindEvery', 'Remind every (hours)', { min: 1, max: 720, columnSpan: 6, helperText: 'Reminds those who haven’t decided.' }),
      number('escalateAfter', 'Escalate after (hours)', { min: 1, max: 720, columnSpan: 6 }),
      text('escalateTo', 'Escalate to', { placeholder: '{{form.directorEmail}}', helperText: 'Someone who can then decide alone.' }),
    ],
    output: obj({
      decision: S('string', undefined, { enum: ['approved', 'rejected', 'expired'] }),
      by: S(['string', 'null'], 'Who decided; null when it expired.'),
      comment: S(['string', 'null']),
      decidedAt: time('When it was decided or expired.'),
      values: anyObject('The approver’s answers to the decision form, by field name; empty without a form or when it expired.'),
      votes: list(obj({ by: S('string'), decision: S('string', undefined, { enum: ['approved', 'rejected'] }), at: time('When they decided.'), comment: S(['string', 'null']) }), 'Each approver’s decision, when the rule needs several.'),
    }, ['decision', 'decidedAt']),
  },

  /* ---------------------------------- AI ---------------------------------- */
  {
    type: 'ai.classify', version: 1, label: 'Classify', group: 'AI', icon: 'bot', external: true,
    description: 'Labels or scores text with a language model on your connection.',
    ports: OUT,
    settings: [
      field('connection', 'connection', 'Model', { connection: 'ai', required: true }),
      textarea('input', 'Text', { required: true }),
      textarea('instructions', 'Instructions', { required: true }),
      select('output', 'Return', [
        { label: 'One of these labels', value: 'label' },
        { label: 'A score from 0 to 100', value: 'score' },
      ], { defaultValue: 'label', columnSpan: 6 }),
      text('labels', 'Labels', { columnSpan: 6, template: false, placeholder: 'Hot, Warm, Cold' }),
    ],
    output: obj({
      value: { description: 'The label, or the score as a number.' },
      reasoning: S('string'),
      tokens: S('number', 'Tokens used, for the host’s metering.'),
    }, ['value', 'tokens']),
  },
  {
    type: 'ai.summarize', version: 1, label: 'Summarize', group: 'AI', icon: 'sparkles', external: true,
    description: 'Condenses long text into a short summary.',
    ports: OUT,
    settings: [
      field('connection', 'connection', 'Model', { connection: 'ai', required: true }),
      textarea('input', 'Text', { required: true }),
      select('length', 'Length', [
        { label: 'One sentence', value: 'sentence' },
        { label: 'A short paragraph', value: 'paragraph' },
        { label: 'Bullet points', value: 'bullets' },
      ], { defaultValue: 'sentence' }),
    ],
    output: obj({ summary: S('string'), tokens: S('number') }, ['summary', 'tokens']),
  },
  {
    type: 'ai.extract', version: 1, label: 'Extract fields', group: 'AI', icon: 'wand', external: true,
    description: 'Pulls structured fields out of free text. The answer is checked against the fields you list.',
    ports: OUT,
    settings: [
      field('connection', 'connection', 'Model', { connection: 'ai', required: true }),
      textarea('input', 'Text', { required: true }),
      textarea('fields', 'Fields', { required: true, template: false, helperText: 'One per line: name: text | number | yes/no | date | list.' }),
    ],
    output: obj({
      fields: anyObject('The extracted values, by the names listed; a missing value is null.'),
      tokens: S('number'),
    }, ['fields', 'tokens']),
  },

  {
    type: 'mcp.call', version: 1, label: 'Call MCP tool', group: 'AI', icon: 'plug', external: true,
    description: 'Calls a tool on an MCP server: another app’s or an AI agent’s. Its answer is data.',
    ports: OUT,
    settings: [
      field('connection', 'connection', 'MCP server', { connection: 'mcp', required: true }),
      text('tool', 'Tool', { required: true, template: false, placeholder: 'search_tickets' }),
      field('code', 'arguments', 'Arguments', { rows: 5, placeholder: '{ "query": "{{form.subject}}" }', helperText: 'A JSON object. Values are JSON-encoded, so they can’t add fields.' }),
    ],
    output: obj({
      text: S('string', 'The tool’s text content, joined.'),
      content: { type: 'array', description: 'The tool’s content blocks, as it sent them.', items: { type: 'object' } },
      structured: S(['object', 'null'], 'The tool’s structured result, when it gives one.'),
    }, ['text', 'content', 'structured']),
  },

  /* ------------------------------ Utilities ------------------------------ */
  {
    type: 'util.set', version: 1, label: 'Set variable', group: 'Utilities', icon: 'braces',
    description: 'Stores a value for later steps as {{vars.<name>}}.',
    ports: OUT,
    settings: [
      text('name', 'Name', { required: true, template: false, placeholder: 'total', columnSpan: 6 }),
      text('value', 'Value', { required: true, columnSpan: 6 }),
    ],
    output: obj({ name: S('string'), value: { description: 'The stored value, also at {{vars.<name>}}.' } }, ['name', 'value']),
  },
  {
    type: 'util.transform', version: 1, label: 'Transform data', group: 'Utilities', icon: 'code',
    description: 'Builds an object from several mapped values.',
    ports: OUT,
    settings: [field('code', 'mapping', 'Fields', { required: true, rows: 6, helperText: 'One name: value per line; each value may use {{ }}.' })],
    output: anyObject('The built object, by the names in the mapping.'),
  },
].map((m) => ({ docsUrl: `${DOCS}${m.type}`, ...m }) as StepManifest);

/** The built-in manifests, by type. */
export const BUILT_IN_STEP_TYPES = BUILT_IN_STEPS.map((m) => m.type);
