'use client';

import { useEffect, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, isDynamicToolUIPart, isToolUIPart, getToolOrDynamicToolName } from 'ai';
import { DishRail } from './DishRail';
import type { Venue, Profile } from '@/lib/api';

function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    return <span key={i}>{part}</span>;
  });
}

const SUGGESTIONS = ['Spicy under ₹300', 'Light lunch', 'Under 30 minutes', 'Track my last order'];

const TOOL_LABELS: Record<string, string> = {
  search_restaurants: 'Searching restaurants…',
  get_menu: 'Loading the menu…',
  add_to_cart: 'Adding to your cart…',
  view_cart: 'Checking your cart…',
  preview_order: 'Building your order preview…',
  place_order: 'Placing your order…',
  track_order: 'Checking your order status…',
  cancel_order: 'Cancelling your order…',
};

type ChatMessage = ReturnType<typeof useChat>['messages'][number];

function getBusyLabel(messages: ChatMessage[], busy: boolean, elapsedMs: number): string | null {
  if (!busy) return null;
  const last = messages[messages.length - 1];
  if (last && last.role === 'assistant') {
    const hasText = last.parts.some((p) => p.type === 'text' && p.text.trim().length > 0);
    if (hasText) return null;
    for (let i = last.parts.length - 1; i >= 0; i--) {
      const part = last.parts[i];
      if (isDynamicToolUIPart(part) || isToolUIPart(part)) {
        if (part.state !== 'output-available' && part.state !== 'output-error') {
          const name = getToolOrDynamicToolName(part);
          return TOOL_LABELS[name] ?? `Calling ${name}…`;
        }
        break;
      }
    }
  }
  if (elapsedMs > 15000) return 'Still working — this can take up to a minute…';
  if (elapsedMs > 5000) return 'Working on it…';
  return 'Thinking…';
}

