# SKILL.md

## Objetivo
Este archivo define el modo experto para cualquier agente que trabaje en este repositorio sobre:
- servidor MCP por stdio (JSON-RPC) en .NET 8,
- plugin bridge de OpenClaw en TypeScript,
- despliegue desacoplado via modulo externo en `bc-mcp-infra`.

Este playbook complementa `AGENTS.md` y es mandatorio para diseno, implementacion, testing y documentacion.

## Alcance
Aplica a cambios en:
- `src/Mcp.OpenClaw.Template/**`
- `tests/Mcp.OpenClaw.Template.Tests/**`
- `openclaw-bridge/**`
- `.github/workflows/deploy.yml`
- `.github/workflows/deploy-openclaw-plugin.yml`
- `docs/**`

## Fuentes de verdad (obligatorias)
Antes de cambios funcionales, validar estado actual de especificaciones y toolchains en fuentes primarias.

- MCP spec oficial (JSON-RPC, lifecycle, tools):
  - `https://modelcontextprotocol.io/specification`
  - `https://github.com/modelcontextprotocol/specification`
- .NET 8 (runtime, SDK, host, System.Text.Json):
  - `https://learn.microsoft.com/dotnet/`
- OpenClaw plugin runtime y CLI (plugins/gateway/config):
  - documentacion oficial y repositorio oficial de OpenClaw usados por el equipo

Si hay cambios de version o comportamiento, reflejar el impacto en codigo, tests y docs en el mismo PR.

## Reglas de trabajo experto
- Mantener compatibilidad con protocolo MCP `2024-11-05` salvo decision explicita en spec.
- Mantener contrato de tools de ejemplo:
  - `example_ping`
  - `example_echo`
- No introducir acoplamientos de dominio.
- No embebar secretos ni rutas sensibles fuera de defaults documentados.
- Cambios pequenos, reversibles y con commit message `type : description`.
- Si un cambio toca contrato MCP o plugin config, actualizar tests y docs en el mismo cambio.

## Mapa tecnico rapido
- Entry point MCP:
  - `src/Mcp.OpenClaw.Template/Program.cs`
- Framing stdio:
  - `src/Mcp.OpenClaw.Template/Protocol/McpStdioServer.cs`
- Dispatch JSON-RPC:
  - `src/Mcp.OpenClaw.Template/Protocol/McpRequestHandler.cs`
- Catalogo de tools:
  - `src/Mcp.OpenClaw.Template/Protocol/TemplateMcpToolCatalog.cs`
- Plugin entry:
  - `openclaw-bridge/src/index.ts`
- Plugin config normalization:
  - `openclaw-bridge/src/config.ts`
- MCP stdio client del plugin:
  - `openclaw-bridge/src/mcp-client.ts`
- Deploy delegados a infra:
  - `.github/workflows/deploy.yml`
  - `.github/workflows/deploy-openclaw-plugin.yml`
  - `bc-mcp-infra/modules/mcp/seed/deploy-mcp.sh`
  - `bc-mcp-infra/modules/mcp/seed/deploy-openclaw-plugin.sh`

## Contrato MCP que no se rompe
El servidor debe seguir respondiendo por JSON-RPC 2.0 en stdio con `Content-Length`.

Metodos soportados:
- `initialize`
- `ping`
- `tools/list`
- `tools/call`
- `notifications/initialized` (notification, sin respuesta)

Respuestas esperadas:
- `initialize.result.protocolVersion` debe reflejar el protocolo soportado.
- `tools/list` devuelve tools con `name`, `description`, `inputSchema`.
- `tools/call` devuelve `content[]` textual y `isError`.

Errores JSON-RPC:
- `-32700` parse error
- `-32600` invalid request
- `-32601` method not found
- `-32602` invalid params
- `-32603` internal error

## Contrato plugin OpenClaw que no se rompe
Plugin id:
- `mcp-openclaw-bridge-template`

Tools registradas:
- `example_ping`
- `example_echo`

Config soportada:
- `mcpCommand`
- `mcpArgs`
- `protocolVersion`
- `initializeTimeoutMs`
- `requestTimeoutMs`
- `mcpEnv`

