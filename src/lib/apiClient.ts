export class ApiClientError extends Error {
  status: number;
  errorCode: string;
  quotaExhausted: boolean;
  authRequired: boolean;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    errorCode = 'API_ERROR',
    opts?: { quotaExhausted?: boolean; authRequired?: boolean; retryAfterSeconds?: number }
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.errorCode = errorCode;
    this.quotaExhausted = Boolean(opts?.quotaExhausted);
    this.authRequired = Boolean(opts?.authRequired);
    this.retryAfterSeconds = opts?.retryAfterSeconds;
  }
}

function messageForNonJsonStatus(status: number): { message: string; errorCode: string } {
  switch (status) {
    case 400:
      return { message: 'The request was invalid. Please verify your document and try again.', errorCode: 'BAD_REQUEST' };
    case 401:
      return { message: 'Please sign in to perform this action.', errorCode: 'UNAUTHORIZED' };
    case 404:
      return {
        message: 'The requested API endpoint could not be found. Ensure the backend server is deployed and running, then refresh the app.',
        errorCode: 'NOT_FOUND',
      };
    case 413:
      return { message: 'The document payload is too large for the server. Try a smaller PDF or fewer pages.', errorCode: 'PAYLOAD_TOO_LARGE' };
    case 429:
      return { message: 'AI quota or rate limit was reached. Please wait and try again.', errorCode: 'RATE_LIMIT_OR_QUOTA' };
    case 502:
      return { message: 'The server gateway returned an invalid response. Please try again shortly.', errorCode: 'BAD_GATEWAY' };
    case 503:
      return { message: 'The service is temporarily unavailable. Please try again shortly.', errorCode: 'SERVICE_UNAVAILABLE' };
    case 504:
      return { message: 'The request timed out before the server finished processing. Try a shorter summary mode or smaller PDF.', errorCode: 'GATEWAY_TIMEOUT' };
    default:
      return {
        message: 'The server returned an unexpected HTML response instead of JSON. Please retry.',
        errorCode: 'NON_JSON_RESPONSE',
      };
  }
}

function resolveApiUrl(endpoint: string): string {
  if (/^https?:\/\//i.test(endpoint)) return endpoint;
  const configuredBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  const normalizedPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return configuredBase ? `${configuredBase}${normalizedPath}` : normalizedPath;
}

export async function postJson<T extends Record<string, unknown>>(
  endpoint: string,
  body?: unknown,
  options?: { headers?: Record<string, string>; signal?: AbortSignal }
): Promise<T> {
  const targetUrl = resolveApiUrl(endpoint);
  let resp: Response;
  try {
    resp = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(options?.headers || {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: options?.signal,
    });
  } catch (err) {
    console.error('[API Network Error]', { endpoint, error: err instanceof Error ? err.message : String(err) });
    throw new ApiClientError(
      'Unable to reach the server. Please check your internet connection and try again.',
      0,
      'NETWORK_ERROR'
    );
  }

  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  const isJsonHeader = contentType.includes('application/json') || contentType.includes('+json');

  // Always inspect raw text before parsing when non-JSON or malformed
  const rawText = await resp.text();
  const looksLikeHtml = /^\s*(?:<!doctype|<html|<head|<body)/i.test(rawText);

  if (!isJsonHeader || looksLikeHtml) {
    console.error('[API Non-JSON Response]', {
      endpoint,
      status: resp.status,
      contentType,
      bodyPreview: rawText.slice(0, 160).replace(/\s+/g, ' '),
    });
    const mapped = messageForNonJsonStatus(resp.status);
    const retryAfter = Number(resp.headers.get('retry-after'));
    throw new ApiClientError(mapped.message, resp.status, mapped.errorCode, {
      quotaExhausted: false,
      authRequired: resp.status === 401,
      retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter > 0 ? Math.ceil(retryAfter) : undefined,
    });
  }

  let data: Record<string, unknown>;
  try {
    data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
  } catch {
    console.error('[API Malformed JSON]', {
      endpoint,
      status: resp.status,
      contentType,
      bodyPreview: rawText.slice(0, 160).replace(/\s+/g, ' '),
    });
    throw new ApiClientError(
      'Received malformed JSON from the server. Please try again.',
      resp.status,
      'MALFORMED_JSON'
    );
  }

  if (!resp.ok || data.success === false) {
    const serverMsg =
      typeof data.error === 'string' && data.error.trim()
        ? data.error
        : messageForNonJsonStatus(resp.status).message;
    const errorCode = typeof data.error_code === 'string' ? data.error_code : 'API_ERROR';
    const headerRetry = Number(resp.headers.get('retry-after'));
    const bodyRetry = typeof data.retryAfterSeconds === 'number' ? data.retryAfterSeconds : undefined;
    const retryAfterSeconds =
      bodyRetry ?? (Number.isFinite(headerRetry) && headerRetry > 0 ? Math.ceil(headerRetry) : undefined);
    const isQuota = Boolean(data.quotaExhausted) || errorCode === 'QUOTA_EXHAUSTED';
    console.error('[API Error]', { endpoint, status: resp.status, errorCode, quotaExhausted: isQuota });
    throw new ApiClientError(serverMsg, resp.status, errorCode, {
      quotaExhausted: isQuota,
      authRequired: Boolean(data.authRequired) || resp.status === 401,
      retryAfterSeconds,
    });
  }

  return data as T;
}
