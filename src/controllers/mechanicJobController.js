import * as service from '../services/mechanicJobService.js';

export async function listJobs(req, res, next) {
  try {
    const result = await service.listJobs(req.user, req.query.status);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function getJob(req, res, next) {
  try {
    const result = await service.getJob(req.user, req.params.jobId);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function updateJobLocation(req, res, next) {
  try {
    const result = await service.updateJobLocation(req.user, req.params.jobId, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function acceptJob(req, res, next) {
  try {
    const result = await service.acceptJob(req.user, req.params.jobId);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function declineJob(req, res, next) {
  try {
    const result = await service.declineJob(req.user, req.params.jobId);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function verifyArrivalPin(req, res, next) {
  try {
    const result = await service.verifyArrivalPin(req.user, req.params.jobId, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function submitDiagnosis(req, res, next) {
  try {
    const result = await service.submitDiagnosis(req.user, req.params.jobId, req.body);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

export async function createRepairQuote(req, res, next) {
  try {
    const result = await service.createRepairQuote(req.user, req.params.jobId, req.body);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

export async function requestAdditionalWork(req, res, next) {
  try {
    const result = await service.requestAdditionalWork(req.user, req.params.jobId, req.body);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

export async function updateJobProgress(req, res, next) {
  try {
    const result = await service.updateJobProgress(req.user, req.params.jobId, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function confirmMechanicHandover(req, res, next) {
  try {
    const result = await service.confirmMechanicHandover(req.user, req.params.jobId, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function completeJob(req, res, next) {
  try {
    const result = await service.completeJob(req.user, req.params.jobId);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}
