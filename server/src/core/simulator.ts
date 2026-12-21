import { db } from '../db/client.js';
import { env } from '../env.js';
import { ORDER_STATUSES } from './types.js';
import type { OrderRow } from './types.js';

const STAGE_MS = env.simStageSeconds * 1000;

/**
 * Advances an order PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
 * on a timer. Timing is compressed (SIM_STAGE_SECONDS per hop, default 6s) so
 * demos and the eval script don't block on real delivery-time minutes; the
 * state machine itself is the same one a real dispatch system would run.
 */
export function scheduleProgression(orderId: string): void {
  let idx = ORDER_STATUSES.indexOf('PLACED');

  function step() {
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as unknown as OrderRow | undefined;
    if (!order || order.status === 'CANCELLED') return;

    idx += 1;
    if (idx >= ORDER_STATUSES.length) return;
    const nextStatus = ORDER_STATUSES[idx];

    const history = JSON.parse(order.status_history_json) as { status: string; at: string }[];
    history.push({ status: nextStatus, at: new Date().toISOString() });

    db.prepare('UPDATE orders SET status = ?, status_history_json = ?, updated_at = ? WHERE id = ?').run(
      nextStatus,
      JSON.stringify(history),
      new Date().toISOString(),
      orderId,
    );

    if (nextStatus !== 'DELIVERED') setTimeout(step, STAGE_MS).unref();
  }

  setTimeout(step, STAGE_MS).unref();
}
