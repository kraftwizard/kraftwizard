import type { FormSchema } from '@kraftwizard/forms-core';

/**
 * The examples.
 *
 * These are the forms people actually build — a B2B demo request, a patient
 * intake, a claim wizard — rather than "Contact Form" and "Survey Form". Two
 * reasons that matters: a visitor recognises their own use case and stops
 * having to imagine it, and each one exercises a capability worth proving
 * (conditional logic, wizard steps, repeaters, computed rows) on realistic
 * rather than toy data.
 *
 * They feed the real `<KraftForm>` renderer, so they are content, not
 * fixtures — edit them to change what the examples demonstrate.
 */

export interface Example {
  id: string;
  title: string;
  /** Who builds this. Shown on the tab. */
  audience: string;
  description: string;
  /** The capability this example exists to demonstrate. */
  teaches: string;
  schema: FormSchema;
}

const demoRequest: FormSchema = {
  id: 'demo-request',
  version: '1.0.0',
  title: 'Book a demo',
  description: 'Tell us a little about your team and we will be in touch within one business day.',
  settings: {},
  fields: [
    {
      id: 'dr-first',
      name: 'firstName',
      type: 'text',
      props: { label: 'First name', placeholder: 'Ada', required: true, columnSpan: 6 },
      validation: [{ type: 'required', message: 'First name is required' }],
    },
    {
      id: 'dr-last',
      name: 'lastName',
      type: 'text',
      props: { label: 'Last name', placeholder: 'Lovelace', required: true, columnSpan: 6 },
      validation: [{ type: 'required', message: 'Last name is required' }],
    },
    {
      id: 'dr-email',
      name: 'workEmail',
      type: 'email',
      props: { label: 'Work email', placeholder: 'ada@company.com', required: true, columnSpan: 7 },
      validation: [
        { type: 'required', message: 'Work email is required' },
        { type: 'email', message: 'Enter a valid email address' },
      ],
    },
    {
      id: 'dr-phone',
      name: 'phone',
      type: 'phone',
      props: { label: 'Phone', helperText: 'Optional', columnSpan: 5 },
    },
    {
      id: 'dr-company',
      name: 'company',
      type: 'text',
      props: { label: 'Company', required: true, columnSpan: 7 },
      validation: [{ type: 'required', message: 'Company is required' }],
    },
    {
      id: 'dr-size',
      name: 'companySize',
      type: 'select',
      props: {
        label: 'Company size',
        columnSpan: 5,
        options: [
          { value: '1-10', label: '1–10' },
          { value: '11-50', label: '11–50' },
          { value: '51-200', label: '51–200' },
          { value: '201-1000', label: '201–1,000' },
          { value: '1000+', label: 'More than 1,000' },
        ],
      },
    },
    {
      id: 'dr-interest',
      name: 'primaryInterest',
      type: 'radio',
      props: {
        label: 'What are you hoping to solve?',
        options: [
          { value: 'internal', label: 'Internal tools and admin forms' },
          { value: 'customer', label: 'Customer-facing forms in our product' },
          { value: 'embed', label: 'Letting our customers build their own forms' },
        ],
      },
    },
    {
      id: 'dr-volume',
      name: 'monthlySubmissions',
      type: 'number',
      props: { label: 'Roughly how many submissions a month?', min: 0, columnSpan: 6 },
      // Only relevant once they have said the forms are customer-facing.
      conditions: [
        {
          when: {
            field: 'primaryInterest',
            operator: 'notEquals',
            value: 'internal',
          },
          then: { action: 'show' },
          else: { action: 'hide' },
        },
      ],
    },
    {
      id: 'dr-notes',
      name: 'notes',
      type: 'textarea',
      props: { label: 'Anything specific you want to see?', rows: 3 },
    },
    {
      id: 'dr-consent',
      name: 'marketingConsent',
      type: 'checkbox',
      props: { label: 'Send me occasional product updates' },
    },
    { id: 'dr-submit', type: 'button', props: { label: 'Request a demo', buttonType: 'submit' } },
  ],
};

const patientIntake: FormSchema = {
  id: 'patient-intake',
  version: '1.0.0',
  title: 'New patient intake',
  description: 'Please complete this before your first appointment.',
  settings: {},
  fields: [
    { id: 'pi-h1', type: 'heading', props: { label: 'Patient details', level: 3 } },
    {
      id: 'pi-name',
      name: 'fullName',
      type: 'text',
      props: { label: 'Full legal name', required: true, columnSpan: 8 },
      validation: [{ type: 'required', message: 'Required' }],
    },
    {
      id: 'pi-dob',
      name: 'dateOfBirth',
      type: 'date',
      props: { label: 'Date of birth', required: true, columnSpan: 4 },
      validation: [{ type: 'required', message: 'Required' }],
    },
    {
      id: 'pi-email',
      name: 'email',
      type: 'email',
      props: { label: 'Email', columnSpan: 6 },
      validation: [{ type: 'email', message: 'Enter a valid email address' }],
    },
    {
      id: 'pi-phone',
      name: 'phone',
      type: 'phone',
      props: { label: 'Mobile number', required: true, columnSpan: 6 },
      validation: [{ type: 'required', message: 'Required' }],
    },
    { id: 'pi-div', type: 'divider', props: {} },
    { id: 'pi-h2', type: 'heading', props: { label: 'Medical history', level: 3 } },
    {
      id: 'pi-conditions',
      name: 'conditions',
      type: 'checkboxGroup',
      props: {
        label: 'Have you ever been diagnosed with any of the following?',
        options: [
          { value: 'asthma', label: 'Asthma' },
          { value: 'diabetes', label: 'Diabetes' },
          { value: 'hypertension', label: 'High blood pressure' },
          { value: 'heart', label: 'Heart disease' },
          { value: 'none', label: 'None of these' },
        ],
      },
    },
    {
      id: 'pi-allergy',
      name: 'hasAllergies',
      type: 'switch',
      props: { label: 'Do you have any known allergies?' },
    },
    {
      id: 'pi-allergy-detail',
      name: 'allergyDetails',
      type: 'textarea',
      props: {
        label: 'Please list them, including your reaction',
        rows: 3,
        helperText: 'Medication, food and environmental allergies.',
      },
      // The reason this example exists: a real conditional a clinic would need.
      conditions: [
        {
          when: { field: 'hasAllergies', operator: 'equals', value: true },
          then: { action: 'show' },
          else: { action: 'hide' },
        },
      ],
    },
    {
      id: 'pi-meds',
      name: 'currentMedications',
      type: 'textarea',
      props: { label: 'Current medications and dosages', rows: 3 },
    },
    { id: 'pi-div2', type: 'divider', props: {} },
    { id: 'pi-h3', type: 'heading', props: { label: 'Emergency contact', level: 3 } },
    {
      id: 'pi-ec-name',
      name: 'emergencyContactName',
      type: 'text',
      props: { label: 'Name', required: true, columnSpan: 5 },
      validation: [{ type: 'required', message: 'Required' }],
    },
    {
      id: 'pi-ec-rel',
      name: 'emergencyContactRelationship',
      type: 'text',
      props: { label: 'Relationship', placeholder: 'Spouse, parent…', columnSpan: 3 },
    },
    {
      id: 'pi-ec-phone',
      name: 'emergencyContactPhone',
      type: 'phone',
      props: { label: 'Phone', required: true, columnSpan: 4 },
      validation: [{ type: 'required', message: 'Required' }],
    },
    {
      id: 'pi-consent',
      name: 'consentToTreat',
      type: 'checkbox',
      props: { label: 'I consent to treatment and confirm the above is accurate', required: true },
      validation: [{ type: 'required', message: 'Consent is required to proceed' }],
    },
    { id: 'pi-submit', type: 'button', props: { label: 'Submit intake form', buttonType: 'submit' } },
  ],
};

