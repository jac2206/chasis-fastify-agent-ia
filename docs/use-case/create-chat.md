# Caso de uso: Crear una sesión de chat

> **Endpoint:** POST `/chasis-agent/v1/chats/`<br>
> **Versión:** v1

## Descripción

Crea una sesión propia, inicialmente sin intercambios. No invoca modelos ni consume tokens de IA.

## Actores y precondiciones

Usuario autenticado con JWT de acceso, scope `user` y claim `sub`. La base y
las migraciones de chats deben estar preparadas. El propietario se obtiene del
token, no del body.

## Parámetros de entrada

Encabezado `Authorization: Bearer <token>`. JSON con title opcional: string con trim de 1 a 200 caracteres. Si se omite se guarda null; enviar null explícito no cumple el schema. Content-Type: application/json. No recibe usuario ni historial del cliente.

## Flujo principal

1. El handler toma al propietario del claim sub y llama ChatUseCase.create.
2. ChatPrismaRepository busca users por document_number; si no existe lanza USER_NOT_FOUND.
3. Crea chat_sessions con el UUID interno del usuario, título y fechas; devuelve el DTO público.

## Respuestas y errores

201 con id UUID de sesión, title nullable, createdAt y updatedAt. No devuelve el usuario interno.

404 USER_NOT_FOUND si la identidad no corresponde a un usuario persistido.

Las entradas inválidas reciben `422 VALIDATION_ERROR`; un token ausente o
inválido recibe 401 y un scope insuficiente 403. Fallos inesperados se traducen
a `500 INTERNAL_SERVER_ERROR`. No se exponen filas internas ni errores SQL.

## Diagrama de flujo

```mermaid
flowchart TD
    A["POST crear: Zod, JWT y scope user"] --> B["ChatUseCase.create"]
    B --> C["Buscar users por documento del token"]
    C -.-> DB[("PostgreSQL: users y chat_sessions")]
    C --> D{"¿Usuario existe?"}
    D -->|No| E["404 USER_NOT_FOUND"]
    D -->|Sí| F["Crear sesión y mapear campos públicos"]
    F --> G["201 sesión"]
```

Las validaciones y rechazos 401/403/422 ocurren antes del caso de uso.

## Detalles técnicos y evidencia

La semilla de negocio no crea usuarios de autenticación. Para acceder al chat se debe registrar un usuario y obtener su token.

[Controller](../../src/infraestructure/controllers/v1/chat.controller.ts),
[schemas](../../src/infraestructure/schemas/chat.schema.ts),
[ChatUseCase](../../src/application/use-cases/chat/chat.usecase.ts) y
[repositorio Prisma](../../src/infraestructure/database/repositories/chat-prisma.repository.ts).
Pruebas de contratos en `test/infraestructure/http/server.fastify.spec.ts` y de
persistencia con dobles en `test/infraestructure/database/chat-prisma.repository.spec.ts`.
