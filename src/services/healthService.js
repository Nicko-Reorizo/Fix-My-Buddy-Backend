import { checkDatabaseConnection, isDbConfigured } from '../db/pool.js';

export async function getHealthStatus() {
  if (!isDbConfigured()) {
    return {
      statusCode: 503,
      body: {
        status: 'unconfigured',
        message: 'Replace [YOUR-PASSWORD] in backend/.env DATABASE_URL with your Supabase password.',
      },
    };
  }
  try {
    await checkDatabaseConnection();
    return { statusCode: 200, body: { status: 'ok', database: 'connected' } };
  } catch (error) {
    return { statusCode: 503, body: { status: 'error', message: error.message } };
  }
}
