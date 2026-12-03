import {
  getBookingPresentationRows,
  findCustomerBookings,
  insertBooking,
  findCustomerBooking,
  cancelBooking,
  rescheduleBooking,
  saveTripSharing,
  saveQuoteDecision,
  approveBookingRepair,
  markInspectionRequested,
  saveCustomerHandover,
} from '../db/bookingRepository.js';
import { insertBookingNotification } from '../db/notificationRepository.js';
import { findAvailableProvider } from '../db/providerRepository.js';
import { findOwnedVehicle } from '../db/vehicleRepository.js';
import { appError } from '../utils/appError.js';
import { formatBookingPayload } from '../utils/bookingFormatters.js';
import { generateNumericCode, hashToken, verifyTokenHash } from '../utils/crypto.js';
import { locationIsValid, demoEmails, presenceMaxAgeSeconds } from '../utils/matching.js';
import { calculateDistancePricing } from '../utils/pricing.js';
import { haversineKm } from '../utils/validation.js';

export async function buildFormattedBooking(row) {
  const presentation = await getBookingPresentationRows(row);
  return formatBookingPayload(row, { ...presentation, positionFallbackAt: new Date().toISOString() });
}

export async function listBookings(userId) {
  const result = await findCustomerBookings(userId);
  const bookings = [];
  for (const row of result.rows) {
    bookings.push(await buildFormattedBooking(row));
  }
  return { bookings };
}

export async function createBooking(userId, payload) {
  const {
    providerId,
    vehicleId,
    serviceType = 'mechanic',
    issueType = 'Roadside assistance',
    notes = '',
    landmark = '',
    location,
    destination,
    destinationShop,
    towingCondition,
    scheduledAt = null,
    estimateId,
    estimateVersion = 1,
    cancellationPolicyId = 'policy-standard-v1',
    repairsApproved,
  } = payload || {};

  if (repairsApproved !== false) {
    throw appError(400, 'Initial booking cannot pre-approve repairs.');
  }
  if (!estimateId || !cancellationPolicyId) {
    throw appError(400, 'Estimate and cancellation policy are required.');
  }

  const vehRes = await findOwnedVehicle(vehicleId, userId);
  if (vehRes.rows.length === 0) {
    throw appError(403, 'Selected vehicle does not belong to your account.');
  }
  const veh = vehRes.rows[0];
  const vehicleLabel = `${veh.make} ${veh.model} · ${veh.year}`;

  if (!providerId || !locationIsValid(location)) throw appError(400, 'Choose an available mechanic and valid pickup pin.');
  const provRes = await findAvailableProvider(demoEmails, presenceMaxAgeSeconds(), providerId);
  const prov = provRes.rows[0];
  if (!prov) throw appError(409, 'This mechanic is no longer available. Please find another match.');
  const distance = haversineKm(location.latitude, location.longitude, Number(prov.latitude), Number(prov.longitude));
  if (distance > Number(prov.service_radius_km)) throw appError(409, 'Pickup is outside this mechanic’s service area.');
  if (serviceType === 'towing' && !prov.specialties?.some(s => s.toLowerCase() === 'towing')) throw appError(409, 'This mechanic does not provide towing.');

  const visitEstimate = calculateDistancePricing({
    profile: prov,
    serviceType,
    distanceKm: distance,
    estimateId: String(estimateId),
    version: Number(estimateVersion || 1),
  });
  const quotedAmount = visitEstimate.total;

  const refNum = `${serviceType === 'towing' ? 'TOW' : 'FMB'}-${Math.floor(1000 + Math.random() * 9000)}`;
  const arrivalPin = generateNumericCode(4);
  const handoverPin = generateNumericCode(4);

  const insertRes = await insertBooking({
    reference: refNum,
    customerId: userId,
    providerId,
    vehicleId: veh.id,
    vehicleLabel,
    serviceType,
    issueType,
    notes,
    landmark,
    pickupAddress: location?.address || 'Pinned location',
    pickupLatitude: location?.latitude ?? null,
    pickupLongitude: location?.longitude ?? null,
    destinationAddress: destination || null,
    destinationShop: destinationShop ? JSON.stringify(destinationShop) : null,
    towingCondition: towingCondition ? JSON.stringify(towingCondition) : null,
    status: scheduledAt ? 'scheduled' : 'requested',
    scheduledAt: scheduledAt || null,
    estimateId: String(estimateId),
    estimateVersion: Number(estimateVersion || 1),
    quotedAmount,
    cancellationPolicyId,
    initialEstimate: JSON.stringify(visitEstimate),
    arrivalPinHash: hashToken(arrivalPin),
    arrivalPin,
    handoverPinHash: hashToken(handoverPin),
    handoverPin,
    mechanicState: JSON.stringify({
      status: 'requested',
      updatedAt: new Date().toISOString(),
      arrivalPinAvailable: true,
      etaMinutes: Math.max(4, Math.round(distance * 4.5)),
      distanceMeters: visitEstimate.distanceMeters,
      timeline: [
        {
          id: 'confirmed',
          label: 'Booking requested',
          status: 'completed',
          at: new Date().toISOString(),
        },
        { id: 'dispatch', label: 'Awaiting mechanic dispatch', status: 'current' },
      ],
      updates: [],
    }),
    towingState: JSON.stringify({
      status: 'requested',
      canConfirmHandover: false,
      etaMinutes: Math.max(6, Math.round(distance * 4.5)),
      distanceMeters: visitEstimate.distanceMeters,
      handover: { requiresPin: true },
    }),
  });

  await insertBookingNotification(
    userId,
    refNum,
    `Booking ${refNum} received`,
    `Your ${serviceType} request for ${vehicleLabel} has been sent to ${prov?.display_name || 'your provider'}.`,
  );

  const booking = await buildFormattedBooking(insertRes.rows[0]);
  return { booking };
}

