import { query } from './pool.js';

export function findReminders(userId) {
  return query(
    `SELECT * FROM maintenance_reminders WHERE user_id = $1 ORDER BY created_at DESC`,
    [userId],
  );
}

export function insertReminder({ userId, vehicleId, title, dueDate, targetMileage, currentMileage, notes }) {
  return query(
    `INSERT INTO maintenance_reminders (
         user_id, vehicle_id, title, due_date, target_mileage, current_mileage, notes
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
    [userId, vehicleId, title, dueDate, targetMileage, currentMileage, notes],
  );
}

export function findReminder(reminderId, userId) {
  return query(
    `SELECT * FROM maintenance_reminders WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [reminderId, userId],
  );
}

export function saveReminder({ title, vehicleId, dueDate, targetMileage, currentMileage, notes, completedAt, reminderId, userId }) {
  return query(
    `UPDATE maintenance_reminders
       SET title = $1, vehicle_id = $2, due_date = $3,
           target_mileage = $4, current_mileage = $5, notes = $6,
           completed_at = $7, updated_at = NOW()
       WHERE id = $8 AND user_id = $9
       RETURNING *`,
    [title, vehicleId, dueDate, targetMileage, currentMileage, notes, completedAt, reminderId, userId],
  );
}

export function removeReminder(reminderId, userId) {
  return query(
    `DELETE FROM maintenance_reminders WHERE id = $1 AND user_id = $2`,
    [reminderId, userId],
  );
}
