# Test mode

Build and evaluate end-to-end against test venues, never touching real reservation books.

Test mode lets you build and evaluate your integration end-to-end without touching a real venue's Electronic Reservation Book (ERB). It is the recommended way to develop against the API.

## How it works

Test mode is selected by the key you authenticate with — there is no separate flag. Send a Test environment key from the portal and:

- Venue data behaves exactly as in live mode.
- Availability on Free and Pay as you go keys is made up. See [Made-up availability](#made-up-availability).

- Usage is logged against your account.
- Webhooks fire with `livemode: false` so your handler can distinguish test traffic.

Keys are plain UUIDs — nothing in the key value itself marks it as test or live. Each key is bound to an environment when it is created, so the environment is selected purely by which key from the portal you send:

```bash
# Test environment key → simulated responses
export ATT_API_KEY="11111111-1111-4111-8111-111111111111"

# Live environment key → real calls, metered against credits
export ATT_API_KEY="22222222-2222-4222-8222-222222222222"
```

## Made-up availability

Test keys on Free and Pay as you go get made-up availability. It costs no credits and no provider is called.

- The shape is the same as live. Slots, `url`, `bookUrl` and `bookUrlExpiresAt` are all there.
- The same venue and date always give the same slots, so your tests stay stable.
- Some days have no tables at all. Test your empty state too.
- `bookUrl` opens a demo page instead of a provider's booking page.

## Test venues

Availability at any venue with a Test environment key is made up. AnyTable House (`d11870bb-c8f3-4395-bae9-f3e774840410`) always has availability.

## Going live

When you are ready, swap your Test environment key for the matching Live environment key. No other code changes are required — the request shape is identical.

> **Warning:** Always complete your testing with Test environment keys first.

> **Note:** Other billable calls on a test key (venue detail, ask) use credits exactly as
> live does, so test runs show the real cost. Availability on Free and Pay as
> you go test keys costs nothing. On the **Free** plan the 100 credits are a
> real budget: once they are spent, billable calls return `402` until you top
> up. See [Pricing](/docs/pricing).

## Tips

- Drive the full flow — search and availability — with a Test environment key before switching.
