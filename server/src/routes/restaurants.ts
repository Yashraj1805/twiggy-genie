import { Router } from 'express';
import { requireAuth } from '../lib/auth.js';
import { getUserRow } from '../core/users.js';
import { getMenu, searchRestaurants } from '../core/restaurants.js';

export const restaurantsRouter = Router();
restaurantsRouter.use(requireAuth);

restaurantsRouter.get('/', (req, res, next) => {
  try {
    const user = getUserRow(req.userId!);
    const q = req.query;
    const results = searchRestaurants(user, {
      city: typeof q.city === 'string' ? q.city : undefined,
      cuisine: typeof q.cuisine === 'string' ? q.cuisine : undefined,
      vegOnly: q.veg === 'true',
      maxPriceBand: q.max_price_band ? Number(q.max_price_band) : undefined,
      minRating: q.min_rating ? Number(q.min_rating) : undefined,
      maxEtaMinutes: q.max_eta_minutes ? Number(q.max_eta_minutes) : undefined,
      openOnly: q.open_only === 'true',
    });
    res.json({ restaurants: results });
  } catch (err) {
    next(err);
  }
});

restaurantsRouter.get('/:id/menu', (req, res, next) => {
  try {
    const user = getUserRow(req.userId!);
    res.json(getMenu(String(req.params.id), user));
  } catch (err) {
    next(err);
  }
});
