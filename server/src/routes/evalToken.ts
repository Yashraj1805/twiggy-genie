import { Router } from 'express';
import { createEvalUser } from '../core/users.js';

export const evalTokenRouter = Router();

// Required contract: POST /api/eval/token {diet, allergens, city, budget} -> {token}
evalTokenRouter.post('/token', (req, res, next) => {
  try {
    const { token } = createEvalUser(req.body ?? {});
    res.status(201).json({ token });
  } catch (err) {
    next(err);
  }
});
