using System.Text.Json;

namespace Mcp.OpenClaw.Template.Protocol;

public sealed class McpRequestHandler
{
    private const string ServerName = "mcp-openclaw-bridge-template";
    private const string ServerVersion = "0.1.0";
    private const string ProtocolVersion = "2024-11-05";

    private readonly IMcpToolCatalog _toolCatalog;

    public McpRequestHandler(IMcpToolCatalog toolCatalog)
    {
        _toolCatalog = toolCatalog;
    }

    public async Task<JsonDocument?> HandleMessageAsync(JsonElement message, CancellationToken cancellationToken)
    {
        if (message.ValueKind != JsonValueKind.Object)
        {
            return McpJsonRpc.CreateError(null, -32600, "Invalid JSON-RPC request.");
        }

        var id = McpJsonRpc.ReadId(message);
        var hasId = message.TryGetProperty("id", out _);

        if (!message.TryGetProperty("method", out var methodProp) || methodProp.ValueKind != JsonValueKind.String)
        {
            return hasId ? McpJsonRpc.CreateError(id, -32600, "Invalid JSON-RPC request: missing method.") : null;
        }

        var method = methodProp.GetString();
        if (string.IsNullOrWhiteSpace(method))
        {
            return hasId ? McpJsonRpc.CreateError(id, -32600, "Invalid JSON-RPC request: empty method.") : null;
        }

        if (string.Equals(method, "notifications/initialized", StringComparison.Ordinal))
        {
            return null;
        }

        if (!hasId)
        {
            return null;
        }

        return method switch
        {
            "initialize" => HandleInitialize(id),
            "ping" => McpJsonRpc.CreateResult(id, new { }),
            "tools/list" => HandleToolsList(id),
            "tools/call" => await HandleToolsCallAsync(id, message, cancellationToken),
            _ => McpJsonRpc.CreateError(id, -32601, $"Unsupported MCP method: {method}")
        };
    }

    private static JsonDocument HandleInitialize(object? id)
    {
        return McpJsonRpc.CreateResult(id, new
        {
            protocolVersion = ProtocolVersion,
            capabilities = new
            {
                tools = new { }
            },
            serverInfo = new
            {
                name = ServerName,
                version = ServerVersion
            }
        });
    }

    private JsonDocument HandleToolsList(object? id)
    {
        var tools = _toolCatalog
            .GetTools()
            .Select(tool => new
            {
                name = tool.Name,
                description = tool.Description,
                inputSchema = tool.InputSchema
            })
            .ToArray();

        return McpJsonRpc.CreateResult(id, new { tools });
    }

    private async Task<JsonDocument> HandleToolsCallAsync(object? id, JsonElement message, CancellationToken cancellationToken)
    {
        if (!TryReadToolCall(message, out var toolName, out var argumentsJson))
        {
            return McpJsonRpc.CreateError(id, -32602, "tools/call requires params.name (string).");
        }

        JsonDocument argumentsDocument;
        try
        {
            argumentsDocument = JsonDocument.Parse(argumentsJson);
        }
        catch (JsonException)
        {
            return McpJsonRpc.CreateError(id, -32602, "tools/call requires params.arguments as valid JSON.");
        }

        using (argumentsDocument)
        {
            if (argumentsDocument.RootElement.ValueKind != JsonValueKind.Object)
            {
                return McpJsonRpc.CreateError(id, -32602, "tools/call requires params.arguments as a JSON object.");
            }

            var result = await _toolCatalog.CallToolAsync(toolName!, argumentsDocument.RootElement, cancellationToken);

            return McpJsonRpc.CreateResult(id, new
            {
                content = new[]
                {
                    new
                    {
                        type = "text",
                        text = result.Text
                    }
                },
                isError = result.IsError
            });
        }
    }

    private static bool TryReadToolCall(JsonElement message, out string? toolName, out string argumentsJson)
    {
        toolName = null;
        argumentsJson = "{}";

        if (!message.TryGetProperty("params", out var paramsProp) || paramsProp.ValueKind != JsonValueKind.Object)
        {
            return false;
        }

        if (!paramsProp.TryGetProperty("name", out var nameProp) || nameProp.ValueKind != JsonValueKind.String)
        {
            return false;
        }

        toolName = nameProp.GetString();
        if (string.IsNullOrWhiteSpace(toolName))
        {
            return false;
        }

        if (paramsProp.TryGetProperty("arguments", out var argumentsProp))
        {
            argumentsJson = argumentsProp.GetRawText();
        }

        return true;
    }
}
