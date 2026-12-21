import { test } from "node:test";
import assert from "node:assert/strict";
import { apiRequest, ApiError, buildUrl } from "../dist/api.js";
import { loadConfig } from "../dist/config.js";
import { trimVenue, currentDateTime } from "../dist/shape.js";
import { API_KEY, PARTNER_ID, jsonResponse, stubFetch } from "./helpers.mjs";

const settings = (fetchFn, timeoutMs = 30_000) => ({
  baseUrl: "https://api.example.test",
  partnerId: PARTNER_ID,
  key: { header: "x-api-key", value: API_KEY },
  fetch: fetchFn,
  timeoutMs,
});

test("loadConfig reads the required and optional variables", () => {
  const config = loadConfig({
    ATT_PARTNER_ID: PARTNER_ID,
    ATT_API_KEY: API_KEY,
    ATT_BASE_URL: "https://staging.example.test//",
  });
  assert.deepEqual(config, {
    partnerId: PARTNER_ID,
    key: { header: "x-api-key", value: API_KEY },
    baseUrl: "https://staging.example.test",
    problems: [],
  });
});

test("loadConfig uses the public key header when only ATT_PUBLIC_KEY is set", () => {
  const config = loadConfig({ ATT_PARTNER_ID: PARTNER_ID, ATT_PUBLIC_KEY: "pub" });
  assert.deepEqual(config.key, { header: "x-public-key", value: "pub" });
  assert.equal(config.baseUrl, "https://api.allthetables.com");
  assert.deepEqual(config.problems, []);
});

test("loadConfig reports every problem instead of throwing", () => {
  const none = loadConfig({});
  assert.equal(none.problems.length, 1);
  assert.match(none.problems[0], /ATT_API_KEY/);
  assert.match(none.problems[0], /ATT_PUBLIC_KEY/);

  const both = loadConfig({ ATT_PARTNER_ID: PARTNER_ID, ATT_API_KEY: "a", ATT_PUBLIC_KEY: "b" });
  assert.equal(both.key, undefined);
  assert.match(both.problems[0], /only one/);
});

test("loadConfig has no problems with only a key, and partnerId stays undefined", () => {
  const config = loadConfig({ ATT_API_KEY: API_KEY });
  assert.equal(config.partnerId, undefined);
  assert.deepEqual(config.problems, []);
});

test("buildUrl keeps repeated and bracketed query names in order", () => {
  const url = buildUrl(settings(() => {}), {
    method: "GET",
    path: "/v1/venues",
    query: [
      ["selectedDays[]", "friday"],
      ["selectedDays[]", "saturday"],
    ],
  });
  assert.equal(new URL(url).searchParams.getAll("selectedDays[]").join(","), "friday,saturday");
});

test("apiRequest sends JSON bodies with a content-type header", async () => {
  const stub = stubFetch(() => jsonResponse({ ok: true }));
  const body = await apiRequest(settings(stub.fn), { method: "POST", path: "/v1/ask", body: { query: "x" } });
  assert.deepEqual(body, { ok: true });
  assert.equal(stub.calls[0].headers["content-type"], "application/json");
  assert.deepEqual(stub.calls[0].body, { query: "x" });
});

test("apiRequest turns a non-JSON error body into an ApiError with the status", async () => {
  const stub = stubFetch(() => new Response("<html>Bad gateway</html>", { status: 502, statusText: "Bad Gateway" }));
  await assert.rejects(
    () => apiRequest(settings(stub.fn), { method: "GET", path: "/v1/venues" }),
    (error) => error instanceof ApiError && error.status === 502 && /Bad gateway/.test(error.message),
  );
});

test("apiRequest fails with a timeout error when the request is aborted", async () => {
  const stub = stubFetch((_index, _url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
  }));
  await assert.rejects(
    () => apiRequest(settings(stub.fn, 20), { method: "GET", path: "/v1/venues" }),
    (error) => error instanceof ApiError && error.status === null && /timed out/.test(error.message),
  );
});

test("apiRequest reads a Retry-After date header as seconds from now", async () => {
  const later = new Date(Date.now() + 60_000).toUTCString();
  const stub = stubFetch(() => jsonResponse({ message: "slow" }, { status: 429, headers: { "retry-after": later } }));
  await assert.rejects(
    () => apiRequest(settings(stub.fn), { method: "GET", path: "/v1/venues" }),
    (error) => error instanceof ApiError && error.status === 429 && error.retryAfterSeconds > 0,
  );
});

test("trimVenue leaves out detail fields unless asked for them", () => {
  const venue = { id: "a", name: "B", description: "long", contact: { phone: "1" }, images: [{ url: "u" }] };
  assert.deepEqual(trimVenue(venue), {
    id: "a",
    name: "B",
    address: {},
    cuisines: [],
    rating: {},
    providers: [],
    awards: [],
  });
});

test("currentDateTime gives local date, time and weekday for a zone", () => {
  const result = currentDateTime(new Date("2026-12-20T19:30:00Z"), "Europe/London");
  assert.deepEqual(result, {
    date: "2026-12-20",
    time: "19:30",
    weekday: "Sunday",
    timeZone: "Europe/London",
    iso: "2026-12-20T19:30:00.000Z",
  });
});
