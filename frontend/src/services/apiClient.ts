import { env } from '../config/env';
import type {
  CreateTransactionPayload,
  FeeConfigView,
  PayTransactionPayload,
  ProblemDetails,
  ProductView,
  TransactionDetailView,
} from '../types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly problem: ProblemDetails,
  ) {
    super(problem.detail);
    this.name = 'ApiError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST';
  body?: unknown;
  headers?: Record<string, string>;
  retries?: number;
}

const timeoutMs = 12000;

const fallbackProblem = (status: number, detail: string): ProblemDetails => ({
  type: `https://api.checkout.local/errors/http-${status}`,
  title: 'Request failed',
  status,
  detail,
  code: `HTTP_${status}`,
});

const parseProblem = async (response: Response): Promise<ProblemDetails> => {
  try {
    const body = (await response.json()) as Partial<ProblemDetails>;
    return {
      type: body.type ?? 'about:blank',
      title: body.title ?? 'Request failed',
      status: body.status ?? response.status,
      detail: body.detail ?? response.statusText,
      instance: body.instance,
      code: body.code,
      errors: body.errors,
    };
  } catch {
    return fallbackProblem(response.status, response.statusText || 'Request failed');
  }
};

const request = async <T>(path: string, options: RequestOptions = {}): Promise<T> => {
  const { method = 'GET', body, headers = {}, retries = 0 } = options;
  let lastError: unknown = new Error('Request failed');

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${env.apiBaseUrl}${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      if (!response.ok) {
        const problem = await parseProblem(response);
        if (response.status >= 500 && attempt < retries) {
          lastError = new ApiError(response.status, problem);
          continue;
        }
        throw new ApiError(response.status, problem);
      }
      return (await response.json()) as T;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      lastError = error;
      if (attempt >= retries) break;
    } finally {
      clearTimeout(timer);
    }
  }

  if (lastError instanceof Error) {
    throw new TypeError(lastError.message);
  }
  throw new TypeError('Request failed');
};

export const apiClient = {
  listProducts: async (): Promise<ProductView[]> => {
    const response = await request<{ data: ProductView[] }>('/products', { retries: 2 });
    return response.data;
  },
  getProductById: async (id: string): Promise<ProductView> =>
    request<ProductView>(`/products/${id}`, { retries: 2 }),
  getFeeConfig: async (): Promise<FeeConfigView> =>
    request<FeeConfigView>('/config/fees', { retries: 2 }),
  createTransaction: async (
    payload: CreateTransactionPayload,
    idempotencyKey: string,
  ): Promise<{ transaction: TransactionDetailView; location: string | null }> => {
    const response = await fetch(`${env.apiBaseUrl}/transactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new ApiError(response.status, await parseProblem(response));
    return {
      transaction: (await response.json()) as TransactionDetailView,
      location: response.headers.get('Location'),
    };
  },
  payTransaction: async (
    id: string,
    payload: PayTransactionPayload,
    idempotencyKey?: string,
  ): Promise<TransactionDetailView> =>
    request<TransactionDetailView>(`/transactions/${id}/payments`, {
      method: 'POST',
      body: payload,
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    }),
  getTransactionById: async (id: string): Promise<TransactionDetailView> =>
    request<TransactionDetailView>(`/transactions/${id}`),
};
