# Build AI agents

Let agents discover venues and check availability with the same keys as any other integration.

AllTheTables is built for apps, websites and AI agents that need restaurant discovery andavailabilitywithout negotiating with every reservation provider. Agents can use the same API keys and resource model as any other developer integration.

## What an agent can do

- **Search venues** by name, location, cuisine, editorial list or other filters.
- **Read normalized venue data** including images, menus, facilities, reviews, opening times and provider coverage.
- **Check live availability** across the providers connected to a venue.

- **Subscribe to webhooks** so your system remains the source of truth after the conversation ends.

## Surfaces for agents

| Surface | Best for | Notes |
|---|---|---|
| REST API | Production agent runtimes and backend services | Use `x-partner-id` with a private API key. |
| `llms.txt` | Coding agents building against the API | Copy or fetch the docs as Markdown for agent context. |

The REST API is the canonical surface. Everything an agent does maps to the venue, availabilityconcepts documented in [Venues](/docs/venues), [Availability](/docs/availability).

## Getting an account

An agent uses a normal AllTheTables account and the same keys as any other integration. There is no sign-up endpoint for agents: a person creates the account once, and the agent runtime holds the keys.

1. Sign up at [allthetables.com/signup](https://allthetables.com/signup). It is free and needs no card.
2. Copy your partner ID and the **Test private key** from [API keys](/app/keys) in the dashboard.
3. Put both in the agent runtime's secret store.

See the [Agent quickstart](/docs/agent-quickstart) for the first calls. Use the test private key for server-side agent development. Switch to a live private key only when you are ready to spend live credits.

> **Note:** One account keeps billing, credits, usage and API-key rotation in one place, whether the calls come from an agent or from your own code.

## Recommended architecture

```text
Agent runtime
  -> stores partnerId + private test key securely
  -> calls /v1 endpoints
  -> handles tool output and user confirmation
  -> receives events through your webhook endpoint

AllTheTables
  -> authenticates the key
  -> meters live availability
  -> debits credits from the partner ledger
```

Keep API keys in your agent runtime or backend service. Do not place private keys in the model prompt, tool descriptions or user-visible output.

## Next steps

- [Agent quickstart](/docs/agent-quickstart) - get your keys and make the first calls.
