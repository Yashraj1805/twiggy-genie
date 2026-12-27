import { useRef, useState } from 'react';
import { confirmCart, getCart, reviewCart, type Cart, type Review } from '@/lib/api';

export function Checkout({ token, cart, disabled, refresh, placed }: {
  token: string; cart: Cart; disabled: boolean;
  refresh: () => void; placed: (id: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [review, setReview] = useState<Review>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function next() {
    if (pending || disabled) return;
    if (!dialog.current?.open) dialog.current?.showModal();
    setPending(true);
    setError('');
    try {
      if (review?.status === 'ok') {
        const latest = (await getCart(token)).cart;
        if (latest.restaurant_id !== review.restaurant_id || latest.subtotal !== review.total ||
            latest.items.length !== review.items.length ||
            !review.items.every(i => latest.items.some(j => j.dish_id === i.dish_id && j.qty === i.qty))) {
          setError('Your cart changed. Close this window and review the new items.');
          refresh();
          return;
        }
        const { order } = await confirmCart(token, review.confirmation_id);
        dialog.current?.close();
        placed(order.id);
        refresh();
      } else {
        const result = await reviewCart(token, review?.status === 'needs_confirmation');
        if (result.total !== cart.subtotal || (result.status === 'ok' && result.restaurant_id !== cart.restaurant_id)) {
          setError('Cart updated. Please close and review again.');
          refresh();
        } else setReview(result);
      }
    } catch {
      setError(review?.status === 'ok' ? 'Could not verify placement. Check your latest order before trying again.' : 'Could not load your order. Refresh your cart and try again.');
    } finally { setPending(false); }
  }

  return <>
    <button className="review-btn" disabled={disabled || pending} onClick={next}>Review order →</button>
    <dialog className="review" ref={dialog} aria-label="Review order"
      onCancel={e => { if (pending) e.preventDefault(); }}
      onClose={() => { setReview(undefined); setError(''); }}>
      <h2>{cart.restaurant_name}</h2>
      {error ? <p role="alert">{error}</p> : review?.status === 'ok' ? <>
        {review.items.map(item => <p key={item.dish_id}>{item.qty} × {item.name} · ₹{item.qty * item.unit_price}</p>)}
        <strong>Total ₹{review.total} · ETA {review.eta_minutes} min</strong>
        <p>Demo order · No payment will be taken.</p>
      </> : review ? <p>₹{review.total} exceeds the ₹{review.threshold} limit. Continue to review?</p> : null}
      {!error && <button className="review-btn" disabled={pending} onClick={next}>
        {pending ? 'Please wait…' : review?.status === 'ok' ? 'Confirm order · ₹'+review.total : 'Continue to review'}
      </button>}
      <button className="logout-btn" disabled={pending} onClick={() => dialog.current?.close()}>Close</button>
    </dialog>
  </>;
}
