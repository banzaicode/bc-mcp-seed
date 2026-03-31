using Mcp.OpenClaw.Template.Protocol;

namespace Mcp.OpenClaw.Template;

public sealed class McpWorker
{
    private readonly IMcpServer _mcpServer;

    public McpWorker(IMcpServer mcpServer)
    {
        _mcpServer = mcpServer;
    }

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        Console.Error.WriteLine("MCP worker started: mcp-openclaw-bridge-template");
        await _mcpServer.RunAsync(cancellationToken);
        Console.Error.WriteLine("MCP worker stopped: mcp-openclaw-bridge-template");
    }
}
