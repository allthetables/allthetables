#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { createServer, SERVER_NAME, SERVER_VERSION } from "./server.js";

async function main(): Promise<void> {
  const config = loadConfig();
  if (config.problems.length > 0) {
    // stdout carries MCP messages only, so diagnostics go to stderr.
    console.error(`${SERVER_NAME}-mcp ${SERVER_VERSION}: configuration incomplete. ${config.problems.join(" ")}`);
    console.error("API tools will return an error until these are set. get_current_date_time still works.");
  }

  const server = createServer(config);
  await server.connect(new StdioServerTransport());
  console.error(`${SERVER_NAME}-mcp ${SERVER_VERSION} running on stdio`);
}

main().catch((error: unknown) => {
  console.error("allthetables-mcp failed to start:", error);
  process.exit(1);
});
