export const DEFAULT_BASE_URL = "https://api.allthetables.com";

export interface ApiKeyConfig {
  header: "x-api-key" | "x-public-key";
  value: string;
}

export interface Config {
  partnerId?: string;
  key?: ApiKeyConfig;
  baseUrl: string;
  /** Human-readable configuration problems. Empty when the server is fully configured. */
  problems: string[];
}

/**
 * Reads the server configuration from environment variables. Never throws:
 * a missing or invalid setting is reported in `problems` so the server can
 * still start and answer each tool call with a clear error.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const problems: string[] = [];

  // ATT_PARTNER_ID is optional and no longer needed. It is sent as x-partner-id only when set.
  const partnerId = env.ATT_PARTNER_ID?.trim() || undefined;

  const apiKey = env.ATT_API_KEY?.trim() || undefined;
  const publicKey = env.ATT_PUBLIC_KEY?.trim() || undefined;
  let key: ApiKeyConfig | undefined;
  if (apiKey && publicKey) {
    problems.push("Set only one of ATT_API_KEY and ATT_PUBLIC_KEY, not both.");
  } else if (apiKey) {
    key = { header: "x-api-key", value: apiKey };
  } else if (publicKey) {
    key = { header: "x-public-key", value: publicKey };
  } else {
    problems.push("Neither ATT_API_KEY nor ATT_PUBLIC_KEY is set.");
  }

  const baseUrl = (env.ATT_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");

  return { partnerId, key, baseUrl, problems };
}