export async function changeBookingSchedule(userId, id, action, payload) {
  const { cancellationPolicyId, scheduledAt, version } = payload || {};
  const bookRes = await findCustomerBooking(id, userId);
  if (bookRes.rows.length === 0) {
    throw appError(404, 'Booking not found.');
  }
  const row = bookRes.rows[0];
  if (
    row.dispatched_at ||
    !['requested', 'pending', 'confirmed', 'accepted', 'scheduled'].includes(row.status) ||
    !cancellationPolicyId ||
    (version != null && Number(row.version) !== Number(version))
  ) {
    throw appError(409, 'Booking cannot be modified in its current state.');
  }

  if (action === 'cancel') {
    const updated = await cancelBooking(id);
    return { booking: await buildFormattedBooking(updated.rows[0]) };
  }

  if (!scheduledAt || Number.isNaN(Date.parse(scheduledAt)) || Date.parse(scheduledAt) <= Date.now()) {
    throw appError(400, 'Choose a valid future schedule time.');
  }
  const updated = await rescheduleBooking(new Date(scheduledAt).toISOString(), id);
  return { booking: await buildFormattedBooking(updated.rows[0]) };
}

export async function updateTripSharing(user, bookingId, payload) {
  const { enabled } = payload || {};
  if (typeof enabled !== 'boolean') {
    throw appError(400, 'enabled boolean is required.');
  }
  if (enabled && !user.emergencyContact) {
    throw appError(409, 'Add an emergency contact before enabling trip sharing.');
  }

  const updated = await saveTripSharing(enabled, bookingId, user.id);
  if (updated.rows.length === 0) {
    throw appError(404, 'Booking not found.');
  }
  return { sharing: { enabled: Boolean(updated.rows[0].sharing_enabled) } };
}

