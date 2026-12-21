'use client';

import { registerAllComponents } from '@kraftwizard/forms-components';
// The forms components' stylesheet, as `@kraftwizard/forms-components/styles.css`
// ships it (built by `npm run styles`). The `ws-kwf` wrapper (styles/pages.css)
// hands the forms the site's palette.
import '../../../../components/dist/styles.css';

// The renderer resolves field types through the registry, as the editor's
// settings panels do. Every page with a live form imports this module first.
registerAllComponents();
