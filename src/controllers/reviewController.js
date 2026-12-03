import * as service from '../services/reviewService.js';

export async function submitReview(req, res, next) {
  try {
    const result = await service.submitReview(req.user.id, req.params.id, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function listMechanicReviews(req, res, next) {
  try {
    const result = await service.listMechanicReviews(req.user);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}
