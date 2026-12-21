import type { FormSchema } from '@kraftwizard/forms-core';
import { expenseClaim, paymentVoucher, salesInvoice, supplierOnboarding, waterWorksheet } from './exampleSchemas';

/**
 * The forms on the Examples page, one per recipe, in the packages' schema
 * format (internal/prototypes/kraftwizard/forms-examples.html draws the same
 * recipes). Each one renders with the real `<KraftForm>` on the page, opens in
 * the builder, and is checked against core's JSON Schema by
 * `builder/src/templates/schemaDocument.test.ts`.
 */
export interface Recipe {
  /** The file name the recipe's code imports the schema from. */
  file: string;
  schema: FormSchema;
}

export const RECIPES = {
  wizard: {
    file: 'customer-onboarding.form.json',
    schema: {
      id: 'customer-onboarding',
      version: '1.4.0',
      title: 'Customer onboarding',
      description: 'Tell us a little about you and your team so we can set up your workspace. Takes about 3 minutes.',
      fields: [
        {
          id: 'wizard-1',
          type: 'wizard',
          props: { finishLabel: 'Create my workspace' },
          children: [
            {
              id: 's1',
              type: 'wizardStep',
              props: { label: 'About you' },
              children: [
                {
                  id: 'f1',
                  name: 'fullName',
                  type: 'text',
                  props: {
                    label: 'Full name',
                    placeholder: 'Jordan Rivera',
                    required: true,
                    columnSpan: 6,
                  },
                  validation: [
                    { type: 'required', message: 'This field is required' },
                    { type: 'minLength', value: 2, message: 'Use at least 2 characters' },
                  ],
                },
                {
                  id: 'f2',
                  name: 'workEmail',
                  type: 'email',
                  props: {
                    label: 'Work email',
                    placeholder: 'jordan@northwind.io',
                    helperText: 'We\'ll send your workspace invite here.',
                    required: true,
                    columnSpan: 6,
                  },
                  validation: [
                    { type: 'required', message: 'This field is required' },
                    { type: 'email', message: 'Enter a valid email address' },
                  ],
                },
                {
                  id: 'f3',
                  name: 'phone',
                  type: 'phone',
                  props: { label: 'Phone', placeholder: '(555) 012-3456', columnSpan: 6 },
                },
                {
                  id: 'f4',
                  name: 'jobTitle',
                  type: 'text',
                  props: { label: 'Job title', placeholder: 'Head of Operations', columnSpan: 6 },
                },
                {
                  id: 'f5',
                  name: 'role',
                  type: 'radio',
                  props: {
                    label: 'What best describes your role?',
                    layout: 'cards',
                    options: [
                      { value: 'founderExec', label: 'Founder / exec' },
                      { value: 'engineering', label: 'Engineering' },
                      { value: 'productDesign', label: 'Product & design' },
                      { value: 'operations', label: 'Operations' },
                      { value: 'salesMarketing', label: 'Sales & marketing' },
                      { value: 'somethingElse', label: 'Something else' },
                    ],
                    required: true,
                  },
                  validation: [{ type: 'required', message: 'This field is required' }],
                },
              ],
            },
            {
              id: 's2',
              type: 'wizardStep',
              props: { label: 'Your company' },
              children: [
                {
                  id: 'f6',
                  name: 'company',
                  type: 'text',
                  props: {
                    label: 'Company name',
                    placeholder: 'Northwind Labs',
                    required: true,
                    columnSpan: 6,
                  },
                  validation: [{ type: 'required', message: 'This field is required' }],
                },
                {
                  id: 'f7',
                  name: 'website',
                  type: 'url',
                  props: { label: 'Website', placeholder: 'northwind.io', columnSpan: 6 },
                  validation: [{ type: 'url', message: 'Enter a valid URL' }],
                },
                {
                  id: 'f8',
                  name: 'teamSize',
                  type: 'select',
                  props: {
                    label: 'Team size',
                    placeholder: 'Select a range',
                    options: [
                      { value: '1-10', label: '1–10' },
                      { value: '11-50', label: '11–50' },
                      { value: '51-200', label: '51–200' },
                      { value: '201-1-000', label: '201–1,000' },
                      { value: '1-000', label: '1,000+' },
                    ],
                    required: true,
                    columnSpan: 6,
                  },
                  validation: [{ type: 'required', message: 'This field is required' }],
                },
                {
                  id: 'f9',
                  name: 'industry',
                  type: 'select',
                  props: {
                    label: 'Industry',
                    placeholder: 'Select an industry',
                    options: [
                      { value: 'saasSoftware', label: 'SaaS & software' },
                      { value: 'financialServices', label: 'Financial services' },
                      { value: 'healthcare', label: 'Healthcare' },
                      { value: 'education', label: 'Education' },
                      { value: 'retailECommerce', label: 'Retail & e-commerce' },
                      { value: 'other', label: 'Other' },
                    ],
                    columnSpan: 6,
                  },
                },
                {
                  id: 'f10',
                  name: 'securityNeeds',
                  type: 'textarea',
                  props: {
                    label: 'Security & compliance requirements',
                    placeholder: 'SSO, SCIM provisioning, data residency, audit logs…',
                    helperText: 'Only shown to teams with 200+ people.',
                  },
                  conditions: [
                    {
                      when: {
                        field: 'teamSize',
                        operator: 'equals',
                        value: '201-1-000',
                        or: [{ field: 'teamSize', operator: 'equals', value: '1-000' }],
                      },
                      then: { action: 'show' },
                      else: { action: 'hide' },
                    },
                  ],
                },
                {
                  id: 'f11',
                  name: 'goals',
                  type: 'checkboxGroup',
                  props: {
                    label: 'What do you want to automate first?',
                    options: [
                      { value: 'leadCapture', label: 'Lead capture' },
                      { value: 'customerOnboarding', label: 'Customer onboarding' },
                      { value: 'approvals', label: 'Approvals' },
                      { value: 'supportIntake', label: 'Support intake' },
                      { value: 'internalRequests', label: 'Internal requests' },
                    ],
                  },
                },
              ],
            },
            {
              id: 's3',
              type: 'wizardStep',
              props: { label: 'Preferences' },
              children: [
                {
                  id: 'f12',
                  name: 'startDate',
                  type: 'date',
                  props: { label: 'Preferred start date', columnSpan: 6 },
                },
                {
                  id: 'f13',
                  name: 'seats',
                  type: 'number',
                  props: { label: 'How many seats?', placeholder: '25', columnSpan: 6 },
                  validation: [
                    { type: 'min', value: 1, message: 'At least 1 seat' },
                    { type: 'max', value: 500, message: 'Contact sales for 500+' },
                  ],
                },
                {
                  id: 'f14',
                  name: 'currentTools',
                  type: 'rating',
                  props: { label: 'How happy are you with your current tools?' },
                },
                {
                  id: 'f15',
                  name: 'brandAssets',
                  type: 'file',
                  props: {
                    label: 'Brand assets',
                    helperText: 'Logo and colours so your forms look like you. PNG, SVG or PDF up to 10 MB.',
                  },
                },
                {
                  id: 'f16',
                  name: 'productUpdates',
                  type: 'switch',
                  props: {
                    label: 'Send me product updates',
                    text: 'One email a month. Unsubscribe anytime.',
                  },
                },
                {
                  id: 'f17',
                  name: 'terms',
                  type: 'checkbox',
                  props: {
                    label: 'Terms',
                    text: 'I agree to the Terms of Service and Privacy Policy',
                    required: true,
                  },
                  validation: [{ type: 'required', message: 'This field is required' }],
                },
              ],
            },
          ],
        },
      ],
    },
  },
  conditional: {
    file: 'support-request.form.json',
    schema: {
      id: 'support-request',
      version: '1.0.0',
      title: 'Contact support',
      description: 'Tell us what’s going on. Fault reports go straight to the engineer on call.',
      fields: [
        {
          id: 'sr1',
          name: 'fullName',
          type: 'text',
          props: { label: 'Your name', placeholder: 'Jordan Rivera', required: true, columnSpan: 6 },
          validation: [{ type: 'required', message: 'This field is required' }],
        },
        {
          id: 'sr2',
          name: 'email',
          type: 'email',
          props: {
            label: 'Work email',
            placeholder: 'jordan@northwind.io',
            required: true,
            columnSpan: 6,
          },
          validation: [
            { type: 'required', message: 'This field is required' },
            { type: 'email', message: 'Enter a valid email address' },
          ],
        },
        {
          id: 'sr3',
          name: 'topic',
          type: 'radio',
          props: {
            label: 'What do you need help with?',
            layout: 'cards',
            options: [
              { value: 'aQuestion', label: 'A question' },
              { value: 'somethingIsBroken', label: 'Something is broken' },
              { value: 'billing', label: 'Billing' },
              { value: 'somethingElse', label: 'Something else' },
            ],
            required: true,
          },
          validation: [{ type: 'required', message: 'This field is required' }],
        },
        {
          id: 'sr4',
          name: 'product',
          type: 'select',
          props: {
            label: 'Where is it broken?',
            placeholder: 'Choose a product',
            options: [
              { value: 'webApp', label: 'Web app' },
              { value: 'mobileApp', label: 'Mobile app' },
              { value: 'api', label: 'API' },
            ],
            required: true,
            columnSpan: 6,
          },
          validation: [{ type: 'required', message: 'This field is required' }],
          conditions: [
            {
              when: { field: 'topic', operator: 'equals', value: 'somethingIsBroken' },
              then: { action: 'show' },
              else: { action: 'hide' },
            },
          ],
        },
        {
          id: 'sr5',
          name: 'severity',
          type: 'select',
          props: {
            label: 'How bad is it?',
            placeholder: 'Choose one',
            options: [
              { value: 'iCanTWork', label: 'I can’t work' },
              { value: 'itSlowsMeDown', label: 'It slows me down' },
              { value: 'cosmetic', label: 'Cosmetic' },
            ],
            required: true,
            columnSpan: 6,
          },
          validation: [{ type: 'required', message: 'This field is required' }],
          conditions: [
            {
              when: { field: 'topic', operator: 'equals', value: 'somethingIsBroken' },
              then: { action: 'show' },
              else: { action: 'hide' },
            },
          ],
        },
        {
          id: 'sr6',
          name: 'invoiceNumber',
          type: 'text',
          props: {
            label: 'Invoice number',
            placeholder: 'INV-2026-0418',
            helperText: 'Top right of your invoice.',
            required: true,
          },
          validation: [
            { type: 'required', message: 'This field is required' },
            {
              type: 'pattern',
              value: '^INV-\\d{4}-\\d{4}$',
              message: 'Use the format INV-2026-0418',
            },
          ],
          conditions: [
            {
              when: { field: 'topic', operator: 'equals', value: 'billing' },
              then: { action: 'show' },
              else: { action: 'hide' },
            },
          ],
        },
        {
          id: 'sr7',
          name: 'details',
          type: 'textarea',
          props: {
            label: 'Tell us more',
            placeholder: 'What did you expect, and what happened instead?',
            rows: 4,
            required: true,
          },
          validation: [{ type: 'required', message: 'This field is required' }],
        },
        { id: 'submit', type: 'button', props: { label: 'Send request', buttonType: 'submit' } },
      ],
    },
  },
  files: {
    file: 'job-application.form.json',
    schema: {
      id: 'job-application',
      version: '1.0.0',
      title: 'Senior Frontend Engineer',
      description: 'Lisbon or remote in Europe. We reply to every application within a week.',
      fields: [
        {
          id: 'ja1',
          name: 'fullName',
          type: 'text',
          props: { label: 'Full name', placeholder: 'Jordan Rivera', required: true, columnSpan: 6 },
          validation: [{ type: 'required', message: 'This field is required' }],
        },
        {
          id: 'ja2',
          name: 'email',
          type: 'email',
          props: { label: 'Email', placeholder: 'jordan@example.com', required: true, columnSpan: 6 },
          validation: [
            { type: 'required', message: 'This field is required' },
            { type: 'email', message: 'Enter a valid email address' },
          ],
        },
        {
          id: 'ja3',
          name: 'cv',
          type: 'file',
          props: {
            label: 'CV',
            helperText: 'PDF or Word, up to 5 MB.',
            accept: '.pdf,.doc,.docx',
            maxSize: '5MB',
            required: true,
          },
          validation: [{ type: 'required', message: 'This field is required' }],
        },
        {
          id: 'ja4',
          name: 'portfolio',
          type: 'file',
          props: {
            label: 'Work samples',
            helperText: 'Up to three images or PDFs, 10 MB each.',
            accept: 'image/*,.pdf',
            multiple: true,
            maxSize: '10MB',
            maxFiles: 3,
          },
        },
        {
          id: 'ja5',
          name: 'website',
          type: 'url',
          props: { label: 'Portfolio or GitHub', placeholder: 'github.com/jordan' },
          validation: [{ type: 'url', message: 'Enter a web address' }],
        },
        {
          id: 'ja6',
          name: 'note',
          type: 'textarea',
          props: { label: 'Anything else we should know?', rows: 3 },
        },
        {
          id: 'submit',
          type: 'button',
          props: { label: 'Send application', buttonType: 'submit' },
        },
      ],
    },
  },
  nextjs: {
    file: 'contact.form.json',
    schema: {
      id: 'contact',
      version: '1.0.0',
      title: 'Talk to sales',
      description: 'Tell us about your team. We reply within one business day.',
      fields: [
        {
          id: 'c1',
          name: 'fullName',
          type: 'text',
          props: { label: 'Your name', placeholder: 'Jordan Rivera', required: true, columnSpan: 6 },
          validation: [{ type: 'required', message: 'This field is required' }],
        },
        {
          id: 'c2',
          name: 'email',
          type: 'email',
          props: {
            label: 'Work email',
            placeholder: 'jordan@northwind.io',
            required: true,
            columnSpan: 6,
          },
          validation: [
            { type: 'required', message: 'This field is required' },
            { type: 'email', message: 'Enter a valid email address' },
          ],
        },
        {
          id: 'c3',
          name: 'teamSize',
          type: 'select',
          props: {
            label: 'Team size',
            placeholder: 'Choose a range',
            options: [
              { value: '1-10', label: '1–10' },
              { value: '11-50', label: '11–50' },
              { value: '51-200', label: '51–200' },
              { value: '201-1-000', label: '201–1,000' },
              { value: '1-000', label: '1,000+' },
            ],
            columnSpan: 6,
          },
        },
        {
          id: 'c4',
          name: 'phone',
          type: 'phone',
          props: { label: 'Phone', placeholder: '(555) 012-3456', columnSpan: 6 },
        },
        {
          id: 'c5',
          name: 'message',
          type: 'textarea',
          props: {
            label: 'How can we help?',
            placeholder: 'What are you hoping to build?',
            rows: 4,
            required: true,
          },
          validation: [{ type: 'required', message: 'This field is required' }],
        },
        { id: 'submit', type: 'button', props: { label: 'Send message', buttonType: 'submit' } },
      ],
    },
  },
  vite: {
    file: 'newsletter.form.json',
    schema: {
      id: 'newsletter',
      version: '1.0.0',
      title: 'The monthly digest',
      description: 'One email a month about new components and releases. Unsubscribe any time.',
      fields: [
        {
          id: 'n1',
          name: 'email',
          type: 'email',
          props: { label: 'Email', placeholder: 'you@example.com', required: true },
          validation: [
            { type: 'required', message: 'This field is required' },
            { type: 'email', message: 'Enter a valid email address' },
          ],
        },
        {
          id: 'n2',
          name: 'topics',
          type: 'checkboxGroup',
          props: {
            label: 'What do you want to hear about?',
            options: [
              { value: 'releases', label: 'Releases' },
              { value: 'newComponents', label: 'New components' },
              { value: 'guidesAndRecipes', label: 'Guides and recipes' },
            ],
          },
        },
        {
          id: 'n3',
          name: 'format',
          type: 'radio',
          props: {
            label: 'Format',
            options: [{ value: 'html', label: 'HTML' }, { value: 'plainText', label: 'Plain text' }],
          },
        },
        {
          id: 'n4',
          name: 'consent',
          type: 'checkbox',
          props: {
            label: 'Consent',
            text: 'Email me the digest. I can unsubscribe at any time.',
            required: true,
          },
          validation: [{ type: 'required', message: 'This field is required' }],
        },
        { id: 'submit', type: 'button', props: { label: 'Subscribe', buttonType: 'submit' } },
      ],
    },
  },
  saving: {
    file: 'devsummit-registration.form.json',
    schema: {
      id: 'devsummit-registration',
      version: '1.0.0',
      title: 'DevSummit 2026',
      description: 'Lisbon, 12–13 November. We confirm every seat by email.',
      fields: [
        {
          id: 'r1',
          name: 'attendee',
          type: 'text',
          props: { label: 'Full name', placeholder: 'Jordan Rivera', required: true, columnSpan: 6 },
          validation: [{ type: 'required', message: 'This field is required' }],
        },
        {
          id: 'r2',
          name: 'email',
          type: 'email',
          props: { label: 'Email', placeholder: 'jordan@northwind.io', required: true, columnSpan: 6 },
          validation: [
            { type: 'required', message: 'This field is required' },
            { type: 'email', message: 'Enter a valid email address' },
          ],
        },
        {
          id: 'r3',
          name: 'ticket',
          type: 'radio',
          props: {
            label: 'Ticket',
            layout: 'cards',
            options: [
              { value: 'bothDays', label: 'Both days' },
              { value: 'day1Only', label: 'Day 1 only' },
              { value: 'day2Only', label: 'Day 2 only' },
            ],
            required: true,
          },
          validation: [{ type: 'required', message: 'This field is required' }],
        },
        {
          id: 'r4',
          name: 'sessions',
          type: 'checkboxGroup',
          props: {
            label: 'Workshops',
            options: [
              { value: 'accessibleForms', label: 'Accessible forms' },
              { value: 'workflowsInProduction', label: 'Workflows in production' },
              { value: 'designSystems', label: 'Design systems' },
            ],
          },
        },
        {
          id: 'r5',
          name: 'diet',
          type: 'select',
          props: {
            label: 'Dietary needs',
            placeholder: 'None',
            options: [
              { value: 'vegetarian', label: 'Vegetarian' },
              { value: 'vegan', label: 'Vegan' },
              { value: 'glutenFree', label: 'Gluten-free' },
              { value: 'halal', label: 'Halal' },
            ],
            columnSpan: 6,
          },
        },
        { id: 'submit', type: 'button', props: { label: 'Register', buttonType: 'submit' } },
      ],
    },
  },
  server: {
    file: 'signup.form.json',
    schema: {
      id: 'signup',
      version: '1.0.0',
      title: 'Start your trial',
      description: 'Fourteen days, no card needed.',
      fields: [
        {
          id: 'su1',
          name: 'email',
          type: 'email',
          props: { label: 'Work email', placeholder: 'you@company.com', required: true },
          validation: [
            { type: 'required', message: 'This field is required' },
            { type: 'email', message: 'Enter a valid email address' },
          ],
        },
        {
          id: 'su2',
          name: 'plan',
          type: 'radio',
          props: {
            label: 'Plan',
            layout: 'cards',
            options: [{ value: 'pro', label: 'Pro' }, { value: 'team', label: 'Team' }],
            required: true,
          },
          validation: [{ type: 'required', message: 'This field is required' }],
        },
        {
          id: 'su3',
          name: 'company',
          type: 'text',
          props: { label: 'Company', placeholder: 'Northwind Labs', required: true, columnSpan: 6 },
          validation: [{ type: 'required', message: 'This field is required' }],
          conditions: [
            {
              when: { field: 'plan', operator: 'equals', value: 'team' },
              then: { action: 'show' },
              else: { action: 'hide' },
            },
          ],
        },
        {
          id: 'su4',
          name: 'seats',
          type: 'number',
          props: { label: 'Seats', placeholder: '5', min: 2, max: 500, required: true, columnSpan: 6 },
          validation: [
            { type: 'required', message: 'This field is required' },
            { type: 'min', value: 2, message: 'A team has at least 2 seats' },
            { type: 'max', value: 500, message: 'Talk to us about more than 500 seats' },
          ],
          conditions: [
            {
              when: { field: 'plan', operator: 'equals', value: 'team' },
              then: { action: 'show' },
              else: { action: 'hide' },
            },
          ],
        },
        { id: 'submit', type: 'button', props: { label: 'Create account', buttonType: 'submit' } },
      ],
    },
  },
  // Ready-made business forms, longer than a recipe: the schemas live with
  // the other example forms, which the builder's PDF test exports too.
  worksheet: { file: 'water-worksheet.form.json', schema: waterWorksheet },
  invoice: { file: 'invoice.form.json', schema: salesInvoice },
  voucher: { file: 'payment-voucher.form.json', schema: paymentVoucher },
  expenses: { file: 'expense-claim.form.json', schema: expenseClaim },
  supplier: { file: 'supplier-onboarding.form.json', schema: supplierOnboarding },
} satisfies Record<string, Recipe>;

export type RecipeId = keyof typeof RECIPES;
