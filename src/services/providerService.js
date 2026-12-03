import { findActiveRepairShops, findAvailableProvider, findAvailableProviders, findCancellationPolicy, findProviderReviews } from '../db/providerRepository.js';
import { haversineKm } from '../utils/validation.js';
import { demoEmails, locationIsValid, presenceMaxAgeSeconds } from '../utils/matching.js';
import { calculateDistancePricing } from '../utils/pricing.js';

export const validProviderLocation = locationIsValid;

async function formatProviderRecord(profile, { location, request } = {}) {
  const distanceKm = haversineKm(Number(location?.latitude), Number(location?.longitude), Number(profile.latitude), Number(profile.longitude)) ?? 1.5;
  const distanceMeters = Math.max(100, Math.round(distanceKm * 1000));
  const etaMinutes = Math.max(4, Math.round(distanceKm * 4.5));
  const serviceType = request?.serviceType === 'towing' ? 'towing' : 'mechanic';
  const estimate = calculateDistancePricing({ profile, serviceType, distanceKm });
  const [policyRes, reviewsRes] = await Promise.all([
    findCancellationPolicy(profile.cancellation_policy_id || 'policy-standard-v1'),
    findProviderReviews(profile.id),
  ]);
  const cancellationPolicy = policyRes.rows[0] || {
    id: 'policy-standard-v1',
    text: 'Free cancellation before provider dispatch. Once the provider is en route, the call-out fee may apply.',
  };
  const record = {
    id: String(profile.id), name: profile.display_name, verified: Boolean(profile.verified),
    rating: profile.rating == null ? null : Number(profile.rating), reviewsCount: Number(profile.reviews_count || 0),
    jobsCompleted: Number(profile.jobs_completed || 0), distanceKm, distanceMeters, etaMinutes,
    specialties: Array.isArray(profile.specialties) ? profile.specialties : [],
    credentials: Array.isArray(profile.credentials) ? profile.credentials : [],
    ...(profile.latitude != null && profile.longitude != null ? { latitude: Number(profile.latitude), longitude: Number(profile.longitude) } : {}),
    estimate,
    cancellationPolicy: { id: String(cancellationPolicy.id), text: cancellationPolicy.text },
    customerReviews: reviewsRes.rows.map((r) => ({ id: String(r.id), authorName: r.author_name || 'Customer', rating: Number(r.rating), createdAt: new Date(r.created_at).toISOString(), text: r.text || '' })),
  };
  if (serviceType === 'towing') record.towingQuote = {
    routeId: `ROUTE-${profile.id}`, version: 1, distanceKm: Math.max(0.1, distanceKm), distanceMeters,
    pickupAddress: location?.address || 'Pickup location', destinationAddress: request?.destination || 'Repair shop destination',
    equipment: profile.flatbed_capability ? `Flatbed (${profile.flatbed_capability})` : 'Wheel-lift tow truck',
  };
  return record;
}

export async function searchProviders({ location, filters = {}, requestFields = {} }) {
  const radiusKm = Number(filters.radiusKm || 15);
  const minimumRating = Number(filters.minimumRating || 0);
  const verifiedOnly = Boolean(filters.verifiedOnly);
  const specialty = typeof filters.specialty === 'string' ? filters.specialty.trim() : '';
  const maximumVisitPrice = filters.maximumVisitPrice !== '' && filters.maximumVisitPrice != null ? Number(filters.maximumVisitPrice) : null;
  const result = await findAvailableProviders(demoEmails, presenceMaxAgeSeconds());
  const formatted = [];
  for (const profile of result.rows) {
    if (verifiedOnly && !profile.verified) continue;
    const wantsTowing = requestFields.serviceType === 'towing';
    if (wantsTowing && !profile.specialties?.some((s) => s.toLowerCase() === 'towing')) continue;
    if (Number(profile.rating || 0) < minimumRating) continue;
    if (specialty && Array.isArray(profile.specialties) && !profile.specialties.some((s) => s.toLowerCase() === specialty.toLowerCase())) continue;
    const item = await formatProviderRecord(profile, { location, request: requestFields });
    if (item.distanceKm > radiusKm || item.distanceKm > Number(profile.service_radius_km)) continue;
    if (maximumVisitPrice !== null && item.estimate.total > maximumVisitPrice) continue;
    formatted.push(item);
  }
  const sort = filters.sort || 'eta';
  formatted.sort((a, b) => sort === 'price' ? a.estimate.total - b.estimate.total
    : sort === 'rating' ? (b.rating || 0) - (a.rating || 0)
      : sort === 'distance' ? a.distanceKm - b.distanceKm : a.etaMinutes - b.etaMinutes);
  return { providers: formatted, recommendedProviderId: formatted[0]?.id || null };
}

export async function getProviderQuote(providerId, { location, request }) {
  const result = await findAvailableProvider(demoEmails, presenceMaxAgeSeconds(), String(providerId));
  if (!result.rows.length) throw Object.assign(new Error('Provider not found.'), { status: 404 });
  return formatProviderRecord(result.rows[0], { location, request });
}

export async function searchRepairShops({ location, vehicleType, radiusKm = 15 }) {
  const result = await findActiveRepairShops();
  const shops = [];
  for (const row of result.rows) {
    if (vehicleType && Array.isArray(row.vehicle_types) && !row.vehicle_types.includes(vehicleType)) continue;
    const dist = haversineKm(Number(location?.latitude), Number(location?.longitude), Number(row.latitude), Number(row.longitude));
    if (dist !== null && dist > Number(radiusKm || 30)) continue;
    shops.push({ id: String(row.id), name: row.name, address: row.address, latitude: Number(row.latitude), longitude: Number(row.longitude), ...(dist !== null ? { distanceKm: dist } : { distanceKm: 2.0 }) });
  }
  return { shops };
}
