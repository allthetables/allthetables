# Pricing

Free credits, pay as you go top-ups, credit costs, auto top-up and usage tiers.

Pricing is pay as you go. Sign up free, use the free credits, then top up by card when you need more. No monthly plan.

| Plan          | Price      | What you get                                                   |
| ------------- | ---------- | -------------------------------------------------------------- |
| Free          | Free       | 100 credits, once. No card.                                    |
| Pay as you go | From £20   | Top up by card. 1 credit = 1p. Auto top-up with a monthly cap. |
| Enterprise    | Talk to us | SLAs, invoices, custom limits and booking.                     |

## What calls cost

| Call                                     | Credits | Cost |
| ---------------------------------------- | ------- | ---- |
| Venue search and list (`GET /v1/venues`) | 0       | Free |
| Venue detail                             | 1       | 1p   |
| Availability, per venue checked          | 2       | 2p   |
| Ask                                      | 5       | 5p   |

A single-venue availability check costs 2 credits. An area search costs 2 credits for each venue it returns.

Test keys get made-up availability for no credits. See [Test mode](/docs/test-mode).

## Free

Every new account gets 100 credits once. That is 50 availability checks. Nothing is charged to a card, and the credits do not renew.

When the 100 credits are spent, billable calls return `402` until you top up. Search and list calls stay free.

## Top-ups

Top up by card from £20. Each top-up adds credits at 1 credit = 1p. Bigger top-ups get bonus credits:

| Top-up | Credits | Bonus | Availability checks |
| ------ | ------- | ----- | ------------------- |
| £20    | 2,000   | None  | 1,000               |
| £250   | 27,500  | +10%  | 13,750              |
| £1,000 | 120,000 | +20%  | 60,000              |

Bonus credits are added to the top-up. The bonus starts at £250 (+10%) and at £1,000 (+20%).

## Auto top-up

Turn on auto top-up to add credits before you run out. Set the balance it should top up from and the amount to add. Your card is saved at your first top-up.

Set a monthly spend cap. When the next top-up would go past the cap, auto top-up pauses until the month resets. If you do not set a cap, a default cap applies. You can see the spend so far this month on the dashboard.

## Credits expire

Credits last 12 months from the day they were added. Your balance is on the dashboard.

## Tiers

Your usage limits rise as you spend. The tier is set by what you have paid in total, and by how long it has been since your first payment:

| Tier   | Paid               | Checks/min | Venues/day |
| ------ | ------------------ | ---------- | ---------- |
| Free   | £0                 | 10         | 50         |
| Tier 1 | First top-up       | 60         | 1,000      |
| Tier 2 | £250 and 14 days   | 300        | 5,000      |
| Tier 3 | £1,000 and 30 days | 600        | 20,000     |

The full limits are on [Rate limits](/docs/rate-limits).

## Enterprise

Enterprise is for contracts. It includes SLAs, invoices, custom limits and booking. To talk to us, open Pricing on [allthetables.com](https://allthetables.com) and choose Contact.
