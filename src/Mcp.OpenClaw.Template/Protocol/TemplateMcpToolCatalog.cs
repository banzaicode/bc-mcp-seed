using System.Text.Json;

namespace Mcp.OpenClaw.Template.Protocol;

public sealed class TemplateMcpToolCatalog : IMcpToolCatalog
{
    private const string ExamplePingTool = "example_ping";
    private const string ExampleEchoTool = "example_echo";

    private static readonly IReadOnlyList<McpToolDefinition> Tools =
    [
        new McpToolDefinition(
            Name: ExamplePingTool,
            Description: "Returns a simple liveness response.",
            InputSchema: new
            {
                type = "object",
                properties = new { },
                additionalProperties = false
            }),
        new McpToolDefinition(
            Name: ExampleEchoTool,
            Description: "Returns the normalized text sent in params.text.",
            InputSchema: new
            {
                type = "object",
                properties = new
                {
                    text = new
                    {
                        type = "string",
                        description = "Text to echo back after normalization (trim and newline normalization)."
                    }
                },
                required = new[] { "text" },
                additionalProperties = false
            })
    ];

    public IReadOnlyList<McpToolDefinition> GetTools() => Tools;

    public Task<McpToolCallResult> CallToolAsync(string name, JsonElement arguments, CancellationToken cancellationToken)
    {
        if (string.Equals(name, ExamplePingTool, StringComparison.Ordinal))
        {
            return Task.FromResult(HandleExamplePing(arguments));
        }

        if (string.Equals(name, ExampleEchoTool, StringComparison.Ordinal))
        {
            return Task.FromResult(HandleExampleEcho(arguments));
        }

        return Task.FromResult(new McpToolCallResult($"Tool not registered: {name}", true));
    }

    private static McpToolCallResult HandleExamplePing(JsonElement arguments)
    {
        if (arguments.ValueKind != JsonValueKind.Object)
        {
            return new McpToolCallResult("Invalid params for example_ping. Expected an object.", true);
        }

        if (arguments.EnumerateObject().Any())
        {
            return new McpToolCallResult("Invalid params for example_ping. This tool does not accept arguments.", true);
        }

        return new McpToolCallResult("pong");
    }

    private static McpToolCallResult HandleExampleEcho(JsonElement arguments)
    {
        if (arguments.ValueKind != JsonValueKind.Object)
        {
            return new McpToolCallResult("Invalid params for example_echo. Expected an object.", true);
        }

        if (!arguments.TryGetProperty("text", out var textElement) || textElement.ValueKind != JsonValueKind.String)
        {
            return new McpToolCallResult("Invalid params for example_echo. Required: text (string).", true);
        }

        var rawText = textElement.GetString();
        if (string.IsNullOrWhiteSpace(rawText))
        {
            return new McpToolCallResult("Invalid params for example_echo. Required: text (non-empty string).", true);
        }

        var normalized = NormalizeText(rawText);
        return new McpToolCallResult(normalized);
    }

    private static string NormalizeText(string value)
    {
        return value
            .Replace("\r\n", "\n", StringComparison.Ordinal)
            .Replace('\r', '\n')
            .Trim();
    }
}
