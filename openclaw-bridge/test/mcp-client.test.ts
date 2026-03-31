import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { TemplateMcpClient } from "../src/mcp-client.ts";
import type { BridgeConfig } from "../src/config.ts";

const fakeMcpServerPath = fileURLToPath(
  new URL("./fixtures/fake-mcp-server.mjs", import.meta.url)
);

test("TemplateMcpClient executes initialize + tools/call example_ping", async () => {
  const client = new TemplateMcpClient(
    createBridgeConfig("success", {
      mcpEnv: {
        FAKE_MCP_MODE: "success"
      }
    })
  );

  const response = await client.callExamplePing();

  assert.equal(response, "pong");
});

test("TemplateMcpClient executes example_echo and propagates text", async () => {
  const client = new TemplateMcpClient(createBridgeConfig("success"));

  const response = await client.callExampleEcho("Hello MCP");

  assert.equal(response, "Echo fake: Hello MCP");
});

test("TemplateMcpClient warns on protocolVersion mismatch but continues", async () => {
  const warnings: string[] = [];
  const logger = {
    warn: (message: unknown) => {
      warnings.push(String(message));
    }
  };

  const client = new TemplateMcpClient(createBridgeConfig("protocol_mismatch"), logger);
  const response = await client.callExamplePing();

  assert.equal(response, "pong");
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /expected protocolVersion 2024-11-05/);
});

test("TemplateMcpClient throws when tools/call returns isError=true", async () => {
  const client = new TemplateMcpClient(createBridgeConfig("tool_error"));

  await assert.rejects(
    async () => {
      await client.callExamplePing();
    },
    /Fake tool error/
  );
});

test("TemplateMcpClient throws on MCP JSON-RPC error", async () => {
  const client = new TemplateMcpClient(createBridgeConfig("jsonrpc_error"));

  await assert.rejects(
    async () => {
      await client.callExamplePing();
    },
    /MCP error -32000: Fake JSON-RPC error/
  );
});

test("TemplateMcpClient times out when tools/call does not reply", async () => {
  const client = new TemplateMcpClient(
    createBridgeConfig("timeout", {
      requestTimeoutMs: 150
    })
  );

  await assert.rejects(
    async () => {
      await client.callExamplePing();
    },
    /Timeout waiting for MCP response id=2/
  );
});

function createBridgeConfig(
  mode: string,
  overrides: Partial<BridgeConfig> = {}
): BridgeConfig {
  return {
    mcpCommand: process.execPath,
    mcpArgs: [fakeMcpServerPath],
    mcpEnv: {
      FAKE_MCP_MODE: mode
    },
    protocolVersion: "2024-11-05",
    initializeTimeoutMs: 2_000,
    requestTimeoutMs: 2_000,
    ...overrides
  };
}
