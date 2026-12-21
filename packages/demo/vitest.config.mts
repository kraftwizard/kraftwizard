import { defineConfig } from 'vitest/config';

// The site's checks: its pricing copy and links against what is decided, read
// from the source as the site's build compiles it.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
});
