import { once } from "node:events";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import type { BridgeConfig } from "./config.js";

type JsonRpcId = number | string;

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  method: string;
  params?: unknown;
}

interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

interface JsonRpcResponse {
  jsonrpc: "2.0";
  id?: JsonRpcId;
  result?: unknown;
  error?: JsonRpcError;
}

interface McpCallResult {
  content?: Array<{ type?: string; text?: string }>;
  isError?: boolean;
}

export interface PluginLogger {
  debug?: (...args: unknown[]) => void;
  info?: (...args: unknown[]) => void;
  warn?: (...args: unknown[]) => void;
  error?: (...args: unknown[]) => void;
}

interface PendingResponse {
  resolve: (response: JsonRpcResponse) => void;
  reject: (error: Error) => void;
  timeout: NodeJS.Timeout;
}

export class TemplateMcpClient {
  private readonly config: BridgeConfig;
  private readonly logger?: PluginLogger;

  public constructor(config: BridgeConfig, logger?: PluginLogger) {
    this.config = config;
    this.logger = logger;
  }

  public async callExamplePing(): Promise<string> {
    const session = new McpSession(this.config, this.logger);

    try {
      await session.start();
      await session.initialize();
      return await session.callTool("example_ping", {});
    } finally {
      await session.stop();
    }
  }

  public async callExampleEcho(text: string): Promise<string> {
    const session = new McpSession(this.config, this.logger);

    try {
      await session.start();
      await session.initialize();
      return await session.callTool("example_echo", { text });
    } finally {
      await session.stop();
    }
  }
}

class McpSession {
  private readonly config: BridgeConfig;
  private readonly logger?: PluginLogger;
  private readonly pendingResponses = new Map<string, PendingResponse>();
  private readonly bufferedResponses = new Map<string, JsonRpcResponse>();
  private stdoutBuffer = Buffer.alloc(0);
  private child: ChildProcessWithoutNullStreams | undefined;
  private stopped = false;

  public constructor(config: BridgeConfig, logger?: PluginLogger) {
    this.config = config;
    this.logger = logger;
  }

