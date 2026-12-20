# Agent quickstart

Get your keys and make your first agent-driven API calls.

This quickstart takes an agent from a new account to its first test-mode calls.

## 1. Get an account and keys

Sign up at [allthetables.com/signup](https://allthetables.com/signup). It is free and needs no card. A person does this once; there is no sign-up endpoint for agents.

Every account gets four keys: live and test, each as a public and a private key. Copy your partner ID and the **Test private key** from [API keys](/app/keys) in the dashboard.

For agent runtimes, start with the **test private key**. Test keys let you exercise availability.

> **Warning:** Treat private keys as secrets. Store them in your agent
> runtime's secret store and never write them into prompts, logs or end-user
> transcripts.

## 2. Set credentials

```bash
export ATT_BASE="https://api.allthetables.com"
export ATT_PARTNER_ID="3e4f1a2b-0000-0000-0000-abcdef123456"
export ATT_API_KEY="11111111-1111-4111-8111-111111111111"   # the Test private key from the dashboard
```

Keys are UUIDs. The environment (test or live) belongs to the key itself, so you switch by sending the other key.

Use `x-api-key` for private keys. If you are building a browser or mobile surface around the agent, use a public key with `x-public-key` instead. See [Authentication](/docs/authentication).

## 3. Search venues

### `GET /v1/venues`
```bash
curl -G "https://api.allthetables.com/v1/venues" \
  -H "x-partner-id: 3e4f1a2b-0000-0000-0000-abcdef123456" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "query=soho" \
  --data-urlencode "limit=5"
```

Save the venue `id` from the result. This is the only restaurant identifier your agent needs.

## 4. Check availability

### `GET /v1/venues/:venueId/availability`
```bash
curl -G "https://api.allthetables.com/v1/venues/$VENUE_ID/availability" \
  -H "x-partner-id: 3e4f1a2b-0000-0000-0000-abcdef123456" \
  -H "x-api-key: $ATT_API_KEY" \
  --data-urlencode "dateTime=2027-06-18T19:30:00" \
  --data-urlencode "covers=2"
```

The response contains normalized time slots. Your agent can present those options to the user, but should pass the selected `timeSlot` object back unchanged.

## 5. Stay in test mode while building

New self-serve accounts start with the Free plan credit grant. That is enough for data reads and a small amount of live availability evaluation. See [Pricing](/docs/pricing).

Use the test environment until you have:

- added spend controls or upgraded the plan for live usage

## TypeScript example

```ts
const baseUrl = "https://api.allthetables.com"

const res = await fetch(`${baseUrl}/v1/venues?query=soho&limit=5`, {
  headers: {
    "x-partner-id": "3e4f1a2b-0000-0000-0000-abcdef123456",
    "x-api-key": process.env.ATT_API_KEY!,
  },
})

if (!res.ok) {
  throw new Error(`AllTheTables request failed: ${res.status}`)
}

const venues = await res.json()
```

## Next steps

- [Availability](/docs/availability) - fetch and interpret live slots.
