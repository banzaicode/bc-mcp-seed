using System.Text;
using System.Text.Json;
using Mcp.OpenClaw.Template.Protocol;

namespace Mcp.OpenClaw.Template.Tests;

public sealed class McpStdioServerTests
{
    [Fact(DisplayName = "McpStdioServer writes initialize response for valid frame")]
    public async Task RunAsyncWritesInitializeResponseForValidFrame()
    {
        var request = """{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}""";
        await using var input = new MemoryStream(BuildFrame(request));
        await using var output = new MemoryStream();

        var server = CreateServer(input, output);
        await server.RunAsync(CancellationToken.None);

        var payloads = ExtractResponsePayloads(output.ToArray());
        var payload = Assert.Single(payloads);
        using var response = JsonDocument.Parse(payload);

        Assert.Equal("2.0", response.RootElement.GetProperty("jsonrpc").GetString());
        Assert.Equal(1, response.RootElement.GetProperty("id").GetInt32());
        Assert.Equal("mcp-openclaw-bridge-template", response.RootElement.GetProperty("result").GetProperty("serverInfo").GetProperty("name").GetString());
    }

    [Fact(DisplayName = "McpStdioServer processes multiple frames sequentially")]
    public async Task RunAsyncProcessesMultipleFramesSequentially()
    {
        var frame1 = BuildFrame("""{"jsonrpc":"2.0","id":11,"method":"ping"}""");
        var frame2 = BuildFrame("""{"jsonrpc":"2.0","id":12,"method":"ping"}""");
        await using var input = new MemoryStream([.. frame1, .. frame2]);
        await using var output = new MemoryStream();

        var server = CreateServer(input, output);
        await server.RunAsync(CancellationToken.None);

        var payloads = ExtractResponsePayloads(output.ToArray());
        Assert.Equal(2, payloads.Count);

        using var response1 = JsonDocument.Parse(payloads[0]);
        using var response2 = JsonDocument.Parse(payloads[1]);
        Assert.Equal(11, response1.RootElement.GetProperty("id").GetInt32());
        Assert.Equal(12, response2.RootElement.GetProperty("id").GetInt32());
    }

    [Fact(DisplayName = "McpStdioServer returns parse error when Content-Length is missing")]
    public async Task RunAsyncWritesParseErrorWhenContentLengthIsMissing()
    {
        var malformedFrame = Encoding.ASCII.GetBytes("X-Header: value\r\n\r\n{}");
        await using var input = new MemoryStream(malformedFrame);
        await using var output = new MemoryStream();

        var server = CreateServer(input, output);
        await server.RunAsync(CancellationToken.None);

        var payloads = ExtractResponsePayloads(output.ToArray());
        var payload = Assert.Single(payloads);
        using var response = JsonDocument.Parse(payload);

        var error = response.RootElement.GetProperty("error");
        Assert.Equal(-32700, error.GetProperty("code").GetInt32());
    }

    [Fact(DisplayName = "McpStdioServer returns parse error when payload is invalid JSON")]
    public async Task RunAsyncWritesParseErrorWhenPayloadIsInvalidJson()
    {
        await using var input = new MemoryStream(BuildFrame("{invalid"));
        await using var output = new MemoryStream();

        var server = CreateServer(input, output);
        await server.RunAsync(CancellationToken.None);

        var payloads = ExtractResponsePayloads(output.ToArray());
        var payload = Assert.Single(payloads);
        using var response = JsonDocument.Parse(payload);

        var error = response.RootElement.GetProperty("error");
        Assert.Equal(-32700, error.GetProperty("code").GetInt32());
    }

    [Fact(DisplayName = "McpStdioServer does not answer notifications without id")]
    public async Task RunAsyncDoesNotWriteResponseForNotificationWithoutId()
    {
        var notification = """{"jsonrpc":"2.0","method":"ping"}""";
        await using var input = new MemoryStream(BuildFrame(notification));
        await using var output = new MemoryStream();

        var server = CreateServer(input, output);
        await server.RunAsync(CancellationToken.None);

        Assert.Empty(output.ToArray());
    }

    private static McpStdioServer CreateServer(Stream input, Stream output)
    {
        var handler = new McpRequestHandler(new TemplateMcpToolCatalog());
        return new McpStdioServer(handler, input, output);
    }

    private static byte[] BuildFrame(string json)
    {
        var payload = Encoding.UTF8.GetBytes(json);
        var header = Encoding.ASCII.GetBytes($"Content-Length: {payload.Length}\r\n\r\n");
        return [.. header, .. payload];
    }

    private static List<string> ExtractResponsePayloads(byte[] responseBytes)
    {
        var payloads = new List<string>();
        var offset = 0;

        while (offset < responseBytes.Length)
        {
            var headerEnd = IndexOfCrlfCrlf(responseBytes, offset);
            if (headerEnd < 0)
            {
                throw new InvalidOperationException("Header delimiter not found in MCP response.");
            }

            var headerText = Encoding.ASCII.GetString(responseBytes, offset, headerEnd - offset);
            var contentLengthLine = headerText
                .Split("\r\n", StringSplitOptions.RemoveEmptyEntries)
                .FirstOrDefault(line => line.StartsWith("Content-Length:", StringComparison.OrdinalIgnoreCase));

            if (contentLengthLine is null)
            {
                throw new InvalidOperationException("Content-Length was not found in MCP response.");
            }

            var contentLengthText = contentLengthLine["Content-Length:".Length..].Trim();
            if (!int.TryParse(contentLengthText, out var contentLength) || contentLength < 0)
            {
                throw new InvalidOperationException("Invalid Content-Length in MCP response.");
            }

            offset = headerEnd + 4;
            var payload = Encoding.UTF8.GetString(responseBytes, offset, contentLength);
            payloads.Add(payload);
            offset += contentLength;
        }

        return payloads;
    }

    private static int IndexOfCrlfCrlf(byte[] data, int start)
    {
        for (var i = start; i <= data.Length - 4; i++)
        {
            if (data[i] == '\r' && data[i + 1] == '\n' && data[i + 2] == '\r' && data[i + 3] == '\n')
            {
                return i;
            }
        }

        return -1;
    }
}
