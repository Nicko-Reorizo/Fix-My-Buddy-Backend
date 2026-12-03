import { findVehicles, insertVehicle, saveVehicle, removeVehicle } from '../db/vehicleRepository.js';
import { appError } from '../utils/appError.js';
import { formatVehicleRow } from '../utils/bookingFormatters.js';
import { cleanPlate, normalizedPlateKey } from '../utils/validation.js';

export async function listVehicles(userId) {
  const result = await findVehicles(userId);
  return { vehicles: result.rows.map(formatVehicleRow) };
}

export async function createVehicle(userId, payload) {
  try {
    const { type, make, model, year, color, plate = '' } = payload || {};
    if (!['car', 'motorcycle'].includes(type) || !make?.trim() || !model?.trim() || !color?.trim()) {
      throw appError(400, 'Invalid vehicle details.');
    }
    const cleanedPlate = cleanPlate(plate);
    const normPlate = normalizedPlateKey(plate);

    const result = await insertVehicle({
      userId,
      type,
      make: make.trim(),
      model: model.trim(),
      year: Number(year),
      color: color.trim(),
      plate: cleanedPlate,
      normalizedPlate: normPlate,
    });
    return { vehicle: formatVehicleRow(result.rows[0]) };
  } catch (error) {
    if (error.code === '23505') {
      throw appError(409, 'A vehicle with this plate is already saved.');
    }
    throw error;
  }
}

export async function updateVehicle(userId, vehicleId, payload) {
  try {
    const { type, make, model, year, color, plate = '' } = payload || {};
    const cleanedPlate = cleanPlate(plate);
    const normPlate = normalizedPlateKey(plate);

    const result = await saveVehicle({
      type,
      make: make?.trim(),
      model: model?.trim(),
      year: Number(year),
      color: color?.trim(),
      plate: cleanedPlate,
      normalizedPlate: normPlate,
      vehicleId,
      userId,
    });
    if (result.rows.length === 0) {
      throw appError(404, 'Vehicle not found.');
    }
    return { vehicle: formatVehicleRow(result.rows[0]) };
  } catch (error) {
    if (error.code === '23505') {
      throw appError(409, 'A vehicle with this plate is already saved.');
    }
    throw error;
  }
}

export async function deleteVehicle(userId, vehicleId) {
  await removeVehicle(vehicleId, userId);
}
