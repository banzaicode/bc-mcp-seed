# AGENTS.md

## Proposito
Este repositorio define una base reutilizable para un servidor MCP por stdio y un bridge plugin para OpenClaw. Este archivo establece el comportamiento esperado de cualquier agente que trabaje aqui.

## Acuerdos de Trabajo (Mandatorios)
- Build y test en verde son condicion bloqueante para aceptar cualquier cambio.
- Si el baseline esta en rojo, no se avanza con nuevas features hasta recuperarlo.
- La documentacion del repositorio (README, docs, specs, AGENTS) se mantiene en espanol.
- Mantener cambios pequenos, reversibles y con alcance claro.
- Commits con formato `type : description` en ingles.

## Contexto Tecnico Actual
- Runtime principal: .NET 8.
- Solucion: `Mcp.OpenClaw.Template.sln`.
- Entrada MCP: `src/Mcp.OpenClaw.Template/Program.cs`.
- Protocolo MCP: JSON-RPC por stdio con frames `Content-Length`.
- Tools de ejemplo MCP: `example_ping` y `example_echo`.
- Bridge plugin: `openclaw-bridge/` (TypeScript).
- Deploy separado:
  - `.github/workflows/deploy.yml`
  - `.github/workflows/deploy-openclaw-plugin.yml`

## Modo de Trabajo para Agentes
- Priorizar implementaciones minimas que cumplan criterios de aceptacion.
- Evitar refactors amplios mezclados con cambios funcionales.
- Toda mejora relevante debe estar respaldada por una spec en `docs/specs/`.
- Mantener README y docs actualizados cuando cambie comportamiento operativo.
- No asumir configuraciones del host: documentar defaults y opcionales.

## Flujo Obligatorio
1. Leer spec activa y archivos afectados.
2. Implementar el cambio minimo necesario.
3. Agregar o actualizar tests relevantes.
4. Ejecutar validaciones locales.
5. Actualizar documentacion impactada.
6. Dejar explicito lo que queda fuera de alcance.

## Restricciones
- No editar archivos generados (`**/obj/**`, `**/bin/**`, `artifacts/**`, `node_modules/**`).
- No incluir secretos ni valores reales en codigo o docs.
- No loguear informacion sensible.
- No introducir dependencias nuevas sin necesidad clara y justificada.
- No acoplar el template a dominios especificos.

## Convencion de Specs
- Carpeta: `docs/specs/`
- Nombre: `SPEC-XXX-<tema-en-kebab-case>.md`
- Secciones minimas:
  - Estado
  - Contexto
  - Objetivo
  - Alcance
  - Criterios de aceptacion
  - Plan
  - Riesgos
  - Rollback

## Validacion Minima
```bash
dotnet restore
dotnet build --configuration Release --no-restore
dotnet test --configuration Release --no-build
npm run typecheck --prefix openclaw-bridge
npm test --prefix openclaw-bridge
```

## Definition of Done
- Criterios de aceptacion cumplidos.
- Build y tests en verde (.NET y bridge plugin).
- Sin regresiones conocidas en el comportamiento actual.
- Documentacion y specs actualizadas.
