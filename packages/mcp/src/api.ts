import type { ApiKeyConfig } from "./config.js";

export const REQUEST_TIMEOUT_MS = 30_000;

export interface ApiSettings {
  baseUrl: string;
  /** Optional. Sent as x-partner-id only when set. */
  partnerId?: string;
  key: ApiKeyConfig;
  fetch: typeof fetch;
  timeoutMs: number;
}

export interface ApiRequest {
  method: "GET" | "POST";
  /** Path beginning with `/v1/...`. Caller is responsible for encoding path segments. */
  path: string;
  /** Query parameters in order. Repeat a name to send an array. */
  query?: Array<[string, string]>;
  body?: unknown;
}

/**
 * Thrown for any failed call. `status` is null when no HTTP response was
 * received (timeout or network failure). `message` is the API's own `message`
 * when it sent one.
 */
export class ApiError extends Error {
  readonly status: number | null;
  readonly retryAfterSeconds?: number;

  constructor(status: number | null, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function buildUrl(settings: ApiSettings, request: ApiRequest): string {
  const url = new URL(settings.baseUrl + request.path);
  for (const [name, value] of request.query ?? []) {
    url.searchParams.append(name, value);
  }
  return url.toString();
}

export async function apiRequest(settings: ApiSettings, request: ApiRequest): Promise<unknown> {
  const headers: Record<string, string> = {
    accept: "application/json",
    [settings.key.header]: settings.key.value,
  };
  if (settings.partnerId) {
    headers["x-partner-id"] = settings.partnerId;
  }
  const init: RequestInit = { method: request.method, headers };
  if (request.body !== undefined) {
    headers["content-type"] = "application/json";
    init.body = JSON.stringify(request.body);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), settings.timeoutMs);
  init.signal = controller.signal;

  let response: Response;
  let text: string;
  try {
    response = await settings.fetch(buildUrl(settings, request), init);
    text = await response.text();
  } catch (error) {
    if (controller.signal.aborted) {
      throw new ApiError(null, `the request timed out after ${Math.round(settings.timeoutMs / 1000)} seconds`);
    }
    const reason = error instanceof Error ? error.message : String(error);
    throw new ApiError(null, `network error: ${reason}`);
  } finally {
    clearTimeout(timer);
  }

  let parsed: unknown;
  if (text.length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = undefined;
    }
  }

  if (!response.ok) {
    const apiMessage = extractMessage(parsed) ?? fallbackMessage(response.statusText, text);
    throw new ApiError(response.status, apiMessage, parseRetryAfter(response.headers.get("retry-after")));
  }

  if (parsed === undefined) {
    throw new ApiError(response.status, "the response was not valid JSON");
  }
  return parsed;
}

function extractMessage(body: unknown): string | undefined {
  if (body && typeof body === "object" && "message" in body) {
    const message = (body as { message: unknown }).message;
    if (typeof message === "string" && message.length > 0) return message;
  }
  return undefined;
}

function fallbackMessage(statusText: string, text: string): string {
  const snippet = text.trim().slice(0, 200);
  return snippet || statusText || "no message was returned";
}

function parseRetryAfter(header: string | null): number | undefined {
  if (header === null) return undefined;
  const seconds = Number(header.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const date = Date.parse(header);
  if (Number.isNaN(date)) return undefined;
  return Math.max(0, Math.ceil((date - Date.now()) / 1000));
}
