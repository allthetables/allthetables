# Ask (venue discovery)

Natural-language venue discovery: query by dish, vibe, cuisine or accolades with optional live availability.

Natural-language venue discovery powered by vector search. Ask anything — from dish-level requests like _"enoki mushrooms with a dark lit vibe"_ to filters like _"vegan restaurant with BYOB tonight at 7pm in London"_ — and receive a ranked list of matching venues. Optionally enrich results with real-time availability or a generated summary, and use the [streaming variant](#stream-the-answer-server-sent-events) to render everything progressively.

## How it works

The endpoint runs a two-stage pipeline on every call:

1. **LLM query planner** — parses your query and extracts structured filters (location, cuisine, facilities, price, accolades) plus a clean semantic search string.
2. **Hybrid vector + BM25 search** — embeds the semantic query and searches the venue index using both approximate nearest-neighbour (ANN) vector search and BM25 full-text search across multi-section per-venue documents (profile, menu, reviews, accolades).

Venues are then hydrated from the database, re-ranked by relevance × distance × editorial score, and returned with the most relevant match first. If `availability=true` is passed, the endpoint also fetches live slots for each result in parallel.

## Discover venues

### `POST /v1/ask`
**Request body**

| Field           | Type                | Required | Description                                                                                                                                                  |
| --------------- | ------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `query`         | `string`            | ✓        | Natural-language venue query.                                                                                                                                |
| `summary`       | `boolean`           | —        | Return an LLM-generated one-sentence answer. Defaults to `false`.                                                                                            |
| `availability`  | `boolean`           | —        | Fetch real-time availability for each result. Requires `dateTime` + `covers`. Defaults to `false`.                                                           |
| `availableOnly` | `boolean`           | —        | When `availability=true`, exclude venues with no slots. Defaults to `false`.                                                                                 |
| `dateTime`      | `string` (ISO 8601) | —        | Target date and time for availability. Required when `availability=true`.                                                                                    |
| `covers`        | `number`            | —        | Party size. Required when `availability=true`.                                                                                                               |
| `lat` / `lng`   | `number`            | —        | Preferred location input. Explicit co-ordinates are used for geo filtering with `radiusKm`.                                                                  |
| `location`      | `string`            | —        | Free-text fallback when co-ordinates are unavailable. We geocode it to lat/lng or a viewport; unresolved locations are ignored and reported in `queryPlan`.  |
| `countryCode`   | `string`            | —        | Optional ISO-2 country hint (e.g. `"GB"`). Used for geocoding/context only; unsupported or unresolved country input is ignored, never rejected.              |
| `countryName`   | `string`            | —        | Optional country-name fallback (e.g. `"United Kingdom"`) when no precise location is available. Used for geocoding/context only.                             |
| `radiusKm`      | `number`            | —        | Search radius in km. Default `25`.                                                                                                                           |
| `limit`         | `number`            | —        | Max venues to return (1–20). Default `10`.                                                                                                                   |
| `cuisines`      | `string[]`          | —        | Fixed cuisine filters from the supported list below. Unsupported values are silently ignored and reported in `queryPlan.appliedFilters.unsupportedCuisines`. |
| `facilities`    | `string[]`          | —        | Fixed facility keys from the supported list below. Unsupported values are silently ignored and reported in `queryPlan.appliedFilters.unsupportedFacilities`. |
| `priceBands`    | `number[]`          | —        | Restrict to price bands `1`–`4`.                                                                                                                             |
| `minRating`     | `number`            | —        | Minimum review average (0–10).                                                                                                                               |

**Response**

```typescript
{
  venues: {
    venue: VenueDto                    // full venue object (see Venues docs)
    relevanceScore?: number            // turbopuffer similarity score
    matchedSections?: string[]         // which sections matched: "profile" | "menu" | "reviews" | "accolades"
    availability?: {                   // only present when availability=true
      success: boolean
      slots: BookingTimeSlot[]
    }
  }[]
  total: number
  summary?: string                     // only present when summary=true
  queryPlan: {
    semanticQuery: string              // how the LLM interpreted your query
    resolvedLocation?: string          // supplied or detected location text
    resolvedPlaceName?: string         // canonical geocoded place name, when available
    resolvedCountryCode?: string       // ISO-2 country code used for filtering
    resolvedCityKey?: string           // internal city key, when city-level
    resolvedLat?: number
    resolvedLng?: number
    granularity?: string               // country | region | city | neighborhood | point
    radiusKm?: number
    appliedFilters?: {
      cuisines?: string[]
      facilities?: string[]
      unsupportedCuisines?: string[]
      unsupportedFacilities?: string[]
      unsupportedLocation?: string
      priceBands?: number[]
      minRating?: number
      accolades?: string[]
    }
    relaxationLevel?: number           // 0 = strict; higher = progressively relaxed
    relaxedFilters?: string[]          // filters relaxed to avoid empty results
    notes?: string[]                   // planner/search explanations
  }
}
```

**Basic discovery**

```bash
curl -X POST "https://api.allthetables.com/v1/ask" \
  -H "x-partner-id: 3e4f1a2b-0000-0000-0000-abcdef123456" \
  -H "x-api-key: $ATT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "query": "enoki mushrooms with a dark lit vibe", "location": "London", "limit": 5 }'
```

**Discovery with availability**

```bash
curl -X POST "https://api.allthetables.com/v1/ask" \
  -H "x-partner-id: 3e4f1a2b-0000-0000-0000-abcdef123456" \
  -H "x-api-key: $ATT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "query": "vegan restaurant with BYOB tonight at 7pm in London",
    "availability": true,
    "dateTime": "2027-06-18T19:00:00",
    "covers": 2,
    "availableOnly": true
  }'
```

**Discovery with summary**

```bash
curl -X POST "https://api.allthetables.com/v1/ask" \
  -H "x-partner-id: 3e4f1a2b-0000-0000-0000-abcdef123456" \
  -H "x-api-key: $ATT_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "query": "best ramen in london", "summary": true, "limit": 3 }'
```

## Stream the answer (Server-Sent Events)

### `POST /v1/ask/stream`
Accepts exactly the same request body as `POST /v1/ask`, but delivers the response progressively as Server-Sent Events. Instead of waiting for the whole pipeline (planning → search → availability → summary) to finish, you can render each stage the moment it resolves — the query interpretation typically arrives in under a second, venues follow as soon as ranking settles, live availability lands per venue, and the summary streams token-by-token.

Events arrive in pipeline order:

| Event                | Payload                                        | Description                                                                                                                                    |
| -------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `query_plan`         | `{ queryPlan }`                                | How the planner interpreted your query (same shape as the `queryPlan` response field).                                                        |
| `venues`             | `{ venues, total }`                            | The ranked candidates (same item shape as the `venues` response field). Sent before availability checks unless `availableOnly=true` — see below. |
| `venue_availability` | `{ venueId, success, slots }`                  | One per live availability check as it completes (only when `availability=true`). Emitted even when `slots` is empty so you can resolve loading states. |
| `summary_delta`      | `{ delta }`                                    | Incremental summary text (only when `summary=true`). Append deltas in order to build the summary as it is written.                             |
| `summary`            | `{ summary }`                                  | The complete summary text. Always sent after the deltas (and on cache hits, where no deltas are sent).                                         |
| `done`               | `{ total, order, warnings? }`                  | Final event. `order` is the authoritative ranked list of venue ids — re-order (and trim) your rendered venues to match.                        |
| `error`              | `{ message }`                                  | Sent instead of `done` if the pipeline fails mid-stream. Validation errors are still returned as a conventional `400` before the stream starts.  |

With `availability=true`, the `venues` event can contain more candidates than `limit` (availability is checked across a wider pool so bookable venues can be promoted). The final `done.order` reflects the post-availability ranking trimmed to `limit`. With `availableOnly=true`, the `venues` event is instead sent *after* availability filtering, with slots already embedded on each item, and no separate `venue_availability` events are sent.

`EventSource` cannot send POST bodies or auth headers, so consume the stream with `fetch`:

```js
const response = await fetch("https://api.allthetables.com/v1/ask/stream", {
  method: "POST",
  headers: {
    "x-partner-id": "3e4f1a2b-0000-0000-0000-abcdef123456",
    "x-api-key": ATT_API_KEY,
    "content-type": "application/json",
    accept: "text/event-stream",
  },
  body: JSON.stringify({
    query: "date night with great cocktails in London",
    summary: true,
    availability: true,
    dateTime: "2027-06-18T19:00:00",
    covers: 2,
  }),
})

const reader = response.body.getReader()
const decoder = new TextDecoder()
let buffer = ""

while (true) {
  const { done, value } = await reader.read()
  if (done) break
  buffer += decoder.decode(value, { stream: true })

  let boundary
  while ((boundary = buffer.indexOf("\n\n")) !== -1) {
    const frame = buffer.slice(0, boundary)
    buffer = buffer.slice(boundary + 2)

    const event = /^event: (.*)$/m.exec(frame)?.[1]
    const data = JSON.parse(/^data: (.*)$/m.exec(frame)?.[1] ?? "{}")

    switch (event) {
      case "query_plan":        /* render interpretation chips */ break
      case "venues":            /* render venue cards */ break
      case "venue_availability":/* fill in a card's time slots */ break
      case "summary_delta":     /* append to the summary text */ break
      case "done":              /* re-order cards to data.order */ break
    }
  }
}
```

> **Note:** Streaming and non-streaming calls return identical data and cost the same
> credits. Cached results (queries without availability repeat within 60s) are
> replayed as a short event sequence: `query_plan`, `venues`, `summary`, `done`.

## The queryPlan object

Every response includes `queryPlan`, even when `total` is `0`. It surfaces how the planner interpreted your input, how location was resolved, which filters were applied, and whether the search relaxed any constraints to avoid unnecessary empty results.

| Field                                  | Description                                                                                                       |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `semanticQuery`                        | The cleaned semantic string sent to the vector index (without temporal/location noise).                           |
| `resolvedLocation`                     | The location string the planner detected or that you supplied.                                                    |
| `resolvedPlaceName`                    | The canonical Google place name selected during geocoding.                                                        |
| `resolvedCountryCode`                  | The ISO-2 country code used in the search, when known.                                                            |
| `resolvedCityKey`                      | The internal country-and-city key used for city-level searches.                                                   |
| `resolvedLat` / `resolvedLng`          | The geocoded centre point used for proximity ranking.                                                             |
| `granularity`                          | The detected location level: `country`, `region`, `city`, `neighborhood`, or `point`.                             |
| `appliedFilters`                       | Normalized cuisines, facilities, price bands, ratings, and accolades that shaped the search.                      |
| `appliedFilters.unsupportedCuisines`   | Cuisine filter values that were ignored because they are not in the supported list.                               |
| `appliedFilters.unsupportedFacilities` | Facility filter values that were ignored because they are not in the supported list.                              |
| `appliedFilters.unsupportedLocation`   | Location input that could not be resolved to co-ordinates/viewport and was ignored.                               |
| `relaxationLevel`                      | `0` means strict search. Higher values mean the system progressively relaxed filters to broaden results.          |
| `relaxedFilters`                       | Which filters were relaxed, such as `geo`, `cuisines`, or `facilities`.                                           |
| `notes`                                | Human-readable explanations such as ignored unsupported filters, relaxed filters, or availability-only filtering. |

## Supported cuisine filters

Only these values are accepted in the `cuisines` array. Send them exactly as strings:

`african`, `afternoon tea`, `argentinian`, `asian`, `bar / lounge / bottle service`, `bistro`, `breakfast`, `british`, `burgers`, `cafe`, `chinese`, `cocktail bar`, `contemporary asian`, `european`, `french`, `grill`, `halal`, `indian`, `international`, `italian`, `japanese`, `latin american`, `malaysian`, `mediterranean`, `modern european`, `portuguese`, `seafood`, `southeast asian`, `spanish`, `steakhouse`, `tapas / small plates`, `thai`, `vegan`, `vegetarian`, `west african`, `wine bar`, `winery`.

Unsupported cuisine values are ignored, not rejected. For example, if you send `"pizza"` as a cuisine filter, it will not be used as a hard filter unless it is added to the supported list. Keep dish-level requests such as pizza, ramen, or tacos in the natural-language `query`.

## Supported facility filters

Only these values are accepted in the `facilities` array:

`baby_chairs`, `byob`, `child_friendly`, `disabled_access`, `dog_friendly`, `free_wifi`, `gluten_free_options`, `halal_options`, `outdoor_seating`, `serves_alcohol`, `smoking_area`, `vegan_options`, `vegetarian_friendly`.

Unsupported facility values are ignored and reported in `queryPlan.appliedFilters.unsupportedFacilities`.

## Credit cost

Each `/v1/ask` call costs 5 credits. When `availability=true` is set, each venue availability fetch is also metered as an `availability` event (2 credits per venue returned).

> **Note:** The ask endpoint queries a pre-built vector index updated each time venue data
> changes. If a brand-new venue has not yet been crawled and indexed it will not
> appear in results. Use `GET /v1/venues` for precise filter-based lookups
> against the live database.
