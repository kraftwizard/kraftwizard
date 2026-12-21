/**
 * The package's own lint rules, on top of the repository's. Every string the
 * designer shows comes from its messages (F-10), so text written straight
 * into JSX is an error; symbols are allowed. The licence watermark is the
 * one string kept out of the messages, so a host cannot word it away.
 */
module.exports = {
  overrides: [
    {
      files: ['src/**/*.tsx'],
      excludedFiles: ['src/**/*.test.tsx', 'src/test/**'],
      rules: {
        'react/jsx-no-literals': ['error', { ignoreProps: true, allowedStrings: ['*', '×', '—', '·', '…', '(', ')', ':', '/', '+', '-', ',', '|'] }],
      },
    },
  ],
};
