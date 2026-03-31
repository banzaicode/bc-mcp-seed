import process from "node:process";

const mode = process.env.FAKE_MCP_MODE ?? "success";

let buffer = Buffer.alloc(0);

process.stdin.on("data", (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  readFrames();
});

function readFrames() {
  while (true) {
    const headerEnd = buffer.indexOf("\r\n\r\n");
    if (headerEnd < 0) {
      return;
    }

    const header = buffer.subarray(0, headerEnd).toString("utf8");
    const contentLength = readContentLength(header);
    const frameStart = headerEnd + 4;
    const frameEnd = frameStart + contentLength;

    if (buffer.length < frameEnd) {
      return;
    }

    const body = buffer.subarray(frameStart, frameEnd).toString("utf8");
    buffer = buffer.subarray(frameEnd);

    const message = JSON.parse(body);
    handleMessage(message);
  }
}

function readContentLength(header) {
  const lines = header.split("\r\n");
  for (const line of lines) {
    const [name, value] = line.split(":");
    if (!name || !value) {
      continue;
    }

    if (name.trim().toLowerCase() !== "content-length") {
      continue;
    }

    return Number(value.trim());
  }

  throw new Error("Content-Length header missing.");
}

function handleMessage(message) {
  if (!message || typeof message !== "object") {
    return;
  }

  const id = message.id;
  const method = message.method;

  if (method === "initialize" && id !== undefined) {
    send({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: mode === "protocol_mismatch" ? "2025-01-01" : "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "fake-mcp", version: "0.1.0" }
      }
    });
    return;
  }

  if (method === "notifications/initialized") {
    return;
  }

  if (method !== "tools/call" || id === undefined) {
    return;
  }

  if (mode === "timeout") {
    return;
  }

  if (mode === "jsonrpc_error") {
    send({
      jsonrpc: "2.0",
      id,
      error: {
        code: -32000,
        message: "Fake JSON-RPC error"
      }
    });
    return;
  }

  if (mode === "tool_error") {
    send({
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: "Fake tool error" }],
        isError: true
      }
    });
    return;
  }

  const toolName = message?.params?.name;
  if (toolName === "example_ping") {
    send({
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: "pong" }],
        isError: false
      }
    });
    return;
  }

  if (toolName === "example_echo") {
    const text = message?.params?.arguments?.text ?? "";
    send({
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: `Echo fake: ${text}` }],
        isError: false
      }
    });
    return;
  }

  send({
    jsonrpc: "2.0",
    id,
    result: {
      content: [{ type: "text", text: `Tool not found: ${toolName}` }],
      isError: true
    }
  });
}

function send(payload) {
  const body = JSON.stringify(payload);
  const header = `Content-Length: ${Buffer.byteLength(body, "utf8")}\r\n\r\n`;
  process.stdout.write(`${header}${body}`);
}
