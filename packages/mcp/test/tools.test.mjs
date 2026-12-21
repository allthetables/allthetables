import { test } from "node:test";
import assert from "node:assert/strict";
import { createTools, runTool } from "../dist/tools.js";
import { loadConfig } from "../dist/config.js";
import {
  API_KEY,
  PARTNER_ID,
  PUBLIC_KEY,
  VENUE_ID,
  configFor,
  jsonResponse,
  queryPairs,
  stubFetch,
} from "./helpers.mjs";

const tools = createTools();
const fixedNow = () => new Date("2026-12-20T19:30:00Z");

function call(name, args, { config = configFor(), respond, now } = {}) {
  const stub = stubFetch(respond ?? (() => jsonResponse({ venues: [], slots: [] })));
  return runTool(tools, config, name, args, { fetch: stub.fn, now: now ?? fixedNow }).then((result) => ({
    result,
    calls: stub.calls,
  }));
}

function textOf(result) {
  return result.content[0].text;
}

test("six tools are defined with the spec names", () => {
  assert.deepEqual(tools.map((t) => t.name), [
    "search_restaurants",
    "get_restaurant",
    "find_available_tables",
    "find_next_available_tables",
    "ask_restaurants",
    "get_current_date_time",
  ]);
});

test("find_available_tables builds the availability URL with defaults 19:00 and 2 covers", async () => {
  const { result, calls } = await call("find_available_tables", {
    venueId: VENUE_ID,
    date: "2027-06-18",
  });
  assert.notEqual(result.isError, true);
  assert.equal(calls.length, 1);
  const [call0] = calls;
  assert.equal(call0.method, "GET");
  assert.equal(call0.url.origin + call0.url.pathname, `https://api.example.test/v1/venues/${VENUE_ID}/availability`);
  assert.deepEqual(queryPairs(call0.url), [
    ["dateTime", "2027-06-18T19:00:00"],
    ["covers", "2"],
  ]);
  assert.equal(call0.headers["x-partner-id"], PARTNER_ID);
  assert.equal(call0.headers["x-api-key"], API_KEY);
  assert.equal(call0.headers["x-public-key"], undefined);
});

test("find_available_tables uses given time, party size and provider", async () => {
  const { calls } = await call("find_available_tables", {
    venueId: VENUE_ID,
    date: "2027-06-18",
    time: "20:15",
    partySize: 4,
    provider: "openTable",
  });
  assert.deepEqual(queryPairs(calls[0].url), [
    ["dateTime", "2027-06-18T20:15:00"],
    ["covers", "4"],
    ["provider", "openTable"],
  ]);
});

test("a public key is sent as x-public-key", async () => {
  const config = configFor({ key: { header: "x-public-key", value: PUBLIC_KEY } });
  const { calls } = await call("find_available_tables", { venueId: VENUE_ID, date: "2027-06-18" }, { config });
  assert.equal(calls[0].headers["x-public-key"], PUBLIC_KEY);
  assert.equal(calls[0].headers["x-api-key"], undefined);
});

test("find_available_tables trims slots to time, date, provider, tag and bookUrl", async () => {
  const { result } = await call("find_available_tables", { venueId: VENUE_ID, date: "2027-06-18" }, {
    respond: () =>
      jsonResponse({
        success: true,
        outcome: "available",
        cached: false,
        bookUrlExpiresAt: "2027-06-18T20:00:00Z",
        slots: [
          {
            timeSlot: "19:00",
            date: "2027-06-18",
            provider: "openTable",
            tag: "Garden",
            bookUrl: "https://api.example.test/go/abc",
            url: "https://provider.example.test/secret",
            metaData: "opaque",
            requiredDeposit: { amountUnits: 1000 },
          },
        ],
        providerResults: [{ provider: "openTable", status: "available", slotCount: 1 }],
        providerErrors: [],
        venue: { id: VENUE_ID, reviews: ["large"] },
      }),
  });
  assert.equal(result.isError, undefined);
  assert.deepEqual(result.structuredContent.slots, [
    {
      time: "19:00",
      date: "2027-06-18",
      provider: "openTable",
      tag: "Garden",
      bookUrl: "https://api.example.test/go/abc",
    },
  ]);
  assert.equal(result.structuredContent.outcome, "available");
  assert.equal(result.structuredContent.venue, undefined);
  assert.equal(JSON.parse(textOf(result)).slots[0].time, "19:00");
});

