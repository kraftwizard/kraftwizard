import type { FormSchema } from '@kraftwizard/forms-core';

/**
 * Starter schemas.
 *
 * An empty canvas is the worst first impression a form builder can make: the
 * user has to discover the palette, the properties panel, validation and
 * conditions all at once before seeing anything work. Each template below is
 * chosen to demonstrate one capability beyond "here are some fields" — row
 * layout, conditional logic, validation rules, a multi-step wizard — so that
 * opening one and poking at it teaches the tool.
 *
 * Every field carries a `name`, because a template is also an example of how
 * to write a schema, and one without names teaches the wrong thing.
 */

export interface FormTemplate {
  id: string;
  name: string;
  description: string;
  /** What this template exists to demonstrate. Shown on the card. */
  teaches: string;
  icon: string;
  schema: FormSchema;
}

/**
 * A form a host offers in the designer's template gallery: its own starting
 * points, for its own users.
 */
export interface HostTemplate {
  /** Unique among the host's templates. */
  id: string;
  /** Shown as given: the host's own words, in the host's language. */
  name: string;
  description?: string;
  /** What loading the template puts on the canvas. */
  schema: FormSchema;
}

/**
 * The host's templates, as a list or as a function that fetches them, which
 * the gallery calls the first time it opens.
 */
export type TemplatesSource = HostTemplate[] | (() => Promise<HostTemplate[]>);

const base = (id: string, title: string, fields: FormSchema['fields']): FormSchema => ({
  id,
  version: '1.0.0',
  title,
  fields,
  settings: {},
});

