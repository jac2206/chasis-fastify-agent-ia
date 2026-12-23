# Caso de uso: Listar sesiones de chat

> **Endpoint:** GET `/chasis-agent/v1/chats/`<br>
> **Versión:** v1

## Descripción

Lista las sesiones asociadas al usuario autenticado, ordenadas por actualización reciente.

## Actores y precondiciones

Usuario autenticado con JWT de acceso, scope `user` y claim `sub`. La base y
las migraciones de chats deben estar preparadas. El propietario se obtiene del
token, no del body.

## Parámetros de entrada

Encabezado `Authorization: Bearer <token>`. No recibe body, parámetros de ruta ni paginación implementada.

## Flujo principal

1. El handler lee sub y llama ChatUseCase.list.
2. ChatPrismaRepository filtra chat_sessions por user.document_number.
3. Ordena updated_at descendente y luego id descendente; toma como máximo 100 y mapea los DTO.

## Respuestas y errores

200 con array de { id, title, createdAt, updatedAt }. Si no hay sesiones propias devuelve [].

No hay error de ausencia: el resultado vacío es válido.

Las entradas inválidas reciben `422 VALIDATION_ERROR`; un token ausente o
inválido recibe 401 y un scope insuficiente 403. Fallos inesperados se traducen
a `500 INTERNAL_SERVER_ERROR`. No se exponen filas internas ni errores SQL.

## Diagrama de flujo

```mermaid
flowchart TD
    A["GET sesiones: JWT y scope user"] --> B["ChatUseCase.list"]
    B --> C["Filtrar por propietario y obtener hasta 100 sesiones"]
    C -.-> DB[("PostgreSQL: chat_sessions")]
    C --> D["Mapear y devolver array: 200"]
```

Las validaciones y rechazos 401/403/422 ocurren antes del caso de uso.

## Detalles técnicos y evidencia

No hay cursor, total ni página siguiente. updatedAt también puede cambiar al reservar un turno, renombrar o finalizar un intercambio.

[Controller](../../src/infraestructure/controllers/v1/chat.controller.ts),
[schemas](../../src/infraestructure/schemas/chat.schema.ts),
[ChatUseCase](../../src/application/use-cases/chat/chat.usecase.ts) y
[repositorio Prisma](../../src/infraestructure/database/repositories/chat-prisma.repository.ts).
Pruebas de contratos en `test/infraestructure/http/server.fastify.spec.ts` y de
persistencia con dobles en `test/infraestructure/database/chat-prisma.repository.spec.ts`.