const insuranceClaim: FormSchema = {
  id: 'insurance-claim',
  version: '1.0.0',
  title: 'File a claim',
  description: 'Four short steps. You can come back to this later.',
  settings: {},
  fields: [
    {
      id: 'ic-wizard',
      name: 'claimWizard',
      type: 'wizard',
      props: { showProgress: true, finishLabel: 'Submit claim' },
      children: [
        {
          id: 'ic-s1',
          type: 'wizardStep',
          props: { label: 'Policy' },
          children: [
            {
              id: 'ic-policy',
              name: 'policyNumber',
              type: 'text',
              props: { label: 'Policy number', placeholder: 'POL-000000', required: true, columnSpan: 6 },
              validation: [
                { type: 'required', message: 'Policy number is required' },
                { type: 'pattern', value: '^POL-\\d{6}$', message: 'Format: POL- followed by six digits' },
              ],
            },
            {
              id: 'ic-type',
              name: 'claimType',
              type: 'select',
              props: {
                label: 'Type of claim',
                required: true,
                columnSpan: 6,
                options: [
                  { value: 'motor', label: 'Motor' },
                  { value: 'home', label: 'Home' },
                  { value: 'travel', label: 'Travel' },
                  { value: 'health', label: 'Health' },
                ],
              },
              validation: [{ type: 'required', message: 'Choose a claim type' }],
            },
            {
              id: 'ic-holder',
              name: 'policyholderName',
              type: 'text',
              props: { label: 'Policyholder name', required: true },
              validation: [{ type: 'required', message: 'Required' }],
            },
          ],
        },
        {
          id: 'ic-s2',
          type: 'wizardStep',
          props: { label: 'Incident' },
          children: [
            {
              id: 'ic-date',
              name: 'incidentDate',
              type: 'date',
              props: { label: 'When did it happen?', required: true, columnSpan: 6 },
              validation: [{ type: 'required', message: 'Required' }],
            },
            {
              id: 'ic-location',
              name: 'incidentLocation',
              type: 'text',
              props: { label: 'Where?', placeholder: 'Street, town', columnSpan: 6 },
            },
            {
              id: 'ic-desc',
              name: 'incidentDescription',
              type: 'textarea',
              props: { label: 'What happened?', rows: 4, required: true },
              validation: [
                { type: 'required', message: 'Please describe what happened' },
                { type: 'minLength', value: 30, message: 'A little more detail, please — at least 30 characters' },
              ],
            },
            {
              id: 'ic-police',
              name: 'reportedToPolice',
              type: 'switch',
              props: { label: 'Was this reported to the police?' },
            },
            {
              id: 'ic-crime',
              name: 'crimeReference',
              type: 'text',
              props: { label: 'Crime reference number' },
              conditions: [
                {
                  when: { field: 'reportedToPolice', operator: 'equals', value: true },
                  then: { action: 'show' },
                  else: { action: 'hide' },
                },
              ],
            },
          ],
        },
        {
          id: 'ic-s3',
          type: 'wizardStep',
          props: { label: 'Evidence' },
          children: [
            {
              id: 'ic-files',
              name: 'evidence',
              type: 'file',
              props: {
                label: 'Photographs, receipts or reports',
                accept: '.jpg,.jpeg,.png,.pdf',
                multiple: true,
                helperText: 'Up to 10 files. JPG, PNG or PDF.',
              },
            },
            {
              id: 'ic-estimate',
              name: 'estimatedValue',
              type: 'number',
              props: { label: 'Estimated value of the loss', min: 0, columnSpan: 6 },
            },
            {
              id: 'ic-currency',
              name: 'currency',
              type: 'select',
              props: {
                label: 'Currency',
                columnSpan: 6,
                options: [
                  { value: 'gbp', label: 'GBP (£)' },
                  { value: 'usd', label: 'USD ($)' },
                  { value: 'eur', label: 'EUR (€)' },
                ],
              },
            },
          ],
        },
        {
          id: 'ic-s4',
          type: 'wizardStep',
          props: { label: 'Payment' },
          children: [
            {
              id: 'ic-payee',
              name: 'payeeName',
              type: 'text',
              props: { label: 'Account holder name', required: true },
              validation: [{ type: 'required', message: 'Required' }],
            },
            {
              id: 'ic-sort',
              name: 'sortCode',
              type: 'patternFormat',
              props: { label: 'Sort code', format: '##-##-##', placeholder: '00-00-00', columnSpan: 5 },
            },
            {
              id: 'ic-account',
              name: 'accountNumber',
              type: 'text',
              props: { label: 'Account number', columnSpan: 7 },
              validation: [{ type: 'pattern', value: '^\\d{8}$', message: 'Eight digits' }],
            },
            {
              id: 'ic-declare',
              name: 'declaration',
              type: 'checkbox',
              props: {
                label: 'I declare that the information given is true and complete',
                required: true,
              },
              validation: [{ type: 'required', message: 'You must confirm the declaration' }],
            },
          ],
        },
      ],
    },
  ],
};

const employeeOnboarding: FormSchema = {
  id: 'employee-onboarding',
  version: '1.0.0',
  title: 'New starter details',
  description: 'Welcome aboard. We need a few things before your first day.',
  settings: {},
  fields: [
    {
      id: 'eo-personal',
      type: 'panel',
      props: { label: 'About you' },
      children: [
        {
          id: 'eo-name',
          name: 'fullName',
          type: 'text',
          props: { label: 'Full name as it appears on your passport', required: true, columnSpan: 7 },
          validation: [{ type: 'required', message: 'Required' }],
        },
        {
          id: 'eo-preferred',
          name: 'preferredName',
          type: 'text',
          props: { label: 'Preferred name', helperText: 'What we should call you', columnSpan: 5 },
        },
        {
          id: 'eo-email',
          name: 'personalEmail',
          type: 'email',
          props: { label: 'Personal email', required: true, columnSpan: 7 },
          validation: [{ type: 'email', message: 'Enter a valid email address' }],
        },
        {
          id: 'eo-start',
          name: 'startDate',
          type: 'date',
          props: { label: 'Agreed start date', columnSpan: 5 },
        },
      ],
    },
    {
      id: 'eo-role',
      type: 'panel',
      props: { label: 'Role and equipment' },
      children: [
        {
          id: 'eo-dept',
          name: 'department',
          type: 'select',
          props: {
            label: 'Department',
            columnSpan: 6,
            options: [
              { value: 'eng', label: 'Engineering' },
              { value: 'design', label: 'Design' },
              { value: 'sales', label: 'Sales' },
              { value: 'support', label: 'Customer support' },
              { value: 'ops', label: 'Operations' },
            ],
          },
        },
        {
          id: 'eo-laptop',
          name: 'laptopPreference',
          type: 'radio',
          props: {
            label: 'Laptop preference',
            columnSpan: 6,
            options: [
              { value: 'mac', label: 'MacBook Pro' },
              { value: 'linux', label: 'ThinkPad / Linux' },
              { value: 'windows', label: 'Windows' },
            ],
          },
        },
        {
          id: 'eo-access',
          name: 'systemAccess',
          type: 'multiselect',
          props: {
            label: 'Systems you will need on day one',
            options: [
              { value: 'github', label: 'GitHub' },
              { value: 'figma', label: 'Figma' },
              { value: 'crm', label: 'CRM' },
              { value: 'analytics', label: 'Analytics' },
              { value: 'billing', label: 'Billing console' },
            ],
          },
        },
        {
          id: 'eo-accom',
          name: 'needsAccommodations',
          type: 'switch',
          props: { label: 'Do you need any workplace adjustments?' },
        },
        {
          id: 'eo-accom-detail',
          name: 'accommodationDetails',
          type: 'textarea',
          props: {
            label: 'Tell us what would help',
            rows: 3,
            helperText: 'Shared only with People Ops.',
          },
          conditions: [
            {
              when: { field: 'needsAccommodations', operator: 'equals', value: true },
              then: { action: 'show' },
              else: { action: 'hide' },
            },
          ],
        },
      ],
    },
    {
      id: 'eo-docs',
      type: 'panel',
      props: { label: 'Documents' },
      children: [
        {
          id: 'eo-rtw',
          name: 'rightToWork',
          type: 'file',
          props: {
            label: 'Right-to-work document',
            accept: '.pdf,.jpg,.png',
            helperText: 'Passport, visa or share code letter.',
          },
        },
      ],
    },
    {
      id: 'eo-contacts',
      name: 'emergencyContacts',
      type: 'repeater',
      props: { label: 'Emergency contacts', minItems: 1, maxItems: 3 },
      children: [
        // Required in every contact: the store validates each item's fields.
        {
          id: 'eo-c-name',
          name: 'name',
          type: 'text',
          props: { label: 'Name', required: true, columnSpan: 5 },
          validation: [{ type: 'required', message: 'Who should we call?' }],
        },
        { id: 'eo-c-rel', name: 'relationship', type: 'text', props: { label: 'Relationship', columnSpan: 3 } },
        {
          id: 'eo-c-phone',
          name: 'phone',
          type: 'phone',
          props: { label: 'Phone', required: true, columnSpan: 4 },
          validation: [{ type: 'required', message: 'Add a number to reach them on' }],
        },
      ],
    },
    { id: 'eo-submit', type: 'button', props: { label: 'Send to People Ops', buttonType: 'submit' } },
  ],
};

