import { withMechanicJobLock } from './mechanicRepository.js';
import { query, withTransaction } from './pool.js';
import { findCancellationPolicy } from './providerRepository.js';

export async function getBookingPresentationRows(row) {
  let providerProfile = null;
  if (row.provider_id) {
    const result = await findBookingProvider(row.provider_id);
    providerProfile = result.rows[0] || null;
  }
  let policy = null;
  if (row.cancellation_policy_id) {
    const result = await findCancellationPolicy(row.cancellation_policy_id);
    policy = result.rows[0] || null;
  }
  const reviewResult = await query('SELECT * FROM booking_reviews WHERE booking_id = $1 LIMIT 1', [row.id]);
  return { providerProfile, policy, reviewRow: reviewResult.rows[0] || null };
}

export function findCustomerBookings(userId) {
  return query(
    `SELECT * FROM bookings WHERE customer_id = $1 ORDER BY created_at DESC`,
    [userId],
  );
}

export function insertBooking({
  reference,
  customerId,
  providerId,
  vehicleId,
  vehicleLabel,
  serviceType,
  issueType,
  notes,
  landmark,
  pickupAddress,
  pickupLatitude,
  pickupLongitude,
  destinationAddress,
  destinationShop,
  towingCondition,
  status,
  scheduledAt,
  estimateId,
  estimateVersion,
  quotedAmount,
  cancellationPolicyId,
  initialEstimate,
  arrivalPinHash,
  arrivalPin,
  handoverPinHash,
  handoverPin,
  mechanicState,
  towingState,
}) {
  return query(
    `INSERT INTO bookings (
         id, reference, version, customer_id, provider_id, vehicle_id, vehicle_label,
         service_type, issue_type, notes, landmark, pickup_address, pickup_lat, pickup_lng,
         destination_address, destination_shop, towing_condition,
         status, scheduled_at, estimate_id, estimate_version, quoted_amount,
         cancellation_policy_id, initial_estimate,
         arrival_pin_hash, arrival_pin_plain, arrival_pin_expires_at,
         handover_pin_hash, handover_pin_plain, handover_pin_expires_at,
         mechanic_state, towing_state
       )
       VALUES (
         $1, $1, 1, $2, $3, $4, $5,
         $6, $7, $8, $9, $10, $11, $12,
         $13, $14::jsonb, $15::jsonb,
         $16, $17, $18, $19, $20,
         $21, $22::jsonb,
         $23, $24, NOW() + INTERVAL '2 hours',
         $25, $26, NOW() + INTERVAL '4 hours',
         $27::jsonb, $28::jsonb
       )
       RETURNING *`,
    [
      reference,
      customerId,
      providerId,
      vehicleId,
      vehicleLabel,
      serviceType,
      issueType,
      notes,
      landmark,
      pickupAddress,
      pickupLatitude,
      pickupLongitude,
      destinationAddress,
      destinationShop,
      towingCondition,
      status,
      scheduledAt,
      estimateId,
      estimateVersion,
      quotedAmount,
      cancellationPolicyId,
      initialEstimate,
      arrivalPinHash,
      arrivalPin,
      handoverPinHash,
      handoverPin,
      mechanicState,
      towingState,
    ],
  );
}

export function findCustomerBooking(bookingId, userId) {
  return query(
    `SELECT * FROM bookings WHERE id = $1 AND customer_id = $2 LIMIT 1`,
    [bookingId, userId],
  );
}

export function cancelBooking(bookingId) {
  return query(
    `UPDATE bookings
         SET status = 'cancelled', version = version + 1, updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
    [bookingId],
  );
}

export function rescheduleBooking(scheduledAt, bookingId) {
  return query(
    `UPDATE bookings
       SET status = 'scheduled', scheduled_at = $1, version = version + 1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
    [scheduledAt, bookingId],
  );
}

export function saveTripSharing(enabled, bookingId, userId) {
  return query(
    `UPDATE bookings
       SET sharing_enabled = $1, version = version + 1, updated_at = NOW()
       WHERE id = $2 AND customer_id = $3
       RETURNING sharing_enabled`,
    [enabled, bookingId, userId],
  );
}

