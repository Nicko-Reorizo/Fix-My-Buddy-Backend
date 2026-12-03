import {
  saveMechanicProfile,
  saveAvailability,
  saveMechanicCoordinates,
  refreshPresence,
  findMechanicProfile,
  insertMechanicProfile,
} from '../db/mechanicRepository.js';
import { getReviewStats } from '../db/reviewRepository.js';
import { appError } from '../utils/appError.js';
import { locationIsValid } from '../utils/matching.js';
import { formatMechanicProfile } from '../utils/mechanicFormatters.js';

export async function getMechanicProfile(user) {
  const profile = await ensureMechanicProfile(user);
  const stats = await getReviewStats(profile.id);
  Object.assign(profile, stats.rows[0]);
  return { mechanic: formatMechanicProfile(profile, user) };
}

export async function updateMechanicProfile(user, payload) {
  const profile = await ensureMechanicProfile(user);
  const {
    name,
    serviceRadiusKm,
    workingHours,
    flatbedCapability,
    credentials,
  } = payload || {};

  if (name !== undefined && (typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 100)) throw appError(400, 'Display name must contain 2–100 characters.');
  if (workingHours !== undefined && (typeof workingHours !== 'string' || !workingHours.trim() || workingHours.length > 150)) throw appError(400, 'Enter working hours (up to 150 characters).');
  if (serviceRadiusKm !== undefined && (typeof serviceRadiusKm !== 'number' || !Number.isFinite(serviceRadiusKm) || serviceRadiusKm < 1 || serviceRadiusKm > 50)) throw appError(400, 'Service radius must be between 1 and 50 km.');

  const updated = await saveMechanicProfile({
    displayName: name ? String(name).trim() : null,
    serviceRadiusKm: serviceRadiusKm != null ? Number(serviceRadiusKm) : null,
    workingHours: workingHours ? String(workingHours).trim() : null,
    flatbedCapability: flatbedCapability !== undefined ? String(flatbedCapability).trim() : null,
    credentials: Array.isArray(credentials) ? credentials.map(String) : null,
    providerId: profile.id,
  });
  return { mechanic: formatMechanicProfile(updated.rows[0], user) };
}

export async function updateAvailability(user, payload) {
  const profile = await ensureMechanicProfile(user);
  const { online, services, serviceRadiusKm, workingHours, location } = payload || {};
  if (online === true && !locationIsValid(location))
    throw appError(400, 'Choose a map pin or share your GPS location to go online.');
  if (location != null && !locationIsValid(location))
    throw appError(400, 'Choose valid coordinates for your service location.');
  if (location?.source != null && !['gps', 'manual'].includes(location.source))
    throw appError(400, 'Invalid location source.');
  if (
    location?.address != null &&
    (typeof location.address !== 'string' || location.address.length > 300)
  )
    throw appError(400, 'Location address must be at most 300 characters.');
  if (
    serviceRadiusKm != null &&
    (!Number.isFinite(Number(serviceRadiusKm)) ||
      Number(serviceRadiusKm) < 1 ||
      Number(serviceRadiusKm) > 50)
  )
    throw appError(400, 'Service radius must be between 1 and 50 km.');

  const updated = await saveAvailability({
    online: typeof online === 'boolean' ? online : null,
    specialties: Array.isArray(services) ? services.map(String) : null,
    serviceRadiusKm: serviceRadiusKm != null ? Number(serviceRadiusKm) : null,
    workingHours: workingHours ? String(workingHours).trim() : null,
    providerId: profile.id,
    latitude: locationIsValid(location) ? location.latitude : null,
    longitude: locationIsValid(location) ? location.longitude : null,
    source: location?.source || 'gps',
    address: location?.address?.trim() || '',
  });
  const row = updated.rows[0];
  return {
    availability: {
      online: Boolean(row.online),
      services: row.specialties || [],
      serviceRadiusKm: Number(row.service_radius_km || 15),
      workingHours: row.working_hours,
    },
  };
}

export async function saveMechanicLocation(user, payload) {
  if (!locationIsValid(payload))
    throw appError(400, 'A valid GPS location is required.');
  const profile = await ensureMechanicProfile(user);
  await saveMechanicCoordinates(payload.latitude, payload.longitude, profile.id);
  return { saved: true };
}

export async function recordPresence(user) {
  const profile = await ensureMechanicProfile(user);
  await refreshPresence(profile.id);
  return { saved: true };
}

export async function ensureMechanicProfile(user) {
  const existing = await findMechanicProfile(user.id);
  if (existing.rows.length > 0) return existing.rows[0];

  const proId = `PRO-${String(Math.floor(1000 + Math.random() * 9000))}`;
  const created = await insertMechanicProfile(proId, user.id, user.name);
  return created.rows[0];
}
