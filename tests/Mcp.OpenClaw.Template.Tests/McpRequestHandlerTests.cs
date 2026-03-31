using System.Text.Json;
using Mcp.OpenClaw.Template.Protocol;

namespace Mcp.OpenClaw.Template.Tests;

public sealed class McpRequestHandlerTests
{
    [Fact(DisplayName = "initialize returns MCP server metadata")]
    public async Task InitializeReturnsServerMetadata()
    {
        var sut = CreateSut();
        using var response = await SendAsync(sut, """{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}""");

        Assert.NotNull(response);
        Assert.Equal("2.0", response!.RootElement.GetProperty("jsonrpc").GetString());
        Assert.Equal(1, response.RootElement.GetProperty("id").GetInt32());

        var result = response.RootElement.GetProperty("result");
        Assert.Equal("2024-11-05", result.GetProperty("protocolVersion").GetString());
        Assert.Equal("mcp-openclaw-bridge-template", result.GetProperty("serverInfo").GetProperty("name").GetString());
    }

    [Fact(DisplayName = "tools/list returns example tools")]
    public async Task ToolsListReturnsExampleTools()
    {
        var sut = CreateSut();
        using var response = await SendAsync(sut, """{"jsonrpc":"2.0","id":"abc","method":"tools/list"}""");

        Assert.NotNull(response);
        var tools = response!.RootElement.GetProperty("result").GetProperty("tools");
        Assert.Equal(2, tools.GetArrayLength());
        Assert.Equal("example_ping", tools[0].GetProperty("name").GetString());
        Assert.Equal("example_echo", tools[1].GetProperty("name").GetString());
    }

    [Fact(DisplayName = "notifications/initialized returns no response")]
    public async Task InitializedNotificationReturnsNoResponse()
    {
        var sut = CreateSut();
        using var request = JsonDocument.Parse("""{"jsonrpc":"2.0","method":"notifications/initialized"}""");

        var response = await sut.HandleMessageAsync(request.RootElement, CancellationToken.None);

        Assert.Null(response);
    }

    [Fact(DisplayName = "tools/call without params.name returns invalid params")]
    public async Task ToolsCallWithoutNameReturnsInvalidParams()
    {
        var sut = CreateSut();
        using var response = await SendAsync(sut, """{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"arguments":{}}}""");

        Assert.NotNull(response);
        var error = response!.RootElement.GetProperty("error");
        Assert.Equal(-32602, error.GetProperty("code").GetInt32());
    }

    [Fact(DisplayName = "tools/call for example_echo returns normalized text")]
    public async Task ToolsCallEchoReturnsNormalizedText()
    {
        var sut = CreateSut();
        using var response = await SendAsync(
            sut,
            """{"jsonrpc":"2.0","id":"id-1","method":"tools/call","params":{"name":"example_echo","arguments":{"text":"  hello\r\n"}}}""");

        Assert.NotNull(response);
        var result = response!.RootElement.GetProperty("result");
        Assert.False(result.GetProperty("isError").GetBoolean());
        var content = result.GetProperty("content");
        Assert.Equal("text", content[0].GetProperty("type").GetString());
        Assert.Equal("hello", content[0].GetProperty("text").GetString());
    }

    [Fact(DisplayName = "tools/call unknown tool returns isError=true")]
    public async Task ToolsCallUnknownToolReturnsErrorFlag()
    {
        var sut = CreateSut();
        using var response = await SendAsync(
            sut,
            """{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"unknown_tool","arguments":{}}}""");

        Assert.NotNull(response);
        var result = response!.RootElement.GetProperty("result");
        Assert.True(result.GetProperty("isError").GetBoolean());
    }

    private static McpRequestHandler CreateSut()
    {
        return new McpRequestHandler(new TemplateMcpToolCatalog());
    }

    private static async Task<JsonDocument?> SendAsync(McpRequestHandler sut, string requestJson)
    {
        using var request = JsonDocument.Parse(requestJson);
        return await sut.HandleMessageAsync(request.RootElement, CancellationToken.None);
    }
}
