import type { ErrorDto, OrderDto, OrderRequestDto, PaymentRequestDto, ProductDto, QuoteDto } from '@fena/contracts';

/** A failed request. `status` is 0 when no answer arrived at all. */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorDto['code'],
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError('NETWORK_ERROR', 'Cannot reach the server. Please try again.', 0);
  }

  // A proxy in front of a stopped API answers with an HTML page, not JSON.
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) {
    throw new ApiError(
      body?.code ?? 'UNEXPECTED_RESPONSE',
      body?.message ?? 'The server is not available right now.',
      response.status,
    );
  }
  return body as T;
}

const post = <T>(path: string, body: unknown, headers: Record<string, string> = {}) =>
  request<T>(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

export const getProducts = () => request<ProductDto[]>('/products');

export const quoteOrder = (order: OrderRequestDto) => post<QuoteDto>('/orders/quote', order);

export const createOrder = (order: OrderRequestDto, idempotencyKey: string) =>
  post<OrderDto>('/orders', order, { 'idempotency-key': idempotencyKey });

export const getOrders = (email: string) =>
  request<OrderDto[]>(`/orders?email=${encodeURIComponent(email)}`);

export const payOrder = (id: string, outcome: PaymentRequestDto['outcome']) =>
  post<OrderDto>(`/orders/${encodeURIComponent(id)}/payments`, { outcome });

export const refundOrder = (id: string) =>
  post<OrderDto>(`/orders/${encodeURIComponent(id)}/refund`, {});

export const getOrder = (id: string) => request<OrderDto>(`/orders/${encodeURIComponent(id)}`);
