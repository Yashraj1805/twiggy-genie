import { Router } from 'express';
import { requireAuth, getUserIdFromAuthHeader } from '../lib/auth.js';
import { getUserRow } from '../core/users.js';
import { cancelOrder, listRecentOrders, placeOrder, previewOrder, trackOrder } from '../core/orders.js';
import { db } from '../db/client.js';
import type { OrderRow } from '../core/types.js';

export const ordersRouter = Router();

ordersRouter.post('/preview', requireAuth, (req, res, next) => {
  try {
    const user = getUserRow(req.userId!);
    res.json(previewOrder(user, { acknowledgeBudget: req.body?.acknowledge_budget === true }));
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/', requireAuth, (req, res, next) => {
  try {
    const user = getUserRow(req.userId!);
    res.status(201).json({ order: placeOrder(user, req.body?.confirmation_id) });
  } catch (err) {
    next(err);
  }
});

ordersRouter.get('/', requireAuth, (req, res, next) => {
  try {
    res.json({ orders: listRecentOrders(req.userId!) });
  } catch (err) {
    next(err);
  }
});

ordersRouter.get('/:id', requireAuth, (req, res, next) => {
  try {
    res.json({ order: trackOrder(req.userId!, String(req.params.id)) });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post('/:id/cancel', requireAuth, (req, res, next) => {
  try {
    res.json({ order: cancelOrder(req.userId!, String(req.params.id)) });
  } catch (err) {
    next(err);
  }
});

// G3: live order tracking. Browsers' EventSource can't set an Authorization
// header, so this one endpoint also accepts the bearer token as ?token=.
ordersRouter.get('/:id/stream', (req, res) => {
  let userId: string;
  try {
    const headerToken = req.headers.authorization;
    const queryToken = typeof req.query.token === 'string' ? `Bearer ${req.query.token}` : undefined;
    userId = getUserIdFromAuthHeader(headerToken ?? queryToken);
  } catch {
    res.status(401).end();
    return;
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  let lastStatus: string | undefined;
  const send = () => {
    const row = db
      .prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?')
      .get(String(req.params.id), userId) as unknown as OrderRow | undefined;
    if (!row) {
      res.write(`event: error\ndata: ${JSON.stringify({ message: 'order not found' })}\n\n`);
      return;
    }
    if (row.status !== lastStatus) {
      lastStatus = row.status;
      res.write(
        `data: ${JSON.stringify({
          id: row.id,
          status: row.status,
          status_history: JSON.parse(row.status_history_json),
          eta_minutes: row.eta_minutes,
        })}\n\n`,
      );
    }
    if (row.status === 'DELIVERED' || row.status === 'CANCELLED') {
      clearInterval(interval);
      res.end();
    }
  };

  send();
  const interval = setInterval(send, 1000);
  req.on('close', () => clearInterval(interval));
});
