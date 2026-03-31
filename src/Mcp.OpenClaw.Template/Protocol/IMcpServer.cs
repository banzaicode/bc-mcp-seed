namespace Mcp.OpenClaw.Template.Protocol;

public interface IMcpServer
{
    Task RunAsync(CancellationToken cancellationToken);
}
