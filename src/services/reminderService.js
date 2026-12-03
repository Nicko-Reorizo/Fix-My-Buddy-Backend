import {
  findReminders,
  insertReminder,
  findReminder,
  saveReminder,
  removeReminder,
} from '../db/reminderRepository.js';
import { findOwnedVehicleId } from '../db/vehicleRepository.js';
import { appError } from '../utils/appError.js';
import { formatReminderRow } from '../utils/bookingFormatters.js';

export async function listReminders(userId) {
  const result = await findReminders(userId);
  return { reminders: result.rows.map(formatReminderRow) };
}

export async function createReminder(userId, payload) {
  const { title, vehicleId, dueDate, targetMileage, currentMileage, notes = '' } = payload || {};
  const vehCheck = await findOwnedVehicleId(vehicleId, userId);
  if (vehCheck.rows.length === 0) {
    throw appError(403, 'Vehicle does not belong to your account.');
  }
  const result = await insertReminder({
    userId,
    vehicleId,
    title: title.trim(),
    dueDate: dueDate || null,
    targetMileage: targetMileage !== '' && targetMileage != null ? Number(targetMileage) : null,
    currentMileage: currentMileage !== '' && currentMileage != null ? Number(currentMileage) : null,
    notes,
  });
  return { reminder: formatReminderRow(result.rows[0]) };
}

export async function updateReminder(userId, reminderId, payload) {
  const existingRes = await findReminder(reminderId, userId);
  if (existingRes.rows.length === 0) {
    throw appError(404, 'Reminder not found.');
  }
  const existing = existingRes.rows[0];
  const nextTitle = payload.title !== undefined ? payload.title.trim() : existing.title;
  const nextVehicleId = payload.vehicleId !== undefined ? payload.vehicleId : existing.vehicle_id;
  const nextDueDate = payload.dueDate !== undefined ? payload.dueDate || null : existing.due_date;
  const nextTarget =
    payload.targetMileage !== undefined
      ? payload.targetMileage !== '' && payload.targetMileage != null
        ? Number(payload.targetMileage)
        : null
      : existing.target_mileage;
  const nextCurrent =
    payload.currentMileage !== undefined
      ? payload.currentMileage !== '' && payload.currentMileage != null
        ? Number(payload.currentMileage)
        : null
      : existing.current_mileage;
  const nextNotes = payload.notes !== undefined ? payload.notes : existing.notes;
  const nextCompleted =
    payload.completedAt !== undefined ? payload.completedAt : existing.completed_at;

  const result = await saveReminder({
    title: nextTitle,
    vehicleId: nextVehicleId,
    dueDate: nextDueDate,
    targetMileage: nextTarget,
    currentMileage: nextCurrent,
    notes: nextNotes,
    completedAt: nextCompleted,
    reminderId,
    userId,
  });
  return { reminder: formatReminderRow(result.rows[0]) };
}

export async function deleteReminder(userId, reminderId) {
  await removeReminder(reminderId, userId);
}
