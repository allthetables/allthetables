# Table alert

A table alert watches one restaurant for a date and party size. Each round it checks availability. When a table appears, it prints each slot with its booking link, optionally POSTs the slots to a URL, and exits.

It only reports tables and links to the booking system's own page. It does not book.

## Run

Requires Node 18 or later and the `allthetables` package (`npm install` in this folder).

```sh
export ATT_PARTNER_ID="your-partner-uuid"
export ATT_API_KEY="your-private-key"
export VENUE_ID="venue-uuid"
export DATE="2027-06-18"
export TIME="19:00"            # optional, default 19:00
export PARTY_SIZE="2"          # optional, default 2
export INTERVAL_MINUTES="15"   # optional, default 15, minimum 5
export NOTIFY_URL="https://ntfy.sh/your-topic"   # optional

npm start
```

`NOTIFY_URL` receives a POST with this JSON body:

```json
{ "venueId": "…", "date": "2027-06-18", "slots": [ { "timeSlot": "19:00", "provider": "openTable", "bookUrl": "…" } ] }
```

Any endpoint that accepts JSON works, such as an ntfy.sh topic or a Slack incoming webhook. The body above is the plain form. Slack needs its own `text` field, so point it at a small relay if you use Slack.

## Behaviour

| Outcome | Action |
|---|---|
| `available` | Print each slot as `time  provider  bookUrl`, POST to `NOTIFY_URL` if set, exit 0. |
| `not_bookable` or `unsupported` | Print the reason and exit 1. Retrying will not help. |
| `no_availability` or `error` | Wait `INTERVAL_MINUTES` and check again. |
| HTTP 429 | Wait `retryAfterSeconds` from the response, then check again. |
| HTTP 402 | Print that the account is out of credits and exit 1. |
| HTTP 5xx or timeout | Wait one interval and check again. |
| Other HTTP 4xx | Print the error and exit 1. |

## Cost

Each availability check on a live key costs 2 credits. One check every 15 minutes is 96 checks a day, which is 192 credits a day per watched venue.

A test key returns made-up tables for free. Use it to try the script before you run it on a live key. The test venue `d11870bb-c8f3-4395-bae9-f3e774840410` always has tables on a test key.
