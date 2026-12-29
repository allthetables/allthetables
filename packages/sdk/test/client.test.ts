import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { AllTheTables } from "../src/index.js";
import { stubFetch, json } from "./helpers.js";

const PARTNER = "3e4f1a2b-0000-0000-0000-abcdef123456";
const PRIVATE_KEY = "11111111-1111-4111-8111-111111111111";
const PUBLIC_KEY = "85fd642d-2d22-4ff2-91b4-d25fbb28d445";
const VENUE = "d11870bb-c8f3-4395-bae9-f3e774840410";

function headersOf(init: RequestInit): Record<string, string> {
  return init.headers as Record<string, string>;
}

describe("keys and headers", () => {
  test("private key is sent as x-api-key, not x-public-key", async () => {
    const stub = stubFetch(() => json({ venue: { id: VENUE, name: "AnyTable House", category: "restaurant" } }));
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });
    await client.venues.get(VENUE);

    const headers = headersOf(stub.calls[0].init);
    assert.equal(headers["x-api-key"], PRIVATE_KEY);
    assert.equal(headers["x-public-key"], undefined);
    assert.equal(headers["x-partner-id"], PARTNER);
  });

  test("public key is sent as x-public-key, not x-api-key", async () => {
    const stub = stubFetch(() => json({ venue: { id: VENUE, name: "AnyTable House", category: "restaurant" } }));
    const client = new AllTheTables({ partnerId: PARTNER, publicKey: PUBLIC_KEY, fetch: stub.fetch });
    await client.venues.get(VENUE);

    const headers = headersOf(stub.calls[0].init);
    assert.equal(headers["x-public-key"], PUBLIC_KEY);
    assert.equal(headers["x-api-key"], undefined);
    assert.equal(headers["x-partner-id"], PARTNER);
  });

  test("throws a clear error when neither key is given", () => {
    assert.throws(
      () => new AllTheTables({ partnerId: PARTNER }),
      /apiKey or a publicKey is required/,
    );
  });

  test("throws a clear error when both keys are given", () => {
    assert.throws(
      () => new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, publicKey: PUBLIC_KEY }),
      /not both/,
    );
  });

  test("sends no x-partner-id header when partnerId is not given", async () => {
    const stub = stubFetch(() => json({ venue: { id: VENUE, name: "AnyTable House", category: "restaurant" } }));
    const client = new AllTheTables({ apiKey: PRIVATE_KEY, fetch: stub.fetch });
    await client.venues.get(VENUE);

    const headers = headersOf(stub.calls[0].init);
    assert.equal(headers["x-api-key"], PRIVATE_KEY);
    assert.equal("x-partner-id" in headers, false);
  });

  test("defaults to the production base URL and strips trailing slashes from a custom one", async () => {
    const stub = stubFetch(() => json({ venue: { id: VENUE, name: "x", category: "bar" } }));
    const defaults = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });
    await defaults.venues.get(VENUE);
    assert.equal(new URL(stub.calls[0].url).origin, "https://api.allthetables.com");

    const custom = new AllTheTables({
      partnerId: PARTNER,
      apiKey: PRIVATE_KEY,
      baseUrl: "https://staging.example.test//",
      fetch: stub.fetch,
    });
    await custom.venues.get(VENUE);
    assert.equal(stub.calls[1].url, `https://staging.example.test/v1/venues/${VENUE}`);
  });
});

