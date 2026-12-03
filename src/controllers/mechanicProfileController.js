import * as service from '../services/mechanicProfileService.js';

export async function getMechanicProfile(req, res, next) {
  try {
    const result = await service.getMechanicProfile(req.user);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function updateMechanicProfile(req, res, next) {
  try {
    const result = await service.updateMechanicProfile(req.user, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function updateAvailability(req, res, next) {
  try {
    const result = await service.updateAvailability(req.user, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function saveMechanicLocation(req, res, next) {
  try {
    const result = await service.saveMechanicLocation(req.user, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function recordPresence(req, res, next) {
  try {
    const result = await service.recordPresence(req.user);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}