test("find_available_tables description states the live charge, the test key and the booking boundary", () => {
  const tool = tools.find((t) => t.name === "find_available_tables");
  assert.match(tool.description, /charged per check/);
  assert.match(tool.description, /test key returns made-up tables/);
  assert.match(tool.description, /bookUrl.*booking system's own page/);
  assert.match(tool.description, /guest completes the booking/);
});

test("date and time validation rejects bad input without calling the API", async () => {
  const badDate = await call("find_available_tables", { venueId: VENUE_ID, date: "18/06/2027" });
  assert.equal(badDate.result.isError, true);
  assert.match(textOf(badDate.result), /date/);
  assert.equal(badDate.calls.length, 0);

  const impossibleDate = await call("find_available_tables", { venueId: VENUE_ID, date: "2027-02-30" });
  assert.equal(impossibleDate.result.isError, true);

  const badTime = await call("find_available_tables", { venueId: VENUE_ID, date: "2027-06-18", time: "7pm" });
  assert.equal(badTime.result.isError, true);
  assert.match(textOf(badTime.result), /HH:MM/);
});

test("find_next_available_tables sends anchor time, covers and repeated selectedDays[]", async () => {
  const { result, calls } = await call("find_next_available_tables", {
    venueId: VENUE_ID,
    fromDate: "2027-06-18",
    weekdays: ["friday", "saturday"],
  }, {
    respond: () =>
      jsonResponse([
        {
          success: true,
          cached: false,
          dateTime: "2027-06-18T00:00:00.000Z",
          slots: [{ timeSlot: "19:30", date: "2027-06-18", provider: "resy", bookUrl: "https://x/go/1", url: "u" }],
        },
      ]),
  });
  assert.equal(calls[0].url.pathname, `/v1/venues/${VENUE_ID}/next-availability`);
  assert.deepEqual(queryPairs(calls[0].url), [
    ["dateTime", "2027-06-18T12:00:00"],
    ["covers", "2"],
    ["selectedDays[]", "friday"],
    ["selectedDays[]", "saturday"],
  ]);
  assert.deepEqual(result.structuredContent, {
    days: [
      {
        date: "2027-06-18",
        success: true,
        slots: [{ time: "19:30", date: "2027-06-18", provider: "resy", bookUrl: "https://x/go/1" }],
        totalSlots: 1,
      },
    ],
    totalDays: 1,
  });
});

test("search_restaurants uses name over query and sends q", async () => {
  const { calls } = await call("search_restaurants", { query: "ramen", name: "Maido" });
  assert.equal(calls[0].url.pathname, "/v1/venues");
  assert.equal(calls[0].method, "GET");
  assert.deepEqual(queryPairs(calls[0].url), [
    ["q", "Maido"],
    ["limit", "10"],
  ]);
});

test("search_restaurants sends query as query and maps every filter", async () => {
  const { calls } = await call("search_restaurants", {
    query: "natural wine",
    city: "London",
    countryCode: "gb",
    latitude: 51.5074,
    longitude: -0.1278,
    radiusKm: 15,
    category: ["bar", "lounge"],
    minRating: 8,
    featuredIn: ["michelin_one_star", "michelin_bib_gourmand"],
    sort: "rating",
    limit: 20,
  });
  assert.deepEqual(queryPairs(calls[0].url), [
    ["query", "natural wine"],
    ["city", "London"],
    ["countryCode", "GB"],
    ["latitude", "51.5074"],
    ["longitude", "-0.1278"],
    ["radius", "15"],
    ["category", "bar,lounge"],
    ["ratingMin", "8"],
    ["featuredIn", "michelin_one_star"],
    ["featuredIn", "michelin_bib_gourmand"],
    ["sort", "rating"],
    ["limit", "20"],
  ]);
});

test("search_restaurants rejects latitude without longitude and limit above 20", async () => {
  const half = await call("search_restaurants", { latitude: 51.5 });
  assert.equal(half.result.isError, true);
  assert.match(textOf(half.result), /latitude and longitude/);
  assert.equal(half.calls.length, 0);

  const big = await call("search_restaurants", { city: "London", limit: 50 });
  assert.equal(big.result.isError, true);
  assert.match(textOf(big.result), /limit/);
});

test("search_restaurants trims venues and drops large fields", async () => {
  const venue = {
    id: "v1",
    name: "Test Venue",
    category: "restaurant",
    description: "x".repeat(5000),
    menus: [{ type: "dinner", url: "https://menu" }],
    reviews: [{ review: "long" }],
    facilities: [{ internal: "a", display: "A" }],
    availableSlots: [{ timeSlot: "19:00" }],
    location: {
      timezone: "Europe/London",
      geo: { latitude: 51.5, longitude: -0.12 },
      address: { line1: "1 Street", town: "London", postCode: "EC1", countryCode: "GB" },
    },
    cuisineFilters: [{ id: "c1", name: "italian" }],
    priceBand: 3,
    evaluation: { score: 9, reviews: { average: 8.7, count: 412, sources: [{ source: "google" }] } },
    providers: ["openTable"],
    featuredIn: [{ id: "f1", name: "michelin_one_star", display: "Michelin One Star", svgIcon: "<svg/>" }],
    contact: { website: "https://v.example", phone: "+44 000", email: "a@b" },
    images: [{ url: "https://img/1" }],
    openingTimes: [{ day: "monday", periods: [] }],
  };
  const { result } = await call("search_restaurants", { city: "London" }, {
    respond: () => jsonResponse({ venues: [venue], total: 1, hasMore: false, offsetVenueId: "v1" }),
  });
  const trimmed = result.structuredContent.venues[0];
  assert.deepEqual(trimmed, {
    id: "v1",
    name: "Test Venue",
    category: "restaurant",
    address: { line1: "1 Street", town: "London", postCode: "EC1", countryCode: "GB" },
    coordinates: { latitude: 51.5, longitude: -0.12 },
    cuisines: ["italian"],
    priceBand: 3,
    rating: { average: 8.7, count: 412 },
    providers: ["openTable"],
    awards: ["michelin_one_star"],
    website: "https://v.example",
  });
  assert.equal(result.structuredContent.total, 1);
  assert.equal(result.structuredContent.hasMore, false);
  assert.equal(JSON.stringify(result.structuredContent).includes("xxxxx"), false);
});

test("get_restaurant calls the venue endpoint and adds profile fields with at most 5 images", async () => {
  const venue = {
    id: VENUE_ID,
    name: "AnyTable House",
    description: "A test venue.",
    images: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ url: `https://img/${n}` })),
    contact: { website: "https://w", phone: "+44 1" },
    openingTimes: [{ day: "friday", periods: [{ startHHmm: "1800", finishHHmm: "2300" }] }],
    openingTimesDescription: "Tue to Sun",
    evaluation: { reviews: { count: 0 } },
    reviews: [{ review: "omitted from trimmed output" }],
  };
  const { result, calls } = await call("get_restaurant", { venueId: VENUE_ID }, {
    respond: () => jsonResponse({ venue }),
  });
  assert.equal(calls[0].url.pathname, `/v1/venues/${VENUE_ID}`);
  assert.equal(calls[0].method, "GET");
  assert.equal(result.structuredContent.description, "A test venue.");
  assert.equal(result.structuredContent.phone, "+44 1");
  assert.equal(result.structuredContent.images.length, 5);
  assert.equal(result.structuredContent.openingTimesDescription, "Tue to Sun");
  assert.equal(result.structuredContent.reviews, undefined);
  assert.equal(result.structuredContent.rating.count, 0);
});

