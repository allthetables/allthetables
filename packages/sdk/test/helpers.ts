export interface FetchCall {
  url: string;
  init: RequestInit;
}

/**
 * A fetch stand-in that records every call and answers with `respond`.
 * No network is used.
 */
export function stubFetch(
  respond: (url: string, init: RequestInit) => Response | Promise<Response>,
): { fetch: typeof fetch; calls: FetchCall[] } {
  const calls: FetchCall[] = [];
  const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const resolved = init ?? {};
    calls.push({ url, init: resolved });
    return respond(url, resolved);
  }) as unknown as typeof fetch;
  return { fetch: fetchImpl, calls };
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}
