# Patrones de pruebas

## Referencias implementadas

- `test/application/use-cases/chat/chat.usecase.spec.ts`: puertos tipados,
  idempotencia, eventos, uso en fallos, deadline y cancelación.
- `test/infraestructure/database/agent-execution-prisma.repository.spec.ts`:
  filtros de propietario, transacciones, snapshots y rechazo de respuestas tardías.
- `test/infraestructure/agents/progress-usage.spec.ts`: progreso público y consumo.
- `test/infraestructure/agents/agent-construction.spec.ts`: construcción propia,
  herramientas y guardrails. El SDK/modelo se simula en el borde.
- `test/infraestructure/http/server.fastify.spec.ts`: app.inject, JSON, SSE,
  permisos y OpenAPI generado desde schemas.

## Reglas

- Probar una decisión o contrato observable por caso; evitar mocks que reproduzcan
  la implementación. Construir el caso de uso con todos los puertos vigentes.
- Simular Prisma/SDK/pg/HTTP en el borde y verificar resultados y efectos relevantes.
- Para SQL, comprobar AST permitido, lectura restringida y parámetros donde
  corresponda; no aceptar ampliar tablas o ejecutar texto arbitrario.
- Para auth/scopes, cubrir token ausente, inválido, scope insuficiente y éxito.
- Para HTTP, crear un servidor por prueba, cerrarlo y restaurar registros Awilix
  reemplazados. No conectar una base para verificar rutas mediante app.inject.
- Para tiempo y cancelación, limpiar timers; una observación visual fallida no
  debe romper el flujo ni impedir persistencia.
- No introducir `any` en código o tests nuevos. No escribir tests que solo
  repitan constantes o cambios reversibles de formato.

Las convenciones completas están en la skill local
[vitest-backend](../skills/vitest-backend/SKILL.md). Las verificaciones contra una
base y proveedor reales requieren un entorno separado y una solicitud que las autorice.

