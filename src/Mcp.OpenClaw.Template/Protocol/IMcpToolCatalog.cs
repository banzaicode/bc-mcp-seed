using System.Text.Json;

namespace Mcp.OpenClaw.Template.Protocol;

public interface IMcpToolCatalog
{
    IReadOnlyList<McpToolDefinition> GetTools();
    Task<McpToolCallResult> CallToolAsync(string name, JsonElement arguments, CancellationToken cancellationToken);
}
