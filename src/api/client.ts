import {API_BASE} from './config';
import {ApiError, NetworkError} from './types';

const REQUEST_TIMEOUT_MS = 20000;
const OFFLINE_MESSAGE = "You're offline. Check your connection and try again.";
const TIMEOUT_MESSAGE = 'This is taking longer than usual. Check your connection and try again.';

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
    ...(token ? {Authorization: `Bearer ${token}`} : {}),
  };

  const url = path.startsWith('http') ? path : `${API_BASE}${path}`;
  const method = (options.method ?? 'GET').toUpperCase();

  if (['POST', 'PUT', 'PATCH'].includes(method) && options.body) {
    try {
      console.log(`[API] 📤 ${method} ${url}`, JSON.parse(options.body as string));
    } catch {
      console.log(`[API] 📤 ${method} ${url}`, options.body);
    }
  }

  // Without a limit, a slow or captive connection leaves screens spinning forever.
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(url, {...options, headers, signal: controller.signal});
  } catch (e) {
    // fetch only rejects when the server was never reached: offline, DNS failure or the time limit.
    console.warn(`[API] ⚠️ ${method} ${url} → ${timedOut ? 'timed out' : 'no connection'}`, e);
    throw new NetworkError(timedOut ? TIMEOUT_MESSAGE : OFFLINE_MESSAGE, timedOut);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      const backendMessage =
        body?.detail ??
        body?.message ??
        body?.error ??
        body?.title ??
        body?.error_description;

      if (backendMessage) {
        message =
          typeof backendMessage === 'string'
            ? backendMessage
            : JSON.stringify(backendMessage);
      }
      console.warn(`[API] ❌ ${method} ${url} → ${response.status}`, body);
    } catch {
      console.warn(`[API] ❌ ${method} ${url} → ${response.status}`);
    }
    throw new ApiError(response.status, message);
  }

  const contentType = response.headers.get('content-type') ?? '';
  const hasBody = response.status !== 204 && contentType.includes('json');
  const data = hasBody ? ((await response.json()) as T) : (undefined as T);
  console.log(`[API] ✅ ${method} ${url} → ${response.status}`, data);
  return data;
}

export default request;
