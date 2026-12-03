import { query } from './pool.js';

export function findVehicles(userId) {
  return query(
    `SELECT * FROM vehicles WHERE user_id = $1 ORDER BY created_at ASC`,
    [userId],
  );
}

export function insertVehicle({ userId, type, make, model, year, color, plate, normalizedPlate }) {
  return query(
    `INSERT INTO vehicles (user_id, type, make, model, year, color, plate, normalized_plate)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
    [userId, type, make, model, year, color, plate, normalizedPlate],
  );
}

export function saveVehicle({ type, make, model, year, color, plate, normalizedPlate, vehicleId, userId }) {
  return query(
    `UPDATE vehicles
       SET type = $1, make = $2, model = $3, year = $4, color = $5,
           plate = $6, normalized_plate = $7, updated_at = NOW()
       WHERE id = $8 AND user_id = $9
       RETURNING *`,
    [type, make, model, year, color, plate, normalizedPlate, vehicleId, userId],
  );
}

export function removeVehicle(vehicleId, userId) {
  return query(
    `DELETE FROM vehicles WHERE id = $1 AND user_id = $2`,
    [vehicleId, userId],
  );
}

export function findOwnedVehicleId(vehicleId, userId) {
  return query(
    `SELECT id FROM vehicles WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [vehicleId, userId],
  );
}

export function findOwnedVehicle(vehicleId, userId) {
  return query(
    `SELECT * FROM vehicles WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [vehicleId, userId],
  );
}
