'use client';

import { useEffect, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport, isDynamicToolUIPart, isToolUIPart, getToolOrDynamicToolName } from 'ai';
import { GenieMark } from '@/components/icons';

function summarizeToolOutput(output: unknown): unknown {
  if (output && typeof output === 'object' && 'structuredContent' in output) {
    return (output as { structuredContent: unknown }).structuredContent;
  }
  return output;
}

// Genie's replies use light markdown (bold, the occasional link) but never
// anything structural — a tiny inline parser is enough and skips pulling in
// a full markdown renderer for a chat bubble.
function renderInlineMarkdown(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    return <span key={i}>{part}</span>;
  });
}

const SUGGESTIONS = [
  'Order something spicy under ₹300 that arrives in 30 minutes',
  'Get me a light lunch',
  'Chicken biryani for two',
  'Track my last order',
];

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

// A Groq tool call round-trips to Railway fast enough that the "Calling X…"
// state is usually invisible — almost all of a 30-40s turn is model
// generation time between calls, not tool execution. So the label falls back
// to a message that escalates with elapsed time, since a flat "Thinking…"
// for 30+ seconds reads as stuck, especially mid-demo.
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

export function ChatPanel({
  token,
  onCartChanged,
  onOrderPlaced,
}: {
  token: string;
  onCartChanged: () => void;
  onOrderPlaced: (orderId: string) => void;
}) {
  const [input, setInput] = useState('');
  const historyRef = useRef<HTMLDivElement>(null);
  const seenOrderIds = useRef(new Set<string>());

  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({
      api: '/api/chat',
      headers: () => ({ Authorization: `Bearer ${token}` }),
    }),
  });

  const wasBusy = useRef(false);
  useEffect(() => {
    const busy = status === 'submitted' || status === 'streaming';
    if (wasBusy.current && !busy) {
      onCartChanged();
    }
    wasBusy.current = busy;
  }, [status, onCartChanged]);

  const busy = status === 'submitted' || status === 'streaming';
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
    if (!text.trim()) return;
    sendMessage({ text });
    setInput('');
  }

  const busyLabel = getBusyLabel(messages, busy, busyElapsedMs);

  return (
    <div className="panel chat-panel">
      <div className="chat-history" ref={historyRef}>
        {messages.length === 0 && (
          <div className="chat-empty-state">
            <div className="chat-empty-mark">
              <GenieMark />
            </div>
            <h2>What are you craving?</h2>
            <p>Diet, allergens and budget already come from your profile — just tell Genie what you want.</p>
            <div className="empty-suggestions">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="suggestion-card" onClick={() => handleSend(s)}>
                  {s}
                </button>
              ))}
            </div>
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
              if (isDynamicToolUIPart(part) || isToolUIPart(part)) {
                const name = getToolOrDynamicToolName(part);
                return (
                  <div className="msg-row assistant" key={i}>
                    <div className="tool-trace">
                      <span className="tool-name">
                        <span className="tool-dot" />
                        {name}
                      </span>
                      {part.input != null && Object.keys(part.input as object).length > 0 && (
                        <pre>{JSON.stringify(part.input, null, 1)}</pre>
                      )}
                      {part.state === 'output-available' && (
                        <pre>→ {JSON.stringify(summarizeToolOutput(part.output), null, 1)}</pre>
                      )}
                      {part.state === 'output-error' && <pre>error: {part.errorText}</pre>}
                    </div>
                  </div>
                );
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
              Connection lost before Genie could reply. If you were placing an order, check your
              cart or order status below — it may have already gone through.
            </div>
          </div>
        )}
      </div>

      {messages.length > 0 && (
        <div className="hint-chips">
          {SUGGESTIONS.map((s) => (
            <button key={s} className="hint-chip" onClick={() => handleSend(s)} disabled={busy}>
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
          placeholder="Ask Genie for something to eat…"
          disabled={busy}
        />
        <button className="send-btn" type="submit" disabled={busy || !input.trim()}>
          Send
        </button>
      </form>
    </div>
  );
}