test("ask_restaurants posts the query with the default limit of 5", async () => {
  const { result, calls } = await call("ask_restaurants", { query: "best ramen in london" }, {
    respond: () =>
      jsonResponse({
        total: 1,
        venues: [{ venue: { id: "v9", name: "Ramen Ya" }, relevanceScore: 0.91, matchedSections: ["menu"] }],
        queryPlan: { semanticQuery: "ramen", notes: [], relaxedFilters: [], resolvedPlaceName: "London" },
      }),
  });
  assert.equal(calls[0].method, "POST");
  assert.equal(calls[0].url.pathname, "/v1/ask");
  assert.equal(calls[0].headers["content-type"], "application/json");
  assert.deepEqual(calls[0].body, { query: "best ramen in london", limit: 5 });
  assert.equal(result.structuredContent.venues[0].id, "v9");
  assert.equal(result.structuredContent.venues[0].relevanceScore, 0.91);
  assert.equal(result.structuredContent.venues[0].availability, undefined);
  assert.equal(result.structuredContent.queryPlan.semanticQuery, "ramen");
});

test("ask_restaurants with availability sends dateTime 19:00 and covers 2 by default", async () => {
  const { calls } = await call("ask_restaurants", {
    query: "vegan restaurant with BYOB",
    availability: true,
    date: "2027-06-18",
    availableOnly: true,
    limit: 3,
  });
  assert.deepEqual(calls[0].body, {
    query: "vegan restaurant with BYOB",
    limit: 3,
    availability: true,
    dateTime: "2027-06-18T19:00:00",
    covers: 2,
    availableOnly: true,
  });
});