const supportTicket: FormSchema = {
  id: 'support-ticket',
  version: '1.0.0',
  title: 'Contact support',
  description: 'We reply to most tickets within a few hours.',
  settings: {},
  fields: [
    {
      id: 'st-email',
      name: 'email',
      type: 'email',
      props: { label: 'Your email', required: true, columnSpan: 7 },
      validation: [
        { type: 'required', message: 'We need an email to reply to' },
        { type: 'email', message: 'Enter a valid email address' },
      ],
    },
    {
      id: 'st-account',
      name: 'accountId',
      type: 'text',
      props: { label: 'Account ID', helperText: 'Found in Settings → General', columnSpan: 5 },
    },
    {
      id: 'st-area',
      name: 'area',
      type: 'select',
      props: {
        label: 'What is this about?',
        required: true,
        columnSpan: 6,
        options: [
          { value: 'billing', label: 'Billing and invoices' },
          { value: 'bug', label: 'Something is broken' },
          { value: 'howto', label: 'How do I…?' },
          { value: 'feature', label: 'Feature request' },
        ],
      },
      validation: [{ type: 'required', message: 'Pick a category' }],
    },
    {
      id: 'st-severity',
      name: 'severity',
      type: 'radio',
      props: {
        label: 'How badly is this affecting you?',
        columnSpan: 6,
        options: [
          { value: 'blocked', label: 'Completely blocked' },
          { value: 'degraded', label: 'Workaround exists' },
          { value: 'minor', label: 'Minor annoyance' },
        ],
      },
      // Severity only makes sense for a fault report.
      conditions: [
        {
          when: { field: 'area', operator: 'equals', value: 'bug' },
          then: { action: 'show' },
          else: { action: 'hide' },
        },
      ],
    },
    {
      id: 'st-subject',
      name: 'subject',
      type: 'text',
      props: { label: 'Subject', required: true },
      validation: [{ type: 'required', message: 'A short summary helps us route this' }],
    },
    {
      id: 'st-body',
      name: 'description',
      type: 'textarea',
      props: {
        label: 'What happened?',
        rows: 5,
        helperText: 'Steps to reproduce, what you expected, what you saw instead.',
      },
    },
    {
      id: 'st-attach',
      name: 'attachments',
      type: 'file',
      props: { label: 'Screenshots or logs', accept: '.png,.jpg,.txt,.log', multiple: true },
    },
    { id: 'st-submit', type: 'button', props: { label: 'Open ticket', buttonType: 'submit' } },
  ],
};

const customerFeedback: FormSchema = {
  id: 'customer-feedback',
  version: '1.0.0',
  title: 'How are we doing?',
  description: 'Two minutes, and it genuinely changes what we build next.',
  settings: {},
  fields: [
    {
      id: 'cf-nps',
      name: 'recommendScore',
      type: 'rating',
      props: {
        label: 'How likely are you to recommend us to a colleague?',
        max: 10,
        helperText: '1 = not at all, 10 = extremely likely',
      },
    },
    {
      id: 'cf-detractor',
      name: 'whatWentWrong',
      type: 'textarea',
      props: { label: 'What is getting in the way?', rows: 3 },
      conditions: [
        {
          when: { field: 'recommendScore', operator: 'lte', value: 6 },
          then: { action: 'show' },
          else: { action: 'hide' },
        },
      ],
    },
    {
      id: 'cf-promoter',
      name: 'whatWorksWell',
      type: 'textarea',
      props: { label: 'What works well for you?', rows: 3 },
      conditions: [
        {
          when: { field: 'recommendScore', operator: 'gte', value: 9 },
          then: { action: 'show' },
          else: { action: 'hide' },
        },
      ],
    },
    {
      id: 'cf-matrix',
      name: 'aspects',
      type: 'matrix',
      props: {
        label: 'Rate each part of the product',
        rows: ['Ease of use', 'Reliability', 'Speed', 'Support', 'Value for money'],
        columns: ['Poor', 'Fair', 'Good', 'Excellent'],
        inputType: 'radio',
      },
    },
    {
      id: 'cf-features',
      name: 'mostUsed',
      type: 'checkboxGroup',
      props: {
        label: 'Which parts do you use most?',
        options: [
          { value: 'designer', label: 'The visual designer' },
          { value: 'renderer', label: 'The JSON renderer' },
          { value: 'validation', label: 'Validation rules' },
          { value: 'conditional', label: 'Conditional logic' },
          { value: 'themes', label: 'Theming' },
        ],
      },
    },
    {
      id: 'cf-followup',
      name: 'happyToTalk',
      type: 'checkbox',
      props: { label: 'I am happy to be contacted about this feedback' },
    },
    {
      id: 'cf-email',
      name: 'email',
      type: 'email',
      props: { label: 'Email', columnSpan: 6 },
      conditions: [
        {
          when: { field: 'happyToTalk', operator: 'equals', value: true },
          then: { action: 'show' },
          else: { action: 'hide' },
        },
      ],
    },
    { id: 'cf-submit', type: 'button', props: { label: 'Send feedback', buttonType: 'submit' } },
  ],
};

/**
 * A water microbiology worksheet, made up for this site: an invented
 * laboratory, document number and wording, not any real laboratory's
 * controlled form. It shows what a bench sheet needs: a document header and
 * footer, fixed rows of volumes and dilutions, counts entered per row, results
 * the row works out with their units, an average in the footer, and a
 * decision that asks for an action only when the sample fails.
 */