describe("query serialisation", () => {
  test("venues.search repeats array params, skips undefined, joins category, formats Date", async () => {
    const stub = stubFetch(() => json({ venues: [], limit: 20 }));
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });

    await client.venues.search({
      city: "London",
      category: ["bar", "lounge"],
      featuredIn: ["michelin_one_star", "michelin_bib_gourmand"],
      limit: 5,
      minRating: undefined,
      covers: 2,
      dateTime: new Date(2026, 11, 20, 19, 5, 9),
    });

    const url = new URL(stub.calls[0].url);
    assert.equal(url.pathname, "/v1/venues");
    assert.equal(stub.calls[0].init.method, "GET");
    assert.deepEqual(url.searchParams.getAll("featuredIn"), ["michelin_one_star", "michelin_bib_gourmand"]);
    assert.equal(url.searchParams.get("category"), "bar,lounge");
    assert.equal(url.searchParams.get("city"), "London");
    assert.equal(url.searchParams.get("limit"), "5");
    assert.equal(url.searchParams.get("covers"), "2");
    assert.equal(url.searchParams.get("dateTime"), "2026-12-20T19:05:09");
    assert.equal(url.searchParams.has("minRating"), false);
    assert.equal(url.search.includes("undefined"), false);
  });

  test("venues.search with no params sends no query string", async () => {
    const stub = stubFetch(() => json({ venues: [] }));
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });
    await client.venues.search();
    assert.equal(stub.calls[0].url, "https://api.allthetables.com/v1/venues");
  });

  test("venues.get returns menus with their dishes and prices", async () => {
    const menu = {
      type: "json",
      url: null,
      data: {
        type: "menu",
        name: "Dinner",
        currency: "GBP",
        children: [
          {
            type: "section",
            name: "Mains",
            children: [
              { type: "product", name: "Roast hake", description: null, price: 1850 },
              { type: "product", name: "Catch of the day", description: null, price: null },
            ],
          },
        ],
      },
    };
    const stub = stubFetch(() =>
      json({ venue: { id: VENUE, name: "AnyTable House", category: "restaurant", menuStatus: "ready", menus: [menu] } }),
    );
    const client = new AllTheTables({ apiKey: "secret", fetch: stub.fetch });
    const { menus, menuStatus } = await client.venues.get(VENUE);
    assert.equal(menuStatus, "ready");
    const data = menus?.[0]?.data;
    assert.equal(data?.currency, "GBP");
    assert.deepEqual(
      data?.children?.[0]?.children?.map((dish) => dish.price),
      [1850, null],
    );
  });

  test("venues.getByGooglePlaceId hits the place id route and unwraps venue", async () => {
    const stub = stubFetch(() => json({ venue: { id: VENUE, name: "AnyTable House", category: "restaurant" } }));
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });
    const venue = await client.venues.getByGooglePlaceId("ChIJN1t_tDeuEmsRUsoyG83frY4");
    assert.equal(
      stub.calls[0].url,
      "https://api.allthetables.com/v1/venues/by-google-place-id/ChIJN1t_tDeuEmsRUsoyG83frY4",
    );
    assert.equal(venue.id, VENUE);
  });

  test("venues.get returns the venue object from the envelope", async () => {
    const stub = stubFetch(() => json({ venue: { id: VENUE, name: "AnyTable House", category: "restaurant" } }));
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });
    const venue = await client.venues.get(VENUE);
    assert.equal(stub.calls[0].url, `https://api.allthetables.com/v1/venues/${VENUE}`);
    assert.equal(venue.name, "AnyTable House");
  });
});

describe("availability", () => {
  test("availability.get calls the availability route with dateTime, covers and provider", async () => {
    const body = { success: true, outcome: "available", cached: false, slots: [], providerResults: [], providerErrors: [] };
    const stub = stubFetch(() => json(body));
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });

    const result = await client.availability.get(VENUE, {
      dateTime: "2027-06-18T19:30:00",
      covers: 2,
      provider: "openTable",
    });

    const url = new URL(stub.calls[0].url);
    assert.equal(stub.calls[0].init.method, "GET");
    assert.equal(url.pathname, `/v1/venues/${VENUE}/availability`);
    assert.equal(url.searchParams.get("dateTime"), "2027-06-18T19:30:00");
    assert.equal(url.searchParams.get("covers"), "2");
    assert.equal(url.searchParams.get("provider"), "openTable");
    assert.equal(result.outcome, "available");
  });

  test("availability.get formats a Date as local wall-clock time and omits provider when unset", async () => {
    const stub = stubFetch(() => json({ success: false, outcome: "error", cached: false, slots: [], providerResults: [], providerErrors: [] }));
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });

    await client.availability.get(VENUE, { dateTime: new Date(2027, 5, 18, 19, 30, 0), covers: 4 });

    const url = new URL(stub.calls[0].url);
    assert.equal(url.searchParams.get("dateTime"), "2027-06-18T19:30:00");
    assert.equal(url.searchParams.has("provider"), false);
  });

  test("availability.next sends repeated selectedDays[] parameters", async () => {
    const stub = stubFetch(() => json([]));
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });

    await client.availability.next(VENUE, {
      dateTime: "2027-06-18T12:00:00",
      covers: 2,
      selectedDays: ["friday", "saturday"],
    });

    const url = new URL(stub.calls[0].url);
    assert.equal(url.pathname, `/v1/venues/${VENUE}/next-availability`);
    assert.equal(stub.calls[0].init.method, "GET");
    assert.ok(stub.calls[0].url.includes("selectedDays[]=friday&selectedDays[]=saturday"));
    assert.equal(url.searchParams.get("covers"), "2");
    assert.equal(url.searchParams.get("dateTime"), "2027-06-18T12:00:00");
  });
});

describe("ask", () => {
  test("ask POSTs the body as JSON to /v1/ask and formats a Date dateTime", async () => {
    const stub = stubFetch(() => json({ venues: [], total: 0, queryPlan: { semanticQuery: "ramen" } }));
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });

    const result = await client.ask({
      query: "best ramen in london",
      availability: true,
      covers: 2,
      dateTime: new Date(2027, 5, 18, 19, 0, 0),
      limit: 3,
    });

    const call = stub.calls[0];
    assert.equal(call.url, "https://api.allthetables.com/v1/ask");
    assert.equal(call.init.method, "POST");
    assert.equal(headersOf(call.init)["content-type"], "application/json");
    assert.equal(headersOf(call.init)["x-api-key"], PRIVATE_KEY);
    const sent = JSON.parse(call.init.body as string);
    assert.equal(sent.query, "best ramen in london");
    assert.equal(sent.dateTime, "2027-06-18T19:00:00");
    assert.equal(sent.limit, 3);
    assert.equal(result.total, 0);
    assert.equal(result.queryPlan.semanticQuery, "ramen");
  });
});
