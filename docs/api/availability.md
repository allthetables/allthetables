# Availability

Fetch real-time slots, scan multiple days and read pre-booking policies.

Availability slots represent moments of time for which a booking can be placed at a venue. Fetching availability pulls live data from a venue's reservation book; when a venue works with multiple providers, availability is automatically aggregated and normalized into a single slot shape.

Availability fetches are metered per venue returned — 2 credits per venue checked. A single-venue call costs 2 credits; an area/list query (e.g. `GET /v1/venues?dateTime=&covers=`) costs 2 credits for each venue returned. Test keys on Free and Pay as you go make up availability for no credits. See [Pricing](/docs/pricing). On Free and Pay as you go, an answer of `not_bookable`, `unsupported` or `error` costs nothing. A restaurant whose whole answer is a recent one (`cached` is `true`) is free too.

## Get availability for a venue

### `GET /v1/venues/:venueId/availability`
Returns available time slots for a venue, date and party size. Slots are read live from each provider.

If TheFork does not answer, its last answer for the same restaurant, time and party size is used, as long as it is less than two hours old. Its entry in `providerResults` then has `checkedAt`, the time that answer was given.

**Query parameters**

| Parameter  | Type                | Required | Description                                       |
| ---------- | ------------------- | -------- | ------------------------------------------------- |
| `dateTime` | `string` (ISO 8601) | Yes      | Anchor date/time — slots are returned around it.  |
| `covers`   | `number`            | Yes      | Party size.                                       |
| `provider` | `string`            | No       | Filter to one provider, e.g. `openTable`, `resy`. |

**Response**

```json
{
  "success": true,
  "outcome": "available",
  "cached": false,
  "slots": [
    /* BookingTimeSlot[] */
  ],
  "providerResults": [
    { "provider": "openTable", "status": "available", "slotCount": 7 },
    {
      "provider": "theFork",
      "status": "no_availability",
      "slotCount": 0,
      "message": "TheFork is not returning availability for this restaurant"
    }
  ],
  "providerErrors": [],
  "venue": {
    /* VenueDto */
  }
}
```

