/*
 * Trims API payloads down to what an LLM needs. Venue objects are large
 * (menus, reviews, descriptions, provider data), so only the fields listed in
 * the spec are kept. Every function tolerates missing fields.
 */

export type TrimmedVenue = {
  id: string;
  name: string;
  category?: string;
  address: {
    line1?: string;
    town?: string;
    postCode?: string;
    countryCode?: string;
  };
  coordinates?: { latitude: number; longitude: number };
  cuisines: string[];
  priceBand?: number;
  rating: { average?: number; count?: number };
  providers: string[];
  awards: string[];
  website?: string;
  // Present only when trimVenue is called with detail: true.
  description?: string;
  phone?: string;
  openingTimes?: unknown[];
  openingTimesDescription?: string;
  images?: string[];
};

export type TrimmedSlot = {
  time: string;
  date: string;
  provider: string;
  tag?: string;
  bookUrl?: string;
};

type Dict = Record<string, unknown>;

function asObject(value: unknown): Dict {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Dict) : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function asNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export function trimVenue(input: unknown, options: { detail?: boolean } = {}): TrimmedVenue {
  const venue = asObject(input);
  const location = asObject(venue.location);
  const address = asObject(location.address);
  const geo = asObject(location.geo);
  const evaluation = asObject(venue.evaluation);
  const reviews = asObject(evaluation.reviews);
  const contact = asObject(venue.contact);

  const latitude = asNumber(geo.latitude);
  const longitude = asNumber(geo.longitude);

  const trimmed: TrimmedVenue = {
    id: String(venue.id ?? ""),
    name: String(venue.name ?? ""),
    category: asString(venue.category),
    address: {
      line1: asString(address.line1),
      town: asString(address.town),
      postCode: asString(address.postCode),
      countryCode: asString(address.countryCode),
    },
    coordinates: latitude !== undefined && longitude !== undefined ? { latitude, longitude } : undefined,
    cuisines: asArray(venue.cuisineFilters)
      .map((cuisine) => asString(asObject(cuisine).name))
      .filter((name): name is string => name !== undefined),
    priceBand: asNumber(venue.priceBand),
    rating: {
      average: asNumber(reviews.average),
      count: asNumber(reviews.count),
    },
    providers: asArray(venue.providers).filter((p): p is string => typeof p === "string"),
    awards: asArray(venue.featuredIn)
      .map((award) => asString(asObject(award).name))
      .filter((name): name is string => name !== undefined),
    website: asString(contact.website),
  };

  if (options.detail) {
    trimmed.description = asString(venue.description);
    trimmed.phone = asString(contact.phone);
    trimmed.openingTimes = asArray(venue.openingTimes);
    trimmed.openingTimesDescription = asString(venue.openingTimesDescription);
    trimmed.images = asArray(venue.images)
      .map((image) => asString(asObject(image).url))
      .filter((url): url is string => url !== undefined)
      .slice(0, 5);
  }

  return stripUndefined(trimmed) as unknown as TrimmedVenue;
}

export function trimSlot(input: unknown): TrimmedSlot {
  const slot = asObject(input);
  const trimmed: TrimmedSlot = {
    time: String(slot.timeSlot ?? ""),
    date: String(slot.date ?? ""),
    provider: String(slot.provider ?? ""),
    tag: asString(slot.tag),
    bookUrl: asString(slot.bookUrl),
  };
  return stripUndefined(trimmed) as unknown as TrimmedSlot;
}

/**
 * A booking link is about 500 characters, so slots are what make an answer
 * long. A model gets the slots nearest the asked time, and the full count.
 */
export const MAX_SLOTS = 12;
export const MAX_SLOTS_PER_DAY = 4;
export const MAX_DAYS = 7;

function minutesOf(hhmm: unknown): number {
  const [hours, minutes] = String(hhmm ?? "").split(":").map(Number);
  return Number.isFinite(hours) && Number.isFinite(minutes) ? hours * 60 + minutes : 0;
}

