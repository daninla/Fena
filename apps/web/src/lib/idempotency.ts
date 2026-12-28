const STORAGE_KEY = 'order-key';

/**
 * One key for one order. It survives a reload, so repeating an order whose answer
 * was lost returns that order instead of creating a second one.
 */
export function idempotencyKeyFor(request: string): string {
  const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null') as {
    request: string;
    key: string;
  } | null;
  if (saved?.request === request) return saved.key;

  const key = crypto.randomUUID();
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ request, key }));
  return key;
}

/** After the order exists, the same content means a new order. */
export const forgetIdempotencyKey = () => sessionStorage.removeItem(STORAGE_KEY);
