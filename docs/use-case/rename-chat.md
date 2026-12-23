# Caso de uso: Renombrar una sesión de chat

> **Endpoint:** PATCH `/chasis-agent/v1/chats/:sessionId`<br>
> **Versión:** v1

## Descripción

Actualiza el título de una sesión propia y su fecha de actualización.

## Actores y precondiciones

Usuario autenticado con JWT de acceso, scope `user` y claim `sub`. La base y
las migraciones de chats deben estar preparadas. El propietario se obtiene del
token, no del body.

## Parámetros de entrada

Encabezado `Authorization: Bearer <token>`. sessionId UUID; JSON { title } obligatorio. title es string con trim de 1 a 200 caracteres. Content-Type: application/json. No admite borrar el título mediante null.

## Flujo principal

1. El controller llama ChatUseCase.rename con sub, id y título validado.
2. ChatPrismaRepository actualiza con filtro conjunto de id y propietario usando updateManyAndReturn.
3. Actualiza title y updated_at. Si no devuelve filas, el caso de uso lanza CHAT_NOT_FOUND.

## Respuestas y errores

200 con { id, title, createdAt, updatedAt }.

404 CHAT_NOT_FOUND para sesión inexistente o ajena.

Las entradas inválidas reciben `422 VALIDATION_ERROR`; un token ausente o
inválido recibe 401 y un scope insuficiente 403. Fallos inesperados se traducen
a `500 INTERNAL_SERVER_ERROR`. No se exponen filas internas ni errores SQL.

## Diagrama de flujo

```mermaid
flowchart TD
    A["PATCH título: Zod, JWT y scope user"] --> B["ChatUseCase.rename"]
    B --> C["Actualizar título y fecha por id y propietario"]
    C -.-> DB[("PostgreSQL: chat_sessions")]
    C --> D{"¿Se actualizó una sesión?"}
    D -->|No| E["404 CHAT_NOT_FOUND"]
    D -->|Sí| F["200 sesión actualizada"]
```

Las validaciones y rechazos 401/403/422 ocurren antes del caso de uso.

## Detalles técnicos y evidencia

Renombrar no cambia los mensajes ni invoca un agente. No existe generación automática de títulos.

[Controller](../../src/infraestructure/controllers/v1/chat.controller.ts),
[schemas](../../src/infraestructure/schemas/chat.schema.ts),
[ChatUseCase](../../src/application/use-cases/chat/chat.usecase.ts) y
[repositorio Prisma](../../src/infraestructure/database/repositories/chat-prisma.repository.ts).
Pruebas de contratos en `test/infraestructure/http/server.fastify.spec.ts` y de
persistencia con dobles en `test/infraestructure/database/chat-prisma.repository.spec.ts`.
