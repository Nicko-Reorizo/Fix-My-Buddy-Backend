import * as service from '../services/customerProfileService.js';

export async function getSupportConfig(_req, res, next) {
  try {
    const result = await service.getSupportConfig();
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function updateCustomerProfile(req, res, next) {
  try {
    const result = await service.updateCustomerProfile(req.user, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}
