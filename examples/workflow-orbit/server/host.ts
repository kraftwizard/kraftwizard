/**
 * Orbit's web process. It starts runs — moving a deal emits Orbit's event,
 * the support form's webhook starts one — but runs no steps: that's the
 * worker's job, in its own process.
 */
import { createServer } from 'node:http';
import { createHandler } from './http';
import { createOrbit } from './orbit';
import { createPool } from './pool';

const port = Number(process.env.PORT ?? 4192);
const pool = createPool(10);
const orbit = await createOrbit({ pool });
await orbit.seed();

const handle = createHandler(orbit);
const server = createServer((req, res) => {
  handle(req, res).catch((err) => {
    console.error('[orbit]', err);
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'Something went wrong' }));
  });
});
server.listen(port, () => console.log(`[orbit] Orbit CRM on http://localhost:${port}`));

const stop = () => server.close(() => void pool.end());
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
