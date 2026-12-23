# Caso de uso: Consultar una ejecución

> **Endpoint:** GET `/chasis-agent/v1/chats/:sessionId/executions/:requestId`<br>
> **Versión:** v1

## Descripción y precondiciones

Consulta estado, uso y resultado de un intento. Permite recuperar el resultado
tras cerrar SSE sin iniciar otra generación. Requiere JWT de acceso con scope
`user` y una ejecución dentro de una sesión propia.

## Parámetros de entrada

`Authorization: Bearer <token>`. Ambos parámetros de ruta son UUID. No recibe
body ni parámetros de paginación. La consulta usa la clave del cliente
`requestId`, no el UUID interno `executionId`.

## Flujo principal

1. Validar parámetros, autenticar y autorizar.
2. El controller llama `ChatUseCase.execution` con `sub`, sesión y requestId.
3. El repositorio filtra por propiedad y marca `failed / AGENT_TIMEOUT` si una
   reserva `running` ya venció. No espera al modelo ni lo vuelve a invocar.
4. Lee la ejecución con snapshots de uso e intercambio opcional.
5. Mapea datos públicos y suma cada contador solo cuando es conocido para todas
   las invocaciones registradas. Sin uso informado el agregado es null.
6. Si no existe devuelve 404; si existe devuelve 200.

## Respuestas y errores

HTTP 200 contiene `id`, `requestId`, `sessionId`, `agentId`,
`status: running | succeeded | failed`, `errorCode` nullable, `startedAt`,
`finishedAt` nullable, `usage`, los tres contadores agregados y `exchange` nullable.
No expone el hash de idempotencia. La consulta puede modificar el estado de una
reserva vencida; no es una comprobación puramente de lectura.

422 `VALIDATION_ERROR` por UUID inválido; 401/403 por acceso; 404
`EXECUTION_NOT_FOUND` tanto para inexistencia como para ejecución ajena;
500 para fallos inesperados. Un intento failed no se regenera con la misma clave.

## Diagrama de flujo

```mermaid
flowchart TD
    A["GET ejecución: params, JWT y scope"] --> B["ChatUseCase.execution"]
    A -->|Validación / acceso inválidos| X["422 / 401 / 403"]
    B --> C["Repositorio: filtrar por propietario y marcar vencida"]
    C -.-> DB[("PostgreSQL: ejecuciones, usage e intercambio")]
    C --> D{"¿Existe ejecución propia?"}
    D -->|No| E["404 EXECUTION_NOT_FOUND"]
    D -->|Sí| F["Mapear snapshots y agregados: 200"]
```

## Evidencia y límites

[Repositorio](../../src/infraestructure/database/repositories/agent-execution-prisma.repository.ts),
[schema](../../src/infraestructure/schemas/chat.schema.ts) y
[reglas de ejecuciones](../data/executions.md). La recuperación de reservas es
perezosa por consulta o nueva adquisición; no existe un worker de recuperación.
