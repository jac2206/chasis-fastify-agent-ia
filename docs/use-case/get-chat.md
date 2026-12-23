# Caso de uso: Consultar una sesión de chat

> **Endpoint:** GET `/chasis-agent/v1/chats/:sessionId`<br>
> **Versión:** v1

## Descripción

Obtiene los datos públicos de una sesión propia sin cargar su historial.

## Actores y precondiciones

Usuario autenticado con JWT de acceso, scope `user` y claim `sub`. La base y
las migraciones de chats deben estar preparadas. El propietario se obtiene del
token, no del body.

## Parámetros de entrada

Encabezado `Authorization: Bearer <token>`. sessionId UUID en la ruta. No recibe body ni query.

## Flujo principal

1. El controller llama ChatUseCase.find con sub y sessionId.
2. El repositorio busca por id y propietario en la misma consulta.
3. Si no encuentra, el caso de uso lanza CHAT_NOT_FOUND; de lo contrario devuelve el DTO.

## Respuestas y errores

200 con { id, title, createdAt, updatedAt }.

404 CHAT_NOT_FOUND para sesión inexistente o de otro usuario.

Las entradas inválidas reciben `422 VALIDATION_ERROR`; un token ausente o
inválido recibe 401 y un scope insuficiente 403. Fallos inesperados se traducen
a `500 INTERNAL_SERVER_ERROR`. No se exponen filas internas ni errores SQL.

## Diagrama de flujo

```mermaid
flowchart TD
    A["GET sesión: UUID, JWT y scope user"] --> B["ChatUseCase.find"]
    B --> C["Buscar id y propietario"]
    C -.-> DB[("PostgreSQL: chat_sessions")]
    C --> D{"¿Encontrada?"}
    D -->|No| E["404 CHAT_NOT_FOUND"]
    D -->|Sí| F["200 sesión"]
```

Las validaciones y rechazos 401/403/422 ocurren antes del caso de uso.

## Detalles técnicos y evidencia

La misma respuesta de ausencia evita distinguir desde esta operación si una sesión pertenece a otro usuario.

[Controller](../../src/infraestructure/controllers/v1/chat.controller.ts),
[schemas](../../src/infraestructure/schemas/chat.schema.ts),
[ChatUseCase](../../src/application/use-cases/chat/chat.usecase.ts) y
[repositorio Prisma](../../src/infraestructure/database/repositories/chat-prisma.repository.ts).
Pruebas de contratos en `test/infraestructure/http/server.fastify.spec.ts` y de
persistencia con dobles en `test/infraestructure/database/chat-prisma.repository.spec.ts`.
