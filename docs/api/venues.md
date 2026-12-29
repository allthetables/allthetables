# Venues

Search and read the venue catalogue: content, menus, reviews and providers.

Venue objects represent a venue in AllTheTables — a restaurant, bar, lounge, nightclub, members' club or wellness space (see the `category` field). We have already indexed every bookable venue and normalized its content, so to find the venue record here. Each venue exposes a single internal UUID (`id`) — the only identifier you ever need.

[Menus](#menus) and reviews are embedded in the venue object rather than served from separate endpoints.

## List / search venues

### `GET /v1/venues`
Returns a paginated list of venues. When `dateTime` and `covers` are provided, each venue is enriched with `availableSlots` for that moment.

**Query parameters**

| Parameter | Type | Description |
|---|---|---|
| `query` | `string` | Search by restaurant name. End it with the town (`Sirrah New York`), send `town`, or send `latitude` / `longitude`, and the right branch comes first. Cannot be combined with `offsetVenueId`, `listId` or `q`. |
| `q` | `string` | Fuzzy name search performed in the database (trigram similarity) — ideal for enriching a known venue by lookup (`q=Maido&limit=1`). Unlike `query`, it composes with every other filter (`category`, `radius`, `ratingMin`, …). Results are ordered by name similarity unless `sort` is set. Cannot be combined with `query`; page with `offset`, not `offsetVenueId`. |
| `listId` | `string \| string[]` | Restrict results to the venues saved in one or more of your [venue lists](#venue-lists). Pass repeated params (`listId=a&listId=b`) or a comma-separated value; results are the union of all lists (deduped). Cannot be combined with `query`. With `dateTime` + `covers`, every venue is returned with its `availableSlots`. |
| `lat` / `lng` | `number` | Aliases for `latitude` / `longitude`. |
| `latitude` / `longitude` | `number` | Geo-ranking and distance. Must be supplied together. Results are ordered nearest first unless `sort` or a name search says otherwise. |
| `radius` | `number` (km) | With `lat`/`lng`: only venues within `radius` km of the point are returned. Feed a city centroid for the most robust location filter (`lat=51.5074&lng=-0.1278&radius=15`). |
| `city` | `string` | Case-insensitive partial match against the venue's town or canonical city. Fallback location filter when you have no coordinates. |
| `category` | `string` (CSV) | Filter by venue type. One or more (comma-separated) of: `restaurant`, `bar`, `lounge`, `nightclub`, `members_club`, `wellness`. |
| `sort` | `"rating" \| "reviews" \| "priceBand" \| "distance" \| "best" \| "name" \| "availability"` | Sort key. Without it the order follows the request: see [Order](#order). `distance` requires `lat`/`lng`; `availability` requires `dateTime` and `covers`. |
| `order` | `"asc" \| "desc"` | Sort direction for `sort`. Defaults to `desc` (`asc` for `distance` and `name`). Not used by `availability`. |
| `limit` | `number` | Number of results. Default `20`. |
| `offset` | `number` | Numeric offset paging. Works with `query`, `q` and `sort`. |
| `offsetVenueId` | `string` | Cursor — ID of the last venue in the previous page. Under `sort` this becomes a compound cursor (sort value + id), so it stays correct across pages. |
| `orderBy` | `"best" \| "name" \| "createdAt"` | Older form of `sort`. Ignored when `sort` is set. |
| `covers` | `number` | Party size. Required to receive `availableSlots`. |
| `dateTime` | `string` (ISO 8601) | Datetime to check availability for. Required to receive `availableSlots`. |
| `availableSlotsOnly` | `boolean` | With `dateTime` + `covers`, returns only venues with a free table, looking down the results until the page is full. |
| `cuisineFilterIds` | `string[]` | Filter by cuisine filter IDs. |
| `minRating` | `number` | Minimum evaluation score (0–10). |
| `ratingMin` | `number` | Only venues with `evaluation.reviews.average >= ratingMin` (0–10). Alias of `minReviewAverage`. |
| `minReviewAverage` | `number` | Minimum review average (0–10). |
| `minReviewCount` | `number` | Minimum number of reviews. |
| `googlePlaceId` | `string` | Exact match on the venue's Google Places `place_id` — the most reliable way to reconcile an external record to its att venue (`googlePlaceId=ChIJ…&limit=1`). Composes with every other filter and skips Algolia. See also the [`GET /v1/venues/by-google-place-id/:placeId`](#get-a-single-venue) shortcut. |
| `countryCode` | `string` | ISO 3166-1 alpha-2, e.g. `GB`, `US`. |
| `town` | `string` | Case-insensitive partial match on the venue's town. |
| `featuredIn` | `string[]` | Award / list slugs, e.g. `michelin_one_star`. |
| `openOnDay` | weekday | Filter to venues open on a given day. |
| `openAtTime` | `string` (`HH:mm`) | Open at a specific time (requires `openOnDay`). |
| `includeTotal` | `boolean` | Include `total` and `hasMore` in the envelope (adds a COUNT query — omit if not needed). Use it to measure coverage per city/area. |

**Response**

```json
{
  "venues": [ /* VenueDto[] */ ],
  "offsetVenueId": "abc123",
  "offset": 0,
  "limit": 20,
  "total": 345,
  "hasMore": true
}
```

```bash
curl -G "https://api.allthetables.com/v1/venues" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "latitude=51.5074" \
  --data-urlencode "longitude=-0.1278" \
  --data-urlencode "limit=20"
```

### Order

Without `sort`, results are ordered by what you ask for:

| Your request has | Order |
|---|---|
| `query` or `q` | Closest name first |
| `listId` | The order of your list |
| `dateTime` and `covers` | Free tables first, then nearest, or best known without a point |
| `latitude` / `longitude` | Nearest first |
| None of these | Best known restaurants first |

The first row that matches applies. `sort=availability` puts free tables first in a name search or a list too.

With `dateTime` and `covers` we look past the first page of venues to find free tables. A search checks up to five venues for each one you ask for, 100 at most, so a page of `availableSlotsOnly=true` can come back short, or empty, with `hasMore: true`. Carry on with the `offsetVenueId` in the response. You pay for the venues returned, not for the ones we checked. An empty page costs the same as one venue.

**Discovery recipes**

```bash
# Top-rated restaurants within 20 km of central London, best first
curl -G "https://api.allthetables.com/v1/venues" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "lat=51.5074" \
  --data-urlencode "lng=-0.1278" \
  --data-urlencode "radius=20" \
  --data-urlencode "category=restaurant" \
  --data-urlencode "sort=rating" \
  --data-urlencode "order=desc" \
  --data-urlencode "limit=50"
# → page onwards with the returned offsetVenueId (compound cursor under sort)

# Enrich one known venue by fuzzy name lookup
curl -G "https://api.allthetables.com/v1/venues" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "q=Maido" \
  --data-urlencode "limit=1"

# Bars and lounges in a city (no coordinates needed), highly rated only
curl -G "https://api.allthetables.com/v1/venues" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "city=London" \
  --data-urlencode "category=bar,lounge" \
  --data-urlencode "ratingMin=8.0" \
  --data-urlencode "includeTotal=true"
```

## Venue lists

A venue list is a named, saved collection of venues that belongs to your account. Build and manage lists in the [Portal](/app/venues) under **Venues → Lists**, then reference a list from the API by its `listId`.

Pass `listId` to `GET /v1/venues` (or `GET /v1/venues/stream`) instead of a search query to fetch availability for every venue in the list in a single call — ideal for curated collections (a brand's own restaurants, a "best brunch" roundup, a partner's preferred venues, etc.). Add `dateTime` and `covers` to receive `availableSlots` per venue, and `availableSlotsOnly=true` to drop venues with nothing bookable.

You can pass multiple lists at once — repeat the param (`listId=<a>&listId=<b>`) or use a comma-separated value — and the result is the union of those lists, deduplicated.

```bash
curl -G "https://api.allthetables.com/v1/venues" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "listId=$ATT_LIST_ID" \
  --data-urlencode "dateTime=2027-06-18T19:00:00" \
  --data-urlencode "covers=2" \
  --data-urlencode "availableSlotsOnly=true"
```

> **Note:** Lists are scoped to your account — you can only resolve `listId`s that you own (an unknown or unowned ID returns `404`), and `listId` cannot be combined with `query`. It works on both `GET /v1/venues` and `GET /v1/venues/stream`.

## Stream venues (Server-Sent Events)

### `GET /v1/venues/stream`
Accepts the same query parameters as the list endpoint, but streams results progressively and checks availability in parallel. Useful for snappy search UIs.

Each message is an SSE event. Event types: `venues` (batches of records), `venue_availability` (per-venue slot results), `done` (final summary with `hasMore`, the next `offset` and, with `dateTime` and `covers`, `order`: the venue ids in the order to show them), and `error`.

```js
const params = new URLSearchParams({
  dateTime: "2027-06-18T19:00:00",
  covers: "2",
  latitude: "51.5074",
  longitude: "-0.1278",
})

const es = new EventSource(
  `https://api.allthetables.com/v1/venues/stream?${params}`,
)

es.addEventListener("venues", (e) => {
  const { venues } = JSON.parse(e.data)
})

es.addEventListener("venue_availability", (e) => {
  const { venueId, availableSlots } = JSON.parse(e.data)
})

es.addEventListener("done", (e) => {
  const { order } = JSON.parse(e.data) // venue ids, free tables first
  es.close()
})
```

## Get a single venue

### `GET /v1/venues/:venueId`
Returns `{ "venue": VenueDto }` for one venue, including providers andhow guests book.

### By Google Place id

### `GET /v1/venues/by-google-place-id/:placeId`
Returns `{ "venue": VenueDto }` for the venue whose Google Places `place_id` matches `:placeId`, or `404` if none exists. The fastest way to connect an external catalogue to att when you already hold Google Place ids — no name matching required.

```bash
curl "https://api.allthetables.com/v1/venues/by-google-place-id/ChIJN1t_tDeuEmsRUsoyG83frY4" \
  -H "x-api-key: $API_KEY"
```

Prefer the `googlePlaceId` list filter (`GET /v1/venues?googlePlaceId=…`) when you also want to combine it with other filters or receive a paginated envelope.

## Supporting filters

| Endpoint | Returns |
|---|---|
| `GET /v1/venues/top-lists` | Curated lists near a `latitude` / `longitude`. |
| `GET /v1/venues/facilities` | Facility filter options (e.g. outdoor seating). |
| `GET /v1/cuisines/filters` | Cuisine filter options for search UIs. |

## The venue object

```typescript
{
  id: string
  name: string
  description: string
  images: { url: string }[]
  logoUrl?: string
  currencyCode?: string            // ISO 4217 e.g. "GBP"
  priceBand?: number               // 1-4
  category: "restaurant" | "bar" | "lounge" | "nightclub" | "members_club" | "wellness"
  aiReviewSummary?: string
  cancellationPolicy?: string      // venue's cancellation policy text, present only when known
  // Descriptive attributes sourced from booking providers. Each is present only
  // when known, and hydrated on the single-venue endpoint (GET /v1/venues/:id).
  dressCode?: string               // e.g. "Smart Casual"
  paymentOptions?: string[]        // e.g. ["Visa", "Mastercard", "Amex"]
  parkingInfo?: string             // short parking summary
  parkingDetails?: string          // longer parking description
  publicTransit?: string           // nearby transit notes
  accessibilityDetails?: string[]  // e.g. ["Wheelchair Access", "Gender Neutral Restroom"]
  isOpen: boolean                  // false when the venue is unpublished (e.g. permanently closed)
  evaluation: {
    score: number
    reviews: {
      average?: number               // aggregate rating, 0-10
      count: number                  // total reviews across all platforms
      // Per-platform breakdown of the aggregate rating. Only platforms we
      // hold data for are included; averages share the same 0-10 scale.
      sources?: {
        source: "google" | "tripAdvisor" | "bookingProvider"
        // For "bookingProvider": the booking platform(s) the rating was
        // collected from, when known — e.g. ["openTable"]
        providers?: string[]
        average?: number
        count?: number
      }[]
    }
  }
  featuredIn: {
    id: string
    name: string                     // accolade/list slug, e.g. "michelin_one_star"
    display?: string
    shortDisplay?: string
    svgIcon?: string
  }[]
  contact: { website?: string; phone?: string; email?: string }
  social: { instagram?: string; facebook?: string; twitter?: string; tiktok?: string }
  location: {
    timezone: string               // IANA tz e.g. "Europe/London"
    geo: { latitude: number; longitude: number }
    address: {
      line1?: string
      town?: string
      postCode?: string
      countryCode?: string         // ISO 3166-1 alpha-2
    }
  }
  bookingFlow: {
    type: "unavailable" | "website" | "availability_only"
    websiteAction: { url: string; label: string }
  }
  providers?: string[]                // provider type keys, e.g. ["openTable", "resy"]
  cuisineFilters: { id: string; name: string }[]
  openingTimes: {
    day: string                    // "monday" ... "sunday"
    periods: { startHHmm: string; finishHHmm: string }[]
  }[]
  openingTimesDescription?: string   // free-text hours, for providers that only expose text
  facilities?: { internal: string; display: string }[]
  // Guest review snippets. Hydrated on the single-venue endpoint only.
  reviews: {
    source: string                   // platform the snippet came from, e.g. "google", "tripAdvisor"
    review: string
    author?: string
    score?: number
    reviewDate?: string
  }[]
  menus?: VenueMenu[]                  // dishes and prices, or a link: see Menus
  menuStatus?: "ready" | "reading" | "none"   // on the single-venue endpoints: see Menu status
  availableSlots?: BookingTimeSlot[]   // present when availability was requested
  distanceFrom?: number                // metres, present when lat/lng were provided
  externalIds?: {                      // third-party reference ids, present only when known
    googlePlaceId?: string             // Google Places place_id
    michelinId?: number                // Michelin Guide venue id
    tripAdvisorLocationId?: number     // Tripadvisor location id
  }
}
```

> **Note:** To protect our dataset, only opaque provider **type** keys (e.g. `"openTable"`) are exposed — never external provider IDs, slugs, or deep links. You build entirely on our `id` and content.

> **Note:** `reviews`, `menus`, `facilities` and the descriptive attributes (`dressCode`, `paymentOptions`, `parkingInfo`, `parkingDetails`, `publicTransit`, `accessibilityDetails`) are populated on `GET /v1/venues/:venueId`. On other responses they can be omitted or returned as empty arrays — fetch the venue by its `id` to get its full profile.

### Accolades (`featuredIn`)

`featuredIn` surfaces the awards and curated lists a venue belongs to. This includes Michelin accolades — `michelin_guide`, `michelin_bib_gourmand`, `michelin_one_star`, `michelin_two_star`, `michelin_three_star`, `michelin_green_star` — as well as other lists (e.g. OpenTable, TripAdvisor, The Fork). Use `name` to match programmatically and `display` / `shortDisplay` / `svgIcon` to render a badge. Filter the venue list to specific accolades with the `featuredIn` query parameter.

## Menus

`GET /v1/venues/:venueId` returns the venue's `menus`. Each one has a `type`:

| `type` | What you get |
|---|---|
| `json` | The menu itself, in `data`. `url` is the page, file or photo it was read from, when there is one. |
| `url` | A link to the restaurant's menu page. |
| `image` | A link to a photo of the menu. |
| `file` | A link to a file, such as a PDF. |

`url` and `file` menus can also have a `name` and `description` in `data`.

```typescript
type VenueMenu = {
  type: "json" | "url" | "image" | "file"
  url?: string | null
  data?: VenueMenuItem | null
}

type VenueMenuItem = {
  type: "menu" | "section" | "product" | "option"
  name: string
  description?: string | null      // can contain HTML
  price?: number | null            // in minor units: 1850 is £18.50
  currency?: string | null         // ISO 4217, on the menu when known
  children?: VenueMenuItem[]
  id?: string | null
}
```

`data` is a tree. Each level is in the `children` of the one above:

| `type` | What it is | `price` |
|---|---|---|
| `menu` | One menu, such as Dinner. | The set price, if the whole menu has one. |
| `section` | A heading on it, such as Mains. | The set price, if the section has one. |
| `product` | A dish or drink. | Its own price, or its first option's. |
| `option` | A size or choice of a product. | The price of that size or choice. |

A set menu or offer can be a `menu` with no `children`: its `name`, `description` and `price` are all of it.

Some menus are read from a photo on Google Maps. The `description` of the `menu` then says when it was taken, such as "From a photo taken in November 2025".

```json
{
  "currencyCode": "GBP",
  "menuStatus": "ready",
  "menus": [
    {
      "type": "json",
      "url": null,
      "data": {
        "type": "menu",
        "name": "Dinner",
        "currency": "GBP",
        "children": [
          {
            "type": "section",
            "name": "Mains",
            "children": [
              {
                "type": "product",
                "name": "Roast hake",
                "description": "Brown shrimp, sea greens",
                "price": 1850
              },
              {
                "type": "product",
                "name": "Catch of the day",
                "description": null,
                "price": null
              }
            ]
          },
          {
            "type": "section",
            "name": "Wine",
            "children": [
              {
                "type": "product",
                "name": "Picpoul de Pinet",
                "description": null,
                "price": 750,
                "children": [
                  { "type": "option", "name": "175ml", "price": 750 },
                  { "type": "option", "name": "Bottle", "price": 2900 }
                ]
              }
            ]
          }
        ]
      }
    },
    { "type": "image", "url": "https://example.com/menu.jpg", "data": null }
  ]
}
```

### Menu prices

`price` is a whole number in the currency's minor units, as ISO 4217 sets them. `1850` is £18.50 in GBP and ¥1,850 in JPY.

The currency is the menu's `currency`. If it has none, use the venue's `currencyCode`.

| Currency | Divide `price` by |
|---|---|
| BIF, CLP, DJF, GNF, ISK, JPY, KMF, KRW, PYG, RWF, UGX, VND, VUV, XAF, XOF, XPF | 1 |
| BHD, IQD, JOD, KWD, LYD, OMR, TND | 1000 |
| All others | 100 |

`null`, or no `price`, means there is no printed price to show. It does not mean free. On a `menu`, `0` means the same.

### Menu status

`menuStatus` says whether we have the venue's dishes. It is on the single-venue endpoints, not on lists or searches.

| `menuStatus` | What it means |
|---|---|
| `ready` | We have them. `GET /v1/venues/:venueId` returns them in `menus`. |
| `reading` | We are reading the menu now, which usually takes under a minute. Ask again in a few minutes. |
| `none` | We looked and found no menu, or are not looking for one. |

If we have never looked for a venue's menu, a live key asking for that venue or its availability starts the read. A test key returns the status and starts nothing.

`menus` can hold links, or offers without dishes, whatever the status.

## Pagination

When `query` is not set, page with the `offsetVenueId` cursor. When `query` is set, page with the numeric `offset`. Add `includeTotal=true` to receive `total` and `hasMore`. See [Pagination](/docs/introduction#pagination) for the overview.

**Pagination under `sort`.** A plain id cursor breaks once results are re-ordered, so when `sort` is set the `offsetVenueId` cursor automatically becomes a compound cursor (the cursor venue's sort value + its id): keep passing back the `offsetVenueId` from the previous page exactly as before and pages stay correct and duplicate-free. Numeric `offset` paging also works under `sort` if you prefer it. `q` (fuzzy name search) pages with `offset` only.

```bash
# Page 1
curl -sG "https://api.allthetables.com/v1/venues" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "limit=20" \
  --data-urlencode "includeTotal=true"
# → { "venues": [ … ], "offsetVenueId": "5f2d…", "limit": 20, "total": 345, "hasMore": true }

# Page 2 — pass back the offsetVenueId from page 1
curl -sG "https://api.allthetables.com/v1/venues" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "limit=20" \
  --data-urlencode "offsetVenueId=5f2d…"

# Full-text search pages numerically instead
curl -sG "https://api.allthetables.com/v1/venues" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "query=the ivy" \
  --data-urlencode "limit=20" \
  --data-urlencode "offset=20"
```