export const waterWorksheet: FormSchema = {
  id: 'water-microbiology-worksheet',
  version: '1.0.0',
  title: 'Water microbiology worksheet',
  description: 'Membrane filtration and plate counts for a drinking-water sample.',
  document: {
    number: 'NWL-MB-WS-12',
    revision: '3',
    issued: '2026',
    header: 'Northfield Water Laboratory · Microbiology',
    footer: 'Example form for KraftWizard Forms. Not a real laboratory’s controlled document.',
  },
  settings: {},
  fields: [
    {
      id: 'ww-sample',
      type: 'panel',
      props: { label: 'Sample' },
      children: [
        {
          id: 'ww-id',
          name: 'sampleId',
          type: 'text',
          props: { label: 'Sample ID', required: true, placeholder: 'W-26-0418', columnSpan: 4 },
          validation: [
            { type: 'required', message: 'Every sheet belongs to a sample' },
            { type: 'pattern', value: '^W-\\d{2}-\\d{4}$', message: 'Use the format W-YY-NNNN' },
          ],
        },
        {
          id: 'ww-source',
          name: 'source',
          type: 'select',
          props: {
            label: 'Source',
            required: true,
            columnSpan: 4,
            options: [
              { value: 'treated', label: 'Treated drinking water' },
              { value: 'well', label: 'Private well' },
              { value: 'pool', label: 'Swimming pool' },
              { value: 'ice', label: 'Ice' },
            ],
          },
          validation: [{ type: 'required', message: 'Pick the source' }],
        },
        { id: 'ww-collected', name: 'collectedOn', type: 'date', props: { label: 'Collected', required: true, columnSpan: 4 }, validation: [{ type: 'required', message: 'Set the collection date' }] },
        { id: 'ww-temp', name: 'receiptTemperature', type: 'number', props: { label: 'Temperature on receipt', unit: '°C', decimals: 1, columnSpan: 4, min: -5, max: 40 } },
        { id: 'ww-chlorine', name: 'freeChlorine', type: 'number', props: { label: 'Free chlorine', unit: 'mg/L', decimals: 2, columnSpan: 4, min: 0 } },
        { id: 'ww-batch', name: 'mediaBatch', type: 'text', props: { label: 'Media batch', placeholder: 'MB-2611', columnSpan: 4 } },
        {
          id: 'ww-warm',
          type: 'alert',
          props: {
            label: 'Received warm',
            alertType: 'warning',
            content: 'Above 10 °C on receipt. Note it in the remarks, and report the result as indicative.',
          },
          conditions: [{ when: { field: 'receiptTemperature', operator: 'gt', value: 10 }, then: { action: 'show' }, else: { action: 'hide' } }],
        },
      ],
    },
    {
      id: 'ww-mf',
      name: 'membraneFiltration',
      type: 'table',
      props: {
        label: 'Coliforms and E. coli, membrane filtration',
        columns: [
          { id: 'volume', header: 'Volume filtered', kind: 'readOnly', type: 'number', unit: 'mL' },
          { id: 'coliforms', header: 'Coliforms', type: 'number', width: '110px' },
          { id: 'ecoli', header: 'E. coli', type: 'number', width: '110px' },
          { id: 'coliformsPer100', header: 'Coliforms', kind: 'computed', width: '100px', expression: 'coliforms * 100 / volume', decimals: 0, total: 'avg' },
          { id: 'ecoliPer100', header: 'E. coli', kind: 'computed', width: '100px', expression: 'ecoli * 100 / volume', decimals: 0, total: 'avg' },
        ],
        columnGroups: [
          { header: 'Volume filtered', span: 1, rowSpan: 2 },
          { header: 'Colonies counted', span: 2 },
          { header: 'Per 100 mL', span: 2 },
        ],
        fixedRows: [{ volume: 100 }, { volume: 50 }, { volume: 10 }],
        totalLabel: 'Average',
      },
    },
    {
      id: 'ww-plate',
      name: 'plateCounts',
      type: 'table',
      props: {
        label: 'Plate counts, 1 mL pour plates',
        columns: [
          { id: 'dilution', header: 'Dilution', kind: 'readOnly', type: 'number' },
          { id: 'at22', header: '22 °C', type: 'number', width: '110px' },
          { id: 'at36', header: '36 °C', type: 'number', width: '110px' },
          { id: 'cfu22', header: '22 °C', kind: 'computed', width: '100px', expression: 'at22 / dilution', decimals: 0, total: 'avg' },
          { id: 'cfu36', header: '36 °C', kind: 'computed', width: '100px', expression: 'at36 / dilution', decimals: 0, total: 'avg' },
        ],
        columnGroups: [
          { header: 'Dilution', span: 1, rowSpan: 2 },
          { header: 'Colonies counted', span: 2 },
          { header: 'cfu per mL', span: 2 },
        ],
        fixedRows: [{ dilution: 1 }, { dilution: 0.1 }],
        totalLabel: 'Average',
      },
    },
    {
      id: 'ww-result',
      type: 'panel',
      props: { label: 'Result' },
      children: [
        {
          id: 'ww-pass',
          name: 'meetsStandard',
          type: 'radio',
          props: {
            label: 'Does the sample meet the drinking-water standard?',
            required: true,
            options: [
              { value: 'yes', label: 'Yes: no E. coli or coliforms in 100 mL' },
              { value: 'no', label: 'No' },
            ],
          },
          validation: [{ type: 'required', message: 'Record the result' }],
        },
        {
          id: 'ww-action',
          name: 'actionTaken',
          type: 'textarea',
          props: { label: 'Action taken', rows: 3, required: true, placeholder: 'Who was told, when, and the resample reference' },
          validation: [{ type: 'required', message: 'A failed sample needs its action recorded' }],
          conditions: [{ when: { field: 'meetsStandard', operator: 'equals', value: 'no' }, then: { action: 'show' }, else: { action: 'hide' } }],
        },
        {
          id: 'ww-controls',
          name: 'controls',
          type: 'checkboxGroup',
          props: {
            label: 'Controls',
            options: [
              { value: 'positive', label: 'Positive control grew as expected' },
              { value: 'negative', label: 'Negative control showed no growth' },
            ],
          },
        },
        { id: 'ww-remarks', name: 'remarks', type: 'textarea', props: { label: 'Remarks', rows: 2 } },
        { id: 'ww-analyst', name: 'analyst', type: 'text', props: { label: 'Analysed by', required: true, columnSpan: 6 }, validation: [{ type: 'required', message: 'Record who did the analysis' }] },
        { id: 'ww-checked', name: 'checkedBy', type: 'text', props: { label: 'Checked by', columnSpan: 6 } },
      ],
    },
    { id: 'ww-submit', type: 'button', props: { label: 'Save worksheet', buttonType: 'submit' } },
  ],
};

/**
 * A sales invoice.
 *
 * The arithmetic is the point: each line's amount is worked out in its row,
 * the footer totals them, the subtotal sums the column, and `total` depends
 * on `taxAmount`, so the chain has to settle in the right order.
 */
export const salesInvoice: FormSchema = {
  id: 'sales-invoice',
  version: '1.0.0',
  title: 'Invoice',
  description: 'Raise an invoice against a customer purchase order.',
  settings: {},
  fields: [
    {
      id: 'inv-meta',
      type: 'panel',
      props: { label: 'Invoice details' },
      children: [
        {
          id: 'inv-number',
          name: 'invoiceNumber',
          type: 'text',
          props: { label: 'Invoice number', required: true, placeholder: 'INV-2026-0001', columnSpan: 4 },
          validation: [
            { type: 'required', message: 'An invoice needs a number' },
            { type: 'pattern', value: '^INV-\\d{4}-\\d{4}$', message: 'Use the format INV-YYYY-NNNN' },
          ],
        },
        { id: 'inv-date', name: 'issueDate', type: 'date', props: { label: 'Issue date', required: true, columnSpan: 4 }, validation: [{ type: 'required', message: 'Set the issue date' }] },
        { id: 'inv-due', name: 'dueDate', type: 'date', props: { label: 'Due date', columnSpan: 4 } },
        {
          id: 'inv-terms',
          name: 'paymentTerms',
          type: 'select',
          props: {
            label: 'Payment terms',
            columnSpan: 4,
            options: [
              { value: 'net7', label: 'Net 7' },
              { value: 'net14', label: 'Net 14' },
              { value: 'net30', label: 'Net 30' },
              { value: 'net60', label: 'Net 60' },
              { value: 'receipt', label: 'Due on receipt' },
            ],
          },
        },
        { id: 'inv-po', name: 'purchaseOrder', type: 'text', props: { label: 'Customer PO number', columnSpan: 4 } },
        {
          id: 'inv-currency',
          name: 'currency',
          type: 'select',
          defaultValue: 'USD',
          props: {
            label: 'Currency',
            columnSpan: 4,
            options: [
              { value: 'USD', label: 'USD ($)' },
              { value: 'EUR', label: 'EUR (€)' },
              { value: 'GBP', label: 'GBP (£)' },
              { value: 'INR', label: 'INR (₹)' },
            ],
          },
        },
      ],
    },
    {
      id: 'inv-bill',
      type: 'panel',
      props: { label: 'Bill to' },
      children: [
        { id: 'inv-cust', name: 'customerName', type: 'text', props: { label: 'Customer', required: true, columnSpan: 7 }, validation: [{ type: 'required', message: 'Who is being billed?' }] },
        { id: 'inv-vat', name: 'customerVatNumber', type: 'text', props: { label: 'Tax ID', columnSpan: 5 } },
        { id: 'inv-email', name: 'billingEmail', type: 'email', props: { label: 'Billing email', required: true, columnSpan: 7 }, validation: [{ type: 'required', message: 'An invoice needs somewhere to go' }, { type: 'email', message: 'Enter a valid email address' }] },
        { id: 'inv-phone', name: 'billingPhone', type: 'phone', props: { label: 'Phone', columnSpan: 5 } },
        { id: 'inv-addr', name: 'billingAddress', type: 'textarea', props: { label: 'Billing address', rows: 3 } },
        { id: 'inv-country', name: 'billingCountry', type: 'text', props: { label: 'Country', columnSpan: 6 } },
        { id: 'inv-postcode', name: 'billingPostcode', type: 'text', props: { label: 'ZIP or postal code', columnSpan: 6 } },
      ],
    },
    {
      id: 'inv-lines',
      name: 'lineItems',
      type: 'table',
      props: {
        label: 'Line items',
        allowAdd: true,
        allowDelete: true,
        minRows: 1,
        maxRows: 25,
        columns: [
          { id: 'description', header: 'Description', type: 'text', required: true },
          { id: 'quantity', header: 'Qty', type: 'number', width: '80px', required: true },
          { id: 'unitPrice', header: 'Unit price', type: 'number', width: '110px', decimals: 2, required: true },
          { id: 'amount', header: 'Amount', kind: 'computed', expression: 'quantity * unitPrice', width: '120px', decimals: 2, total: 'sum' },
        ],
        totalLabel: 'Subtotal',
      },
    },
    {
      id: 'inv-totals',
      type: 'panel',
      props: { label: 'Totals' },
      children: [
        {
          id: 'inv-subtotal',
          name: 'subtotal',
          type: 'number',
          props: { label: 'Subtotal', columnSpan: 6, decimals: 2, displayOnly: true },
          computed: { expression: 'round(sumOf(lineItems, "amount"), 2)', blankWhen: ['lineItems.amount'] },
        },
        { id: 'inv-taxrate', name: 'taxRate', type: 'number', defaultValue: 8, props: { label: 'Sales tax rate', unit: '%', columnSpan: 6, min: 0, max: 100, decimals: 2 } },
        {
          id: 'inv-tax',
          name: 'taxAmount',
          type: 'number',
          props: { label: 'Sales tax', columnSpan: 6, decimals: 2, displayOnly: true },
          computed: { expression: 'taxExempt ? 0 : round(subtotal * taxRate / 100, 2)', blankWhen: ['subtotal'] },
        },
        { id: 'inv-discount', name: 'discount', type: 'number', defaultValue: 0, props: { label: 'Discount', columnSpan: 6, min: 0, decimals: 2 } },
        { id: 'inv-shipping', name: 'shipping', type: 'number', defaultValue: 0, props: { label: 'Shipping', columnSpan: 6, min: 0, decimals: 2 } },
        {
          id: 'inv-total',
          name: 'total',
          type: 'number',
          props: { label: 'Total due', columnSpan: 6, decimals: 2, displayOnly: true },
          // Depends on a computed field, so the chain has to settle in order.
          computed: { expression: 'round(subtotal + taxAmount - discount + shipping, 2)', blankWhen: ['subtotal'] },
        },
      ],
    },
    { id: 'inv-notes', name: 'notes', type: 'textarea', props: { label: 'Notes', rows: 3, placeholder: 'Bank details, remittance instructions, thank-you note…' } },
    {
      id: 'inv-exempt',
      name: 'taxExempt',
      type: 'checkbox',
      props: { label: 'The customer is exempt from sales tax' },
    },
    {
      id: 'inv-exempt-note',
      type: 'alert',
      props: {
        label: 'Tax exempt',
        alertType: 'info',
        content: 'Keep the customer’s exemption certificate on file, and quote its number in the notes.',
      },
      conditions: [
        { when: { field: 'taxExempt', operator: 'equals', value: true }, then: { action: 'show' }, else: { action: 'hide' } },
      ],
    },
    { id: 'inv-submit', type: 'button', props: { label: 'Issue invoice', buttonType: 'submit' } },
  ],
};