  public async start(): Promise<void> {
    if (this.child) {
      return;
    }

    this.child = spawn(this.config.mcpCommand, this.config.mcpArgs, {
      env: {
        ...process.env,
        ...this.config.mcpEnv
      },
      stdio: ["pipe", "pipe", "pipe"]
    });

    this.child.stdout.on("data", (chunk: Buffer) => {
      this.stdoutBuffer = Buffer.concat([this.stdoutBuffer, chunk]);

      try {
        this.readFrames();
      } catch (error) {
        const message = asErrorMessage(error);
        this.logger?.error?.(`mcp-openclaw-bridge-template: failed to parse MCP frame: ${message}`);
        this.rejectAllPending(new Error(`Invalid MCP frame: ${message}`));
      }
    });

    this.child.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8").trim();
      if (!text) {
        return;
      }

      this.logger?.debug?.(`mcp-bridge mcp stderr: ${text}`);
    });

    this.child.on("error", (error) => {
      const wrapped = new Error(`Failed to spawn MCP command (${this.config.mcpCommand}): ${error.message}`);
      this.rejectAllPending(wrapped);
    });

    this.child.on("exit", (code, signal) => {
      if (this.stopped) {
        return;
      }

      const reason = signal ? `signal ${signal}` : `exit ${code ?? "unknown"}`;
      this.rejectAllPending(new Error(`MCP process exited early (${reason}).`));
    });
  }

  public async initialize(): Promise<void> {
    const response = await this.sendRequest(1, "initialize", {}, this.config.initializeTimeoutMs);

    const protocolVersion = readProtocolVersion(response.result);
    if (protocolVersion && protocolVersion !== this.config.protocolVersion) {
      this.logger?.warn?.(
        `mcp-openclaw-bridge-template: expected protocolVersion ${this.config.protocolVersion}, received ${protocolVersion}.`
      );
    }

    this.sendNotification("notifications/initialized", {});
  }

  public async callTool(name: string, args: Record<string, unknown>): Promise<string> {
    const response = await this.sendRequest(
      2,
      "tools/call",
      {
        name,
        arguments: args
      },
      this.config.requestTimeoutMs
    );

    const result = response.result as McpCallResult | undefined;
    const text = normalizeToolText(result);

    if (result?.isError) {
      throw new Error(text || `MCP tool ${name} returned isError=true without details.`);
    }

    if (!text) {
      throw new Error(`MCP tool ${name} returned empty text content.`);
    }

    return text;
  }

  public async stop(): Promise<void> {
    this.stopped = true;

    if (!this.child) {
      return;
    }

    const child = this.child;
    this.child = undefined;

    if (child.exitCode !== null || child.signalCode !== null) {
      return;
    }

    child.kill("SIGTERM");

    const exited = await Promise.race([
      once(child, "exit").then(() => true).catch(() => false),
      delay(1_500).then(() => false)
    ]);

    if (!exited && child.exitCode === null && child.signalCode === null) {
      child.kill("SIGKILL");
      await once(child, "exit").catch(() => undefined);
    }
  }

  private sendNotification(method: string, params: unknown): void {
    const frame = buildFrame({
      jsonrpc: "2.0",
      method,
      params
    });

    this.child?.stdin.write(frame);
  }

  private async sendRequest(
    id: JsonRpcId,
    method: string,
    params: unknown,
    timeoutMs: number
  ): Promise<JsonRpcResponse> {
    const child = this.child;
    if (!child) {
      throw new Error("MCP process is not started.");
    }

    const frame = buildFrame({
      jsonrpc: "2.0",
      id,
      method,
      params
    });

    const waitResponse = this.waitForResponse(id, timeoutMs);
    child.stdin.write(frame);

    const response = await waitResponse;
    if (response.error) {
      throw new Error(`MCP error ${response.error.code}: ${response.error.message}`);
    }

    return response;
  }

  private waitForResponse(id: JsonRpcId, timeoutMs: number): Promise<JsonRpcResponse> {
    const key = String(id);

    const buffered = this.bufferedResponses.get(key);
    if (buffered) {
      this.bufferedResponses.delete(key);
      return Promise.resolve(buffered);
    }

    return new Promise<JsonRpcResponse>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.pendingResponses.delete(key);
        reject(new Error(`Timeout waiting for MCP response id=${key}.`));
      }, timeoutMs);

      this.pendingResponses.set(key, {
        resolve,
        reject,
        timeout
      });
    });
  }

  private readFrames(): void {
    while (true) {
      const headerEnd = this.stdoutBuffer.indexOf("\r\n\r\n");
      if (headerEnd < 0) {
        return;
      }

      const rawHeader = this.stdoutBuffer.subarray(0, headerEnd).toString("utf8");
      const length = readContentLength(rawHeader);
      const frameStart = headerEnd + 4;
      const frameEnd = frameStart + length;

      if (this.stdoutBuffer.length < frameEnd) {
        return;
      }

      const payload = this.stdoutBuffer.subarray(frameStart, frameEnd).toString("utf8");
      this.stdoutBuffer = this.stdoutBuffer.subarray(frameEnd);

      let message: JsonRpcResponse;
      try {
        message = JSON.parse(payload) as JsonRpcResponse;
      } catch (error) {
        throw new Error(`Invalid JSON from MCP: ${asErrorMessage(error)}`);
      }

      if (message.id === undefined) {
        continue;
      }

      const key = String(message.id);
      const pending = this.pendingResponses.get(key);
      if (!pending) {
        this.bufferedResponses.set(key, message);
        continue;
      }

      clearTimeout(pending.timeout);
      this.pendingResponses.delete(key);
      pending.resolve(message);
    }
  }

  private rejectAllPending(error: Error): void {
    for (const pending of this.pendingResponses.values()) {
      clearTimeout(pending.timeout);
      pending.reject(error);
    }

    this.pendingResponses.clear();
  }
}

function buildFrame(request: JsonRpcRequest): Buffer {
  const body = JSON.stringify(request);
  const header = `Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n`;
  return Buffer.from(`${header}${body}`, "utf8");
}

function readContentLength(rawHeader: string): number {
  const lines = rawHeader.split("\r\n");
  for (const line of lines) {
    const [name, rawValue] = line.split(":");
    if (!name || !rawValue) {
      continue;
    }

    if (name.trim().toLowerCase() !== "content-length") {
      continue;
    }

    const value = Number(rawValue.trim());
    if (!Number.isFinite(value) || value < 0) {
      break;
    }

    return value;
  }

  throw new Error("Content-Length header missing or invalid.");
}

function readProtocolVersion(result: unknown): string | undefined {
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    return undefined;
  }

  const raw = (result as Record<string, unknown>).protocolVersion;
  return typeof raw === "string" ? raw : undefined;
}

function normalizeToolText(result: McpCallResult | undefined): string {
  if (!result?.content || !Array.isArray(result.content)) {
    return "";
  }

  const chunks: string[] = [];
  for (const item of result.content) {
    if (item?.type !== "text") {
      continue;
    }

    if (!item.text) {
      continue;
    }

    chunks.push(item.text);
  }

  return chunks.join("\n").trim();
}

function asErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return String(error);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
