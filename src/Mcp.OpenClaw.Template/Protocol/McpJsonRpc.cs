using System.Text.Json;

namespace Mcp.OpenClaw.Template.Protocol;

public static class McpJsonRpc
{
    public static object? ReadId(JsonElement message)
    {
        if (!message.TryGetProperty("id", out var id))
        {
            return null;
        }

        return id.ValueKind switch
        {
            JsonValueKind.String => id.GetString(),
            JsonValueKind.Number => id.TryGetInt64(out var asLong) ? asLong : id.GetDouble(),
            JsonValueKind.Null => null,
            _ => id.GetRawText()
        };
    }

    public static JsonDocument CreateResult(object? id, object result)
    {
        return JsonSerializer.SerializeToDocument(new
        {
            jsonrpc = "2.0",
            id,
            result
        });
    }

    public static JsonDocument CreateError(object? id, int code, string message)
    {
        return JsonSerializer.SerializeToDocument(new
        {
            jsonrpc = "2.0",
            id,
            error = new
            {
                code,
                message
            }
        });
    }
}