test("ask_restaurants with availability returns trimmed slots per venue", async () => {
  const { result } = await call("ask_restaurants", {
    query: "date night",
    availability: true,
    date: "2027-06-18",
    time: "20:00",
    partySize: 3,
  }, {
    respond: () =>
      jsonResponse({
        total: 1,
        venues: [
          {
            venue: { id: "v2", name: "Two" },
            availability: {
              success: true,
              slots: [{ timeSlot: "20:00", date: "2027-06-18", provider: "resy", bookUrl: "https://x/go/2", url: "p" }],
            },
          },
        ],
        queryPlan: {},
      }),
  });
  assert.deepEqual(result.structuredContent.venues[0].availability, {
    success: true,
    slots: [{ time: "20:00", date: "2027-06-18", provider: "resy", bookUrl: "https://x/go/2" }],
    totalSlots: 1,
  });
});

test("find_available_tables returns the 12 slots nearest the asked time, in time order, with the full count", async () => {
  const slots = [];
  for (let hour = 12; hour <= 22; hour += 1) {
    for (const minute of ["00", "30"]) {
      slots.push({ timeSlot: `${hour}:${minute}`, date: "2027-06-18", provider: "resy", bookUrl: `https://x/go/${hour}${minute}` });
    }
  }
  const { result } = await call(
    "find_available_tables",
    { venueId: VENUE_ID, date: "2027-06-18", time: "20:00" },
    { respond: () => jsonResponse({ success: true, outcome: "available", slots }) },
  );
  const out = result.structuredContent;
  assert.equal(out.totalSlots, 22);
  assert.equal(out.slots.length, 12);
  const times = out.slots.map((slot) => slot.time);
  assert.deepEqual(times, [...times].sort());
  assert.ok(times.includes("20:00"));
  assert.ok(!times.includes("12:00"));
});

test("ask_restaurants with availability needs a date", async () => {
  const { result, calls } = await call("ask_restaurants", { query: "tapas", availability: true });
  assert.equal(result.isError, true);
  assert.match(textOf(result), /date is required/);
  assert.equal(calls.length, 0);
});

test("ask_restaurants describes the live charge and the made-up test tables", () => {
  const tool = tools.find((t) => t.name === "ask_restaurants");
  assert.match(tool.description, /charged per check/);
  assert.match(tool.description, /test key returns made-up tables/);
});

