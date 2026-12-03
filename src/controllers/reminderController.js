import * as service from '../services/reminderService.js';

export async function listReminders(req, res, next) {
  try {
    const result = await service.listReminders(req.user.id);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function createReminder(req, res, next) {
  try {
    const result = await service.createReminder(req.user.id, req.body);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

export async function updateReminder(req, res, next) {
  try {
    const result = await service.updateReminder(req.user.id, req.params.id, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function deleteReminder(req, res, next) {
  try {
    await service.deleteReminder(req.user.id, req.params.id);
    return res.status(204).end();
  } catch (error) {
    return next(error);
  }
}