/**
 * A payment voucher — the internal authorisation that releases a payment.
 *
 * Approval forms are mostly conditionals: the payee block changes shape with
 * the method, and the second approver only appears above a threshold.
 */
export const paymentVoucher: FormSchema = {
  id: 'payment-voucher',
  version: '1.0.0',
  title: 'Payment voucher',
  description: 'Internal authorisation to release a payment.',
  settings: {},
  fields: [
    {
      id: 'pv-head',
      type: 'panel',
      props: { label: 'Voucher' },
      children: [
        { id: 'pv-no', name: 'voucherNumber', type: 'text', props: { label: 'Voucher number', required: true, placeholder: 'PV-0001', columnSpan: 4 }, validation: [{ type: 'required', message: 'A voucher needs a number' }] },
        { id: 'pv-date', name: 'voucherDate', type: 'date', props: { label: 'Date raised', required: true, columnSpan: 4 }, validation: [{ type: 'required', message: 'Set the date raised' }] },
        { id: 'pv-due', name: 'paymentDate', type: 'date', props: { label: 'Payment date', columnSpan: 4 } },
        {
          id: 'pv-type',
          name: 'voucherType',
          type: 'radio',
          props: {
            label: 'Type',
            columnSpan: 6,
            options: [
              { value: 'supplier', label: 'Supplier invoice' },
              { value: 'expense', label: 'Staff expense' },
              { value: 'advance', label: 'Advance / float' },
              { value: 'refund', label: 'Customer refund' },
            ],
          },
          validation: [{ type: 'required', message: 'Pick a voucher type' }],
        },
        {
          id: 'pv-cost',
          name: 'costCentre',
          type: 'select',
          props: {
            label: 'Cost centre',
            columnSpan: 6,
            required: true,
            options: [
              { value: 'ops', label: 'Operations' },
              { value: 'eng', label: 'Engineering' },
              { value: 'sales', label: 'Sales & marketing' },
              { value: 'admin', label: 'Administration' },
              { value: 'lab', label: 'Laboratory' },
            ],
          },
          validation: [{ type: 'required', message: 'Every payment is charged somewhere' }],
        },
      ],
    },
    {
      id: 'pv-payee',
      type: 'panel',
      props: { label: 'Payee' },
      children: [
        { id: 'pv-name', name: 'payeeName', type: 'text', props: { label: 'Pay to', required: true, columnSpan: 7 }, validation: [{ type: 'required', message: 'Who is being paid?' }] },
        { id: 'pv-ref', name: 'invoiceReference', type: 'text', props: { label: 'Invoice / claim reference', columnSpan: 5 } },
        {
          id: 'pv-method',
          name: 'paymentMethod',
          type: 'radio',
          props: {
            label: 'Method',
            options: [
              { value: 'transfer', label: 'Bank transfer' },
              { value: 'cheque', label: 'Cheque' },
              { value: 'card', label: 'Company card' },
              { value: 'cash', label: 'Petty cash' },
            ],
          },
          validation: [{ type: 'required', message: 'Pick a payment method' }],
        },
        {
          id: 'pv-bank',
          name: 'bankAccountName',
          type: 'text',
          props: { label: 'Account name', columnSpan: 6 },
          conditions: [{ when: { field: 'paymentMethod', operator: 'equals', value: 'transfer' }, then: { action: 'show' }, else: { action: 'hide' } }],
        },
        {
          id: 'pv-routing',
          name: 'routingNumber',
          type: 'patternFormat',
          props: { label: 'Routing number', format: '#########', columnSpan: 3 },
          conditions: [{ when: { field: 'paymentMethod', operator: 'equals', value: 'transfer' }, then: { action: 'show' }, else: { action: 'hide' } }],
        },
        {
          id: 'pv-acct',
          name: 'accountNumber',
          type: 'text',
          props: { label: 'Account number', columnSpan: 3 },
          validation: [{ type: 'pattern', value: '^\\d{4,17}$', message: 'Use 4 to 17 digits' }],
          conditions: [{ when: { field: 'paymentMethod', operator: 'equals', value: 'transfer' }, then: { action: 'show' }, else: { action: 'hide' } }],
        },
        {
          id: 'pv-cheque',
          name: 'chequeNumber',
          type: 'text',
          props: { label: 'Cheque number', columnSpan: 6 },
          conditions: [{ when: { field: 'paymentMethod', operator: 'equals', value: 'cheque' }, then: { action: 'show' }, else: { action: 'hide' } }],
        },
      ],
    },
    {
      id: 'pv-amounts',
      type: 'panel',
      props: { label: 'Amount' },
      children: [
        {
          id: 'pv-currency',
          name: 'currency',
          type: 'select',
          defaultValue: 'USD',
          props: {
            label: 'Currency',
            columnSpan: 4,
            options: [
              { value: 'USD', label: 'USD ($)' },
              { value: 'EUR', label: 'EUR (€)' },
              { value: 'GBP', label: 'GBP (£)' },
            ],
          },
        },
        { id: 'pv-gross', name: 'grossAmount', type: 'number', defaultValue: 0, props: { label: 'Gross amount', required: true, columnSpan: 4, min: 0 }, validation: [{ type: 'required', message: 'Enter the gross amount' }] },
        { id: 'pv-withheld', name: 'taxWithheld', type: 'number', defaultValue: 0, props: { label: 'Tax withheld', columnSpan: 4, min: 0 } },
        {
          id: 'pv-net',
          name: 'netPayable',
          type: 'number',
          props: { label: 'Net payable', columnSpan: 6, decimals: 2, displayOnly: true, helperText: 'Gross less any tax withheld.' },
          computed: { expression: 'round(grossAmount - taxWithheld, 2)', blankWhen: ['grossAmount'] },
        },
        { id: 'pv-budget', name: 'budgetLine', type: 'text', props: { label: 'Budget line', columnSpan: 6 } },
        { id: 'pv-desc', name: 'description', type: 'textarea', props: { label: 'What is this for?', rows: 3, required: true }, validation: [{ type: 'required', message: 'Describe what is being paid for' }] },
        { id: 'pv-docs', name: 'supportingDocuments', type: 'file', props: { label: 'Supporting documents', multiple: true, accept: '.pdf,.jpg,.png', helperText: 'Invoice, receipt or claim form.' } },
      ],
    },
    {
      id: 'pv-approval',
      type: 'panel',
      props: { label: 'Authorisation' },
      children: [
        { id: 'pv-by', name: 'raisedBy', type: 'text', props: { label: 'Raised by', required: true, columnSpan: 6 }, validation: [{ type: 'required', message: 'Record who raised this' }] },
        { id: 'pv-checked', name: 'checkedBy', type: 'text', props: { label: 'Checked by', columnSpan: 6 } },
        { id: 'pv-approver', name: 'approvedBy', type: 'text', props: { label: 'Approved by', required: true, columnSpan: 6 }, validation: [{ type: 'required', message: 'A payment needs an approver' }] },
        {
          id: 'pv-second',
          name: 'secondApprover',
          type: 'text',
          props: { label: 'Second approver', columnSpan: 6, helperText: 'Required above 10,000.' },
          // Dual authorisation above a threshold — a numeric condition on
          // another field's value.
          conditions: [
            { when: { field: 'grossAmount', operator: 'gt', value: 10000 }, then: { action: 'show' }, else: { action: 'hide' } },
          ],
        },
        { id: 'pv-sign', name: 'signature', type: 'signature', props: { label: 'Authorising signature' } },
        {
          id: 'pv-confirm',
          name: 'confirmed',
          type: 'checkbox',
          props: { label: 'I confirm the goods or services were received and the amount is correct' },
          validation: [{ type: 'required', message: 'Confirmation is required before release' }],
        },
      ],
    },
    { id: 'pv-submit', type: 'button', props: { label: 'Submit for payment', buttonType: 'submit' } },
  ],
};