export function saveQuoteDecision({ status, approvedQuote, amount, bookingId, isRevision }) {
  return query(
    `UPDATE bookings
       SET ${isRevision ? 'revision_status' : 'repair_approval_status'} = $1,
           approved_quote = $2::jsonb,
           quoted_amount = $3,
           repairs_approved = CASE WHEN $1 = 'approved' THEN TRUE ELSE repairs_approved END,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
    [status, approvedQuote, amount, bookingId],
  );
}

export function approveBookingRepair(bookingId, userId) {
  return query(
    `UPDATE bookings
       SET repair_approval_status = 'approved',
           approved_quote = COALESCE(repair_estimate, initial_estimate),
           repairs_approved = TRUE,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1 AND customer_id = $2
       RETURNING *`,
    [bookingId, userId],
  );
}

export function markInspectionRequested(bookingId, userId) {
  return query(
    `UPDATE bookings
       SET inspection_status = 'requested', version = version + 1, updated_at = NOW()
       WHERE id = $1 AND customer_id = $2
       RETURNING *`,
    [bookingId, userId],
  );
}

export function findBookingProvider(providerId) {
  return query(
    `SELECT p.*, u.phone AS provider_phone
         FROM mechanic_profiles p
         LEFT JOIN users u ON u.id = p.user_id
         WHERE p.id = $1 LIMIT 1`,
    [providerId],
  );
}

export function saveCustomerHandover(towingState, bookingId) {
  return query(
    `UPDATE bookings
       SET towing_state = $1::jsonb,
           handover_pin_plain = NULL,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $2`,
    [towingState, bookingId],
  );
}

export function findMechanicJobs(providerId, statusFilter) {
  const params = [providerId];
  let sql = `
    SELECT b.*, u.name AS customer_name, u.phone_verified AS customer_verified
    FROM bookings b
    LEFT JOIN users u ON u.id = b.customer_id
    WHERE b.provider_id = $1
  `;
  if (statusFilter) {
    params.push(statusFilter);
    sql += ` AND b.status = $2`;
  }
  sql += ` ORDER BY b.created_at DESC`;
  return query(sql, params);
}

export function findMechanicJobDetails(bookingId, providerId) {
  return query(
    `SELECT b.*, u.name AS customer_name, u.phone_verified AS customer_verified
       FROM bookings b
       LEFT JOIN users u ON u.id = b.customer_id
       WHERE b.id = $1 AND b.provider_id = $2
       LIMIT 1`,
    [bookingId, providerId],
  );
}

export function findTrackedJobDetails(bookingId, providerId) {
  return query(
    'SELECT b.*, u.name AS customer_name, u.phone_verified AS customer_verified FROM bookings b JOIN users u ON u.id=b.customer_id WHERE b.id=$1 AND b.provider_id=$2',
    [bookingId, providerId],
  );
}

function dispatchJob(execute, bookingId, providerId) {
  return execute(
    `UPDATE bookings
         SET status = 'en_route',
             dispatched_at = NOW(),
             mechanic_state = jsonb_set(
               COALESCE(mechanic_state, '{}'::jsonb),
               '{status}',
               '"en_route"'
             ),
             version = version + 1,
             updated_at = NOW()
         WHERE id = $1 AND provider_id = $2 AND status IN ('requested','pending','confirmed','scheduled')
         RETURNING *`,
    [bookingId, providerId],
  );
}

export function rejectJob(bookingId, providerId) {
  return query(
    `UPDATE bookings
       SET status = 'rejected', version = version + 1, updated_at = NOW()
       WHERE id = $1 AND provider_id = $2 AND status IN ('requested','pending','confirmed','scheduled')
       RETURNING *`,
    [bookingId, providerId],
  );
}

export function findMechanicJob(bookingId, providerId) {
  return query(
    `SELECT * FROM bookings WHERE id = $1 AND provider_id = $2 LIMIT 1`,
    [bookingId, providerId],
  );
}

export function verifyJobArrival(mechanicState, bookingId) {
  return query(
    `UPDATE bookings
         SET status = 'in_progress',
             arrival_verified_at = NOW(),
             arrival_pin_plain = NULL,
             mechanic_state = $1::jsonb,
             version = version + 1,
             updated_at = NOW()
         WHERE id = $2
         RETURNING *`,
    [mechanicState, bookingId],
  );
}

export function saveDiagnosis(mechanicState, bookingId) {
  return query(
    `UPDATE bookings
       SET mechanic_state = $1::jsonb, version = version + 1, updated_at = NOW()
       WHERE id = $2`,
    [mechanicState, bookingId],
  );
}

export function saveRepairQuote(quote, bookingId, providerId) {
  return query(
    `UPDATE bookings
       SET repair_estimate = $1::jsonb,
           repair_approval_status = 'awaiting_customer',
           version = version + 1,
           updated_at = NOW()
       WHERE id = $2 AND provider_id = $3
       RETURNING *`,
    [quote, bookingId, providerId],
  );
}

export function saveAdditionalWork(revision, mechanicState, bookingId) {
  return query(
    `UPDATE bookings
         SET pending_revision = $1::jsonb,
             revision_status = 'awaiting_customer',
             mechanic_state = $2::jsonb,
             version = version + 1,
             updated_at = NOW()
         WHERE id = $3`,
    [revision, mechanicState, bookingId],
  );
}

export function saveJobProgress(mechanicState, bookingId) {
  return query(
    `UPDATE bookings
       SET mechanic_state = $1::jsonb, version = version + 1, updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
    [mechanicState, bookingId],
  );
}

export function saveMechanicHandover(towingState, bookingId) {
  return query(
    `UPDATE bookings
       SET towing_state = $1::jsonb,
           handover_pin_plain = NULL,
           version = version + 1,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
    [towingState, bookingId],
  );
}

export function markJobCompleted(bookingId, providerId) {
  return query(
    `UPDATE bookings
       SET status = 'completed',
           completed_at = NOW(),
           mechanic_state = jsonb_set(COALESCE(mechanic_state, '{}'::jsonb), '{status}', '"completed"'),
           version = version + 1,
           updated_at = NOW()
       WHERE id = $1 AND provider_id = $2 AND status = 'in_progress'
       RETURNING *`,
    [bookingId, providerId],
  );
}

export function withJobDispatchTransaction(operation) {
  return withTransaction((client) => {
    const execute = client.query.bind(client);
    return operation({
      ...withMechanicJobLock(execute),
      dispatchJob: (...args) => dispatchJob(execute, ...args),
    });
  });
}
