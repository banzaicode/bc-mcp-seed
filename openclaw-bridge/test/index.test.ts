import assert from "node:assert/strict";
import test from "node:test";
import { createPluginEntry } from "../src/index.ts";

test("createPluginEntry registers example_ping and example_echo", () => {
  const registeredTools: Array<{ name: string; execute: Function }> = [];

  const plugin = createPluginEntry(() => ({
    callExamplePing: async () => "pong",
    callExampleEcho: async () => "echo"
  }));

  plugin.register({
    pluginConfig: {},
    logger: {
      error: () => undefined
    },
    registerTool: (tool) => {
      registeredTools.push({
        name: tool.name,
        execute: tool.execute
      });
    }
  });

  assert.equal(registeredTools.length, 2);
  assert.equal(registeredTools[0].name, "example_ping");
  assert.equal(registeredTools[1].name, "example_echo");
  assert.equal(typeof registeredTools[0].execute, "function");
  assert.equal(typeof registeredTools[1].execute, "function");
});

test("example_echo execute trims text before delegating", async () => {
  const calls: string[] = [];
  let executeTool:
    | ((toolCallId: string, params: { text: string }) => Promise<unknown>)
    | undefined;

  const plugin = createPluginEntry(() => ({
    callExamplePing: async () => "unused",
    callExampleEcho: async (text: string) => {
      calls.push(text);
      return `echo:${text}`;
    }
  }));

  plugin.register({
    pluginConfig: {},
    logger: {
      error: () => undefined
    },
    registerTool: (tool) => {
      if (tool.name === "example_echo") {
        executeTool = tool.execute;
      }
    }
  });

  assert.ok(executeTool);

  const result = await executeTool!("tool-1", {
    text: "   hello world   "
  }) as { content: Array<{ type: string; text: string }> };

  assert.deepEqual(calls, ["hello world"]);
  assert.deepEqual(result, {
    content: [
      {
        type: "text",
        text: "echo:hello world"
      }
    ]
  });
});

test("example_ping execute returns controlled error text on failure", async () => {
  const errors: string[] = [];
  let executeTool: ((toolCallId: string, params: Record<string, never>) => Promise<unknown>) | undefined;

  const plugin = createPluginEntry(() => ({
    callExamplePing: async () => {
      throw new Error("fake failure");
    },
    callExampleEcho: async () => "unused"
  }));

  plugin.register({
    pluginConfig: {},
    logger: {
      error: (message: unknown) => {
        errors.push(String(message));
      }
    },
    registerTool: (tool) => {
      if (tool.name === "example_ping") {
        executeTool = tool.execute;
      }
    }
  });

  assert.ok(executeTool);

  const result = await executeTool!("tool-2", {}) as { content: Array<{ type: string; text: string }> };

  assert.equal(errors.length, 1);
  assert.match(errors[0], /example_ping failed: fake failure/);
  assert.deepEqual(result, {
    content: [
      {
        type: "text",
        text: "Error executing example_ping: fake failure"
      }
    ]
  });
});
