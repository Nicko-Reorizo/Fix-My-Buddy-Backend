import { getProviderQuote, searchProviders, searchRepairShops, validProviderLocation } from '../services/providerService.js';

export const providerController = {
  async search(req, res, next) {
    try {
      const { location, filters = {}, ...requestFields } = req.body || {};
      if (!validProviderLocation(location)) return res.status(400).json({ error: 'Choose a valid pickup pin before finding mechanics.' });
      return res.json(await searchProviders({ location, filters, requestFields }));
    } catch (error) { return next(error); }
  },
  async quote(req, res, next) {
    try {
      const location = req.body?.location;
      if (!validProviderLocation(location)) return res.status(400).json({ error: 'Choose a valid pickup pin.' });
      const provider = await getProviderQuote(req.params.id, { location, request: req.body?.request });
      return res.json({ provider });
    } catch (error) { return next(error); }
  },
  async searchRepairShops(req, res, next) {
    try { return res.json(await searchRepairShops(req.body || {})); }
    catch (error) { return next(error); }
  },
};
