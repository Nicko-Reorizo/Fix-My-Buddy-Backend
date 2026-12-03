import * as service from '../services/vehicleService.js';

export async function listVehicles(req, res, next) {
  try {
    const result = await service.listVehicles(req.user.id);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function createVehicle(req, res, next) {
  try {
    const result = await service.createVehicle(req.user.id, req.body);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

export async function updateVehicle(req, res, next) {
  try {
    const result = await service.updateVehicle(req.user.id, req.params.id, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function deleteVehicle(req, res, next) {
  try {
    await service.deleteVehicle(req.user.id, req.params.id);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}
