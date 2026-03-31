import assert from "node:assert/strict";
import test from "node:test";
import { readBridgeConfig } from "../src/config.ts";

const ENV_KEYS = [
  "MCP_OPENCLAW_TEMPLATE_COMMAND",
  "MCP_OPENCLAW_TEMPLATE_ARGS",
  "MCP_OPENCLAW_TEMPLATE_PROTOCOL_VERSION",
  "MCP_OPENCLAW_TEMPLATE_INITIALIZE_TIMEOUT_MS",
  "MCP_OPENCLAW_TEMPLATE_REQUEST_TIMEOUT_MS"
] as const;

test("readBridgeConfig uses defaults when no config or env exists", () => {
  withBridgeEnv({}, () => {
    const config = readBridgeConfig(undefined);

    assert.equal(config.mcpCommand, "/opt/mcp-openclaw-bridge-template/run-mcp-stdio.sh");
    assert.deepEqual(config.mcpArgs, []);
    assert.equal(config.protocolVersion, "2024-11-05");
    assert.equal(config.initializeTimeoutMs, 10_000);
    assert.equal(config.requestTimeoutMs, 20_000);
    assert.deepEqual(config.mcpEnv, {});
  });
});

test("readBridgeConfig prioritizes pluginConfig over env", () => {
  withBridgeEnv(
    {
      MCP_OPENCLAW_TEMPLATE_COMMAND: "/env/mcp",
      MCP_OPENCLAW_TEMPLATE_ARGS: "--env, --arg",
      MCP_OPENCLAW_TEMPLATE_PROTOCOL_VERSION: "env-version",
      MCP_OPENCLAW_TEMPLATE_INITIALIZE_TIMEOUT_MS: "12000",
      MCP_OPENCLAW_TEMPLATE_REQUEST_TIMEOUT_MS: "24000"
    },
    () => {
      const config = readBridgeConfig({
        mcpCommand: "/plugin/mcp",
        mcpArgs: ["--plugin", "--enabled"],
        protocolVersion: "plugin-version",
        initializeTimeoutMs: 5000,
        requestTimeoutMs: 6000
      });

      assert.equal(config.mcpCommand, "/plugin/mcp");
      assert.deepEqual(config.mcpArgs, ["--plugin", "--enabled"]);
      assert.equal(config.protocolVersion, "plugin-version");
      assert.equal(config.initializeTimeoutMs, 5000);
      assert.equal(config.requestTimeoutMs, 6000);
    }
  );
});

test("readBridgeConfig reads env values and parses CSV args", () => {
  withBridgeEnv(
    {
      MCP_OPENCLAW_TEMPLATE_COMMAND: "/env/mcp",
      MCP_OPENCLAW_TEMPLATE_ARGS: " --headless, --verbose , , --dry-run ",
      MCP_OPENCLAW_TEMPLATE_PROTOCOL_VERSION: "2026-01-01",
      MCP_OPENCLAW_TEMPLATE_INITIALIZE_TIMEOUT_MS: "11000",
      MCP_OPENCLAW_TEMPLATE_REQUEST_TIMEOUT_MS: "33000"
    },
    () => {
      const config = readBridgeConfig({});

      assert.equal(config.mcpCommand, "/env/mcp");
      assert.deepEqual(config.mcpArgs, ["--headless", "--verbose", "--dry-run"]);
      assert.equal(config.protocolVersion, "2026-01-01");
      assert.equal(config.initializeTimeoutMs, 11_000);
      assert.equal(config.requestTimeoutMs, 33_000);
    }
  );
});

test("readBridgeConfig clamps timeouts and filters invalid mcpEnv", () => {
  withBridgeEnv({}, () => {
    const config = readBridgeConfig({
      initializeTimeoutMs: 100,
      requestTimeoutMs: 999_999,
      mcpEnv: {
        GOOD_KEY: "ok",
        EMPTY_VALUE: "   ",
        NUMBER_VALUE: 123,
        "  ": "ignored"
      }
    });

    assert.equal(config.initializeTimeoutMs, 1000);
    assert.equal(config.requestTimeoutMs, 120_000);
    assert.deepEqual(config.mcpEnv, {
      GOOD_KEY: "ok"
    });
  });
});

function withBridgeEnv(
  overrides: Partial<Record<(typeof ENV_KEYS)[number], string>>,
  action: () => void
): void {
  const previousValues = new Map<string, string | undefined>();

  for (const key of ENV_KEYS) {
    previousValues.set(key, process.env[key]);
    delete process.env[key];
  }

  for (const [key, value] of Object.entries(overrides)) {
    if (value !== undefined) {
      process.env[key] = value;
    }
  }

  try {
    action();
  } finally {
    for (const key of ENV_KEYS) {
      const previous = previousValues.get(key);
      if (previous === undefined) {
        delete process.env[key];
        continue;
      }

      process.env[key] = previous;
    }
  }
}
