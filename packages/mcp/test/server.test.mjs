import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { readFileSync } from "node:fs";
import { createServer, SERVER_VERSION } from "../dist/server.js";
import { loadConfig } from "../dist/config.js";

test("in-process MCP client lists the six tools and gets a date-time result without config", async () => {
  const server = createServer(loadConfig({}));
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await server.connect(serverTransport);
  await client.connect(clientTransport);

  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), [
    "ask_restaurants",
    "find_available_tables",
    "find_next_available_tables",
    "get_current_date_time",
    "get_restaurant",
    "search_restaurants",
  ]);

  const result = await client.callTool({ name: "get_current_date_time", arguments: {} });
  assert.notEqual(result.isError, true);
  assert.match(result.structuredContent.date, /^\d{4}-\d{2}-\d{2}$/);

  const missing = await client.callTool({ name: "search_restaurants", arguments: { city: "London" } });
  assert.equal(missing.isError, true);
  assert.match(missing.content[0].text, /ATT_API_KEY/);

  await client.close();
  await server.close();
});

test("the server reports the version in package.json", () => {
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(SERVER_VERSION, version);
});
