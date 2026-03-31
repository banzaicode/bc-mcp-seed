# mcp-openclaw-bridge-template

Template conceptual para construir integraciones MCP + OpenClaw con una base desacoplada de dominio.

## Qué incluye

- Servidor MCP por `stdio` (JSON-RPC) en .NET 8.
- Plugin bridge de OpenClaw en TypeScript.
- Tools de ejemplo para extender:
  - `example_ping`
  - `example_echo`

## Arquitectura (alto nivel)

- `src/Mcp.OpenClaw.Template/`:
  implementación del servidor MCP, framing por `Content-Length` y manejo de `tools/list` / `tools/call`.
- `openclaw-bridge/`:
  plugin que registra tools en OpenClaw y delega ejecución al MCP vía stdio.
- `.github/workflows/`:
  pipelines de despliegue desacopladas del runtime local.

## Desarrollo local

Validaciones mínimas:

```bash
dotnet restore Mcp.OpenClaw.Template.sln
dotnet build Mcp.OpenClaw.Template.sln --configuration Release --no-restore
dotnet test Mcp.OpenClaw.Template.sln --configuration Release --no-build
npm run typecheck --prefix openclaw-bridge
npm test --prefix openclaw-bridge
```

## Extensión recomendada

Para agregar nuevas tools:
1. Extender catálogo MCP en `TemplateMcpToolCatalog`.
2. Registrar la tool en `openclaw-bridge/src/index.ts`.
3. Extender cliente MCP en `openclaw-bridge/src/mcp-client.ts`.
4. Cubrir con tests en .NET y plugin.
5. Actualizar docs técnicas y spec.

## Documentación

- `AGENTS.md`: reglas operativas del repositorio.
- `SKILL.md`: playbook experto para implementar MCP + OpenClaw.
- `docs/specs/SPEC-001-bootstrap-template-mcp-openclaw.md`
- `docs/06-openclaw-plugin-bridge.md`

## Política de uso

Este repositorio es público y está disponible como template de GitHub para que otros puedan bootstrapear sus propios proyectos.

Sin embargo:
- Los despliegues oficiales solo están permitidos desde el repositorio canónico: `OWNER/REPO`.
- Forks, mirrors y copias no están autorizados a desplegar en entornos oficiales.
- Las credenciales de producción, entornos e infraestructura nunca se distribuyen a través de este template.
- Quien use este template debe configurar sus propios secretos, infraestructura y destinos de despliegue.

## Nota de seguridad

Si creás un fork o un repositorio desde este template, los workflows de despliegue incluidos aquí son solo ejemplos.
Están intencionalmente restringidos para que el despliegue oficial pueda ejecutarse únicamente desde el repositorio canónico.
