/**
 * The package's own lint rules, on top of the repository's. Every UI string
 * comes from the messages (EMB-21), so text written straight into JSX is an
 * error; symbols, and the sample sender of the Slack preview, are allowed.
 */
module.exports = {
  overrides: [
    {
      files: ['src/**/*.tsx'],
      excludedFiles: ['src/**/*.test.tsx'],
      rules: {
        'react/jsx-no-literals': ['error', { ignoreProps: true, allowedStrings: ['×', '—', '·', '%', '…', '∅', '→', '#', '(', ')', ':', '/', '+', '−', '-', ',', '|', 'v', 'values.', 'K', 'KraftWizard'] }],
      },
    },
  ],
};
