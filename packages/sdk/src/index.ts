/**
 * TypeScript client for the allthetables API.
 *
 * Covers venue search and detail, live availability, and natural-language
 * venue discovery. Requires Node 18 or later (global fetch) unless a fetch
 * implementation is passed in.
 */

export const DEFAULT_BASE_URL = "https://api.allthetables.com";
export const DEFAULT_TIMEOUT_MS = 30000;

// ---------------------------------------------------------------------------
// Shared types
// ---------------------------------------------------------------------------

export type VenueCategory =
  | "restaurant"
  | "bar"
  | "lounge"
  | "nightclub"
  | "members_club"
  | "wellness";

export type Weekday =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

export type AvailabilityOutcome =
  | "available"
  | "no_availability"
  | "not_bookable"
  | "unsupported"
  | "error";

/** A bookable time for a venue. `bookUrl` opens the booking system's own page for that time. */
export interface Slot {
  /** Local time, "HH:mm", e.g. "19:00". */
  timeSlot: string;
  /** ISO 8601 date. */
  date: string;
  /** Provider type key, e.g. "openTable", "resy". */
  provider: string;
  /** Link on the allthetables domain. Redirects to the provider's booking page for this slot. */
  bookUrl: string;
  /** Provider link on Enterprise keys, booking link on other keys. */
  url?: string;
  /** Display label, e.g. "Garden", "Bar". */
  tag?: string;
  /** Promotion or offer name. Display only. */
  promotionLabel?: string;
  slotType?: "reservation" | "event";
  /** Minutes offset from the requested time. */
  difference?: number;
  /** Seconds. */
  maxDuration?: number;
  /** Seconds. */
  minDuration?: number;
  [key: string]: unknown;
}

export interface VenueImage {
  url: string;
}

export interface VenueReviewSource {
  source: "google" | "tripAdvisor" | "bookingProvider";
  providers?: string[];
  average?: number;
  count?: number;
}

export interface VenueReview {
  source: string;
  review: string;
  author?: string;
  score?: number;
  reviewDate?: string;
}

/**
 * One level of a menu: the menu itself, a section, a dish or drink, or a size
 * or choice of one. The levels below it are in `children`.
 */
export interface VenueMenuItem {
  type: "menu" | "section" | "product" | "option";
  name: string;
  /** Can contain HTML. */
  description?: string | null;
  /**
   * Whole number in the currency's ISO 4217 minor units: 1850 is £18.50 in GBP
   * and ¥1,850 in JPY. Null or missing when there is no printed price.
   */
  price?: number | null;
  /** ISO 4217. On the menu when known, otherwise use the venue's `currencyCode`. */
  currency?: string | null;
  children?: VenueMenuItem[];
  id?: string | null;
}

/** A venue's menu. See https://allthetables.com/docs/venues#menus */
export interface VenueMenu {
  /** "json" has the menu in `data`. The others are a link in `url`. */
  type: "json" | "url" | "image" | "file" | (string & {});
  /** The API sends null when there is no link. On "json", the page, file or photo the menu was read from. */
  url?: string;
  /** The menu itself on "json". On "url" and "file", its name and description when known. */
  data?: VenueMenuItem | null;
}

