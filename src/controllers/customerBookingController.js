import * as service from '../services/bookingService.js';

export async function listBookings(req, res, next) {
  try {
    const result = await service.listBookings(req.user.id);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function createBooking(req, res, next) {
  try {
    const result = await service.createBooking(req.user.id, req.body);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

export async function changeBookingSchedule(req, res, next) {
  try {
    const { id, action } = req.params;
    const result = await service.changeBookingSchedule(req.user.id, id, action, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function updateTripSharing(req, res, next) {
  try {
    const result = await service.updateTripSharing(req.user, req.params.id, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function decideQuote(req, res, next) {
  try {
    const result = await service.decideQuote(req.user.id, req.params.id, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function approveRepair(req, res, next) {
  try {
    const result = await service.approveRepair(req.user.id, req.params.id);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function requestInspection(req, res, next) {
  try {
    const result = await service.requestInspection(req.user.id, req.params.id);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function getArrivalPin(req, res, next) {
  try {
    const result = await service.getArrivalPin(req.user.id, req.params.id);
    res.setHeader('Cache-Control', 'no-store');
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function confirmTowingHandover(req, res, next) {
  try {
    const result = await service.confirmTowingHandover(req.user.id, req.params.id, req.body);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}
