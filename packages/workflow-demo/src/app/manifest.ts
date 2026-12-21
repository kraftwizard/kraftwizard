import { manifest } from '@kraftwizard/site-kit/routes';

/** The web app manifest, with the brand icons from internal/brand/web. */
export default function siteManifest() {
  return manifest('workflow');
}
