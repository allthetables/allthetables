# Rate limits

Per-minute and daily limits by tier, search depth and the 429 response.

Limits depend on your tier. Your tier rises as you spend. See [Pricing](/docs/pricing) for how tiers work and what calls cost.

## Per-minute limits

Each category has its own limit per minute, per partner.

| Category                     | Free | Tier 1 | Tier 2 | Tier 3 |
| ---------------------------- | ---- | ------ | ------ | ------ |
| Availability                 | 10   | 60     | 300    | 600    |
| Venue detail                 | 30   | 120    | 300    | 600    |
| Data reads (search and list) | 60   | 300    | 600    | 1,200  |
| Ask                          | 5    | 20     | 60     | 120    |

Enterprise limits are set in the contract.

## Daily limits

Venue and link limits reset at midnight UTC. The searches limit is a rolling 24 hours.

| Limit                    | Free | Tier 1 | Tier 2 | Tier 3 |
| ------------------------ | ---- | ------ | ------ | ------ |
| Searches a day           | 200  | 1,000  | 5,000  | 20,000 |
| Different venues a day   | 50   | 1,000  | 5,000  | 20,000 |
| Booking link opens a day | 50   | 1,000  | 5,000  | 20,000 |

- **Searches** are venue search and list calls.
- **Different venues** counts each venue you ask availability or detail for, once per day. Asking for the same venue again does not add to it.
- **Booking link opens** counts opens of `bookUrl` links. See [Availability](/docs/availability#booking-links).

## Search depth

A venue search returns up to 50 results per page. A single search stops at 500 results. Asking for a result past 500 returns `400`. Enterprise is not limited this way.

## Headers

Every `/v1` response includes the current limit for the category it used:

| Header                | Value                                           |
| --------------------- | ----------------------------------------------- |
| `RateLimit-Limit`     | The limit for the category.                     |
| `RateLimit-Remaining` | Calls left in the current window.               |
| `Retry-After`         | Seconds until the window resets. Only on `429`. |

## Over the limit

When a limit is hit the API returns `429 Too Many Requests`:

```json
{
  "status": 429,
  "message": "Rate limit reached for availability (60 per minute). Try again in 12 seconds.",
  "limit": 60,
  "window": "minute",
  "category": "availability",
  "tier": "tier1",
  "upgradeUrl": "https://..."
}
```

| Field        | Value                                                                                              |
| ------------ | -------------------------------------------------------------------------------------------------- |
| `limit`      | The number you hit.                                                                                |
| `window`     | `minute` or `day`.                                                                                 |
| `category`   | `availability`, `venue_detail`, `data_read`, `ask`, `searches`, `distinct_venues` or `link_opens`. |
| `tier`       | Your current tier.                                                                                 |
| `upgradeUrl` | Where to go to raise the limit.                                                                    |

Wait for `Retry-After` seconds, then retry. For a `minute` limit, back off from one second and double each time. A `day` limit does not reset until its window ends, so retrying sooner does not help.

Booking links that are over the daily open cap return `429` too. See [Availability](/docs/availability#booking-links).
