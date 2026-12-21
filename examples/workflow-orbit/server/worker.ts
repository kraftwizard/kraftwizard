/**
 * Orbit's worker: pulls steps from the Postgres queue and runs them, fires
 * schedule ticks — once each, however many workers run — and wakes waiting
 * runs. Start as many as you like, on this machine or others.
 */
import { createOrbit } from './orbit';
import { createPool } from './pool';

const pool = createPool(15);
const orbit = await createOrbit({ pool });

const workers = orbit.runtime.work({ concurrency: 10, pollMs: 250, scheduleEveryMs: 10_000 });
console.log('[worker] Working through the queue. Ctrl+C to stop.');

const stop = async () => {
  // Takes no new jobs, waits for the steps in flight, then gives back the rest.
  await workers.stop({ deadlineMs: 10_000 });
  await pool.end();
};
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
