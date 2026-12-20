import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Config } from "./config.js";
import { createTools, runTool, type ToolDefinition } from "./tools.js";

export const SERVER_NAME = "allthetables";
export const SERVER_VERSION = "0.1.1";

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
