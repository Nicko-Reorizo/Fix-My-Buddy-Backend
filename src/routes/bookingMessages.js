import { bookingMessageController } from '../controllers/bookingMessageController.js';

export function registerBookingMessages(router, basePath, role) {
  const path = `${basePath}/:id/:channel(mechanic|towing)/messages`;
  router.get(path, bookingMessageController.list(role));
  router.post(path, bookingMessageController.create(role));
}
