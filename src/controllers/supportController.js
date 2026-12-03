import * as service from '../services/supportService.js';

export async function listSupportMessages(req, res, next) {
  try {
    const result = await service.listSupportMessages(req.user.id);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function sendSupportMessage(req, res, next) {
  try {
    const result = await service.sendSupportMessage(req.user.id, req.body);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

export async function listDisputes(req, res, next) {
  try {
    const result = await service.listDisputes(req.user.id);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function fileDispute(req, res, next) {
  try {
    const result = await service.fileDispute(req.user.id, req.body, req.evidenceFiles);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}
