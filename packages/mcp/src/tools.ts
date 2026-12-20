import { z } from "zod";
import { ApiError, apiRequest, REQUEST_TIMEOUT_MS, type ApiSettings } from "./api.js";
import type { Config } from "./config.js";
import {
  currentDateTime,
  trimAsk,
  trimAvailability,
  trimNextAvailability,
  trimSearch,
  trimVenueDetail,
} from "./shape.js";

/** Result shape returned by every tool. Mirrors the MCP CallToolResult. */
export interface ToolResult {
  content: Array<{ type: "text"; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
  [key: string]: unknown;
}

export interface ToolContext {
  settings?: ApiSettings;
  now: () => Date;
}

export interface ToolDefinition {
  name: string;
  description: string;
  /** Raw zod shape, passed to the MCP SDK so clients see the input schema. */
  shape: z.ZodRawShape;
  /** Whether the tool calls the API and therefore needs configuration. */
  requiresApi: boolean;
  run: (args: Record<string, unknown>, context: ToolContext) => Promise<ToolResult>;
}

/** A user-input problem that is not an API failure. */
export class InputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InputError";
  }
}

const DATE = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "must be YYYY-MM-DD")
  .refine(isRealDate, "must be a real calendar date (YYYY-MM-DD)");
const TIME = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "must be HH:MM (24 hour)");
const VENUE_ID = z.string().min(1, "venueId is required");
const PARTY_SIZE = z.number().int().min(1);
const CATEGORIES = ["restaurant", "bar", "lounge", "nightclub", "members_club", "wellness"] as const;
const SORTS = ["rating", "reviews", "priceBand", "distance"] as const;
const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;

export const DEFAULT_TIME = "19:00";
export const DEFAULT_PARTY_SIZE = 2;
/** find_next_available_tables has no time input; the API docs example anchors at midday. */
export const NEXT_AVAILABILITY_TIME = "12:00:00";

