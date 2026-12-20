# Errors

Error shape and the status codes the API returns.

The API uses conventional HTTP status codes to indicate the success or failure of a request. Codes in the `2xx` range indicate success, `4xx` codes indicate a problem with your request, and `5xx` codes indicate an error on our side.

## Error shape

All error responses follow the same JSON shape — an HTTP status code plus a human-readable message. There are no separate machine-readable error codes; branch on the HTTP status.

```json
{
  "status": 400,
  "message": "dateTime is required."
}
```

Rate-limit errors (`429`) use the same shape, and additionally carry rate-limit response headers:

```json
{
  "status": 429,
  "message": "Rate limit exceeded for availability (30 requests/minute). Retry in 12s."
}
```

| Header                | Value                                            |
| --------------------- | ------------------------------------------------ |
| `RateLimit-Limit`     | The per-minute limit for the resource category.  |
| `RateLimit-Remaining` | Requests remaining in the current window.        |
| `Retry-After`         | Seconds until the window resets (only on `429`). |

## Status codes

| Status | Meaning                                                                                   |
| ------ | ----------------------------------------------------------------------------------------- |
| `400`  | Bad request — missing or invalid parameters, or a search past the search depth            |
| `401`  | Unauthorised — missing or invalid credentials                                             |
| `402`  | Payment required — out of credits for a paid operation                                    |
| `403`  | Forbidden — not entitled to this call                      |
| `404`  | Resource not found                                                                        |
| `410`  | Gone — the booking link has expired                                                       |
| `429`  | Rate limit exceeded (applies to `/v1` routes and booking links)                           |
| `500`  | Internal server error                                                                     |
| `502`  | Bad gateway — the venue's provider could not complete the operation (e.g. a cancellation) |

## Common causes

- **`401 Unauthorised`** — you sent neither `x-public-key` nor `x-api-key`, the key does not match the header type, or the key has been disabled. Check [Authentication](/docs/authentication).

- **`402 Payment Required`** — you are out of credits for a paid call (venue detail, availability or ask). Top up and retry. The body shows what you have and what the call needs:

```json
{
  "status": 402,
  "message": "Not enough credits for this availability check.",
  "balance": 0,
  "required": 2,
  "topUpUrl": "https://..."
}
```

Top up at `topUpUrl`, or under **Usage & credits**. See [Pricing](/docs/pricing).

- **`400` past the search depth** — a venue search stops at 500 results. Asking for a result past that returns `400`. Narrow the search instead. See [Rate limits](/docs/rate-limits#search-depth).
- **`429 Too Many Requests`** — you hit a per-minute or daily limit, or a booking link is over its daily open cap. Wait for `Retry-After`, then retry. See [Rate limits](/docs/rate-limits#over-the-limit).