/** Up to `max` slots: the ones nearest `around` (HH:MM, default 19:00), in time order. */
export function nearestSlots(slots: unknown[], max: number, around?: string): TrimmedSlot[] {
  const target = minutesOf(around ?? "19:00");
  return slots
    .map(trimSlot)
    .sort((a, b) => Math.abs(minutesOf(a.time) - target) - Math.abs(minutesOf(b.time) - target))
    .slice(0, max)
    .sort((a, b) => minutesOf(a.time) - minutesOf(b.time));
}

export function trimAvailability(input: unknown, around?: string) {
  const body = asObject(input);
  const slots = asArray(body.slots);
  return stripUndefined({
    success: body.success,
    outcome: body.outcome,
    cached: body.cached,
    bookUrlExpiresAt: asString(body.bookUrlExpiresAt),
    slots: nearestSlots(slots, MAX_SLOTS, around),
    totalSlots: slots.length,
    providerResults: asArray(body.providerResults),
    providerErrors: asArray(body.providerErrors),
  });
}

export function trimSearch(input: unknown) {
  const body = asObject(input);
  return stripUndefined({
    venues: asArray(body.venues).map((venue) => trimVenue(venue)),
    total: asNumber(body.total),
    hasMore: typeof body.hasMore === "boolean" ? body.hasMore : undefined,
  });
}

export function trimVenueDetail(input: unknown) {
  return trimVenue(asObject(input).venue, { detail: true });
}

export function trimAsk(input: unknown, around?: string) {
  const body = asObject(input);
  const plan = asObject(body.queryPlan);
  return stripUndefined({
    total: asNumber(body.total),
    venues: asArray(body.venues).map((item) => {
      const entry = asObject(item);
      const availability = asObject(entry.availability);
      const hasAvailability = "availability" in entry && entry.availability !== undefined;
      return stripUndefined({
        ...trimVenue(entry.venue),
        relevanceScore: asNumber(entry.relevanceScore),
        matchedSections: asArray(entry.matchedSections).filter((s): s is string => typeof s === "string"),
        availability: hasAvailability
          ? {
              success: availability.success,
              slots: nearestSlots(asArray(availability.slots), MAX_SLOTS_PER_DAY, around),
              totalSlots: asArray(availability.slots).length,
            }
          : undefined,
      });
    }),
    queryPlan: stripUndefined({
      semanticQuery: asString(plan.semanticQuery),
      resolvedPlaceName: asString(plan.resolvedPlaceName),
      resolvedCountryCode: asString(plan.resolvedCountryCode),
      relaxedFilters: asArray(plan.relaxedFilters),
      notes: asArray(plan.notes),
    }),
  });
}

/** Next-availability returns one entry per day that has slots. */
export function trimNextAvailability(input: unknown) {
  const days = Array.isArray(input) ? input : [];
  return {
    days: days.slice(0, MAX_DAYS).map((item) => {
      const day = asObject(item);
      const dateTime = asString(day.dateTime) ?? "";
      const slots = asArray(day.slots);
      return {
        date: dateTime.slice(0, 10),
        success: day.success,
        slots: nearestSlots(slots, MAX_SLOTS_PER_DAY),
        totalSlots: slots.length,
      };
    }),
    totalDays: days.length,
  };
}

export interface CurrentDateTime {
  date: string;
  time: string;
  weekday: string;
  timeZone: string;
  iso: string;
}

/** Local date and time of `now` in `timeZone` (defaults to the machine's zone). */
export function currentDateTime(now: Date, timeZone?: string): CurrentDateTime {
  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "long",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    time: `${get("hour")}:${get("minute")}`,
    weekday: get("weekday"),
    timeZone: zone,
    iso: now.toISOString(),
  };
}

function stripUndefined<T extends object>(value: T): T {
  const record = value as Dict;
  for (const key of Object.keys(record)) {
    const item = record[key];
    if (item === undefined) {
      delete record[key];
    } else if (item && typeof item === "object" && !Array.isArray(item)) {
      stripUndefined(item);
    }
  }
  return value;
}
