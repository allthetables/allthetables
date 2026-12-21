# Authentication

Public vs private keys, and the live and test environments.

Your AllTheTables account is issued a set of API keys. Keys are UUIDs and come in two types (`public` / `private`) across two environments (`live` / `test`). Manage them in the portal under **API keys**.

All API requests must be made over HTTPS. Requests without valid authentication will fail with `401`.

## Request headers

Every request must include exactly one key header:

| Header | Required | Description |
|---|---|---|
| `x-public-key` | Client-side | Public key — safe to include in browser and mobile code |
| `x-api-key` | Server-side | Private API key — keep secret, server use only |

Send either `x-public-key` **or** `x-api-key`. Requests without a key header receive `401 Unauthorised`.

`x-partner-id` is no longer needed. Integrations that still send it keep working.

```http
x-public-key: 85fd642d-2d22-4ff2-91b4-d25fbb28d445
```

## Public vs private keys

| | Public key | Private key |
|---|---|---|
| Header | `x-public-key` | `x-api-key` |
| Where it runs | Browser, mobile apps, the SDK and widgets | Your backend only |
| Safe to expose? | Yes — designed for client-side use | No — never ship in client code or commit to git |
| Manages webhooks? | No | Yes |

> **Warning:** Never share your secret (private) keys in publicly accessible places such as client-side code, public repositories, or support tickets. If a key is exposed, rotate it from the portal immediately.

## Live vs test environments

Each key is bound to an environment:

- **`test`** — requests are processed and metered. Test usage does not draw down your live credits.
- **`live`** — requests are served from live venue data and metered against your plan's credits.

The environment is determined entirely by the UUID key you send, so switching is as simple as copying the matching Live or Test key from the portal. See [Test mode](/docs/test-mode) for details.

## Which prefix to call

Call the versioned public API prefix:

```text
/v1
```

Use the key type based on where the code runs: public keys client-side, private keys server-side. Webhook subscription management requires a **private** key.

## Migrating from legacy prefixes

The legacy `/web` and `/partner` prefixes still work during the transition, but new integrations should use `/v1`.

| Legacy path | New path |
|---|---|
| `GET /web/availability/:venueId` | `GET /v1/venues/:venueId/availability` |
| `GET /web/availability/:venueId/next-availability` | `GET /v1/venues/:venueId/next-availability` |
| `POST /web/availability/:venueId/pre-confirmation` | `POST /v1/venues/:venueId/pre-confirmation` |
| `GET /web/config/:venueId` | `GET /v1/venues/:venueId` |
| `/partner/webhooks/*` | `/v1/webhooks/*` |
| Other `/web` or `/partner` routes | Same sub-path under `/v1` |
