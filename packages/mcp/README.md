# allthetables-mcp

allthetables-mcp is a Model Context Protocol server that lets an AI assistant search restaurants and check live table availability through allthetables. It runs over stdio, exposes six tools, and does not make bookings: each slot's `bookUrl` opens the booking system's own page for that time.

## Tools

| Tool | What it does | Cost on a live key |
|---|---|---|
| `search_restaurants` | Search venues by text, name, city or coordinates, with filters for category, rating and awards. | Free |
| `get_restaurant` | Full profile of one venue: description, phone, website, opening times, up to 5 images. | 1 credit |
| `find_available_tables` | Live slots at one venue for a date, time and party size. | 2 credits |
| `find_next_available_tables` | Scan forward from a date for the next days with free tables. | 2 credits per venue checked |
| `ask_restaurants` | Natural-language search, e.g. "vegan restaurant with BYOB in London", with optional live slots. | 5 credits, plus 2 per venue if availability is requested |
| `get_current_date_time` | Today's date, local time and weekday, so "tonight" can be resolved. | Free, no API call |

## Set-up

You need a partner ID and an API key. Both are in the allthetables portal under **API keys**.

### Claude Code

```sh
claude mcp add allthetables \
  --env ATT_PARTNER_ID=your-partner-id \
  --env ATT_API_KEY=your-api-key \
  -- npx -y allthetables-mcp
```

### Claude Desktop

Add this to `claude_desktop_config.json`, then restart the app:

```json
{
  "mcpServers": {
    "allthetables": {
      "command": "npx",
      "args": ["-y", "allthetables-mcp"],
      "env": {
        "ATT_PARTNER_ID": "your-partner-id",
        "ATT_API_KEY": "your-api-key"
      }
    }
  }
}
```

### Cursor

Add this to `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "allthetables": {
      "command": "npx",
      "args": ["-y", "allthetables-mcp"],
      "env": {
        "ATT_PARTNER_ID": "your-partner-id",
        "ATT_API_KEY": "your-api-key"
      }
    }
  }
}
```

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `ATT_PARTNER_ID` | Yes | Your partner ID. Sent as `x-partner-id`. |
| `ATT_API_KEY` | One of the two keys | Private key, sent as `x-api-key`. Server-side use only. |
| `ATT_PUBLIC_KEY` | One of the two keys | Public key, sent as `x-public-key`. Set this instead of `ATT_API_KEY` if that is the key you have. Do not set both. |
| `ATT_BASE_URL` | No | API base URL. Defaults to `https://api.allthetables.com`. |

If a variable is missing, the server still starts. Each API tool then returns an error that names the variable.

## Keys

Get keys at https://allthetables.com/signup. A test key returns made-up tables for free, so you can build and try the tools without spending credits on availability. A live key checks real booking systems and is metered; see https://allthetables.com/docs/pricing for plans and credits.

## License

MIT. See [LICENSE](./LICENSE).
