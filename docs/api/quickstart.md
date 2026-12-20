# Quickstart

From API key to your first availability check in a handful of calls.

This guide takes you from a fresh API key to live availability. The flow is the same whether you call from a browser (with a public key) or a server (with a private key) — only the key header changes.

Every command below is paste-able as-is: it checks availability at **AnyTable House**, the always-available [test venue](/docs/test-mode#test-venues), so you get a result on your first run without touching a real reservation book. Swap in any real venue ID later — the calls are identical.

## End-to-end flow

```text
1. (Optional) Browse venues
   GET /v1/venues  or  GET /v1/venues/stream

2. Confirm the venue / read its config
   GET /v1/venues/:venueId

3. Fetch available time slots
   GET /v1/venues/:venueId/availability?dateTime=...&covers=...

4. Send diners to the slot's bookUrl to book on the restaurant's own system
```

## 1. Set your credentials

Every request sends your partner ID plus one key. Keys are UUIDs — use a public key in client-side code and a private key on your server. The environment (test vs live) is determined by which key you send, so grab the **Test private key** from the portal while you build.

```bash
export ATT_PARTNER_ID="3e4f1a2b-0000-0000-0000-abcdef123456"
export ATT_API_KEY="11111111-1111-4111-8111-111111111111"   # your Test private key from the portal
export ATT_BASE="https://api.allthetables.com"
```

## 2. Pick a venue

### `GET /v1/venues`
For this walkthrough, use the AnyTable House test venue — it always has availability:

```bash
export VENUE_ID="d11870bb-c8f3-4395-bae9-f3e774840410"   # AnyTable House (test venue)
```

When you're ready for real venues, search the catalogue and keep the `id` — it is the only identifier you ever need:

```bash
export VENUE_ID=$(curl -sG "$ATT_BASE/v1/venues" \
  -H "x-partner-id: $ATT_PARTNER_ID" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "query=the ivy" \
  --data-urlencode "limit=5" | jq -r '.venues[0].id')
```

The response is a paginated list of `VenueDto` objects (trimmed here — see [Venues](/docs/venues#the-venue-object) for the full shape):

```json
{
  "venues": [
    {
      "id": "d11870bb-c8f3-4395-bae9-f3e774840410",
      "name": "AnyTable House",
      "bookingFlow": { "type": "website" }
    }
  ],
  "limit": 5
}
```

## 3. Fetch availability

### `GET /v1/venues/:venueId/availability`
Fetch slots for a date and party size, and capture one slot:

```bash
export SLOT=$(curl -sG "$ATT_BASE/v1/venues/$VENUE_ID/availability" \
  -H "x-partner-id: $ATT_PARTNER_ID" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "dateTime=2027-06-18T19:00:00" \
  --data-urlencode "covers=2" | jq -c '.slots[0]')
```

The response contains a `slots` array of `BookingTimeSlot` objects (trimmed):

```json
{
  "success": true,
  "cached": false,
  "slots": [
    {
      "timeSlot": "19:00",
      "date": "2027-06-18T19:00:00.000Z",
      "provider": "testMode",
      "bookingFormAction": "website",
      "dobRequired": false,
      "zipCodeRequired": false
    }
  ]
}
```

Send the guest to that slot's `bookUrl` (see step 4).

## 4. Send diners to book

Send diners to the slot's `bookUrl` to book on the restaurant's own system.

## Doing this in test mode

The walkthrough above runs in test mode: a Test environment key plus a test venue means nothing reaches a real venue. See [Test mode](/docs/test-mode).
