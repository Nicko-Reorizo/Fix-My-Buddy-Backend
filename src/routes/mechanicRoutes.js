import { Router } from 'express';
import { registerBookingMessages } from './bookingMessages.js';
import { requireAuth } from '../middleware/security.js';
import * as mechanicJobController from '../controllers/mechanicJobController.js';
import * as mechanicProfileController from '../controllers/mechanicProfileController.js';
import * as notificationController from '../controllers/notificationController.js';
import * as paymentController from '../controllers/paymentController.js';
import * as reviewController from '../controllers/reviewController.js';

export const mechanicRouter = Router();

mechanicRouter.use('/mechanics/me', requireAuth(['mechanic']));
registerBookingMessages(mechanicRouter, '/mechanics/me/jobs', 'mechanic');
mechanicRouter.get('/mechanics/me', mechanicProfileController.getMechanicProfile);
mechanicRouter.get('/mechanics/me/reviews', reviewController.listMechanicReviews);
mechanicRouter.patch('/mechanics/me/profile', mechanicProfileController.updateMechanicProfile);
mechanicRouter.patch('/mechanics/me/availability', mechanicProfileController.updateAvailability);
mechanicRouter.post('/mechanics/me/location', mechanicProfileController.saveMechanicLocation);
mechanicRouter.post('/mechanics/me/presence', mechanicProfileController.recordPresence);
mechanicRouter.get('/mechanics/me/jobs', mechanicJobController.listJobs);
mechanicRouter.get('/mechanics/me/jobs/:jobId', mechanicJobController.getJob);
mechanicRouter.post('/mechanics/me/jobs/:jobId/location', mechanicJobController.updateJobLocation);
mechanicRouter.post('/mechanics/me/jobs/:jobId/accept', mechanicJobController.acceptJob);
mechanicRouter.post('/mechanics/me/jobs/:jobId/decline', mechanicJobController.declineJob);
mechanicRouter.post(
  '/mechanics/me/jobs/:jobId/arrival-verification',
  mechanicJobController.verifyArrivalPin,
);
mechanicRouter.post('/mechanics/me/jobs/:jobId/diagnosis', mechanicJobController.submitDiagnosis);
mechanicRouter.post('/mechanics/me/jobs/:jobId/quotes', mechanicJobController.createRepairQuote);
mechanicRouter.post(
  '/mechanics/me/jobs/:jobId/additional-work',
  mechanicJobController.requestAdditionalWork,
);
mechanicRouter.patch('/mechanics/me/jobs/:jobId/progress', mechanicJobController.updateJobProgress);
mechanicRouter.post('/mechanics/me/jobs/:jobId/handover', mechanicJobController.confirmMechanicHandover);
mechanicRouter.post(
  '/mechanics/me/jobs/:jobId/payment-confirm',
  paymentController.confirmMechanicPayment,
);
mechanicRouter.post('/mechanics/me/jobs/:jobId/completion', mechanicJobController.completeJob);
mechanicRouter.get('/mechanics/me/earnings', paymentController.getMechanicEarnings);
mechanicRouter.get('/mechanics/me/updates', notificationController.listMechanicUpdates);
