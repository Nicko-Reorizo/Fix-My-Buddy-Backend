import { query } from './pool.js';

export function findProviderUserId(providerId) {
  return query(
    `SELECT user_id FROM mechanic_profiles WHERE id = $1 LIMIT 1`,
    [providerId],
  );
}

export function saveMechanicProfile({ displayName, serviceRadiusKm, workingHours, flatbedCapability, credentials, providerId }) {
  return query(
    `UPDATE mechanic_profiles
       SET display_name = COALESCE($1, display_name),
           service_radius_km = COALESCE($2, service_radius_km),
           working_hours = COALESCE($3, working_hours),
           flatbed_capability = COALESCE($4, flatbed_capability),
           credentials = COALESCE($5, credentials),
           updated_at = NOW()
       WHERE id = $6
       RETURNING *`,
    [displayName, serviceRadiusKm, workingHours, flatbedCapability, credentials, providerId],
  );
}

export function saveAvailability({ online, specialties, serviceRadiusKm, workingHours, providerId, latitude, longitude, source, address }) {
  return query(
    `UPDATE mechanic_profiles
       SET online = COALESCE($1, online),
           specialties = COALESCE($2, specialties),
           service_radius_km = COALESCE($3, service_radius_km),
           working_hours = COALESCE($4, working_hours),
           latitude = COALESCE($6, latitude),
           longitude = COALESCE($7, longitude),
           position_updated_at = CASE WHEN $6::double precision IS NOT NULL THEN NOW() ELSE position_updated_at END,
           location_source = CASE WHEN $6::double precision IS NOT NULL THEN $8 ELSE location_source END,
           location_address = CASE WHEN $6::double precision IS NOT NULL THEN $9 ELSE location_address END,
           updated_at = NOW()
       WHERE id = $5
       RETURNING *`,
    [online, specialties, serviceRadiusKm, workingHours, providerId, latitude, longitude, source, address],
  );
}

export function saveMechanicCoordinates(latitude, longitude, providerId) {
  return query(
    `UPDATE mechanic_profiles
       SET latitude = $1,
           longitude = $2,
           position_updated_at = NOW(),
           updated_at = NOW()
       WHERE id = $3`,
    [latitude, longitude, providerId],
  );
}

export function refreshPresence(providerId) {
  return query(
    `UPDATE mechanic_profiles SET position_updated_at=NOW() WHERE id=$1 AND online=TRUE AND latitude IS NOT NULL AND longitude IS NOT NULL`,
    [providerId],
  );
}

function lockMechanicProfile(execute, providerId) {
  return execute(
    'SELECT id FROM mechanic_profiles WHERE id=$1 FOR UPDATE',
    [providerId],
  );
}

function findActiveJob(execute, providerId) {
  return execute(
    `SELECT id FROM bookings WHERE provider_id=$1 AND status IN ('en_route','arrived','in_progress','accepted')`,
    [providerId],
  );
}

export function incrementCompletedJobs(providerId) {
  return query(
    `UPDATE mechanic_profiles
       SET jobs_completed = jobs_completed + 1, updated_at = NOW()
       WHERE id = $1`,
    [providerId],
  );
}

export function findMechanicProfile(userId, runQuery = query) {
  return runQuery(
    `SELECT * FROM mechanic_profiles WHERE user_id = $1 LIMIT 1`,
    [userId],
  );
}

export function insertMechanicProfile(providerId, userId, displayName) {
  return query(
    `INSERT INTO mechanic_profiles (id, user_id, display_name, verified, online)
     VALUES ($1, $2, $3, FALSE, FALSE)
     RETURNING *`,
    [providerId, userId, displayName],
  );
}

export function withMechanicJobLock(execute) {
  return {
    lockMechanicProfile: (providerId) => lockMechanicProfile(execute, providerId),
    findActiveJob: (providerId) => findActiveJob(execute, providerId),
  };
}
