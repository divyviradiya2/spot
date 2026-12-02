import 'dotenv/config';
import { Pool, type PoolClient, type QueryResultRow } from 'pg';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('DATABASE_URL is not set. Add it to backend/.env');
}

const pool = new Pool({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false }
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle Postgres client:', err.message);
});

export type Row = QueryResultRow;

/** Runs a single parameterized query. */
export async function query<T extends Row = Row>(text: string, params?: unknown[]): Promise<T[]> {
  const result = await pool.query(text, params);
  return result.rows as T[];
}

/** Runs a single query and returns the first row, or null. */
export async function queryOne<T extends Row = Row>(text: string, params?: unknown[]): Promise<T | null> {
  const rows = await query<T>(text, params);
  return rows.length > 0 ? rows[0] : null;
}

/**
 * Runs a callback inside a transaction. The client is released even if the
 * callback throws (which also rolls back).
 */
export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** Locks a report row inside a client's transaction. Returns the row or throws. */
export async function lockReport(client: PoolClient, reportId: string): Promise<Row> {
  const result = await client.query('SELECT * FROM reports WHERE id = $1 FOR UPDATE', [reportId]);
  if (result.rowCount === 0) {
    const { AppError } = await import('./errors.js');
    throw AppError.notFound('Report not found');
  }
  return result.rows[0] as Row;
}