const show = (field: string, operator: 'equals' | 'notEquals' | 'gt' | 'lt', value: unknown) => [
  { when: { field, operator, value }, then: { action: 'show' as const }, else: { action: 'hide' as const } },
];

/**
 * A travel and expense claim, as a three-step wizard: who and why, the
 * expenses themselves, then what is owed. Each expense line and the mileage
 * work out their amounts, receipts are asked for only above the threshold, and
 * the net figure says whether the company pays the employee or the other way
 * round.
 */
export const expenseClaim: FormSchema = {
  id: 'expense-claim',
  version: '1.0.0',
  title: 'Expense claim',
  description: 'Claim back what you spent on company business. Itemised receipts are needed for anything over $75.',
  settings: {},
  fields: [
    {
      id: 'ec-wizard',
      type: 'wizard',
      props: { label: 'Your claim', finishLabel: 'Submit claim' },
      children: [
        {
          id: 'ec-step-who',
          type: 'wizardStep',
          props: { label: 'Trip' },
          children: [
            { id: 'ec-name', name: 'employeeName', type: 'text', props: { label: 'Your name', required: true, columnSpan: 6 }, validation: [{ type: 'required', message: 'Enter your name' }] },
            {
              id: 'ec-id',
              name: 'employeeId',
              type: 'text',
              props: { label: 'Employee ID', required: true, placeholder: 'E-10422', columnSpan: 6 },
              validation: [
                { type: 'required', message: 'Enter your employee ID' },
                { type: 'pattern', value: '^E-\\d{5}$', message: 'Use the format E-NNNNN' },
              ],
            },
            {
              id: 'ec-dept',
              name: 'department',
              type: 'select',
              props: {
                label: 'Department',
                required: true,
                columnSpan: 6,
                options: [
                  { value: 'sales', label: 'Sales' },
                  { value: 'eng', label: 'Engineering' },
                  { value: 'ops', label: 'Operations' },
                  { value: 'finance', label: 'Finance' },
                  { value: 'people', label: 'People' },
                ],
              },
              validation: [{ type: 'required', message: 'Pick your department' }],
            },
            { id: 'ec-project', name: 'projectCode', type: 'text', props: { label: 'Project code', helperText: 'If the trip is billable to a client.', columnSpan: 6 } },
            { id: 'ec-dates', name: 'tripDates', type: 'dateRange', props: { label: 'Trip dates', required: true }, validation: [{ type: 'required', message: 'Set the trip dates' }] },
            { id: 'ec-purpose', name: 'purpose', type: 'textarea', props: { label: 'Purpose of the trip', rows: 2, required: true, placeholder: 'Customer visit, conference, site audit…' }, validation: [{ type: 'required', message: 'Say what the trip was for' }] },
          ],
        },
        {
          id: 'ec-step-expenses',
          type: 'wizardStep',
          props: { label: 'Expenses' },
          children: [
            {
              id: 'ec-lines',
              name: 'expenses',
              type: 'table',
              props: {
                label: 'What you spent',
                allowAdd: true,
                allowDelete: true,
                minRows: 1,
                maxRows: 40,
                columns: [
                  { id: 'date', header: 'Date', type: 'date', width: '150px', required: true },
                  {
                    id: 'category',
                    header: 'Category',
                    type: 'select',
                    width: '150px',
                    required: true,
                    options: [
                      { value: 'air', label: 'Air and rail' },
                      { value: 'hotel', label: 'Hotel' },
                      { value: 'meals', label: 'Meals' },
                      { value: 'ground', label: 'Taxi and parking' },
                      { value: 'other', label: 'Other' },
                    ],
                  },
                  { id: 'detail', header: 'Details', type: 'text' },
                  { id: 'amount', header: 'Amount', type: 'number', unit: 'USD', decimals: 2, width: '130px', required: true, total: 'sum' },
                ],
                totalLabel: 'Total',
              },
            },
            { id: 'ec-own-car', name: 'usedOwnCar', type: 'switch', props: { label: 'I drove my own car' } },
            {
              id: 'ec-miles',
              name: 'miles',
              type: 'number',
              props: { label: 'Business miles', min: 0, unit: 'mi', columnSpan: 6, required: true },
              validation: [{ type: 'required', message: 'Enter the miles driven' }],
              conditions: show('usedOwnCar', 'equals', true),
            },
            {
              id: 'ec-mileage',
              name: 'mileage',
              type: 'number',
              props: { label: 'Mileage allowance', unit: 'USD', decimals: 2, displayOnly: true, helperText: 'At $0.70 a mile.', columnSpan: 6 },
              computed: { expression: 'round(miles * 0.70, 2)', blankWhen: ['miles'] },
              conditions: show('usedOwnCar', 'equals', true),
            },
            {
              id: 'ec-expenses-total',
              name: 'expensesTotal',
              type: 'number',
              props: { label: 'Expenses total', unit: 'USD', decimals: 2, displayOnly: true },
              computed: { expression: 'round(sumOf(expenses, "amount"), 2)', blankWhen: ['expenses.amount'] },
            },
            {
              id: 'ec-receipts',
              name: 'receipts',
              type: 'file',
              props: { label: 'Receipts', multiple: true, accept: '.pdf,.jpg,.jpeg,.png', required: true, helperText: 'One file per receipt, or a single PDF of them all.' },
              validation: [{ type: 'required', message: 'Claims over $75 need receipts' }],
              conditions: show('expensesTotal', 'gt', 75),
            },
          ],
        },
        {
          id: 'ec-step-owed',
          type: 'wizardStep',
          props: { label: 'Review' },
          children: [
            { id: 'ec-advance', name: 'advance', type: 'number', defaultValue: 0, props: { label: 'Cash advance you received', unit: 'USD', decimals: 2, min: 0, columnSpan: 6 } },
            {
              id: 'ec-claimed',
              name: 'claimed',
              type: 'number',
              props: { label: 'Total claimed', unit: 'USD', decimals: 2, displayOnly: true, columnSpan: 6 },
              // Mileage counts only while the switch is on: hidden, it reads as empty.
              computed: { expression: 'round(expensesTotal + (mileage > 0 ? mileage : 0), 2)', blankWhen: ['expensesTotal'] },
            },
            {
              id: 'ec-net',
              name: 'netOwed',
              type: 'number',
              props: { label: 'Owed to you', unit: 'USD', decimals: 2, displayOnly: true, helperText: 'Total claimed less the advance.' },
              computed: { expression: 'round(claimed - advance, 2)', blankWhen: ['claimed'] },
            },
            {
              id: 'ec-repay',
              type: 'alert',
              props: { label: 'You owe the company', alertType: 'warning', content: 'Your advance was more than you spent. Finance will deduct the difference from your next payslip.' },
              conditions: show('netOwed', 'lt', 0),
            },
            {
              id: 'ec-pay',
              name: 'paidBy',
              type: 'radio',
              props: {
                label: 'How should we pay you?',
                options: [
                  { value: 'payroll', label: 'With my next salary' },
                  { value: 'transfer', label: 'Bank transfer within 5 working days' },
                ],
              },
              conditions: show('netOwed', 'gt', 0),
            },
            { id: 'ec-approver', name: 'approverEmail', type: 'email', props: { label: 'Your manager’s email', required: true, helperText: 'They approve the claim before Finance pays it.' }, validation: [{ type: 'required', message: 'Enter your manager’s email' }, { type: 'email', message: 'Enter a valid email address' }] },
            {
              id: 'ec-declare',
              name: 'declaration',
              type: 'checkbox',
              props: { label: 'These expenses were for company business, and none has been claimed before' },
              validation: [{ type: 'required', message: 'Confirm the declaration to submit' }],
            },
            { id: 'ec-sign', name: 'signature', type: 'signature', props: { label: 'Signature' } },
          ],
        },
      ],
    },
  ],
};

