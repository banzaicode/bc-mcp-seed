# OpenClaw Plugin Bridge (`openclaw-bridge`)

## Objetivo

Exponer tools en OpenClaw y delegar ejecución a un MCP por `stdio` con protocolo JSON-RPC.

Plugin ID:
- `mcp-openclaw-bridge-template`

Tools expuestas:
- `example_ping`
- `example_echo`

## Contrato de tools

### `example_ping`

- Entrada:
  - sin parámetros
- Delegación MCP:
  - `tools/call` con `name: "example_ping"` y `arguments: {}`
- Salida esperada:
  - texto simple (por ejemplo `pong`)

### `example_echo`

- Entrada:
  - `text` (string requerido)
- Delegación MCP:
  - `tools/call` con `name: "example_echo"` y `arguments: { text }`
- Salida esperada:
  - texto normalizado devuelto por MCP

## Configuración soportada del plugin

- `mcpCommand`
- `mcpArgs`
- `protocolVersion`
- `initializeTimeoutMs`
- `requestTimeoutMs`
- `mcpEnv`

Defaults:
- `mcpCommand`: `/opt/mcp-openclaw-bridge-template/run-mcp-stdio.sh`
- `protocolVersion`: `2024-11-05`
- `initializeTimeoutMs`: `10000`
- `requestTimeoutMs`: `20000`

## Deploy manual

1. Ejecutar workflow `deploy-openclaw-plugin` con `apply_openclaw_commands=false`.
   - El workflow delega la operación al módulo externo `modules/mcp/seed/deploy-openclaw-plugin.sh` en `bc-mcp-infra`.
2. En VPS:
   - `openclaw plugins install -l <OPENCLAW_PLUGIN_DEPLOY_DIR>`
   - `openclaw plugins enable mcp-openclaw-bridge-template`
3. Configurar `mcpCommand` en `openclaw.json`.
4. Reiniciar gateway:
   - `openclaw gateway restart`
5. Verificar estado:
   - `openclaw plugins doctor`

## Deploy automático

Ejecutar workflow `deploy-openclaw-plugin` con `apply_openclaw_commands=true`.

El script externo de infra intenta:
- resolver `OPENCLAW_CLI_BIN` de forma robusta (PATH + rutas comunes + ruta absoluta),
- instalar/habilitar plugin,
- escribir `plugins.entries.<id>.config.mcpCommand` en `openclaw.json`,
- reiniciar gateway.

## Ejemplo final de `openclaw.json`

```json
{
  "plugins": {
    "entries": {
      "mcp-openclaw-bridge-template": {
        "enabled": true,
        "config": {
          "mcpCommand": "/opt/mcp-openclaw-bridge-template/run-mcp-stdio.sh",
          "protocolVersion": "2024-11-05",
          "initializeTimeoutMs": 10000,
          "requestTimeoutMs": 20000
        }
      }
    }
  }
}
```
