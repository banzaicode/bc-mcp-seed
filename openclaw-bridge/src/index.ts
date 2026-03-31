import { Type } from "@sinclair/typebox";
import { readBridgeConfig } from "./config.js";
import {
  TemplateMcpClient,
  type PluginLogger
} from "./mcp-client.js";

interface ToolCallResult {
  content: Array<{ type: "text"; text: string }>;
}

interface ExampleEchoParams {
  text: string;
}

interface RegisterToolDefinition {
  name: string;
  description: string;
  parameters: unknown;
  execute: (toolCallId: string, params: any) => Promise<ToolCallResult>;
}

interface PluginApi {
  pluginConfig: unknown;
  logger: PluginLogger;
  registerTool: (definition: RegisterToolDefinition) => void;
}

interface BridgeClient {
  callExamplePing: () => Promise<string>;
  callExampleEcho: (text: string) => Promise<string>;
}

type BridgeClientFactory = (args: {
  pluginConfig: unknown;
  logger: PluginLogger;
}) => BridgeClient;

const ExamplePingParams = Type.Object({}, { additionalProperties: false });

const ExampleEchoParamsSchema = Type.Object(
  {
    text: Type.String({
      minLength: 1,
      description: "Text to send to MCP example_echo tool."
    })
  },
  {
    additionalProperties: false
  }
);

export function createPluginEntry(clientFactory: BridgeClientFactory = defaultClientFactory) {
  return {
    id: "mcp-openclaw-bridge-template",
    register(api: PluginApi) {
      const client = clientFactory({
        pluginConfig: api.pluginConfig,
        logger: api.logger
      });

      api.registerTool({
        name: "example_ping",
        description: "Calls MCP tool example_ping and returns a liveness message.",
        parameters: ExamplePingParams,
        async execute() {
          try {
            const content = await client.callExamplePing();
            return {
              content: [
                {
                  type: "text",
                  text: content
                }
              ]
            };
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            api.logger.error?.(`mcp-openclaw-bridge-template: example_ping failed: ${message}`);
            return {
              content: [
                {
                  type: "text",
                  text: `Error executing example_ping: ${message}`
                }
              ]
            };
          }
        }
      });

      api.registerTool({
        name: "example_echo",
        description: "Calls MCP tool example_echo and returns the normalized text.",
        parameters: ExampleEchoParamsSchema,
        async execute(_toolCallId, params: ExampleEchoParams) {
          const text = params.text.trim();

          try {
            const content = await client.callExampleEcho(text);
            return {
              content: [
                {
                  type: "text",
                  text: content
                }
              ]
            };
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            api.logger.error?.(`mcp-openclaw-bridge-template: example_echo failed: ${message}`);
            return {
              content: [
                {
                  type: "text",
                  text: `Error executing example_echo: ${message}`
                }
              ]
            };
          }
        }
      });
    }
  };
}

function defaultClientFactory(args: { pluginConfig: unknown; logger: PluginLogger }): BridgeClient {
  const bridgeConfig = readBridgeConfig(args.pluginConfig);
  return new TemplateMcpClient(bridgeConfig, args.logger);
}

export default createPluginEntry();
