import { withReviewTransaction, findMechanicReviews } from '../db/reviewRepository.js';
import { appError } from '../utils/appError.js';
import { ensureMechanicProfile } from './mechanicProfileService.js';

export async function submitReview(userId, bookingId, payload) {
  const { rating, body = '', clientId = '', version } = payload || {};
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || typeof body !== 'string' || body.length > 2000 || typeof clientId !== 'string' || clientId.length > 128) {
    throw appError(400, 'Provide a 1–5 star rating and a review up to 2000 characters.');
  }
  const review = await withReviewTransaction(async (transaction) => {
    const books = await transaction.lockCustomerBooking(bookingId, userId);
    const booking = books.rows[0];
    if (!booking) throw appError(404, 'Booking not found.');
    if (booking.status !== 'completed' || !booking.provider_id) {
      throw appError(409, 'Only completed services with an assigned provider can be rated.');
    }
    await transaction.lockReviewProvider(booking.provider_id);
    const previous = (await transaction.findBookingReview(booking.id)).rows[0];
    if (previous && clientId && previous.client_id === clientId) {
      if (previous.rating !== rating || previous.body !== body.trim()) {
        throw appError(409, 'This review request ID was already used.');
      }
      return previous;
    }
    if (previous && Number(version) !== previous.version) {
      throw appError(409, 'This review has changed. Refresh before editing.');
    }
    const result = await transaction.upsertBookingReview({
      bookingId: booking.id,
      customerId: userId,
      providerId: booking.provider_id,
      rating,
      body: body.trim(),
      clientId,
    });
    await transaction.refreshProviderRating(booking.provider_id);
    return result.rows[0];
  });
  return {
    review: {
      id: String(review.id),
      bookingId: String(review.booking_id),
      rating: Number(review.rating),
      body: review.body,
      version: Number(review.version),
    },
  };
}

export async function listMechanicReviews(user) {
  const profile = await ensureMechanicProfile(user);
  const result = await findMechanicReviews(profile.id);
  return {
    reviews: result.rows.map((r) => ({
      id: String(r.id),
      bookingId: String(r.booking_id),
      rating: Number(r.rating),
      body: r.body,
      customerName: r.customer_name,
      updatedAt: new Date(r.updated_at).toISOString(),
    })),
  };
}