Env fallback soportado:
- `MCP_OPENCLAW_TEMPLATE_COMMAND`
- `MCP_OPENCLAW_TEMPLATE_ARGS`
- `MCP_OPENCLAW_TEMPLATE_PROTOCOL_VERSION`
- `MCP_OPENCLAW_TEMPLATE_INITIALIZE_TIMEOUT_MS`
- `MCP_OPENCLAW_TEMPLATE_REQUEST_TIMEOUT_MS`

Reglas cliente stdio del plugin:
- Inicializa MCP en cada llamada de tool.
- Aplica timeout de initialize y request.
- Advierte en mismatch de `protocolVersion`, no falla por eso.
- Convierte errores MCP en mensaje controlado para OpenClaw.

## Flujo experto para agregar una nueva tool
1. MCP catalogo:
- agregar `McpToolDefinition` en `TemplateMcpToolCatalog`.
- implementar validacion de args y respuesta textual controlada.

2. MCP tests:
- cubrir `tools/list` y `tools/call` (caso ok + caso error de params).

3. Plugin runtime:
- registrar tool en `openclaw-bridge/src/index.ts` con schema TypeBox.
- extender `TemplateMcpClient` con metodo dedicado para la tool.

4. Plugin tests:
- test de registro y ejecucion en `index.test.ts`.
- test de cliente stdio en `mcp-client.test.ts` (usar fake MCP).

5. Docs:
- actualizar `docs/06-openclaw-plugin-bridge.md` y `README.md`.

6. Deploy:
- si cambia operativa de deploy, cambiar primero `bc-mcp-infra` y luego solo el wiring en workflows de seed.

## Reglas de deploy (arquitectura actual)
- Este repo no debe contener logica operativa detallada de deploy.
- Workflows solo validan config y delegan a scripts de infra.
- Variables de entorno de deploy viven en GitHub Environments.
- Secrets en workflows:
  - `DEPLOY_SSH_PRIVATE_KEY`
  - `DEPLOY_SSH_KNOWN_HOSTS`
  - `INFRA_REPO_READ_TOKEN`

## Checklist de validacion obligatoria
Ejecutar siempre antes de cerrar un cambio funcional:

```bash
dotnet restore Mcp.OpenClaw.Template.sln
dotnet build Mcp.OpenClaw.Template.sln --configuration Release --no-restore
dotnet test Mcp.OpenClaw.Template.sln --configuration Release --no-build
npm run typecheck --prefix openclaw-bridge
npm test --prefix openclaw-bridge
```

Checklist de desacople:

```bash
rg -n "<legacy-term-1>|<legacy-term-2>|<legacy-term-3>" . --glob '!**/obj/**' --glob '!**/bin/**'
```

El resultado de desacople debe estar vacio para runtime y docs operativas.

## Criterios de aceptacion por PR
- Build/test en verde para .NET y plugin.
- Contratos MCP y plugin preservados o versionados con spec.
- Workflows de deploy siguen delegando a infra.
- README/docs/spec actualizados si cambia comportamiento.
- Sin secretos y sin acoplamientos de dominio.

## Anti-patrones (prohibidos)
- Mezclar refactor grande con cambio funcional en un solo commit.
- Cambiar protocolo MCP sin actualizar tests/documentacion.
- Duplicar logica de deploy en `bc-mcp-seed`.
- Agregar dependencias sin justificar en spec o descripcion tecnica.
- Romper schemas (`inputSchema` MCP o `configSchema` plugin) sin plan de migracion.

## Plantilla minima de plan de trabajo
Usar este orden:
1. Contexto y supuestos.
2. Cambios en MCP.
3. Cambios en plugin.
4. Cambios en tests.
5. Cambios en docs.
6. Validaciones ejecutadas.
7. Riesgos y rollback.

## Nota de actualizacion tecnica
Cuando una decision dependa de versiones o comportamiento reciente:
- confirmar primero en fuentes oficiales,
- citar fecha de verificacion en la descripcion del PR,
- evitar asumir que una recomendacion antigua sigue vigente.