/**
 * Supplier onboarding: the due-diligence questionnaire procurement sends a
 * new vendor. Four steps; the tax and bank details change with the country,
 * the tax ID with its type, and the compliance questions ask for evidence
 * only when the answer calls for it.
 */
export const supplierOnboarding: FormSchema = {
  id: 'supplier-onboarding',
  version: '1.0.0',
  title: 'Supplier onboarding',
  description: 'Set up a new supplier for payment. Have your tax form, bank details and insurance certificate ready.',
  settings: {},
  fields: [
    {
      id: 'so-wizard',
      type: 'wizard',
      props: { label: 'Supplier details', finishLabel: 'Send for review' },
      children: [
        {
          id: 'so-step-company',
          type: 'wizardStep',
          props: { label: 'Company' },
          children: [
            { id: 'so-legal', name: 'legalName', type: 'text', props: { label: 'Legal name', required: true, columnSpan: 7 }, validation: [{ type: 'required', message: 'Enter the registered name' }] },
            { id: 'so-dba', name: 'tradingName', type: 'text', props: { label: 'Trading as', helperText: 'If different.', columnSpan: 5 } },
            {
              id: 'so-entity',
              name: 'entityType',
              type: 'select',
              props: {
                label: 'Business type',
                required: true,
                columnSpan: 6,
                options: [
                  { value: 'corp', label: 'Corporation' },
                  { value: 'llc', label: 'Limited liability company' },
                  { value: 'partnership', label: 'Partnership' },
                  { value: 'sole', label: 'Sole proprietor' },
                  { value: 'nonprofit', label: 'Nonprofit' },
                ],
              },
              validation: [{ type: 'required', message: 'Pick the business type' }],
            },
            {
              id: 'so-country',
              name: 'country',
              type: 'select',
              defaultValue: 'US',
              props: {
                label: 'Country of registration',
                required: true,
                columnSpan: 6,
                options: [
                  { value: 'US', label: 'United States' },
                  { value: 'CA', label: 'Canada' },
                  { value: 'GB', label: 'United Kingdom' },
                  { value: 'DE', label: 'Germany' },
                  { value: 'IN', label: 'India' },
                  { value: 'other', label: 'Somewhere else' },
                ],
              },
            },
            { id: 'so-address', name: 'address', type: 'textarea', props: { label: 'Registered address', rows: 3, required: true }, validation: [{ type: 'required', message: 'Enter the registered address' }] },
            { id: 'so-site', name: 'website', type: 'url', props: { label: 'Website', placeholder: 'https://', columnSpan: 6 } },
            { id: 'so-contact', name: 'contactName', type: 'text', props: { label: 'Accounts contact', required: true, columnSpan: 6 }, validation: [{ type: 'required', message: 'Who should we contact about payments?' }] },
            { id: 'so-email', name: 'contactEmail', type: 'email', props: { label: 'Remittance email', required: true, helperText: 'Payment advice goes here.', columnSpan: 6 }, validation: [{ type: 'required', message: 'Enter a remittance email' }, { type: 'email', message: 'Enter a valid email address' }] },
            { id: 'so-phone', name: 'contactPhone', type: 'phone', props: { label: 'Phone', columnSpan: 6 } },
          ],
        },
        {
          id: 'so-step-tax',
          type: 'wizardStep',
          props: { label: 'Tax and bank' },
          children: [
            {
              id: 'so-tin-type',
              name: 'tinType',
              type: 'radio',
              props: {
                label: 'US taxpayer ID',
                required: true,
                options: [
                  { value: 'ein', label: 'Employer Identification Number (EIN)' },
                  { value: 'ssn', label: 'Social Security Number, for a sole proprietor' },
                ],
              },
              validation: [{ type: 'required', message: 'Pick the type of taxpayer ID' }],
              conditions: show('country', 'equals', 'US'),
            },
            {
              id: 'so-ein',
              name: 'ein',
              type: 'patternFormat',
              props: { label: 'EIN', format: '##-#######', required: true, columnSpan: 6 },
              validation: [{ type: 'required', message: 'Enter the EIN' }],
              conditions: show('tinType', 'equals', 'ein'),
            },
            {
              id: 'so-ssn',
              name: 'ssn',
              type: 'patternFormat',
              props: { label: 'SSN', format: '###-##-####', required: true, columnSpan: 6 },
              validation: [{ type: 'required', message: 'Enter the SSN' }],
              conditions: show('tinType', 'equals', 'ssn'),
            },
            {
              id: 'so-w9',
              name: 'w9',
              type: 'file',
              props: { label: 'Signed Form W-9', accept: '.pdf', required: true },
              validation: [{ type: 'required', message: 'Attach the signed W-9' }],
              conditions: show('country', 'equals', 'US'),
            },
            {
              id: 'so-vat',
              name: 'taxNumber',
              type: 'text',
              props: { label: 'VAT, GST or tax registration number', required: true, columnSpan: 6 },
              validation: [{ type: 'required', message: 'Enter the tax registration number' }],
              conditions: show('country', 'notEquals', 'US'),
            },
            {
              id: 'so-w8',
              name: 'w8',
              type: 'file',
              props: { label: 'Form W-8BEN-E', accept: '.pdf', required: true, helperText: 'Needed from suppliers outside the US.', columnSpan: 6 },
              validation: [{ type: 'required', message: 'Attach the W-8BEN-E' }],
              conditions: show('country', 'notEquals', 'US'),
            },
            { id: 'so-bank-h', type: 'heading', props: { label: 'Bank account', level: 3 } },
            { id: 'so-bank', name: 'bankName', type: 'text', props: { label: 'Bank name', required: true, columnSpan: 6 }, validation: [{ type: 'required', message: 'Enter the bank name' }] },
            { id: 'so-holder', name: 'accountHolder', type: 'text', props: { label: 'Account holder', required: true, columnSpan: 6 }, validation: [{ type: 'required', message: 'Enter the account holder' }] },
            {
              id: 'so-routing',
              name: 'routingNumber',
              type: 'patternFormat',
              props: { label: 'ABA routing number', format: '#########', required: true, columnSpan: 6 },
              validation: [{ type: 'required', message: 'Enter the routing number' }],
              conditions: show('country', 'equals', 'US'),
            },
            {
              id: 'so-account',
              name: 'accountNumber',
              type: 'text',
              props: { label: 'Account number', required: true, columnSpan: 6 },
              validation: [{ type: 'required', message: 'Enter the account number' }, { type: 'pattern', value: '^\\d{4,17}$', message: 'Use 4 to 17 digits' }],
              conditions: show('country', 'equals', 'US'),
            },
            {
              id: 'so-iban',
              name: 'iban',
              type: 'text',
              props: { label: 'IBAN or account number', required: true, columnSpan: 7 },
              validation: [{ type: 'required', message: 'Enter the IBAN or account number' }],
              conditions: show('country', 'notEquals', 'US'),
            },
            {
              id: 'so-swift',
              name: 'swift',
              type: 'text',
              props: { label: 'SWIFT / BIC', required: true, columnSpan: 5 },
              validation: [{ type: 'required', message: 'Enter the SWIFT code' }, { type: 'pattern', value: '^[A-Za-z]{6}[A-Za-z0-9]{2}([A-Za-z0-9]{3})?$', message: 'A SWIFT code has 8 or 11 characters' }],
              conditions: show('country', 'notEquals', 'US'),
            },
            {
              id: 'so-terms',
              name: 'paymentTerms',
              type: 'select',
              defaultValue: 'net30',
              props: {
                label: 'Payment terms',
                columnSpan: 6,
                options: [
                  { value: 'net15', label: 'Net 15' },
                  { value: 'net30', label: 'Net 30' },
                  { value: 'net45', label: 'Net 45' },
                  { value: 'net60', label: 'Net 60' },
                ],
              },
            },
          ],
        },
        {
          id: 'so-step-compliance',
          type: 'wizardStep',
          props: { label: 'Compliance' },
          children: [
            {
              id: 'so-data',
              name: 'handlesPersonalData',
              type: 'radio',
              props: { label: 'Will you process personal data on our behalf?', required: true, options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] },
              validation: [{ type: 'required', message: 'Answer this question' }],
            },
            {
              id: 'so-dpo',
              name: 'privacyContact',
              type: 'email',
              props: { label: 'Privacy contact', required: true, columnSpan: 6 },
              validation: [{ type: 'required', message: 'Enter a privacy contact' }, { type: 'email', message: 'Enter a valid email address' }],
              conditions: show('handlesPersonalData', 'equals', 'yes'),
            },
            {
              id: 'so-soc',
              name: 'securityReport',
              type: 'file',
              props: { label: 'SOC 2 or ISO 27001 report', accept: '.pdf', helperText: 'The most recent one.', columnSpan: 6 },
              conditions: show('handlesPersonalData', 'equals', 'yes'),
            },
            {
              id: 'so-sub',
              name: 'usesSubcontractors',
              type: 'radio',
              props: { label: 'Will any of the work be subcontracted?', required: true, options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] },
              validation: [{ type: 'required', message: 'Answer this question' }],
            },
            {
              id: 'so-sub-list',
              name: 'subcontractors',
              type: 'repeater',
              props: { label: 'Subcontractors', addLabel: 'Add a subcontractor', itemLabel: 'Subcontractor {n}', minItems: 1, maxItems: 10 },
              children: [
                { id: 'so-sub-name', name: 'name', type: 'text', props: { label: 'Company', required: true, columnSpan: 6 }, validation: [{ type: 'required', message: 'Name the subcontractor' }] },
                { id: 'so-sub-work', name: 'work', type: 'text', props: { label: 'What they do', columnSpan: 6 } },
              ],
              conditions: show('usesSubcontractors', 'equals', 'yes'),
            },
            { id: 'so-ins-h', type: 'heading', props: { label: 'Insurance', level: 3 } },
            { id: 'so-ins-amount', name: 'liabilityCover', type: 'number', props: { label: 'General liability cover', unit: 'USD', min: 0, required: true, columnSpan: 6 }, validation: [{ type: 'required', message: 'Enter the cover amount' }] },
            { id: 'so-ins-expiry', name: 'insuranceExpires', type: 'date', props: { label: 'Policy expires', required: true, columnSpan: 6 }, validation: [{ type: 'required', message: 'Enter the expiry date' }] },
            {
              id: 'so-ins-low',
              type: 'alert',
              props: { label: 'Below our minimum', alertType: 'warning', content: 'We need at least $1,000,000 of general liability cover. Procurement will contact you before approval.' },
              conditions: show('liabilityCover', 'lt', 1000000),
            },
            { id: 'so-coi', name: 'insuranceCertificate', type: 'file', props: { label: 'Certificate of insurance', accept: '.pdf' } },
            {
              id: 'so-diverse',
              name: 'certifications',
              type: 'checkboxGroup',
              props: {
                label: 'Certifications',
                helperText: 'Tick any that apply. They don’t affect approval.',
                options: [
                  { value: 'small', label: 'Small business' },
                  { value: 'minority', label: 'Minority-owned' },
                  { value: 'women', label: 'Women-owned' },
                  { value: 'veteran', label: 'Veteran-owned' },
                ],
              },
            },
          ],
        },
        {
          id: 'so-step-sign',
          type: 'wizardStep',
          props: { label: 'Sign' },
          children: [
            { id: 'so-signer', name: 'signatoryName', type: 'text', props: { label: 'Your name', required: true, columnSpan: 6 }, validation: [{ type: 'required', message: 'Enter your name' }] },
            { id: 'so-title', name: 'signatoryTitle', type: 'text', props: { label: 'Job title', required: true, columnSpan: 6 }, validation: [{ type: 'required', message: 'Enter your job title' }] },
            {
              id: 'so-certify',
              name: 'certify',
              type: 'checkbox',
              props: { label: 'I’m authorised to sign for this company, and the information here is correct' },
              validation: [{ type: 'required', message: 'Confirm to send the form' }],
            },
            { id: 'so-sign', name: 'signature', type: 'signature', props: { label: 'Signature' } },
          ],
        },
      ],
    },
  ],
};

