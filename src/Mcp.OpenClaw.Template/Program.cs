using Mcp.OpenClaw.Template;
using Mcp.OpenClaw.Template.Protocol;

var toolCatalog = new TemplateMcpToolCatalog();
var requestHandler = new McpRequestHandler(toolCatalog);
var server = new McpStdioServer(requestHandler);
var worker = new McpWorker(server);

using var cts = new CancellationTokenSource();
Console.CancelKeyPress += (_, args) =>
{
    args.Cancel = true;
    cts.Cancel();
};

await worker.RunAsync(cts.Token);
