# Introduction

Venue data and live availability across every major provider, behind one key.

The AllTheTables API is the restaurant API: a single REST surface for **venue data, real-time availability** across every major reservation provider — OpenTable, Resy, SevenRooms, Tock, TheFork, Zenchef, ResDiary, TableCheck, DesignMyNight and more. You integrate once with us, and we handle the rest.

The API is organized around REST. It has predictable, resource-oriented URLs, accepts JSON-encoded request bodies, returns JSON-encoded responses, and uses standard HTTP response codes, authentication and verbs.

## What you can build

- **Discovery** — search and browse our normalized venue catalogue, including content, menus, reviews, cuisines, facilities and editorial lists.
- **Live availability** — pull real-time slots aggregated across every provider a venue uses, in one normalized shape.

- **Booking links** — every availability slot has a `bookUrl` that opens the provider's booking page for that slot. Send guests to it on any plan. See [Pricing](/docs/pricing).

## Base URL

All partner endpoints are served over HTTPS. Calls made over plain HTTP will fail.

```text
https://api.allthetables.com
```

Use the `live` / `test` environment on your API key to control whether calls hit real venue data. There is no separate public staging base URL.

## API prefix

The public API is exposed under one versioned prefix:

```text
/v1
```

Use `x-public-key` from browsers and mobile apps, or `x-api-key` from your backend. Both key types call the same `/v1` endpoints; webhook management requires a private key. Every request also requires your `x-partner-id`. See [Authentication](/docs/authentication) for the full details.

## Pagination

List endpoints paginate in one of two ways, depending on how the data is served:

| Endpoint                                    | Style          | Parameter                                                                                                                                                                                               |
| ------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /v1/venues` (browsing, no `query`)     | Cursor         | `offsetVenueId` — the `id` of the last venue in the previous page. With `sort`, the same parameter transparently acts as a compound cursor (sort value + id); numeric `offset` also works under `sort`. |
| `GET /v1/venues?query=…` (full-text search) | Numeric offset | `offset`                                                                                                                                                                                                |
| `GET /v1/venues?q=…` (fuzzy name lookup)    | Numeric offset | `offset`                                                                                                                                                                                                |
| `POST /v1/ask`                              | None           | `limit` only (1–20 ranked results, no next page)                                                                                                                                                        |

The pattern for cursor pagination is always the same — request a page, then pass the last item's `id` back as the cursor:

```bash
# Page 1
curl -sG "https://api.allthetables.com/v1/venues" \
  -H "x-partner-id: 3e4f1a2b-0000-0000-0000-abcdef123456" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "limit=20"
# → { "venues": [ … ], "offsetVenueId": "<id of the last venue>", "limit": 20 }

# Page 2
curl -sG "https://api.allthetables.com/v1/venues" \
  -H "x-partner-id: 3e4f1a2b-0000-0000-0000-abcdef123456" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "limit=20" \
  --data-urlencode "offsetVenueId=<id of the last venue>"
```

See the worked next-page examples on [Venues](/docs/venues#pagination).

## How a partner operates

1. **Sign up** on the portal and create a project.
2. **Get API keys** — issued per environment (`live` / `test`) and per type (`public` / `private`).
3. **Authenticate** requests with `x-partner-id` plus a public or private key.
4. **Build** — search venues, fetch availability.
5. **Subscribe to webhooks** to receive events on your server.

## Next steps

- [Quickstart](/docs/quickstart) — go from key tolive availabilityin a few calls.
- [Authentication](/docs/authentication) — keys, headers and environments.
- [Venues](/docs/venues) · [Availability](/docs/availability)— the core resources.