/** A venue. Only `id`, `name` and `category` are always present; other fields depend on the endpoint. */
export interface Venue {
  id: string;
  name: string;
  category: VenueCategory;
  description?: string;
  images?: VenueImage[];
  logoUrl?: string;
  /** ISO 4217, e.g. "GBP". */
  currencyCode?: string;
  /** 1 to 4. */
  priceBand?: number;
  aiReviewSummary?: string;
  /** Venue's cancellation policy text, when known. */
  cancellationPolicy?: string;
  dressCode?: string;
  paymentOptions?: string[];
  parkingInfo?: string;
  parkingDetails?: string;
  publicTransit?: string;
  accessibilityDetails?: string[];
  /** False when the venue is unpublished, for example permanently closed. */
  isOpen?: boolean;
  evaluation?: {
    score: number;
    reviews: {
      /** Aggregate rating, 0 to 10. */
      average?: number;
      /** Total reviews across all platforms. */
      count: number;
      sources?: VenueReviewSource[];
    };
  };
  featuredIn?: {
    id: string;
    name: string;
    display?: string;
    shortDisplay?: string;
    svgIcon?: string;
  }[];
  contact?: { website?: string; phone?: string; email?: string };
  social?: { instagram?: string; facebook?: string; twitter?: string; tiktok?: string };
  location?: {
    /** IANA time zone, e.g. "Europe/London". */
    timezone: string;
    geo: { latitude: number; longitude: number };
    address: {
      line1?: string;
      town?: string;
      postCode?: string;
      /** ISO 3166-1 alpha-2. */
      countryCode?: string;
    };
  };
  bookingFlow?: {
    type: "unavailable" | "website" | "availability_only";
    websiteAction: { url: string; label: string };
  };
  /** Opaque provider type keys, e.g. ["openTable", "resy"]. */
  providers?: string[];
  cuisineFilters?: { id: string; name: string }[];
  openingTimes?: {
    /** "monday" to "sunday". */
    day: string;
    periods: { startHHmm: string; finishHHmm: string }[];
  }[];
  openingTimesDescription?: string;
  facilities?: { internal: string; display: string }[];
  /** Only populated by the single-venue endpoints. */
  reviews?: VenueReview[];
  /** Populated by `venues.get`. */
  menus?: VenueMenu[];
  /**
   * Whether we have the venue's dishes. Single-venue endpoints only.
   * "ready": `venues.get` returns them in `menus`. "reading": we are reading the
   * menu now, so ask again in a few minutes. "none": we found no menu, or are
   * not looking for one.
   */
  menuStatus?: "ready" | "reading" | "none";
  /** Present when availability was requested in the search. */
  availableSlots?: Slot[];
  /** Metres. Present when latitude and longitude were given. */
  distanceFrom?: number;
  externalIds?: {
    googlePlaceId?: string;
    michelinId?: number;
    tripAdvisorLocationId?: number;
  };
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// Venues
// ---------------------------------------------------------------------------

export interface VenueSearchParams {
  /** Full-text search term. Cannot be combined with offsetVenueId or q. */
  query?: string;
  /** Fuzzy name search. Composes with the other filters. */
  q?: string;
  /** Alias of latitude. */
  lat?: number;
  /** Alias of longitude. */
  lng?: number;
  latitude?: number;
  longitude?: number;
  /** Kilometres. Used with lat and lng. */
  radius?: number;
  /** Case-insensitive partial match on town or city. */
  city?: string;
  /** One or more venue categories. Sent comma-separated, as the API documents. */
  category?: VenueCategory | VenueCategory[];
  /**
   * Without it the order follows the request, with free tables first when
   * dateTime and covers are set. "distance" needs lat and lng, "availability"
   * needs dateTime and covers.
   */
  sort?: "rating" | "reviews" | "priceBand" | "distance" | "best" | "name" | "availability";
  order?: "asc" | "desc";
  /** Default 20. */
  limit?: number;
  offset?: number;
  /** Cursor: id of the last venue in the previous page. */
  offsetVenueId?: string;
  /** Legacy sort order. Ignored when sort is set. */
  orderBy?: "best" | "name" | "createdAt";
  /** Party size. Required to receive availableSlots. */
  covers?: number;
  /** Required to receive availableSlots. A Date is formatted as local wall-clock time. */
  dateTime?: string | Date;
  /** Only venues with a free table. Can return a short page with hasMore true. */
  availableSlotsOnly?: boolean;
  cuisineFilterIds?: string[];
  /** Minimum evaluation score, 0 to 10. */
  minRating?: number;
  /** Minimum review average, 0 to 10. Alias of minReviewAverage. */
  ratingMin?: number;
  minReviewAverage?: number;
  minReviewCount?: number;
  googlePlaceId?: string;
  /** ISO 3166-1 alpha-2, e.g. "GB". */
  countryCode?: string;
  /** Case-insensitive partial match on town. */
  town?: string;
  /** Award or list slugs, e.g. "michelin_one_star". */
  featuredIn?: string[];
  openOnDay?: Weekday;
  /** "HH:mm". Requires openOnDay. */
  openAtTime?: string;
  /** Adds total and hasMore to the response. Costs an extra count query. */
  includeTotal?: boolean;
}

/** Response envelope from GET /v1/venues. */
export interface VenueList {
  venues: Venue[];
  offsetVenueId?: string;
  offset?: number;
  limit?: number;
  total?: number;
  hasMore?: boolean;
}

// ---------------------------------------------------------------------------
// Availability
// ---------------------------------------------------------------------------

export interface ProviderResult {
  provider: string;
  status: AvailabilityOutcome;
  slotCount: number;
  /** Why, in words. Absent when the provider answered normally. */
  message?: string;
  /** ISO 8601. When the provider gave this answer. Only present when a recent answer was used. */
  checkedAt?: string;
  /** For status "error". */
  failureKind?: "timeout" | "http_error" | "provider_error" | "configuration";
  /** For status "error", when the provider returned an HTTP status. */
  httpStatus?: number;
}

export interface AvailabilityResponse {
  /** True when there are slots to offer, or a provider answered and nothing is free. */
  success: boolean;
  outcome: AvailabilityOutcome;
  /** True when no provider answered live and the whole answer comes from a recent one. */
  cached: boolean;
  cacheDetails?: Record<string, unknown>;
  slots: Slot[];
  providerResults: ProviderResult[];
  providerErrors: unknown[];
  /** ISO 8601. Expiry time for the bookUrl links in this response. */
  bookUrlExpiresAt?: string;
  venue?: Venue;
}

export interface NextAvailabilityDay {
  success: boolean;
  cached: boolean;
  /** ISO 8601 for the day that has availability. */
  dateTime: string;
  slots: Slot[];
}

// ---------------------------------------------------------------------------
// Ask
// ---------------------------------------------------------------------------

export interface AskRequest {
  /** Natural-language venue query. */
  query: string;
  /** Return a one-sentence generated answer. Default false. */
  summary?: boolean;
  /** Fetch live availability for each result. Requires dateTime and covers. */
  availability?: boolean;
  /** With availability, exclude venues with no slots. */
  availableOnly?: boolean;
  /** Required when availability is true. A Date is formatted as local wall-clock time. */
  dateTime?: string | Date;
  /** Required when availability is true. */
  covers?: number;
  lat?: number;
  lng?: number;
  /** Free-text location, used when coordinates are not available. */
  location?: string;
  /** ISO 3166-1 alpha-2 hint, e.g. "GB". */
  countryCode?: string;
  countryName?: string;
  /** Default 25. */
  radiusKm?: number;
  /** 1 to 20. Default 10. */
  limit?: number;
  cuisines?: string[];
  facilities?: string[];
  /** 1 to 4. */
  priceBands?: number[];
  minRating?: number;
}

export interface AskQueryPlan {
  semanticQuery: string;
  resolvedLocation?: string;
  resolvedPlaceName?: string;
  resolvedCountryCode?: string;
  resolvedCityKey?: string;
  resolvedLat?: number;
  resolvedLng?: number;
  granularity?: "country" | "region" | "city" | "neighborhood" | "point" | string;
  radiusKm?: number;
  appliedFilters?: {
    cuisines?: string[];
    facilities?: string[];
    unsupportedCuisines?: string[];
    unsupportedFacilities?: string[];
    unsupportedLocation?: string;
    priceBands?: number[];
    minRating?: number;
    accolades?: string[];
  };
  /** 0 is strict. Higher values mean filters were relaxed. */
  relaxationLevel?: number;
  relaxedFilters?: string[];
  notes?: string[];
}

export interface AskVenueResult {
  venue: Venue;
  relevanceScore?: number;
  matchedSections?: string[];
  /** Present when availability was requested. */
  availability?: {
    success: boolean;
    slots: Slot[];
  };
}

export interface AskResponse {
  venues: AskVenueResult[];
  total: number;
  /** Present when summary was requested. */
  summary?: string;
  queryPlan: AskQueryPlan;
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

/**
 * Thrown for every non-2xx answer. `message` is taken from the response body
 * when it has one. A timeout is thrown with status 0.
 */
export class AllTheTablesError extends Error {
  readonly status: number;
  readonly body: unknown;
  /** From the Retry-After header, when present. */
  readonly retryAfterSeconds?: number;

