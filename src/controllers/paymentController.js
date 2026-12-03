import * as service from '../services/paymentService.js';

export async function createCheckoutSession(req, res, next) {
  try {
    const result = await service.createCheckoutSession(req.user, req.params.id, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function payForBooking(req, res, next) {
  try {
    const result = await service.payForBooking(req.user.id, req.params.id, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function reportPayment(req, res, next) {
  try {
    const result = await service.reportPayment(req.user.id, req.params.id, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function getReceipt(req, res, next) {
  try {
    const result = await service.getReceipt(req.user.id, req.params.id);
    res.setHeader('Content-Type', 'application/pdf');
    return res.send(result);
  } catch (error) {
    return next(error);
  }
}

export async function confirmMechanicPayment(req, res, next) {
  try {
    const result = await service.confirmMechanicPayment(req.user, req.params.jobId);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function getMechanicEarnings(req, res, next) {
  try {
    const result = await service.getMechanicEarnings(req.user);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}
