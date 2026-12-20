# allthetables

One API for restaurant data and live table availability across 11 booking systems.

Every restaurant keeps its tables in a different booking system, and some use three at once. allthetables asks all of them: search over 600,000 restaurants in 172 countries, pick one, and get its live tables for a date and party size. The JSON is the same shape whichever system the restaurant uses.

Booking systems it reads: OpenTable, Resy, SevenRooms, Tock, TheFork, Zenchef, ResDiary, TableCheck, DesignMyNight, TableOnline, Tripadvisor.

- Docs: https://allthetables.com/docs
- Keys: https://allthetables.com/signup (100 free credits, no card)
- Docs as Markdown for coding agents: https://allthetables.com/llms.txt

## One call

```bash
curl -G "https://api.allthetables.com/v1/venues/$VENUE_ID/availability" \
  -H "x-partner-id: $ATT_PARTNER_ID" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "dateTime=2027-01-06T19:00:00" \
  --data-urlencode "covers=2"
```

```json
{
  "success": true,
  "outcome": "available",
  "slots": [
    {
      "timeSlot": "19:00",
      "tag": "Dinner",
      "provider": "sevenRooms",
      "bookUrl": "https://api.allthetables.com/go/b1.JFdC..."
    }
  ],
  "providerResults": [
    { "provider": "sevenRooms", "status": "available", "slotCount": 20 }
  ]
}
```

Every slot has a `bookUrl` that opens the booking system's own page for that time. The guest books with the restaurant directly.

`outcome` says whether there are tables (`available`), the restaurant is full at that time (`no_availability`) or it takes no online bookings (`not_bookable`). A restaurant on several systems has them all asked in one call and merged; `providerResults` shows what each one said.

With a test key, availability is made up and free, so you can build without spending credits. The test venue `d11870bb-c8f3-4395-bae9-f3e774840410` always has tables.

## What is in this repo

| Path | What it is |
|---|---|
| [`packages/sdk`](packages/sdk) | `allthetables` on npm: a TypeScript client with no dependencies |
| [`packages/mcp`](packages/mcp) | `allthetables-mcp` on npm: an MCP server for Claude, Cursor and other assistants |
| [`examples/table-alert`](examples/table-alert) | A table alert: watch a restaurant and get told when a table appears |
| [`openapi/allthetables.v1.yaml`](openapi/allthetables.v1.yaml) | OpenAPI 3.1 description of the API |
| [`docs/api`](docs/api) | A copy of the docs pages as Markdown |

## TypeScript

```bash
npm install allthetables
```

```ts
import { AllTheTables } from "allthetables";

const client = new AllTheTables({
  partnerId: process.env.ATT_PARTNER_ID!,
  apiKey: process.env.ATT_API_KEY!,
});

const { venues } = await client.venues.search({ q: "Marchal", city: "Copenhagen", limit: 1 });
const tables = await client.availability.get(venues[0].id, {
  dateTime: "2027-01-06T19:00:00",
  covers: 2,
});

for (const slot of tables.slots) {
  console.log(slot.timeSlot, slot.provider, slot.bookUrl);
}
```

## MCP

Run it locally over stdio:

```bash
claude mcp add allthetables \
  --env ATT_PARTNER_ID=your-partner-id \
  --env ATT_API_KEY=your-api-key \
  -- npx -y allthetables-mcp
```

Or connect to the hosted server, with the same keys as headers:

```bash
claude mcp add --transport http allthetables https://api.allthetables.com/mcp \
  --header "x-partner-id: your-partner-id" \
  --header "x-api-key: your-api-key"
```

Both expose the same six tools:

| Tool | What it does | Credits on a live key |
|---|---|---|
| `search_restaurants` | Search by text, name, city or coordinates | free |
| `get_restaurant` | Full details of one restaurant | 1 |
| `find_available_tables` | Live tables for a date, time and party size | 2 |
| `find_next_available_tables` | The next days with tables | 2 |
| `ask_restaurants` | Find restaurants from a question in your own words | 5 |
| `get_current_date_time` | Today's date and time, so "tonight" can be worked out | free |

Every slot comes back with a link to the booking system's own page, where the guest books.

## Table alerts

[`examples/table-alert`](examples/table-alert) checks one restaurant on a timer and tells you when a table appears, with the link to book it:

```bash
cd examples/table-alert && npm install
ATT_PARTNER_ID=... ATT_API_KEY=... \
VENUE_ID=1502d3b5-1feb-4f60-ad03-88741b0f156d DATE=2027-01-06 PARTY_SIZE=2 \
NOTIFY_URL=https://ntfy.sh/your-topic \
node alert.mjs
```

## Pricing

Pay as you go, no monthly plan. 1 credit is 1p.

| Call | Credits |
|---|---|
| Search and list | 0 |
| Restaurant details | 1 |
| Availability check | 2 |
| Ask | 5 |

A new account gets 100 free credits with no card. Details: https://allthetables.com/docs/pricing

## Links

- Docs: https://allthetables.com/docs
- Quickstart: https://allthetables.com/docs/quickstart
- Coverage by city and country: https://allthetables.com/coverage
- Changelog: https://allthetables.com/changelog
- `llms.txt`: https://allthetables.com/llms.txt

## License

The code in this repo is MIT licensed. See [LICENSE](LICENSE).
