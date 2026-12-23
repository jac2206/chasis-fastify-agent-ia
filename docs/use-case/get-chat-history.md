# Caso de uso: Consultar el historial de un chat

> **Endpoint:** GET `/chasis-agent/v1/chats/:sessionId/exchanges`<br>
> **Versión:** v1

## Descripción

Devuelve intercambios exitosos de una sesión propia. Los intentos fallidos se consultan mediante el endpoint de ejecución.

## Actores y precondiciones

Usuario autenticado con JWT de acceso, scope `user` y claim `sub`. La base y
las migraciones de chats deben estar preparadas. El propietario se obtiene del
token, no del body.

## Parámetros de entrada

Encabezado `Authorization: Bearer <token>`. sessionId UUID en la ruta. No recibe body ni parámetros de paginación.

## Flujo principal

1. El controller llama ChatUseCase.history con sub y sesión.
2. ChatPrismaRepository busca la sesión por id y propietario, incluyendo sus 100 intercambios más recientes por created_at e id descendentes.
3. Invierte esos registros para devolverlos en orden cronológico ascendente.
4. Mapea question.text y answer.text desde JSONB a strings y los contadores y runs públicos. Si no existe la sesión devuelve CHAT_NOT_FOUND.

## Respuestas y errores

200 con un array de intercambios: id, question, answer, provider, model, inputTokens, outputTokens, totalTokens, runs y createdAt. Una sesión vacía devuelve [].

404 CHAT_NOT_FOUND para sesión inexistente o ajena.

Las entradas inválidas reciben `422 VALIDATION_ERROR`; un token ausente o
inválido recibe 401 y un scope insuficiente 403. Fallos inesperados se traducen
a `500 INTERNAL_SERVER_ERROR`. No se exponen filas internas ni errores SQL.

## Diagrama de flujo

```mermaid
flowchart TD
    A["GET historial: UUID, JWT y scope user"] --> B["ChatUseCase.history"]
    B --> C["Buscar sesión propia e incluir últimos 100 intercambios"]
    C -.-> DB[("PostgreSQL: chat_sessions y chat_exchanges")]
    C --> D{"¿Existe sesión propia?"}
    D -->|No| E["404 CHAT_NOT_FOUND"]
    D -->|Sí| F["Orden cronológico y mapeo público: 200"]
```

Las validaciones y rechazos 401/403/422 ocurren antes del caso de uso.

## Detalles técnicos y evidencia

No devuelve todo el historial si hay más de 100 intercambios ni una página siguiente. El contexto enviado al modelo usa solo los últimos 20 de esos intercambios. Los identificadores de ejecución se consultan por requestId; el historial no los incorpora automáticamente.

[Controller](../../src/infraestructure/controllers/v1/chat.controller.ts),
[schemas](../../src/infraestructure/schemas/chat.schema.ts),
[ChatUseCase](../../src/application/use-cases/chat/chat.usecase.ts) y
[repositorio Prisma](../../src/infraestructure/database/repositories/chat-prisma.repository.ts).
Pruebas de contratos en `test/infraestructure/http/server.fastify.spec.ts` y de
persistencia con dobles en `test/infraestructure/database/chat-prisma.repository.spec.ts`.