export const examples: Example[] = [
  {
    id: 'demo-request',
    title: 'Book a demo',
    audience: 'B2B SaaS',
    description: 'Lead capture with paired fields and a question that only appears when it is relevant.',
    teaches: 'Column layout · conditional field',
    schema: demoRequest,
  },
  {
    id: 'patient-intake',
    title: 'Patient intake',
    audience: 'Healthcare',
    description: 'A first-appointment form with medical history, a conditional allergy section and required consent.',
    teaches: 'Conditional sections · required consent',
    schema: patientIntake,
  },
  {
    id: 'insurance-claim',
    title: 'Insurance claim',
    audience: 'Financial services',
    description: 'Four steps, each validated before you can move on. Try pressing Next with the policy number empty.',
    teaches: 'Wizard steps · per-step validation · pattern rules',
    schema: insuranceClaim,
  },
  {
    id: 'employee-onboarding',
    title: 'New starter',
    audience: 'HR / People Ops',
    description: 'Grouped panels, a document upload and a repeating emergency-contact block.',
    teaches: 'Panels · file upload · repeater',
    schema: employeeOnboarding,
  },
  {
    id: 'support-ticket',
    title: 'Support ticket',
    audience: 'Customer support',
    description: 'A triage form where the severity question only appears for fault reports.',
    teaches: 'Dependent fields · attachments',
    schema: supportTicket,
  },
  {
    id: 'customer-feedback',
    title: 'NPS survey',
    audience: 'Product / Research',
    description: 'A score that branches two different ways, plus a matrix rating grid.',
    teaches: 'Numeric conditions · matrix grid',
    schema: customerFeedback,
  },
  {
    id: 'water-microbiology-worksheet',
    title: 'Water microbiology worksheet',
    audience: 'Testing laboratory',
    description:
      'A made-up lab bench sheet: membrane filtration and plate counts, each worked out per row, with a result that asks for an action only when the sample fails.',
    teaches: 'Worksheet tables · computed columns · document header and footer',
    schema: waterWorksheet,
  },
  {
    id: 'sales-invoice',
    title: 'Invoice',
    audience: 'Finance / Billing',
    description:
      'Line items in a typed table, with tax and total that calculate themselves — and a total that depends on another computed field.',
    teaches: 'Computed totals · typed table columns · pattern validation',
    schema: salesInvoice,
  },
  {
    id: 'payment-voucher',
    title: 'Payment voucher',
    audience: 'Accounts payable',
    description:
      'An approval form that changes shape: bank fields appear for a transfer, and a second approver is demanded above 10,000.',
    teaches: 'Branching by method · threshold approval · signature',
    schema: paymentVoucher,
  },
  {
    id: 'expense-claim',
    title: 'Expense claim',
    audience: 'Finance',
    description: 'A three-step claim: expense lines with a running total, mileage worked out from miles, receipts asked for over $75, and what is owed after the advance.',
    teaches: 'Wizard · table totals · conditions on computed values',
    schema: expenseClaim,
  },
  {
    id: 'supplier-onboarding',
    title: 'Supplier onboarding',
    audience: 'Procurement',
    description: 'A four-step vendor questionnaire whose tax and bank details follow the country, with evidence asked for only when an answer calls for it.',
    teaches: 'Wizard · branching sections · repeater · pattern masks',
    schema: supplierOnboarding,
  },
];
