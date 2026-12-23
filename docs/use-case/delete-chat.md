# Caso de uso: Eliminar una sesión de chat

> **Endpoint:** DELETE `/chasis-agent/v1/chats/:sessionId`<br>
> **Versión:** v1

## Descripción

Elimina una sesión propia y los registros asociados mediante cascada.

## Actores y precondiciones

Usuario autenticado con JWT de acceso, scope `user` y claim `sub`. La base y
las migraciones de chats deben estar preparadas. El propietario se obtiene del
token, no del body.

## Parámetros de entrada

Encabezado `Authorization: Bearer <token>`. sessionId UUID en la ruta. No requiere body.

## Flujo principal

1. El controller llama ChatUseCase.remove con sub y sessionId.
2. En transacción ReadCommitted, ChatPrismaRepository bloquea la sesión propia mediante updateMany; si no existe devuelve false.
3. Cuenta ejecuciones running con reserva no vencida. Si hay una, lanza EXECUTION_IN_PROGRESS.
4. Elimina la sesión con filtro de propietario. Las FK eliminan intercambios, ejecuciones y snapshots de uso.
5. El caso de uso traduce false a CHAT_NOT_FOUND; el controller responde sin contenido.

## Respuestas y errores

204 sin body.

404 CHAT_NOT_FOUND para ausencia o sesión ajena; 409 EXECUTION_IN_PROGRESS si existe un turno activo y vigente.

Las entradas inválidas reciben `422 VALIDATION_ERROR`; un token ausente o
inválido recibe 401 y un scope insuficiente 403. Fallos inesperados se traducen
a `500 INTERNAL_SERVER_ERROR`. No se exponen filas internas ni errores SQL.

## Diagrama de flujo

```mermaid
flowchart TD
    A["DELETE sesión: UUID, JWT y scope user"] --> B["Transacción: bloquear sesión propia"]
    B -.-> DB[("PostgreSQL: sesión, intercambios, ejecuciones y uso")]
    B --> C{"¿Propia y existente?"}
    C -->|No| E["404 CHAT_NOT_FOUND"]
    C -->|Sí| D{"¿Hay ejecución activa vigente?"}
    D -->|Sí| F["409 EXECUTION_IN_PROGRESS"]
    D -->|No| G["Eliminar sesión y registros en cascada"]
    G --> H["204 sin body"]
```

Las validaciones y rechazos 401/403/422 ocurren antes del caso de uso.

## Detalles técnicos y evidencia

Es borrado físico; no hay papelera ni restauración en la API. El consumo tampoco se conserva como un ledger independiente de la sesión. No existe una cancelación de agente mediante DELETE.

[Controller](../../src/infraestructure/controllers/v1/chat.controller.ts),
[schemas](../../src/infraestructure/schemas/chat.schema.ts),
[ChatUseCase](../../src/application/use-cases/chat/chat.usecase.ts) y
[repositorio Prisma](../../src/infraestructure/database/repositories/chat-prisma.repository.ts).
Pruebas de contratos en `test/infraestructure/http/server.fastify.spec.ts` y de
persistencia con dobles en `test/infraestructure/database/chat-prisma.repository.spec.ts`.
