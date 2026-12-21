/**
 * Whether the host app is a development build.
 *
 * Bundlers replace `process.env.NODE_ENV` with a literal, as they do for
 * React's own development checks, so it is read in exactly that spelling.
 * Without a bundler that does (a plain browser), `process` does not exist and
 * this is a production build.
 */
export function isDevelopment(): boolean {
  try {
    return process.env.NODE_ENV === 'development';
  } catch {
    return false;
  }
}
