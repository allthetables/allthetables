import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { AllTheTables, AllTheTablesError } from "../src/index.js";
import { stubFetch, json } from "./helpers.js";

const PARTNER = "3e4f1a2b-0000-0000-0000-abcdef123456";
const PRIVATE_KEY = "11111111-1111-4111-8111-111111111111";
const VENUE = "d11870bb-c8f3-4395-bae9-f3e774840410";

describe("error mapping", () => {
  test("402 carries status, body and the body message", async () => {
    const body = { status: 402, message: "Not enough credits for this availability check.", balance: 0, required: 2 };
    const stub = stubFetch(() => json(body, 402));
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });

    await assert.rejects(client.availability.get(VENUE, { dateTime: "2027-06-18T19:00:00", covers: 2 }), (err: unknown) => {
      assert.ok(err instanceof AllTheTablesError);
      assert.equal(err.name, "AllTheTablesError");
      assert.equal(err.status, 402);
      assert.equal(err.message, "Not enough credits for this availability check.");
      assert.deepEqual(err.body, body);
      assert.equal(err.retryAfterSeconds, undefined);
      return true;
    });
  });

  test("429 reads retryAfterSeconds from the Retry-After header", async () => {
    const stub = stubFetch(() =>
      json({ status: 429, message: "Rate limit reached for availability (60 per minute). Try again in 12 seconds." }, 429, {
        "Retry-After": "12",
      }),
    );
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });

    await assert.rejects(client.venues.get(VENUE), (err: unknown) => {
      assert.ok(err instanceof AllTheTablesError);
      assert.equal(err.status, 429);
      assert.equal(err.retryAfterSeconds, 12);
      assert.match(err.message, /Try again in 12 seconds/);
      return true;
    });
  });

  test("404 uses the body message", async () => {
    const stub = stubFetch(() => json({ status: 404, message: "Venue not found." }, 404));
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });

    await assert.rejects(client.venues.get(VENUE), (err: unknown) => {
      assert.ok(err instanceof AllTheTablesError);
      assert.equal(err.status, 404);
      assert.equal(err.message, "Venue not found.");
      return true;
    });
  });

  test("a non-JSON error body falls back to an HTTP status message and keeps the text", async () => {
    const stub = stubFetch(() => new Response("<html>Bad gateway</html>", { status: 502, headers: { "content-type": "text/html" } }));
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });

    await assert.rejects(client.venues.get(VENUE), (err: unknown) => {
      assert.ok(err instanceof AllTheTablesError);
      assert.equal(err.status, 502);
      assert.equal(err.message, "Request failed with HTTP 502");
      assert.equal(err.body, "<html>Bad gateway</html>");
      return true;
    });
  });

  test("a 2xx answer is returned without throwing", async () => {
    const stub = stubFetch(() => json({ venue: { id: VENUE, name: "AnyTable House", category: "restaurant" } }, 200));
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stub.fetch });
    const venue = await client.venues.get(VENUE);
    assert.equal(venue.id, VENUE);
  });

  test("a request that exceeds timeoutMs is thrown as an AllTheTablesError with status 0", async () => {
    // A fetch that only settles when its signal aborts, like a stalled connection.
    const stalled = (async (_input: unknown, init?: RequestInit) => {
      const signal = init?.signal as AbortSignal;
      return new Promise<Response>((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      });
    }) as unknown as typeof fetch;
    const client = new AllTheTables({ partnerId: PARTNER, apiKey: PRIVATE_KEY, fetch: stalled, timeoutMs: 20 });

    await assert.rejects(client.venues.get(VENUE), (err: unknown) => {
      assert.ok(err instanceof AllTheTablesError);
      assert.equal(err.status, 0);
      assert.match(err.message, /timed out after 20 ms/);
      return true;
    });
  });
});
