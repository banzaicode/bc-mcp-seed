export interface BridgeConfig {
  mcpCommand: string;
  mcpArgs: string[];
  mcpEnv: Record<string, string>;
  protocolVersion: string;
  initializeTimeoutMs: number;
  requestTimeoutMs: number;
}

type PluginConfigRecord = Record<string, unknown>;

const DEFAULT_COMMAND = "/opt/mcp-openclaw-bridge-template/run-mcp-stdio.sh";
const DEFAULT_PROTOCOL_VERSION = "2024-11-05";
const DEFAULT_INITIALIZE_TIMEOUT_MS = 10_000;
const DEFAULT_REQUEST_TIMEOUT_MS = 20_000;

export function readBridgeConfig(pluginConfig: unknown): BridgeConfig {
  const config = isRecord(pluginConfig) ? pluginConfig : {};

  const mcpCommand =
    readString(config.mcpCommand) ??
    readString(process.env.MCP_OPENCLAW_TEMPLATE_COMMAND) ??
    DEFAULT_COMMAND;

  const mcpArgs =
    readStringArray(config.mcpArgs) ??
    readCsvArgs(process.env.MCP_OPENCLAW_TEMPLATE_ARGS) ??
    [];

  const protocolVersion =
    readString(config.protocolVersion) ??
    readString(process.env.MCP_OPENCLAW_TEMPLATE_PROTOCOL_VERSION) ??
    DEFAULT_PROTOCOL_VERSION;

  const initializeTimeoutMs =
    readNumber(config.initializeTimeoutMs) ??
    readNumberFromEnv(process.env.MCP_OPENCLAW_TEMPLATE_INITIALIZE_TIMEOUT_MS) ??
    DEFAULT_INITIALIZE_TIMEOUT_MS;

  const requestTimeoutMs =
    readNumber(config.requestTimeoutMs) ??
    readNumberFromEnv(process.env.MCP_OPENCLAW_TEMPLATE_REQUEST_TIMEOUT_MS) ??
    DEFAULT_REQUEST_TIMEOUT_MS;

  const mcpEnv = readStringMap(config.mcpEnv) ?? {};

  return {
    mcpCommand,
    mcpArgs,
    mcpEnv,
    protocolVersion,
    initializeTimeoutMs: clampTimeout(initializeTimeoutMs),
    requestTimeoutMs: clampTimeout(requestTimeoutMs)
  };
}

function isRecord(value: unknown): value is PluginConfigRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : undefined;
}

function readStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const out: string[] = [];
  for (const item of value) {
    const text = readString(item);
    if (!text) {
      continue;
    }

    out.push(text);
  }

  return out;
}

function readCsvArgs(value: string | undefined): string[] | undefined {
  if (!value || !value.trim()) {
    return undefined;
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function readNumber(value: unknown): number | undefined {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return undefined;
  }

  return Math.floor(value);
}

function readNumberFromEnv(value: string | undefined): number | undefined {
  if (!value || !value.trim()) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.floor(parsed) : undefined;
}

function readStringMap(value: unknown): Record<string, string> | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const out: Record<string, string> = {};

  for (const [key, rawValue] of Object.entries(value)) {
    const normalizedKey = key.trim();
    const normalizedValue = readString(rawValue);

    if (!normalizedKey || !normalizedValue) {
      continue;
    }

    out[normalizedKey] = normalizedValue;
  }

  return out;
}

function clampTimeout(value: number): number {
  if (value < 1_000) {
    return 1_000;
  }

  if (value > 120_000) {
    return 120_000;
  }

  return value;
}
