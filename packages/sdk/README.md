# allthetables

allthetables is a TypeScript client for the allthetables API. It returns restaurant data and live table availability across booking systems, and each slot links to the booking system's own page.

## Install

```sh
npm install allthetables
```

Requires Node 18 or later. The package has no runtime dependencies.

## Quick start

```ts
import { AllTheTables } from "allthetables";

const client = new AllTheTables({
  apiKey: process.env.ATT_API_KEY!,
});
const { venues } = await client.venues.search({ query: "the ivy", limit: 1 });
const venue = venues[0];
const result = await client.availability.get(venue.id, {
  dateTime: "2027-06-18T19:00:00",
  covers: 2,
});
console.log(venue.name, result.outcome);
for (const slot of result.slots) {
  console.log(slot.timeSlot, slot.provider, slot.bookUrl);
}
```

Use `apiKey` on a server. For browser or mobile code, pass `publicKey` instead. Pass exactly one of the two. `partnerId` is optional and no longer needed.

## Methods

| Method | HTTP | Credits on a live key |
|---|---|---|
| `client.venues.search(params)` | `GET /v1/venues` | free |
| `client.venues.get(venueId)` | `GET /v1/venues/:venueId` | 1 |
| `client.venues.getByGooglePlaceId(placeId)` | `GET /v1/venues/by-google-place-id/:placeId` | 1 |
| `client.availability.get(venueId, { dateTime, covers, provider? })` | `GET /v1/venues/:venueId/availability` | 2 |
| `client.availability.next(venueId, { dateTime, covers, selectedDays? })` | `GET /v1/venues/:venueId/next-availability` | per venue returned |
| `client.ask(body)` | `POST /v1/ask` | 5 |

`dateTime` accepts a string in the form `YYYY-MM-DDTHH:mm:ss` or a `Date`. A `Date` is sent as local wall-clock time with no timezone suffix.

## Menus

`venues.get` returns the venue's `menus`. Prices are whole numbers in the currency's minor units: `1850` is £18.50 in GBP and ¥1,850 in JPY. The types are `VenueMenu` and `VenueMenuItem`, and the [format](https://allthetables.com/docs/venues#menus) is in the docs.

`menuStatus` is `ready` when we have the dishes, `reading` while we read the menu, and `none` when we found no menu or are not looking for one. If we have never looked for a venue's menu, asking for that venue on a live key starts the read. It usually takes under a minute, so ask again in a few minutes.

## Test keys

A test key is a key from the test environment in the portal. Availability on a test key is made up, and no booking system is called, so it costs nothing. The same venue and date always return the same slots. The test venue `d11870bb-c8f3-4395-bae9-f3e774840410` (AnyTable House) always has availability. Other billable calls on a test key use credits in the same way as live calls.

## Errors

Every non-2xx answer throws `AllTheTablesError`.

```ts
import { AllTheTables, AllTheTablesError } from "allthetables";

try {
  await client.availability.get(venueId, { dateTime: "2027-06-18T19:00:00", covers: 2 });
} catch (err) {
  if (err instanceof AllTheTablesError) {
    console.error(err.status, err.message);
    if (err.retryAfterSeconds !== undefined) {
      console.error(`Retry after ${err.retryAfterSeconds} seconds`);
    }
  } else {
    throw err;
  }
}
```

`status` is the HTTP status, `body` is the parsed response body, and `retryAfterSeconds` is set from the `Retry-After` header on a 429.

## Documentation

https://allthetables.com/docs

## License

MIT