export function ChatPanel({ onBusy, venues, profile, add, saving,
  token,
  onCartChanged,
  onOrderPlaced,
}: {
  onBusy: (busy: boolean) => void;
  venues: Venue[];
  profile: Profile | null;
  add: (id: string) => void;
  saving: boolean;
  token: string;
  onCartChanged: () => void;
  onOrderPlaced: (orderId: string) => void;
}) {
  const [input, setInput] = useState('');
  const historyRef = useRef<HTMLDivElement>(null);
  const seenOrderIds = useRef(new Set<string>());

  const { messages, setMessages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({
      api: '/api/chat',
      headers: () => ({ Authorization: `Bearer ${token}` }),
    }),
  });

  const wasBusy = useRef(false);
  useEffect(() => {
    const busy = status === 'submitted' || status === 'streaming';
    if (wasBusy.current && !busy) onCartChanged();
    wasBusy.current = busy;
  }, [status, onCartChanged]);

  const busy = status === 'submitted' || status === 'streaming';
  useEffect(() => { onBusy(busy); return () => onBusy(false); }, [busy, onBusy]);
  const busyStartRef = useRef<number | null>(null);
  const [busyElapsedMs, setBusyElapsedMs] = useState(0);
  useEffect(() => {
    if (!busy) {
      busyStartRef.current = null;
      setBusyElapsedMs(0);
      return;
    }
    if (busyStartRef.current == null) busyStartRef.current = Date.now();
    const id = setInterval(() => {
      setBusyElapsedMs(Date.now() - (busyStartRef.current ?? Date.now()));
    }, 1000);
    return () => clearInterval(id);
  }, [busy]);

  useEffect(() => {
    for (const message of messages) {
      if (message.role !== 'assistant') continue;
      for (const part of message.parts) {
        if (!isDynamicToolUIPart(part) && !isToolUIPart(part)) continue;
        if (part.state !== 'output-available') continue;
        const name = getToolOrDynamicToolName(part);
        if (name !== 'place_order') continue;
        const output = part.output as { structuredContent?: { id?: string } } | undefined;
        const orderId = output?.structuredContent?.id;
        if (orderId && !seenOrderIds.current.has(orderId)) {
          seenOrderIds.current.add(orderId);
          onOrderPlaced(orderId);
        }
      }
    }
  }, [messages, onOrderPlaced]);

  useEffect(() => {
    historyRef.current?.scrollTo({ top: historyRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, status]);

  function handleSend(text: string) {
    if (busy || saving || !text.trim()) return;
    sendMessage({ text });
    setInput('');
  }

  const busyLabel = getBusyLabel(messages, busy, busyElapsedMs);
  const last = messages.at(-1);
  const calls = last?.role === 'assistant'
    ? last.parts.filter(p => isToolUIPart(p) || isDynamicToolUIPart(p)) : [];
  const searchOnly = calls.length > 0 && calls.every(p => getToolOrDynamicToolName(p) === 'search_restaurants');
  const hasCards = searchOnly && calls.some(p => p.state === 'output-available' &&
    (p.output as { structuredContent?: { restaurants?: Venue[] } })?.structuredContent?.restaurants
      ?.some(v => v.is_open && v.matching_dishes?.some(d => d.diet_ok && d.allergen_safe)));

  return (
    <div className="panel chat-panel">
      <div className="chat-history" ref={historyRef}>
        {messages.length === 0 && (
          <div className="welcome">
            <div className="eyebrow">✦  {profile?.name && !profile.name.startsWith('Eval User') ? 'Hello, '+profile.name.split(' ')[0] : 'Your food concierge'}</div>
            <h2>What are you <em>craving?</em></h2>
            <p>Tell me a dish, a budget or just your mood.</p>
            <div className="moods">{SUGGESTIONS.map(s =>
              <button className="hint-chip" key={s} disabled={saving} onClick={() => handleSend(s)}>{s}</button>
            )}</div>
            <DishRail title="Picks near you" venues={venues} add={add} disabled={saving}/>
          </div>
        )}
        {messages.map((message) => (
          <div key={message.id}>
            {message.parts.map((part, i) => {
              if (part.type === 'text') {
                return (
                  <div className={`msg-row ${message.role}`} key={i}>
                    <div className="bubble">{renderInlineMarkdown(part.text)}</div>
                  </div>
                );
              }

              if ((isDynamicToolUIPart(part) || isToolUIPart(part)) &&
                part.state === 'output-available' && getToolOrDynamicToolName(part) === 'search_restaurants') {
                const result = part.output as { structuredContent?: { restaurants?: Venue[] } };
                const matches = result?.structuredContent?.restaurants;
                if (Array.isArray(matches)) return <DishRail key={i} title="Your matches" venues={matches} add={add} disabled={busy || saving}/>;
              }
              return null;
            })}
          </div>
        ))}
        {busyLabel && (
          <div className="msg-row assistant">
            <div className="bubble typing-bubble">
              <span className="typing-label">{busyLabel}</span>
              <span className="typing-dots">
                <span />
                <span />
                <span />
              </span>
            </div>
          </div>
        )}
        {error && !busy && (
          <div className="msg-row assistant">
            <div className="chat-error-banner">
              {hasCards ? 'Your matches are ready above. Genie couldn’t finish the written reply.'
                : searchOnly ? 'Search interrupted. Please try searching again.'
                : 'Genie lost its connection. Check your cart or order status before retrying an order.'}
            </div>
          </div>
        )}
      </div>

      {messages.length > 0 && (
        <div className="hint-chips">
          <button className="hint-chip" disabled={busy || saving} onClick={() => {setMessages([]); setInput('');}}>New chat</button>
          {(messages.at(-1)?.parts.some(p => (isToolUIPart(p) || isDynamicToolUIPart(p)) && getToolOrDynamicToolName(p) === 'search_restaurants') ? ['Cheaper options', 'Faster delivery', 'More like these', 'View cart'] : SUGGESTIONS).map((s) => (
            <button key={s} className="hint-chip" onClick={() => handleSend(s)} disabled={busy || saving}>
              {s}
            </button>
          ))}
        </div>
      )}

      <form
        className="chat-input-row"
        onSubmit={(e) => {
          e.preventDefault();
          handleSend(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask Genie…"
          disabled={busy || saving}
        />
        <button className="send-btn" type="submit" disabled={busy || saving || !input.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
