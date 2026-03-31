# SPEC-001 Bootstrap Template MCP + OpenClaw

## Estado
Completada (2026-03-30)

## Contexto
Este repositorio necesita una base reutilizable que permita construir servidores MCP por `stdio` y exponerlos en OpenClaw mediante un plugin bridge desacoplado de cualquier dominio específico.

## Objetivo
Construir un template genérico llamado `mcp-openclaw-bridge-template` con:
- Servidor MCP (.NET 8) por `stdio` usando JSON-RPC.
- Plugin bridge OpenClaw que delega herramientas vía `tools/call`.
- Deploy separado para MCP y plugin.
- Tests y documentación operativa para uso en VPS.

## Alcance
Incluye:
- MCP con tools de ejemplo: `example_ping`, `example_echo`.
- Plugin OpenClaw en `openclaw-bridge/` con configuración parametrizable.
- Workflows separados para deploy de MCP y plugin.
- Documentación de quickstart, deploy y ejemplo de `openclaw.json`.

No incluye:
- Integraciones de dominio (Gmail u otros proveedores).
- Secretos reales, credenciales o configuraciones productivas sensibles.

## Criterios de aceptación
- Build/test en verde para MCP y plugin.
- `example_ping` y `example_echo` funcionando por stdio.
- Plugin OpenClaw invoca tools MCP por stdio.
- Deploy MCP y deploy plugin independientes.
- Cero acoplamientos funcionales a Gmail o naming del repo fuente.

## Plan
1. Scaffold de solución .NET 8 MCP por stdio.
2. Implementación de catálogo de tools y request handler JSON-RPC.
3. Scaffold del plugin OpenClaw y cliente stdio MCP.
4. Workflows de deploy separados y wrapper runtime.
5. Pruebas unitarias e integración ligera con fake MCP.
6. Documentación y cierre de SPEC.

## Resultados
- Se implementó MCP stdio (.NET 8) con framing `Content-Length` y métodos:
  - `initialize`
  - `ping`
  - `tools/list`
  - `tools/call`
  - `notifications/initialized` (sin respuesta)
- Se implementó catálogo genérico de tools:
  - `example_ping`
  - `example_echo`
- Se implementó plugin bridge OpenClaw en `openclaw-bridge/`:
  - config (`mcpCommand`, `mcpArgs`, `protocolVersion`, `initializeTimeoutMs`, `requestTimeoutMs`, `mcpEnv`)
  - cliente stdio MCP
  - registro de tools `example_ping` y `example_echo`
- Se agregaron workflows separados:
  - `.github/workflows/deploy.yml` (MCP) delegando lógica operativa al módulo `modules/mcp/seed/deploy-mcp.sh` en `bc-mcp-infra`
  - `.github/workflows/deploy-openclaw-plugin.yml` (plugin) delegando lógica operativa al módulo `modules/mcp/seed/deploy-openclaw-plugin.sh` en `bc-mcp-infra`
- Se agregó wrapper `run-mcp-stdio.sh`.
- Se agregó documentación operativa:
  - `README.md`
  - `docs/06-openclaw-plugin-bridge.md`

## Validación ejecutada
- `dotnet restore Mcp.OpenClaw.Template.sln`: OK
- `dotnet build Mcp.OpenClaw.Template.sln --configuration Release --no-restore`: OK
- `dotnet test Mcp.OpenClaw.Template.sln --configuration Release --no-build`: OK (11 tests)
- `npm run typecheck --prefix openclaw-bridge`: OK
- `npm test --prefix openclaw-bridge`: OK (13 tests)
- Barrido de desacople:
  - comando `rg` de validación ejecutado sobre el repositorio (excluyendo `obj/` y `bin/`)
  - resultado: sin coincidencias

## Riesgos
- Diferencias de entorno entre local y VPS para `systemd --user`.
- Timeouts de inicialización/requests no ajustados para hosts lentos.
- Drift de configuración en `openclaw.json` si se aplica manualmente.

## Rollback
- Revertir commits por etapa (docs/feat/chore/test/docs).
- Deshabilitar workflows de deploy vía branch protection o revert.
- Restaurar versión previa del plugin/mcp service con artefactos ya publicados.