export const templates: FormTemplate[] = [
  {
    id: 'contact',
    name: 'Contact form',
    description: 'Name, email, subject and message with validation.',
    teaches: 'Validation rules and row layout',
    icon: 'mail',
    schema: base('contact', 'Contact us', [
      {
        id: 'c-first',
        name: 'firstName',
        type: 'text',
        props: { label: 'First name', required: true, row: 0, columnSpan: 6 },
        validation: [{ type: 'required', message: 'First name is required' }],
      },
      {
        id: 'c-last',
        name: 'lastName',
        type: 'text',
        props: { label: 'Last name', required: true, row: 0, columnSpan: 6 },
        validation: [{ type: 'required', message: 'Last name is required' }],
      },
      {
        id: 'c-email',
        name: 'email',
        type: 'email',
        props: { label: 'Email', placeholder: 'you@example.com', required: true },
        validation: [
          { type: 'required', message: 'Email is required' },
          { type: 'email', message: 'That does not look like an email address' },
        ],
      },
      {
        id: 'c-subject',
        name: 'subject',
        type: 'select',
        props: {
          label: 'Subject',
          options: [
            { value: 'sales', label: 'Sales' },
            { value: 'support', label: 'Support' },
            { value: 'other', label: 'Something else' },
          ],
        },
      },
      {
        id: 'c-message',
        name: 'message',
        type: 'textarea',
        props: { label: 'Message', rows: 5, required: true },
        validation: [{ type: 'minLength', value: 20, message: 'Please write at least 20 characters' }],
      },
      { id: 'c-submit', type: 'button', props: { label: 'Send message', buttonType: 'submit' } },
    ]),
  },

  {
    id: 'survey',
    name: 'Customer survey',
    description: 'Rating, matrix and a follow-up that only appears for low scores.',
    teaches: 'Conditional logic',
    icon: 'chart',
    schema: base('survey', 'How did we do?', [
      {
        id: 's-rating',
        name: 'rating',
        type: 'rating',
        props: { label: 'Overall, how would you rate us?', max: 5 },
      },
      {
        id: 's-why',
        name: 'whatWentWrong',
        type: 'textarea',
        props: { label: 'Sorry to hear that — what went wrong?', rows: 4 },
        // The whole point of the template: this appears only for 1-3 stars.
        conditions: [
          {
            when: { field: 'rating', operator: 'lte', value: 3 },
            then: { action: 'show' },
            else: { action: 'hide' },
          },
        ],
      },
      {
        id: 's-matrix',
        name: 'aspects',
        type: 'matrix',
        props: {
          label: 'Rate each aspect',
          rows: ['Speed', 'Support', 'Value for money'],
          columns: ['Poor', 'Fair', 'Good', 'Excellent'],
          inputType: 'radio',
        },
      },
      {
        id: 's-recommend',
        name: 'wouldRecommend',
        type: 'switch',
        props: { label: 'Would you recommend us to a colleague?' },
      },
      { id: 's-submit', type: 'button', props: { label: 'Submit feedback', buttonType: 'submit' } },
    ]),
  },

  {
    id: 'signup',
    name: 'Multi-step signup',
    description: 'Three steps: account, profile, preferences.',
    teaches: 'Wizard steps with per-step validation',
    icon: 'steps',
    schema: base('signup', 'Create your account', [
      {
        id: 'w',
        name: 'signup',
        type: 'wizard',
        props: { label: '', showProgress: true, finishLabel: 'Create account' },
        children: [
          {
            id: 'w-1',
            type: 'wizardStep',
            props: { label: 'Account' },
            children: [
              {
                id: 'w-email',
                name: 'email',
                type: 'email',
                props: { label: 'Email', required: true },
                validation: [
                  { type: 'required', message: 'Email is required' },
                  { type: 'email', message: 'Enter a valid email' },
                ],
              },
              {
                id: 'w-password',
                name: 'password',
                type: 'password',
                props: { label: 'Password', required: true },
                validation: [
                  { type: 'required', message: 'Password is required' },
                  { type: 'minLength', value: 8, message: 'At least 8 characters' },
                ],
              },
            ],
          },
          {
            id: 'w-2',
            type: 'wizardStep',
            props: { label: 'Profile' },
            children: [
              { id: 'w-name', name: 'fullName', type: 'text', props: { label: 'Full name' } },
              { id: 'w-company', name: 'company', type: 'text', props: { label: 'Company' } },
              { id: 'w-phone', name: 'phone', type: 'phone', props: { label: 'Phone' } },
            ],
          },
          {
            id: 'w-3',
            type: 'wizardStep',
            props: { label: 'Preferences' },
            children: [
              {
                id: 'w-plan',
                name: 'plan',
                type: 'radioGroup',
                props: {
                  label: 'Plan',
                  options: [
                    { value: 'free', label: 'Free' },
                    { value: 'pro', label: 'Pro' },
                    { value: 'team', label: 'Team' },
                  ],
                },
              },
              {
                id: 'w-seats',
                name: 'seats',
                type: 'number',
                props: { label: 'How many seats?', min: 1 },
                conditions: [
                  {
                    when: { field: 'plan', operator: 'equals', value: 'team' },
                    then: { action: 'show' },
                    else: { action: 'hide' },
                  },
                ],
              },
              {
                id: 'w-news',
                name: 'newsletter',
                type: 'checkbox',
                props: { label: 'Send me product updates' },
              },
            ],
          },
        ],
      },
    ]),
  },

  {
    id: 'application',
    name: 'Job application',
    description: 'Personal details, CV upload and a repeating work-history section.',
    teaches: 'Containers, file upload and repeaters',
    icon: 'briefcase',
    schema: base('application', 'Job application', [
      {
        id: 'a-box',
        type: 'container',
        props: { label: 'About you', border: true, padding: 4 },
        children: [
          {
            id: 'a-name',
            name: 'fullName',
            type: 'text',
            props: { label: 'Full name', required: true, row: 0, columnSpan: 6 },
            validation: [{ type: 'required', message: 'Required' }],
          },
          {
            id: 'a-email',
            name: 'email',
            type: 'email',
            props: { label: 'Email', required: true, row: 0, columnSpan: 6 },
            validation: [{ type: 'email', message: 'Enter a valid email' }],
          },
          { id: 'a-link', name: 'portfolio', type: 'url', props: { label: 'Portfolio or GitHub' } },
        ],
      },
      {
        id: 'a-cv',
        name: 'cv',
        type: 'file',
        props: { label: 'Upload your CV', accept: '.pdf,.doc,.docx' },
      },
      {
        id: 'a-history',
        name: 'workHistory',
        type: 'repeater',
        props: { label: 'Work history', minItems: 1, maxItems: 5 },
        children: [
          { id: 'a-role', name: 'role', type: 'text', props: { label: 'Role' } },
          { id: 'a-employer', name: 'employer', type: 'text', props: { label: 'Employer' } },
          { id: 'a-dates', name: 'dates', type: 'dateRange', props: { label: 'From — to' } },
        ],
      },
      {
        id: 'a-start',
        name: 'availableFrom',
        type: 'date',
        props: { label: 'Available from' },
      },
      { id: 'a-submit', type: 'button', props: { label: 'Apply', buttonType: 'submit' } },
    ]),
  },

  {
    id: 'event',
    name: 'Event registration',
    description: 'Attendee details, session picker and dietary needs.',
    teaches: 'Multi-select and dependent fields',
    icon: 'calendar',
    schema: base('event', 'Register for the conference', [
      {
        id: 'e-name',
        name: 'attendeeName',
        type: 'text',
        props: { label: 'Attendee name', required: true },
        validation: [{ type: 'required', message: 'Required' }],
      },
      {
        id: 'e-email',
        name: 'email',
        type: 'email',
        props: { label: 'Email', required: true },
        validation: [{ type: 'email', message: 'Enter a valid email' }],
      },
      {
        id: 'e-sessions',
        name: 'sessions',
        type: 'multiselect',
        props: {
          label: 'Which sessions will you attend?',
          options: [
            { value: 'keynote', label: 'Keynote' },
            { value: 'workshop', label: 'Hands-on workshop' },
            { value: 'panel', label: 'Panel discussion' },
            { value: 'social', label: 'Evening social' },
          ],
        },
      },
      {
        id: 'e-diet',
        name: 'dietaryRequirements',
        type: 'select',
        props: {
          label: 'Dietary requirements',
          options: [
            { value: 'none', label: 'None' },
            { value: 'vegetarian', label: 'Vegetarian' },
            { value: 'vegan', label: 'Vegan' },
            { value: 'other', label: 'Other' },
          ],
        },
      },
      {
        id: 'e-diet-detail',
        name: 'dietaryDetail',
        type: 'text',
        props: { label: 'Please tell us more' },
        conditions: [
          {
            when: { field: 'dietaryRequirements', operator: 'equals', value: 'other' },
            then: { action: 'show' },
            else: { action: 'hide' },
          },
        ],
      },
      { id: 'e-submit', type: 'button', props: { label: 'Register', buttonType: 'submit' } },
    ]),
  },
];

/** Look up a template by id. */
export function getTemplate(id: string): FormTemplate | undefined {
  return templates.find((t) => t.id === id);
}