test("get_current_date_time makes no API call and reports the date and ISO timestamp", async () => {
  const config = loadConfig({});
  const stub = stubFetch();
  const now = new Date("2026-12-20T19:30:00Z");
  const result = await runTool(tools, config, "get_current_date_time", {}, { fetch: stub.fn, now: () => now });
  assert.equal(result.isError, undefined);
  assert.equal(stub.calls.length, 0);
  assert.equal(result.structuredContent.iso, "2026-12-20T19:30:00.000Z");
  assert.match(result.structuredContent.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(result.structuredContent.time, /^\d{2}:\d{2}$/);
  assert.equal(typeof result.structuredContent.weekday, "string");
  assert.equal(typeof result.structuredContent.timeZone, "string");
});

test("API 402 becomes an isError result that says the account is out of credits", async () => {
  const { result } = await call("find_available_tables", { venueId: VENUE_ID, date: "2027-06-18" }, {
    respond: () => jsonResponse({ status: 402, message: "Not enough credits for this availability check.", balance: 0, required: 2 }, { status: 402 }),
  });
  assert.equal(result.isError, true);
  assert.match(textOf(result), /HTTP 402/);
  assert.match(textOf(result), /Not enough credits for this availability check\./);
  assert.match(textOf(result), /out of credits/);
});

test("API 429 includes Retry-After seconds when the header is present", async () => {
  const { result } = await call("search_restaurants", { city: "London" }, {
    respond: () =>
      jsonResponse({ status: 429, message: "Rate limit reached for data_read (300 per minute)." }, {
        status: 429,
        headers: { "retry-after": "12" },
      }),
  });
  assert.equal(result.isError, true);
  assert.match(textOf(result), /HTTP 429/);
  assert.match(textOf(result), /Rate limit reached/);
  assert.match(textOf(result), /Retry after 12 seconds/);
});

test("API 429 without Retry-After does not invent a wait", async () => {
  const { result } = await call("search_restaurants", { city: "London" }, {
    respond: () => jsonResponse({ status: 429, message: "Slow down." }, { status: 429 }),
  });
  assert.equal(result.isError, true);
  assert.doesNotMatch(textOf(result), /Retry after/);
});

test("other API errors state the HTTP status and the API message", async () => {
  const { result } = await call("get_restaurant", { venueId: VENUE_ID }, {
    respond: () => jsonResponse({ status: 404, message: "Venue not found." }, { status: 404 }),
  });
  assert.equal(result.isError, true);
  assert.equal(textOf(result), "allthetables returned HTTP 404: Venue not found.");
});

test("a network failure becomes an isError result instead of throwing", async () => {
  const { result } = await call("get_restaurant", { venueId: VENUE_ID }, {
    respond: () => {
      throw new TypeError("fetch failed");
    },
  });
  assert.equal(result.isError, true);
  assert.match(textOf(result), /could not be reached/);
  assert.match(textOf(result), /fetch failed/);
});

test("a key alone is enough: no config problems and the request carries no x-partner-id", async () => {
  const config = loadConfig({ ATT_API_KEY: API_KEY });
  assert.deepEqual(config.problems, []);
  const { result, calls } = await call("find_available_tables", { venueId: VENUE_ID, date: "2027-06-18" }, { config });
  assert.notEqual(result.isError, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].headers["x-partner-id"], undefined);
  assert.equal(calls[0].headers["x-api-key"], API_KEY);
});

test("missing key variables name both ATT_API_KEY and ATT_PUBLIC_KEY", async () => {
  const config = loadConfig({ ATT_PARTNER_ID: PARTNER_ID });
  const result = await runTool(tools, config, "get_restaurant", { venueId: VENUE_ID }, { fetch: stubFetch().fn });
  assert.equal(result.isError, true);
  assert.match(textOf(result), /ATT_API_KEY/);
  assert.match(textOf(result), /ATT_PUBLIC_KEY/);
});

test("the current date tool still works when configuration is missing", async () => {
  const config = loadConfig({});
  const result = await runTool(tools, config, "get_current_date_time", {}, { fetch: stubFetch().fn });
  assert.equal(result.isError, undefined);
  assert.match(result.structuredContent.date, /^\d{4}-\d{2}-\d{2}$/);
});

test("unknown tool names return an isError result", async () => {
  const result = await runTool(tools, configFor(), "book_table", {}, { fetch: stubFetch().fn });
  assert.equal(result.isError, true);
  assert.match(textOf(result), /Unknown tool/);
});
