import { Router } from 'express';
import { login, signup, getProfile } from '../core/users.js';
import { requireAuth } from '../lib/auth.js';

export const authRouter = Router();

authRouter.post('/signup', (req, res, next) => {
  try {
    const result = signup(req.body ?? {});
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', (req, res, next) => {
  try {
    const { email, password } = req.body ?? {};
    const result = login(email, password);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, (req, res, next) => {
  try {
    res.json({ profile: getProfile(req.userId!) });
  } catch (err) {
    next(err);
  }
});
