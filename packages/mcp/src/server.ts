import { createRequire } from "node:module";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Config } from "./config.js";
import { createTools, runTool, type ToolDefinition } from "./tools.js";

export const SERVER_NAME = "allthetables";
// Read from the package's own package.json (dist/server.js -> ../package.json),
// so the version the server reports always matches the published one.
export const SERVER_VERSION: string = (createRequire(import.meta.url)("../package.json") as { version: string }).version;

/** Builds the MCP server with the six allthetables tools registered. */
export function createServer(config: Config, options: { fetch?: typeof fetch; now?: () => Date } = {}): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  const tools: ToolDefinition[] = createTools();

  for (const tool of tools) {
    server.registerTool(
      tool.name,
      { description: tool.description, inputSchema: tool.shape },
      (args) => runTool(tools, config, tool.name, args as Record<string, unknown>, options),
    );
  }

  return server;
}