| Field                    | Description                                                                                                                                                                                  |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `success`                | `true` when the answer can be acted on: there are slots to offer, or at least one provider answered and nothing is free. `false` for the `not_bookable`, `unsupported` and `error` outcomes. |
| `outcome`                | One word for the whole answer. See [Reading the answer](#reading-the-answer).                                                                                                                |
| `providerResults`        | One entry per booking provider the venue is on, saying what that provider did with this request.                                                                                             |
| `providerErrors`         | Everything reported against a provider, as a flat list. Kept for existing integrations; `providerResults` carries the same information in a form that is easier to branch on.                |
| `cached`                 | `true` when no provider answered live and the whole response comes from a recent answer; see `checkedAt` below. Otherwise `false`.                                                           |

### Reading the answer

A venue can be on several providers, and each can end differently: one returns tables, another times out, a third is one we list but cannot book through. `outcome` is the reading of the whole answer; `providerResults[].status` uses the same five values for each provider.

| `outcome`         | `success` | What it means                                                                                                                              | What to do                              |
| ----------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| `available`       | `true`    | At least one provider returned slots.                                                                                                      | Offer the slots.                        |
| `no_availability` | `true`    | At least one provider answered, and nothing is free for this time and party size.                                                          | Try another time or party size.         |
| `not_bookable`    | `false`   | The restaurant does not take online bookings through any provider we hold for it: it is closed, delisted, a listing only, or request only. | Do not retry. Send the guest elsewhere. |
| `unsupported`     | `false`   | The restaurant is only on providers we list but cannot book through.                                                                       | Do not retry.                           |
| `error`           | `false`   | No provider answered, and at least one failed (timeout, block, HTTP error). This is not a confirmed empty evening.                         | Retry later.                            |

One provider answering is enough. Restaurants often move from one booking provider to another, and the old listing stops answering. When one provider answers and another does not, the answer is still a success: the one that did not answer has status `no_availability` and a `message` saying it is not returning availability for this restaurant, and it is left out of `providerErrors`.

Each `providerResults` entry:

| Field         | Description                                                                                                                     |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `provider`    | The provider, e.g. `openTable`, `resy`.                                                                                         |
| `status`      | `available`, `no_availability`, `not_bookable`, `unsupported` or `error`, with the meanings above applied to this one provider. |
| `slotCount`   | How many of the returned `slots` come from this provider.                                                                       |
| `message`     | Why, in words. Absent when the provider answered normally.                                                                      |
| `checkedAt`   | When the provider gave this answer (ISO 8601). Only present when a recent answer was used.                                      |
| `failureKind` | For `error`: `timeout`, `http_error`, `provider_error` or `configuration`.                                                      |
| `httpStatus`  | For `error`, the provider's HTTP status when there was one.                                                                     |

A restaurant we list but cannot book:

```json
{
  "success": false,
  "outcome": "unsupported",
  "slots": [],
  "providerResults": [
    {
      "provider": "eatApp",
      "status": "unsupported",
      "slotCount": 0,
      "message": "Eat App is not supported"
    }
  ]
}
```

A provider that failed with nothing else to fall back on:

```json
{
  "success": false,
  "outcome": "error",
  "slots": [],
  "providerResults": [
    {
      "provider": "theFork",
      "status": "error",
      "slotCount": 0,
      "message": "TheFork returned an error (HTTP 503)",
      "failureKind": "http_error",
      "httpStatus": 503
    }
  ]
}
```

TheFork not answering, with a recent answer to use:

```json
{
  "success": true,
  "outcome": "available",
  "cached": true,
  "slots": [
    /* BookingTimeSlot[] */
  ],
  "providerResults": [
    {
      "provider": "theFork",
      "status": "available",
      "slotCount": 6,
      "checkedAt": "2027-01-08T17:42:10.000Z",
      "message": "TheFork did not answer just now; this is what it said at 2027-01-08T17:42:10.000Z"
    }
  ],
  "providerErrors": []
}
```

One provider full, another not answering:

```json
{
  "success": true,
  "outcome": "no_availability",
  "slots": [],
  "providerResults": [
    { "provider": "openTable", "status": "no_availability", "slotCount": 0 },
    {
      "provider": "resDiary",
      "status": "no_availability",
      "slotCount": 0,
      "message": "ResDiary is not returning availability for this restaurant"
    }
  ],
  "providerErrors": []
}
```

```bash
curl -G "https://api.allthetables.com/v1/venues/$VENUE_ID/availability" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "dateTime=2027-06-18T19:30:00" \
  --data-urlencode "covers=2"
```

## Get next availability (multi-day)

### `GET /v1/venues/:venueId/next-availability`
Scans forward across multiple days to find the next available slots — useful for a calendar or date-picker view.

| Parameter      | Type                | Required | Description                                                |
| -------------- | ------------------- | -------- | ---------------------------------------------------------- |
| `dateTime`     | `string` (ISO 8601) | Yes      | Start of the search window.                                |
| `covers`       | `number`            | Yes      | Party size.                                                |
| `selectedDays` | `string[]`          | No       | Restrict to specific weekdays. Fewer days = wider horizon. |

The search horizon scales with how many weekdays you select: 1–2 days scans up to 35 days ahead, 3 days → 21 days, 4–6 days → 14 days, all 7 → 7 days.

```text
GET /v1/venues/:venueId/next-availability?dateTime=2027-06-18T12:00:00&covers=2&selectedDays[]=friday&selectedDays[]=saturday
```

The response is an array with one entry per day that has availability:

```json
[
  {
    "success": true,
    "cached": false,
    "dateTime": "2027-06-18T00:00:00.000Z",
    "slots": [
      /* BookingTimeSlot[] */
    ]
  }
]
```

## Pre-confirmation metadata

### `POST /v1/venues/:venueId/pre-confirmation`
Call this after the guest selects a slot and before showing the confirmation screen. Returns any notes or policy text to display (e.g. cancellation policies, card requirements).

```json
// Request
{ "slot": { /* BookingTimeSlot */ }, "covers": 2 }

// Response
{
  "notes": "A credit card is required to hold this reservation.",
  "bookingUrl": "https://..."
}
```

The `notes` field is optional and may be `null`.

## The slot object (`BookingTimeSlot`)

Returned in availability responses and passed back **verbatim** when creating a booking — never reconstruct or modify it.

```typescript
{
  timeSlot: string                // "19:00" (HH:mm)
  date: string                    // ISO 8601 date
  url: string                     // booking link (bookUrl) on Free and Pay as you go; provider URL on Enterprise
  provider: string                // e.g. "openTable", "resy"
  providerLinkId?: string
  bookingFormAction: "website"
  dobRequired: boolean            // set user.dob if true
  zipCodeRequired: boolean        // set user.zipCode if true
  tag?: string                    // display label e.g. "Garden", "Bar"
  promotionLabel?: string         // promotion/offer name e.g. "Pizzeria 🍕" (display only)
  slotType?: "reservation" | "event" // absent = standard reservation
  event?: {                       // present when slotType is "event"
    name: string                  // e.g. "Mid Summer Bento"
    packageName?: string          // ticket/package name e.g. "Mid Summer Bento Takeout"
    description?: string
    pricePerTicketUnits?: number  // per-ticket price, minor currency units
    currency?: string             // ISO 4217
    imageUrl?: string
    remainingTickets?: number | null
  }
  difference?: number             // minutes offset from requested time
  maxDuration?: number            // seconds
  minDuration?: number            // seconds
  requiredDeposit?: {
    amountUnits: number           // minor currency units (pence/cents)
    amountPer: "guest"
    currency: string              // ISO 4217 e.g. "GBP"
    terms?: string
    type: "payment" | "authenticate"
  }
  metaData?: string               // opaque encrypted token — pass through unchanged
}
```

`bookingFormAction` tells you how the slot is completed:

| Value               | Meaning                                                        |
| ------------------- | -------------------------------------------------------------- |
| `website`           | Redirect the guest to the provider `url`.                      |

When a slot belongs to a named promotion or offer, `promotionLabel` carries the human-readable name (e.g. `"Pizzeria 🍕"`) so you can surface it in your UI. It is display-only — the booking still works by passing the slot back verbatim. Not all slots have a `promotionLabel`.

## Booking links

Every slot has a `bookUrl`. It is a link on our domain:

```text
https://api.allthetables.com/go/<token>
```

- Send the guest straight to `bookUrl`. It redirects (`302`) to the provider's booking page for that slot.
- Links are valid for about 60 minutes. The response gives the expiry time in `bookUrlExpiresAt`, at the top level. An expired link returns `410`.
- Each open counts against your daily limit for booking link opens. Over the cap, the link returns `429`. See [Rate limits](/docs/rate-limits).
- Opens are counted for you. You can see them, and the open rate, on the dashboard.

For Free and Pay as you go keys, the slot `url` is the same booking link. Enterprise keeps the provider URL in `url`.

```json
{
  "success": true,
  "bookUrlExpiresAt": "2026-12-20T19:30:00Z",
  "slots": [
    {
      "timeSlot": "19:00",
      "date": "2026-12-20",
      "provider": "openTable",
      "url": "https://api.allthetables.com/go/<token>",
      "bookUrl": "https://api.allthetables.com/go/<token>"
    }
  ]
}
```

## Caching

Availability may be served from a short-lived cache to protect upstream providers. Base TTL is around 70 minutes; it lengthens for far-future or empty dates and shortens for near-term dates. The cache key is `venueId` + date + hour + covers.
