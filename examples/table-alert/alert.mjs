// Table alert: watch one venue for a date and party size, and report when a table appears.
// Configured by environment variables. See README.md.

import { AllTheTables, AllTheTablesError } from "allthetables";

function fail(message, code = 1) {
  console.error(message);
  process.exit(code);
}

function required(name) {
  const value = process.env[name];
  if (!value) fail(`${name} is required.`);
  return value;
}

const partnerId = required("ATT_PARTNER_ID");
const apiKey = required("ATT_API_KEY");
const venueId = required("VENUE_ID");
const date = required("DATE");
const time = process.env.TIME || "19:00";
const partySize = Number(process.env.PARTY_SIZE || 2);
const intervalMinutes = Number(process.env.INTERVAL_MINUTES || 15);
const notifyUrl = process.env.NOTIFY_URL || null;

if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail("DATE must be YYYY-MM-DD.");
if (!/^\d{2}:\d{2}$/.test(time)) fail("TIME must be HH:mm.");
if (!Number.isInteger(partySize) || partySize < 1) fail("PARTY_SIZE must be a whole number of 1 or more.");
if (!Number.isFinite(intervalMinutes) || intervalMinutes < 5) {
  fail("INTERVAL_MINUTES must be 5 or more.");
}

const client = new AllTheTables({ partnerId, apiKey });
const dateTime = `${date}T${time}:00`;
const intervalMs = intervalMinutes * 60 * 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const stamp = () => new Date().toISOString();

async function notify(slots) {
  if (!notifyUrl) return;
  try {
    const response = await fetch(notifyUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ venueId, date, slots }),
    });
    if (!response.ok) console.error(`Notify failed: HTTP ${response.status}`);
  } catch (err) {
    console.error(`Notify failed: ${err.message}`);
  }
}

function reasonFor(result) {
  const messages = (result.providerResults ?? [])
    .map((p) => p.message)
    .filter(Boolean);
  if (messages.length > 0) return messages.join("; ");
  return result.outcome === "not_bookable"
    ? "The restaurant does not take online bookings through any provider allthetables holds for it."
    : "The restaurant is only listed on providers that allthetables cannot book through.";
}

async function main() {
  console.log(`Watching venue ${venueId} for ${dateTime}, party of ${partySize}, every ${intervalMinutes} minutes.`);

  for (;;) {
    let result;
    try {
      result = await client.availability.get(venueId, { dateTime, covers: partySize });
    } catch (err) {
      if (err instanceof AllTheTablesError) {
        if (err.status === 402) {
          fail(`${stamp()} The account is out of credits (402). Top up, then run again.`);
        }
        if (err.status === 429) {
          const waitSeconds = err.retryAfterSeconds ?? intervalMinutes * 60;
          console.log(`${stamp()} Rate limited (429). Waiting ${waitSeconds} seconds.`);
          await sleep(waitSeconds * 1000);
          continue;
        }
        // 5xx and timeouts can clear up, so they wait for the next round.
        // Other 4xx answers will not change on retry, so they stop the run.
        if (err.status === 0 || err.status >= 500) {
          console.log(`${stamp()} Request failed (${err.message}). Trying again next round.`);
          await sleep(intervalMs);
          continue;
        }
        fail(`${stamp()} ${err.status}: ${err.message}`);
      }
      throw err;
    }

    if (result.outcome === "available") {
      console.log(`${stamp()} Tables found:`);
      for (const slot of result.slots) {
        console.log(`${slot.timeSlot}  ${slot.provider}  ${slot.bookUrl}`);
      }
      await notify(result.slots);
      process.exit(0);
    }

    if (result.outcome === "not_bookable" || result.outcome === "unsupported") {
      fail(`${stamp()} ${result.outcome}: ${reasonFor(result)}`);
    }

    const note = result.outcome === "error" ? " (a provider failed, so this is not a confirmed empty evening)" : "";
    console.log(`${stamp()} No tables yet${note}. Next check in ${intervalMinutes} minutes.`);
    await sleep(intervalMs);
  }
}

main().catch((err) => fail(`${stamp()} ${err.message}`));
