import { Router } from 'express';
import { providerController } from '../controllers/providerController.js';

export const providerRouter = Router();

providerRouter.post('/providers/search', providerController.search);
providerRouter.post('/providers/:id/quote', providerController.quote);
providerRouter.post('/repair-shops/search', providerController.searchRepairShops);
