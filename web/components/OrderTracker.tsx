'use client';

import { useEffect, useState } from 'react';
import { getOrder } from '@/lib/api';

const STAGES = ['PLACED', 'ACCEPTED', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED'];

interface StreamPayload {
  id: string;
  status: string;
  status_history: { status: string; at: string }[];
  eta_minutes: number;
}

export function OrderTracker({ token, orderId }: { token: string; orderId: string | null }) {
  const [data, setData] = useState<StreamPayload | null>(null);

  useEffect(() => {
    if (!orderId) {
      setData(null);
      return;
    }
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const id = orderId;
    async function poll() {
      try {
        const { order } = await getOrder(token, id);
        if (!active) return;
        setData(order);
        if (['DELIVERED', 'CANCELLED'].includes(order.status)) return;
      } catch {
        // Retry only this read. Never repeat a checkout request.
      }
      if (active) timer = setTimeout(poll, 4000);
    }
    void poll();
    return () => { active = false; clearTimeout(timer); };
  }, [orderId, token]);

  if (!orderId) return null;

  const currentIndex = data ? STAGES.indexOf(data.status) : -1;
  const cancelled = data?.status === 'CANCELLED';

  return (
    <div className="panel">
      <div className="panel-header">
        <span>Latest order</span>
        {data && <span className="money panel-header-sub">ETA {data.eta_minutes} min</span>}
      </div>
      <div className="order-tracker">
        {cancelled ? (
          <div className="order-cancelled">Order cancelled</div>
        ) : (
          <div className="order-stage-list">
            {STAGES.map((stage, i) => (
              <div
                key={stage}
                className={`order-stage ${i < currentIndex ? 'done' : ''} ${i === currentIndex ? 'current' : ''}`}
              >
                <span className="dot" />
                <span>{stage.replace(/_/g, ' ')}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
