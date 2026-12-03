import * as service from '../services/notificationService.js';

export async function listCustomerUpdates(req, res, next) {
  try {
    const result = await service.listCustomerUpdates(req.user.id);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function markUpdatesRead(req, res, next) {
  try {
    const result = await service.markUpdatesRead(req.user.id, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function listMechanicUpdates(req, res, next) {
  try {
    const result = await service.listMechanicUpdates(req.user.id);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}
