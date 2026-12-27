import { useRef, useState } from 'react';
import type { Venue } from '@/lib/api';

const categories: [RegExp, string][] = [
  [/salad|chaat/i,'salad'], [/roll/i,'roll'], [/noodle/i,'noodles'],
  [/biryani|rice|khichdi/i,'rice'], [/prawn|crab|fish/i,'fish'],
  [/chicken/i,'chicken'], [/dosa|bhature|paratha/i,'bread'],
  [/brownie|chikki/i,'cookie'], [/rasmalai|custard|jamun/i,'sweet'],
  [/pav|dabeli/i,'bread'], [/vada/i,'donut'], [/dal|curry|masala/i,'curry'],
];

export function DishRail({ venues, title, add, disabled }: {
  venues: Venue[]; title: string; add: (id: string) => void; disabled: boolean;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const drag = useRef<{x:number; left:number} | null>(null);
  const [position, setPosition] = useState(0);
  const seen = new Set<string>();
  const cards = venues.flatMap(v => (v.matching_dishes ?? [])
    .filter(d => v.is_open && d.diet_ok && d.allergen_safe)
    .map((d, rank) => ({ ...d, restaurant: v.name, rank })))
    .sort((a,b) => a.rank - b.rank)
    .filter(d => {
      const key = d.restaurant + d.name.split(' (')[0];
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  if (!cards.length) return null;
  function step(direction: number) {
    const el = rail.current!;
    el.scrollBy({left: direction * (el.children[0].clientWidth + 16), behavior: 'smooth'});
  }
  return <section className="picks" aria-label={title}>
    <div className="pick-title">
      <h3>{title}</h3>
      <span>{position + 1} / {cards.length}</span>
      <button aria-label="Previous dishes" onClick={() => step(-1)}>←</button>
      <button aria-label="Next dishes" onClick={() => step(1)}>→</button>
    </div>
    <div ref={rail} className="rail" tabIndex={0}
      onScroll={e => {
        const el = e.currentTarget;
        setPosition(Math.max(0, Math.min(cards.length-1, Math.round(el.scrollLeft / (el.children[0].clientWidth + 16)))));
      }}
      onPointerDown={e => {
        if (e.pointerType !== 'mouse' || e.button || (e.target as Element).closest('button')) return;
        const el = e.currentTarget;
        el.setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, left: el.scrollLeft };
        el.style.scrollSnapType = 'none';
      }}
      onPointerMove={e => {
        if (drag.current) e.currentTarget.scrollLeft = drag.current.left + drag.current.x - e.clientX;
      }}
      onLostPointerCapture={e => {drag.current = null; e.currentTarget.style.scrollSnapType = '';}}>
      {cards.map((d,i) => {
        const art = categories.find(([pattern]) => pattern.test(d.name))?.[1] ?? 'bowl';
        return <article className="dish" key={d.id}>
          <div className={'art tint'+i%4}>
            <img src={'/food/'+art+'.png'} alt="" draggable={false}/>
            <small>★ {d.rating.toFixed(1)}</small>
          </div>
          <div className="dish-copy">
            <small>{d.restaurant}</small>
            <strong><i className={d.veg_type}/>{d.name}</strong>
            <div><b>₹{d.price}</b><button disabled={disabled} aria-label={'Add '+d.name+' from '+d.restaurant} onClick={() => add(d.id)}>+ Add</button></div>
          </div>
        </article>;
      })}
    </div>
  </section>;
}
