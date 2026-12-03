import { getHealthStatus } from '../services/healthService.js';

export async function getHealth(_req, res) {
  const result = await getHealthStatus();
  return res.status(result.statusCode).json(result.body);
}
