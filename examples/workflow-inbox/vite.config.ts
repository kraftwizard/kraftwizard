// Resolves the KraftWizard forms and workflow packages to their sources in this
// repository, and serves the inbox's API from Vite's dev server: requests
// under /api go to server/routes.ts, loaded through Vite so it gets the same
// aliases. In your app, keep `plugins: [react()]` and mount the routes in
// your own server.
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';

const packages = resolve(import.meta.dirname, '../../packages');
const source = (name: string, path: string) => ({ find: new RegExp(`^${name.replace(/[/.]/g, '\\$&')}$`), replacement: resolve(packages, path) });
const PORT = 4193;

/** A Node request as a Fetch one, body included. */
async function toRequest(req: IncomingMessage, origin: string): Promise<Request> {
  const chunks: Buffer[] = [];
  for await (const chunk of req as AsyncIterable<Buffer>) chunks.push(chunk);
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(', ') : v);
  return new Request(new URL(req.url ?? '/', origin), { method: req.method, headers, body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks) });
}

async function send(res: ServerResponse, response: Response) {
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  res.end(Buffer.from(await response.arrayBuffer()));
}

function inboxApi(): Plugin {
  return {
    name: 'inbox-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) return next();
        try {
          const origin = `http://${req.headers.host ?? `localhost:${PORT}`}`;
          const mod = (await server.ssrLoadModule('/server/server.ts')) as typeof import('./server/server');
          const response = await mod.server(origin).routes.handle(await toRequest(req, origin));
          if (!response) return next();
          await send(res, response);
        } catch (err) {
          next(err);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), inboxApi()],
  resolve: {
    alias: [
      source('@kraftwizard/workflow-core', 'workflow-core/src/index.ts'),
      source('@kraftwizard/forms-core', 'core/src/index.ts'),
      source('@kraftwizard/forms-components/styles.css', 'components/dist/styles.css'),
      source('@kraftwizard/forms-components', 'components/src/index.ts'),
      source('@kraftwizard/expressions', 'expressions/src/index.ts'),
      source('@kraftwizard/forms-themes/dark', 'themes/src/dark.css'),
    ],
    // One React, whether it comes from here or from the workspace.
    dedupe: ['react', 'react-dom'],
  },
  server: { port: PORT },
});
