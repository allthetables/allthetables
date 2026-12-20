// Shared helpers for the unit tests. No network: every request goes through a stub fetch.

export const PARTNER_ID = "3e4f1a2b-0000-0000-0000-abcdef123456";
export const API_KEY = "test-api-key-0000";
export const PUBLIC_KEY = "test-public-key-0000";
export const VENUE_ID = "d11870bb-c8f3-4395-bae9-f3e774840410";

export function configFor(overrides = {}) {
  return {
    partnerId: PARTNER_ID,
    key: { header: "x-api-key", value: API_KEY },
    baseUrl: "https://api.example.test",
    problems: [],
    ...overrides,
  };
}

export function jsonResponse(body, init = {}) {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
  });
}

/**
 * Stub fetch. `respond` receives the call index and returns a Response (or
 * throws). Every call is recorded with its parsed URL, method, headers and body.
 */
export function stubFetch(respond = () => jsonResponse({})) {
  const calls = [];
  const fn = async (input, init = {}) => {
    const url = new URL(String(input));
    const headers = {};
    new Headers(init.headers ?? {}).forEach((value, key) => {
      headers[key] = value;
    });
    calls.push({
      url,
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : JSON.parse(init.body),
    });
    return respond(calls.length - 1, url, init);
  };
  return { fn, calls };
}

export function queryPairs(url) {
  return [...url.searchParams.entries()];
}
