# Contexto del chasis

## Modulo de agentes

El paquete se llama chasis-fastify-agent-ia. Los agentes siguen el contrato
IAgent.run(input, context) y se registran por agentId en AgentRegistry.
AgentRunnerService vive en infraestructure/services y despacha al registro;
AgentConfigService valida la configuracion y resuelve proveedor y modelo por rol.
Cada agente construye su propia instancia Strands 1.25, herramientas y hooks.
La fabrica compartida solo recibe opciones; no selecciona politicas por rol.
InsightsBusinessAgent es el agente principal: genera SQL, utiliza execute_sql
y responde en lenguaje natural en un mismo bucle. Declara herramientas, hooks
y guardrails. Los prompts estan en espanol. El grafo de ejemplo se conserva.
El chat actual despacha por ProcessBusinessQuestionUseCase incluso si se elige
otro agente. Un caso de uso distinto puede depender de IAgentRunnerService;
debe implementarse y conectar explicitamente las capacidades de chat requeridas.
ChatUseCase mantiene propiedad, historial y consumo en PostgreSQL. Las rutas
aceptan agentId opcional; no aceptar identidad, historial ni credenciales del
cliente. La documentacion de detalle esta en docs/data/reference-alignment.md.
El CRUD de chats usa ChatPrismaRepository; la finalización usa AgentExecutionPrismaRepository. SQL directo se reserva para la
herramienta execute_sql y para operadores vectoriales no soportados por Prisma.
AgentExecutionPrismaRepository reserva un turno por sesion antes de leer historial,
aplica idempotencia por requestId y guarda intentos y uso incluso si fallan.
El cierre exitoso y el intercambio se guardan en una transaccion. Los contratos
de casos de uso son interfaces explicitas y los errores usan DomainErrors.
Los hooks emiten thinking, tool_started y tool_finished por SSE; no envian SQL,
filas ni razonamiento interno. El observador de uso es independiente de esos hooks.
Ver docs/data/executions.md y docs/agents/crear-agente.md.

## Propósito

API base reutilizable para distintos dominios de negocio. Incluye usuarios, autenticacion y health.

## Stack real

| Área | Decisión actual |
| --- | --- |
| Runtime | Node.js + TypeScript 5, modo estricto |
| HTTP | Fastify 5; prefijo `/chasis-agent`; versión `/v1` |
| DI | Awilix, `InjectionMode.CLASSIC`, scope por petición |
| Persistencia | Prisma 7 con PostgreSQL 15 y pgvector en Compose |
| Validación y docs | Zod + `@fastify/type-provider-zod`; Swagger UI en `/docs` |
| Seguridad | JWT y scopes mediante hooks Fastify |
| Observabilidad | Winston |
| Pruebas | Vitest, `app.inject()`, cobertura V8 y Stryker |
| Compatibilidad | UTF-8 y finales de línea LF definidos por `.gitattributes` y `.editorconfig` |

## Árbol de código

```text
src/
  domain/           Entidades, errores, excepciones y puertos
  application/      DTOs y casos de uso
  infraestructure/  Adaptadores agrupados por limite tecnico
    adapters/       Integraciones externas
    agents/         Strands 1.25.0: agentes, modelos, prompts, tools, hooks y conocimiento
    controllers/    Plugins Fastify HTTP (endpoints + handlers), indice por version
    hooks/          Hooks Fastify transversales
    plugins/        Plugins Fastify transversales
    http/           Cliente HTTP de salida
    database/       Cliente Prisma, pool legacy, plugins de persistencia y repositorios
    logger/         Winston
    schemas/        Contratos Zod/OpenAPI
    security/       Adaptadores de autenticación JWT
    services/       Servicios técnicos aún no agrupados en otro adaptador
  config/           Entorno y composición Awilix
  generated/prisma/ Cliente Prisma generado; no editar manualmente
  server.ts         Ensamblaje de Fastify
  main.ts           Bootstrap y apagado
test/               Espejo de pruebas por capa
```

## Convenciones vigentes

- Nombres de archivos: `kebab-case`, con sufijos `.entity.ts`, `.usecase.ts`, `.interface.ts`, `.repository.ts`, `.controller.ts`, `.schema.ts` y `.spec.ts`.
- Los casos de uso exponen `execute(...)` y sus contratos están en `src/application/interfaces/`.
- Los repositorios reciben/devuelven entidades de dominio, no DTOs HTTP.
- `UserPrismaRepository` es la implementación activa de usuarios y usa `src/infraestructure/database/prisma.ts`.
- El esquema Prisma se compone desde `prisma/schema.prisma` y `prisma/models/*.prisma`, con migraciones en `prisma/migrations/` y configuración en `prisma.config.ts`.
- El error handler global convierte `DomainException` a `{ code, message }`; la validación Zod responde 422 con `VALIDATION_ERROR`.
- Las rutas Fastify registran schemas Zod para validación, serialización y OpenAPI.
- Cada controller HTTP es un plugin `FastifyPluginAsyncZod`; `controllers/v1/index.ts` solo agrupa controllers por version. Hooks/plugins Fastify viven en sus directorios raiz; plugins no Fastify pertenecen a su adaptador tecnico.

## Límites y decisiones pendientes

- Las reglas del producto no forman parte del chasis: cada agregado nuevo debe tener una especificación antes de implementarse.
- No asumir unidades, fórmulas, vigencias, idempotencia ni políticas de reverso sin especificación aprobada.
- `JWT_SECRET` y `DATABASE_URL` son obligatorios: la aplicación falla al iniciar si falta alguno o está vacío; no hay fallback para `JWT_SECRET`.

- Compose suministra los binarios de pgvector, no prepara las tablas. Arranque y pipelines no ejecutan migraciones ni semillas.
- Las definiciones de pipelines están comentadas. Sus pasos originales y requisitos de Railway y Sonar se describen en [CI/CD](ci-cd/pipelines.md); no están activos actualmente.
- La fuente funcional es [docs/main.md](../docs/main.md); el inicio se explica en [puesta en marcha](../docs/operations/puesta-en-marcha.md). Las reglas de runtime están en [instrucciones de agentes](instructions/runtime-agents.instructions.md).

