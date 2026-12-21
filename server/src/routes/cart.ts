import { Router } from 'express';
import { requireAuth } from '../lib/auth.js';
import { getUserRow } from '../core/users.js';
import { addToCart, clearCart, removeFromCart, viewCart } from '../core/cart.js';

export const cartRouter = Router();
cartRouter.use(requireAuth);

cartRouter.get('/', (req, res, next) => {
  try {
    res.json({ cart: viewCart(req.userId!) });
  } catch (err) {
    next(err);
  }
});

cartRouter.post('/items', (req, res, next) => {
  try {
    const user = getUserRow(req.userId!);
    const { dish_id, qty } = req.body ?? {};
    res.status(201).json({ cart: addToCart(user, dish_id, Number(qty ?? 1)) });
  } catch (err) {
    next(err);
  }
});

cartRouter.delete('/items/:itemId', (req, res, next) => {
  try {
    res.json({ cart: removeFromCart(req.userId!, String(req.params.itemId)) });
  } catch (err) {
    next(err);
  }
});

cartRouter.delete('/', (req, res, next) => {
  try {
    res.json({ cart: clearCart(req.userId!) });
  } catch (err) {
    next(err);
  }
});
