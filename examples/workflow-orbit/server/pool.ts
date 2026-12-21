/**
 * The database both processes share: `DATABASE_URL`, or the `PG*`
 * variables `npm run dev` sets for the throwaway database it starts.
 */
import pg from 'pg';

export const createPool = (max: number) => new pg.Pool(process.env.DATABASE_URL ? { connectionString: process.env.DATABASE_URL, max } : { max });