  constructor(message: string, status: number, body: unknown, retryAfterSeconds?: number) {
    super(message);
    this.name = "AllTheTablesError";
    this.status = status;
    this.body = body;
    if (retryAfterSeconds !== undefined) {
      this.retryAfterSeconds = retryAfterSeconds;
    }
  }
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

export interface AllTheTablesOptions {
  /** Optional. No longer needed; sent as x-partner-id only if given. */
  partnerId?: string;
  /** Private key, sent as x-api-key. Server-side only. */
  apiKey?: string;
  /** Public key, sent as x-public-key. Safe for browser and mobile code. */
  publicKey?: string;
  /** Default "https://api.allthetables.com". */
  baseUrl?: string;
  /** Fetch implementation. Defaults to the global fetch. */
  fetch?: typeof fetch;
  /** Default 30000. */
  timeoutMs?: number;
}

type ScalarValue = string | number | boolean | Date;
type QueryValue = ScalarValue | ScalarValue[] | null | undefined;

/** Formats a Date as local wall-clock time, "YYYY-MM-DDTHH:mm:ss", with no timezone suffix. */
function formatDateTime(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new TypeError("dateTime is an invalid Date");
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

function formatScalar(value: ScalarValue): string {
  return value instanceof Date ? formatDateTime(value) : String(value);
}

/**
 * Builds a query string. Keys are fixed names from this package. Undefined and
 * null values are skipped, arrays are sent as repeated parameters, and
 * Dates are formatted as wall-clock time.
 */
function toQueryString(params: Record<string, QueryValue>): string {
  const parts: string[] = [];
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    const values: ScalarValue[] = Array.isArray(value) ? value : [value];
    for (const item of values) {
      if (item === undefined || item === null) continue;
      parts.push(`${key}=${encodeURIComponent(formatScalar(item))}`);
    }
  }
  return parts.join("&");
}

function messageFromBody(body: unknown): string | undefined {
  if (body && typeof body === "object" && "message" in body) {
    const message = (body as { message: unknown }).message;
    if (typeof message === "string" && message.length > 0) return message;
  }
  return undefined;
}

function parseRetryAfter(value: string | null): number | undefined {
  if (value === null || value.trim() === "") return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds;
  const until = Date.parse(value);
  if (Number.isNaN(until)) return undefined;
  return Math.max(0, Math.ceil((until - Date.now()) / 1000));
}

class Transport {
  private readonly partnerId: string | undefined;
  private readonly keyHeaderName: "x-api-key" | "x-public-key";
  private readonly keyValue: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: AllTheTablesOptions) {
    const hasApiKey = typeof options.apiKey === "string" && options.apiKey !== "";
    const hasPublicKey = typeof options.publicKey === "string" && options.publicKey !== "";
    if (hasApiKey && hasPublicKey) {
      throw new Error(
        "AllTheTables: pass either apiKey (server-side) or publicKey (client-side), not both.",
      );
    }
    if (!hasApiKey && !hasPublicKey) {
      throw new Error("AllTheTables: an apiKey or a publicKey is required.");
    }

    const partnerId = typeof options.partnerId === "string" ? options.partnerId.trim() : "";
    this.partnerId = partnerId === "" ? undefined : partnerId;
    if (hasApiKey) {
      this.keyHeaderName = "x-api-key";
      this.keyValue = options.apiKey as string;
    } else {
      this.keyHeaderName = "x-public-key";
      this.keyValue = options.publicKey as string;
    }

    this.baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    const impl = options.fetch ?? globalThis.fetch;
    if (typeof impl !== "function") {
      throw new Error("AllTheTables: no fetch implementation found. Use Node 18 or later, or pass options.fetch.");
    }
    this.fetchImpl = (input, init) => impl(input, init);
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async send(method: "GET" | "POST", path: string, query: string, body?: unknown): Promise<unknown> {
    const url = `${this.baseUrl}${path}${query ? `?${query}` : ""}`;
    const headers: Record<string, string> = {
      accept: "application/json",
      [this.keyHeaderName]: this.keyValue,
    };
    if (this.partnerId !== undefined) {
      headers["x-partner-id"] = this.partnerId;
    }
    const init: RequestInit = { method, headers };
    if (body !== undefined) {
      headers["content-type"] = "application/json";
      init.body = JSON.stringify(body);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(url, { ...init, signal: controller.signal });
      const text = await response.text();
      let parsed: unknown = undefined;
      if (text.length > 0) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = text;
        }
      }
      if (!response.ok) {
        throw new AllTheTablesError(
          messageFromBody(parsed) ?? `Request failed with HTTP ${response.status}`,
          response.status,
          parsed,
          parseRetryAfter(response.headers.get("retry-after")),
        );
      }
      return parsed;
    } catch (err) {
      if (err instanceof AllTheTablesError) throw err;
      if (controller.signal.aborted) {
        throw new AllTheTablesError(`Request timed out after ${this.timeoutMs} ms`, 0, undefined);
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

export class VenuesClient {
  constructor(private readonly transport: Transport) {}

  /** GET /v1/venues. Search and list venues. */
  async search(params: VenueSearchParams = {}): Promise<VenueList> {
    const query = toQueryString({
      query: params.query,
      q: params.q,
      lat: params.lat,
      lng: params.lng,
      latitude: params.latitude,
      longitude: params.longitude,
      radius: params.radius,
      city: params.city,
      category: Array.isArray(params.category) ? params.category.join(",") : params.category,
      sort: params.sort,
      order: params.order,
      limit: params.limit,
      offset: params.offset,
      offsetVenueId: params.offsetVenueId,
      orderBy: params.orderBy,
      covers: params.covers,
      dateTime: params.dateTime,
      availableSlotsOnly: params.availableSlotsOnly,
      cuisineFilterIds: params.cuisineFilterIds,
      minRating: params.minRating,
      ratingMin: params.ratingMin,
      minReviewAverage: params.minReviewAverage,
      minReviewCount: params.minReviewCount,
      googlePlaceId: params.googlePlaceId,
      countryCode: params.countryCode,
      town: params.town,
      featuredIn: params.featuredIn,
      openOnDay: params.openOnDay,
      openAtTime: params.openAtTime,
      includeTotal: params.includeTotal,
    });
    return (await this.transport.send("GET", "/v1/venues", query)) as VenueList;
  }

  /** GET /v1/venues/:venueId. Venue detail, 1 credit on a live key. */
  async get(venueId: string): Promise<Venue> {
    const body = (await this.transport.send(
      "GET",
      `/v1/venues/${encodeURIComponent(venueId)}`,
      "",
    )) as { venue: Venue };
    return body.venue;
  }

  /** GET /v1/venues/by-google-place-id/:placeId. Venue detail by Google place id. */
  async getByGooglePlaceId(placeId: string): Promise<Venue> {
    const body = (await this.transport.send(
      "GET",
      `/v1/venues/by-google-place-id/${encodeURIComponent(placeId)}`,
      "",
    )) as { venue: Venue };
    return body.venue;
  }
}

export interface AvailabilityParams {
  /** "YYYY-MM-DDTHH:mm:ss", or a Date formatted as local wall-clock time. */
  dateTime: string | Date;
  covers: number;
  /** Restrict to one provider, e.g. "openTable". */
  provider?: string;
}

export interface NextAvailabilityParams {
  dateTime: string | Date;
  covers: number;
  /** Restrict to these weekdays. Fewer days give a wider search horizon. */
  selectedDays?: Weekday[];
}

export class AvailabilityClient {
  constructor(private readonly transport: Transport) {}

  /** GET /v1/venues/:venueId/availability. Live slots for one venue, 2 credits on a live key. */
  async get(venueId: string, params: AvailabilityParams): Promise<AvailabilityResponse> {
    const query = toQueryString({
      dateTime: params.dateTime,
      covers: params.covers,
      provider: params.provider,
    });
    return (await this.transport.send(
      "GET",
      `/v1/venues/${encodeURIComponent(venueId)}/availability`,
      query,
    )) as AvailabilityResponse;
  }

  /** GET /v1/venues/:venueId/next-availability. Scans forward for days with slots. */
  async next(venueId: string, params: NextAvailabilityParams): Promise<NextAvailabilityDay[]> {
    // The API takes repeated selectedDays[] parameters.
    const query = toQueryString({
      dateTime: params.dateTime,
      covers: params.covers,
      "selectedDays[]": params.selectedDays,
    });
    return (await this.transport.send(
      "GET",
      `/v1/venues/${encodeURIComponent(venueId)}/next-availability`,
      query,
    )) as NextAvailabilityDay[];
  }
}

export class AllTheTables {
  readonly venues: VenuesClient;
  readonly availability: AvailabilityClient;
  private readonly transport: Transport;

  constructor(options: AllTheTablesOptions) {
    this.transport = new Transport(options);
    this.venues = new VenuesClient(this.transport);
    this.availability = new AvailabilityClient(this.transport);
  }

  /** POST /v1/ask. Natural-language venue discovery, 5 credits per call. */
  async ask(body: AskRequest): Promise<AskResponse> {
    const payload = {
      ...body,
      dateTime: body.dateTime instanceof Date ? formatDateTime(body.dateTime) : body.dateTime,
    };
    return (await this.transport.send("POST", "/v1/ask", "", payload)) as AskResponse;
  }
}
