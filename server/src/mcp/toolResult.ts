import { AppError } from '../lib/errors.js';

export function ok<T>(data: T) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
    structuredContent: data as unknown as Record<string, unknown>,
  };
}

export function errResult(err: unknown) {
  if (err instanceof AppError) {
    const payload = { error: { code: err.code, message: err.message, details: err.details ?? null } };
    return {
      isError: true,
      content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }],
      structuredContent: payload,
    };
  }
  const message = err instanceof Error ? err.message : String(err);
  const payload = { error: { code: 'INTERNAL', message, details: null } };
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
  };
}