function isRealDate(value: string): boolean {
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function ok(data: Record<string, unknown>): ToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

export function errorResult(message: string): ToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

/** Turns any thrown value into the text the model sees. */
export function describeError(error: unknown): string {
  if (error instanceof InputError) return error.message;
  if (error instanceof ApiError) {
    if (error.status === null) {
      return `allthetables could not be reached: ${error.message}.`;
    }
    let text = `allthetables returned HTTP ${error.status}: ${error.message}`;
    if (error.status === 402) {
      text += ". The account is out of credits, so this paid call was refused. Top up the account, then retry.";
    }
    if (error.status === 429 && error.retryAfterSeconds !== undefined) {
      text += `. Retry after ${error.retryAfterSeconds} seconds.`;
    }
    return text;
  }
  return `Unexpected error: ${error instanceof Error ? error.message : String(error)}`;
}

function appendQuery(query: Array<[string, string]>, name: string, value: unknown): void {
  if (value !== undefined && value !== null) query.push([name, String(value)]);
}

function apiPath(venueId: string, suffix: string): string {
  return `/v1/venues/${encodeURIComponent(venueId)}${suffix}`;
}

function define<S extends z.ZodRawShape>(
  tool: {
    name: string;
    description: string;
    shape: S;
    requiresApi: boolean;
    handler: (input: z.infer<z.ZodObject<S>>, context: ToolContext) => Promise<ToolResult>;
  },
): ToolDefinition {
  const schema = z.object(tool.shape);
  return {
    name: tool.name,
    description: tool.description,
    shape: tool.shape,
    requiresApi: tool.requiresApi,
    run: async (args, context) => {
      const parsed = schema.safeParse(args);
      if (!parsed.success) {
        const details = parsed.error.issues
          .map((issue) => `${issue.path.join(".") || "input"}: ${issue.message}`)
          .join("; ");
        return errorResult(`Invalid input for ${tool.name}: ${details}`);
      }
      try {
        return await tool.handler(parsed.data, context);
      } catch (error) {
        return errorResult(describeError(error));
      }
    },
  };
}

const LIVE_CHARGE_NOTE =
  "A live key is charged per check and a test key returns made-up tables for free. ";

export function createTools(): ToolDefinition[] {
  const search = define({
    name: "search_restaurants",
    description:
      "Search the allthetables venue catalogue. Free; no availability is checked. " +
      "Use `query` for a full-text search (dish, vibe, cuisine words) or `name` for a fuzzy name lookup; " +
      "if both are given, `name` is used. Location can be `city`, or `latitude` and `longitude` together with `radiusKm`. " +
      "Returns trimmed venues (id, name, address, rating, providers, awards). Use the venue `id` with get_restaurant " +
      "or find_available_tables.",
    shape: {
      query: z.string().min(1).optional().describe("Full-text search, e.g. 'ramen' or 'natural wine'."),
      name: z.string().min(1).optional().describe("Fuzzy restaurant name lookup, e.g. 'Maido'. Wins over query."),
      city: z.string().min(1).optional().describe("City or town name, e.g. 'London'."),
      countryCode: z.string().regex(/^[A-Za-z]{2}$/, "must be a two-letter ISO country code").optional()
        .describe("ISO 3166-1 alpha-2 country code, e.g. 'GB'."),
      latitude: z.number().min(-90).max(90).optional().describe("Latitude of the search centre. Give with longitude."),
      longitude: z.number().min(-180).max(180).optional().describe("Longitude of the search centre. Give with latitude."),
      radiusKm: z.number().positive().optional().describe("Search radius in kilometres around latitude/longitude."),
      category: z.array(z.enum(CATEGORIES)).optional()
        .describe("Venue types: restaurant, bar, lounge, nightclub, members_club, wellness."),
      minRating: z.number().min(0).max(10).optional().describe("Minimum review average, 0 to 10."),
      featuredIn: z.array(z.string().min(1)).optional()
        .describe("Award or list slugs, e.g. 'michelin_one_star'. A venue must match these."),
      sort: z.enum(SORTS).optional().describe("Sort key. 'distance' needs latitude and longitude."),
      limit: z.number().int().min(1).max(20).default(10).describe("Results to return, 1 to 20. Default 10."),
    },
    requiresApi: true,
    handler: async (input, context) => {
      if ((input.latitude === undefined) !== (input.longitude === undefined)) {
        throw new InputError("latitude and longitude must be given together.");
      }
      const query: Array<[string, string]> = [];
      if (input.name !== undefined) {
        appendQuery(query, "q", input.name);
      } else {
        appendQuery(query, "query", input.query);
      }
      appendQuery(query, "city", input.city);
      appendQuery(query, "countryCode", input.countryCode?.toUpperCase());
      appendQuery(query, "latitude", input.latitude);
      appendQuery(query, "longitude", input.longitude);
      appendQuery(query, "radius", input.radiusKm);
      if (input.category?.length) appendQuery(query, "category", input.category.join(","));
      appendQuery(query, "ratingMin", input.minRating);
      for (const award of input.featuredIn ?? []) appendQuery(query, "featuredIn", award);
      appendQuery(query, "sort", input.sort);
      appendQuery(query, "limit", input.limit);
      const body = await apiRequest(requireSettings(context), { method: "GET", path: "/v1/venues", query });
      return ok(trimSearch(body));
    },
  });

  const getRestaurant = define({
    name: "get_restaurant",
    description:
      "Get the full profile of one venue by its `id` from search_restaurants: description, phone, website, " +
      "opening times and up to 5 image URLs. Costs 1 credit on a live key.",
    shape: {
      venueId: VENUE_ID.describe("Venue id from search_restaurants."),
    },
    requiresApi: true,
    handler: async (input, context) => {
      const body = await apiRequest(requireSettings(context), {
        method: "GET",
        path: apiPath(input.venueId, ""),
      });
      return ok(trimVenueDetail(body));
    },
  });

  const findAvailable = define({
    name: "find_available_tables",
    description:
      "Check live table availability at one venue for a date, time and party size. " +
      LIVE_CHARGE_NOTE +
      "Each slot's `bookUrl` opens the booking system's own page for that time. " +
      "This server does not make bookings; the guest completes the booking on that page. " +
      "outcome is 'available', 'no_availability' (try another time), 'not_bookable' or 'unsupported' (do not retry), " +
      "or 'error' (no provider answered; retry later).",
    shape: {
      venueId: VENUE_ID.describe("Venue id from search_restaurants."),
      date: DATE.describe("Date as YYYY-MM-DD."),
      time: TIME.optional().describe("Local time as HH:MM. Default 19:00."),
      partySize: PARTY_SIZE.optional().describe("Number of guests. Default 2."),
      provider: z.string().min(1).optional().describe("Only check one booking provider, e.g. 'openTable' or 'resy'."),
    },
    requiresApi: true,
    handler: async (input, context) => {
      const time = input.time ?? DEFAULT_TIME;
      const query: Array<[string, string]> = [
        ["dateTime", `${input.date}T${time}:00`],
        ["covers", String(input.partySize ?? DEFAULT_PARTY_SIZE)],
      ];
      appendQuery(query, "provider", input.provider);
      const body = await apiRequest(requireSettings(context), {
        method: "GET",
        path: apiPath(input.venueId, "/availability"),
        query,
      });
      return ok(trimAvailability(body, input.time));
    },
  });

  const findNext = define({
    name: "find_next_available_tables",
    description:
      "Scan forward from a date for the next days that have free tables at one venue, for a party size. " +
      LIVE_CHARGE_NOTE +
      "The search horizon depends on how many weekdays are selected: 1 or 2 days looks up to 35 days ahead, " +
      "3 days 21 days, 4 to 6 days 14 days, all 7 days 7 days. Returns one entry per day with slots. " +
      "Each slot's `bookUrl` opens the booking system's own page; this server does not make bookings.",
    shape: {
      venueId: VENUE_ID.describe("Venue id from search_restaurants."),
      fromDate: DATE.describe("First date to search, YYYY-MM-DD."),
      partySize: PARTY_SIZE.optional().describe("Number of guests. Default 2."),
      weekdays: z.array(z.enum(WEEKDAYS)).optional()
        .describe("Only these weekdays, e.g. ['friday', 'saturday']. Fewer days search further ahead."),
    },
    requiresApi: true,
    handler: async (input, context) => {
      const query: Array<[string, string]> = [
        ["dateTime", `${input.fromDate}T${NEXT_AVAILABILITY_TIME}`],
        ["covers", String(input.partySize ?? DEFAULT_PARTY_SIZE)],
      ];
      for (const day of input.weekdays ?? []) query.push(["selectedDays[]", day]);
      const body = await apiRequest(requireSettings(context), {
        method: "GET",
        path: apiPath(input.venueId, "/next-availability"),
        query,
      });
      return ok(trimNextAvailability(body));
    },
  });

  const ask = define({
    name: "ask_restaurants",
    description:
      "Find restaurants and bars from a natural-language query, e.g. 'enoki mushrooms with a dark lit vibe' " +
      "or 'vegan restaurant with BYOB in London'. Semantic search: put the dish, vibe and cuisine in `query`, and the place in `location`. " +
      "Each call costs 5 credits on a live key. " +
      "With `availability` true, `date` is required and each venue is also checked for live slots. " +
      LIVE_CHARGE_NOTE +
      "With `availableOnly` true, venues with no slots are dropped. Results are trimmed.",
    shape: {
      query: z.string().min(1).describe("Natural-language request, including the place if known."),
      location: z
        .string()
        .min(1)
        .optional()
        .describe("Where to look, e.g. 'Copenhagen' or 'Soho, London'. Pass the place here as well as in the query."),
      limit: z.number().int().min(1).max(20).default(5).describe("Venues to return, 1 to 20. Default 5."),
      availability: z.boolean().optional().describe("Also check live slots for each venue. Needs date."),
      date: DATE.optional().describe("Date as YYYY-MM-DD, used when availability is true."),
      time: TIME.optional().describe("Local time as HH:MM, used when availability is true. Default 19:00."),
      partySize: PARTY_SIZE.optional().describe("Number of guests, used when availability is true. Default 2."),
      availableOnly: z.boolean().optional().describe("With availability true, only return venues that have slots."),
    },
    requiresApi: true,
    handler: async (input, context) => {
      const body: Record<string, unknown> = { query: input.query, limit: input.limit };
      if (input.location !== undefined) body.location = input.location;
      if (input.availability) {
        if (input.date === undefined) {
          throw new InputError("date is required when availability is true.");
        }
        body.availability = true;
        body.dateTime = `${input.date}T${input.time ?? DEFAULT_TIME}:00`;
        body.covers = input.partySize ?? DEFAULT_PARTY_SIZE;
      }
      if (input.availableOnly !== undefined) body.availableOnly = input.availableOnly;
      const response = await apiRequest(requireSettings(context), { method: "POST", path: "/v1/ask", body });
      return ok(trimAsk(response, input.time));
    },
  });

  const currentTime = define({
    name: "get_current_date_time",
    description:
      "Return today's date, the local time, the weekday, the time zone and the ISO timestamp. " +
      "Call this first to resolve words like 'tonight' or 'this Friday' into a date for the other tools. " +
      "No API call and no credits.",
    shape: {},
    requiresApi: false,
    handler: async (_input, context) => {
      return ok({ ...currentDateTime(context.now()) });
    },
  });

  return [search, getRestaurant, findAvailable, findNext, ask, currentTime];
}

function requireSettings(context: ToolContext): ApiSettings {
  if (!context.settings) {
    throw new InputError("allthetables is not configured.");
  }
  return context.settings;
}

/** Builds the API settings from config, or null when the config is incomplete. */
export function settingsFromConfig(config: Config, fetchImpl: typeof fetch = globalThis.fetch): ApiSettings | undefined {
  if (config.problems.length > 0 || !config.partnerId || !config.key) return undefined;
  return {
    baseUrl: config.baseUrl,
    partnerId: config.partnerId,
    key: config.key,
    fetch: fetchImpl,
    timeoutMs: REQUEST_TIMEOUT_MS,
  };
}

/**
 * Runs one tool call. Missing configuration is reported as an isError result
 * that names the missing variables, so the server never fails at start-up.
 */
export async function runTool(
  tools: ToolDefinition[],
  config: Config,
  name: string,
  args: Record<string, unknown>,
  options: { fetch?: typeof fetch; now?: () => Date } = {},
): Promise<ToolResult> {
  const tool = tools.find((candidate) => candidate.name === name);
  if (!tool) return errorResult(`Unknown tool: ${name}`);

  const settings = settingsFromConfig(config, options.fetch);
  if (tool.requiresApi && !settings) {
    return errorResult(
      `allthetables is not configured. ${config.problems.join(" ")} ` +
        "Set these in the env block of the MCP server entry and restart the client.",
    );
  }
  return tool.run(args, { settings, now: options.now ?? (() => new Date()) });
}