export async function decideQuote(userId, bookingId, payload) {
  const { quoteId, quoteVersion, decision, bookingVersion } = payload || {};
  const bookRes = await findCustomerBooking(bookingId, userId);
  if (bookRes.rows.length === 0) {
    throw appError(404, 'Booking not found.');
  }
  const row = bookRes.rows[0];
  const isRevision = row.revision_status === 'awaiting_customer';
  const quote = isRevision ? row.pending_revision : row.repair_estimate;

  if (
    !quote ||
    quote.id !== quoteId ||
    Number(quote.version) !== Number(quoteVersion) ||
    !['approve', 'reject'].includes(decision) ||
    Number(row.version) !== Number(bookingVersion)
  ) {
    throw appError(409, 'Quote or booking state changed.');
  }

  const nextStatus = decision === 'approve' ? 'approved' : 'rejected';
  const nextApprovedQuote = decision === 'approve' ? quote : row.approved_quote;
  const nextQuotedAmount =
    decision === 'approve' ? Number(quote.total) : Number(row.quoted_amount);

  const updated = await saveQuoteDecision({
    status: nextStatus,
    approvedQuote: nextApprovedQuote ? JSON.stringify(nextApprovedQuote) : null,
    amount: nextQuotedAmount,
    bookingId: row.id,
    isRevision,
  });

  const booking = await buildFormattedBooking(updated.rows[0]);
  return {
    booking,
    decision: { quoteId: quote.id, quoteVersion: quote.version, decision },
  };
}

export async function approveRepair(userId, bookingId) {
  const updated = await approveBookingRepair(bookingId, userId);
  if (updated.rows.length === 0) {
    throw appError(404, 'Booking not found.');
  }
  return { booking: await buildFormattedBooking(updated.rows[0]) };
}

export async function requestInspection(userId, bookingId) {
  const updated = await markInspectionRequested(bookingId, userId);
  if (updated.rows.length === 0) {
    throw appError(404, 'Booking not found.');
  }
  return { booking: await buildFormattedBooking(updated.rows[0]) };
}

export async function getArrivalPin(userId, bookingId) {
  const result = await findCustomerBooking(bookingId, userId);
  if (result.rows.length === 0) {
    throw appError(404, 'Booking not found.');
  }
  const row = result.rows[0];
  if (row.arrival_verified_at || !row.arrival_pin_plain) {
    throw appError(404, 'Arrival PIN is no longer active.');
  }
  return {
    bookingId: String(row.id),
    pin: String(row.arrival_pin_plain),
    expiresAt: row.arrival_pin_expires_at
      ? new Date(row.arrival_pin_expires_at).toISOString()
      : new Date(Date.now() + 30 * 60 * 1000).toISOString(),
  };
}

export async function confirmTowingHandover(userId, bookingId, payload) {
  let details = payload?.details || payload || {};
  if (typeof details === 'string') {
    details = JSON.parse(details);
  }
  const { condition, vehicleReceived, keysReceived, damageNotes = '', pin } = details;
  const bookRes = await findCustomerBooking(bookingId, userId);
  if (bookRes.rows.length === 0) {
    throw appError(404, 'Booking not found.');
  }
  const row = bookRes.rows[0];
  if (
    !['no_new_damage', 'damage_reported'].includes(condition) ||
    vehicleReceived !== true ||
    keysReceived !== true
  ) {
    throw appError(409, 'Invalid handover confirmation fields.');
  }
  if (row.handover_pin_hash && pin && !verifyTokenHash(String(pin).trim(), row.handover_pin_hash)) {
    throw appError(409, 'Invalid handover PIN.');
  }

  const handover = {
    id: `HO-${row.id}`,
    status: 'confirmed',
    condition,
    damageNotes,
    keysReceived: true,
    vehicleReceived: true,
  };
  const nextTowingState = {
    ...(row.towing_state || {}),
    canConfirmHandover: false,
    handover,
  };

  await saveCustomerHandover(JSON.stringify(nextTowingState), row.id);

  return { handover };
}
