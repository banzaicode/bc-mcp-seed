using System.Text;
using System.Text.Json;

namespace Mcp.OpenClaw.Template.Protocol;

public sealed class McpStdioServer : IMcpServer
{
    private readonly McpRequestHandler _requestHandler;
    private readonly Stream _input;
    private readonly Stream _output;

    public McpStdioServer(McpRequestHandler requestHandler)
        : this(requestHandler, Console.OpenStandardInput(), Console.OpenStandardOutput())
    {
    }

    internal McpStdioServer(McpRequestHandler requestHandler, Stream input, Stream output)
    {
        _requestHandler = requestHandler;
        _input = input;
        _output = output;
    }

    public async Task RunAsync(CancellationToken cancellationToken)
    {
        while (!cancellationToken.IsCancellationRequested)
        {
            byte[]? payload;
            try
            {
                payload = await ReadFrameAsync(cancellationToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
            catch
            {
                await WriteResponseAsync(McpJsonRpc.CreateError(null, -32700, "Invalid MCP frame."), cancellationToken);
                continue;
            }

            if (payload is null)
            {
                break;
            }

            using var requestDocument = TryParseJson(payload);
            if (requestDocument is null)
            {
                await WriteResponseAsync(McpJsonRpc.CreateError(null, -32700, "Invalid JSON."), cancellationToken);
                continue;
            }

            var requestId = McpJsonRpc.ReadId(requestDocument.RootElement);

            JsonDocument? response;
            try
            {
                response = await _requestHandler.HandleMessageAsync(requestDocument.RootElement, cancellationToken);
            }
            catch
            {
                response = McpJsonRpc.CreateError(requestId, -32603, "Internal MCP error.");
            }

            if (response is null)
            {
                continue;
            }

            using (response)
            {
                await WriteResponseAsync(response, cancellationToken);
            }
        }
    }

    private static JsonDocument? TryParseJson(byte[] payload)
    {
        try
        {
            return JsonDocument.Parse(payload);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    private async Task WriteResponseAsync(JsonDocument response, CancellationToken cancellationToken)
    {
        var json = response.RootElement.GetRawText();
        var payload = Encoding.UTF8.GetBytes(json);
        var header = Encoding.ASCII.GetBytes($"Content-Length: {payload.Length}\r\n\r\n");

        await _output.WriteAsync(header, cancellationToken);
        await _output.WriteAsync(payload, cancellationToken);
        await _output.FlushAsync(cancellationToken);
    }

    private async Task<byte[]?> ReadFrameAsync(CancellationToken cancellationToken)
    {
        var contentLength = -1;

        while (true)
        {
            var line = await ReadLineAsync(cancellationToken);
            if (line is null)
            {
                return null;
            }

            if (line.Length == 0)
            {
                break;
            }

            if (line.StartsWith("Content-Length:", StringComparison.OrdinalIgnoreCase))
            {
                var value = line["Content-Length:".Length..].Trim();
                if (!int.TryParse(value, out contentLength) || contentLength < 0)
                {
                    throw new InvalidOperationException("Invalid Content-Length header.");
                }
            }
        }

        if (contentLength < 0)
        {
            throw new InvalidOperationException("Missing Content-Length header.");
        }

        var payload = new byte[contentLength];
        await ReadExactAsync(payload, cancellationToken);
        return payload;
    }

    private async Task ReadExactAsync(byte[] buffer, CancellationToken cancellationToken)
    {
        var offset = 0;
        while (offset < buffer.Length)
        {
            var bytesRead = await _input.ReadAsync(buffer.AsMemory(offset), cancellationToken);
            if (bytesRead <= 0)
            {
                throw new InvalidOperationException("Unexpected EOF while reading MCP frame.");
            }

            offset += bytesRead;
        }
    }

    private async Task<string?> ReadLineAsync(CancellationToken cancellationToken)
    {
        var bytes = new List<byte>();
        while (true)
        {
            var one = new byte[1];
            var bytesRead = await _input.ReadAsync(one.AsMemory(0, 1), cancellationToken);

            if (bytesRead == 0)
            {
                return bytes.Count == 0 ? null : Encoding.ASCII.GetString(bytes.ToArray()).TrimEnd('\r');
            }

            if (one[0] == '\n')
            {
                break;
            }

            bytes.Add(one[0]);
        }

        return Encoding.ASCII.GetString(bytes.ToArray()).TrimEnd('\r');
    }
}
