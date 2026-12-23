# Usuarios y autenticación: modelo de datos

Estas tablas del esquema PostgreSQL `test` soportan usuarios, direcciones,
clientes técnicos y renovación de sesiones de autenticación. Los clientes de
`agent_demo` son datos de demostración independientes de estas cuentas.

Este documento describe los modelos Prisma, las migraciones y el código del
repositorio; no confirma el estado de una base desplegada. Las columnas con
`Sí` en «Nulo» permiten `NULL`. Los UUID indicados como generados por Prisma
usan `@default(uuid())`; las migraciones no definen un `DEFAULT` SQL para ellos.

## Relaciones

```mermaid
erDiagram
    users ||--o{ addresses : tiene
    users ||--o{ chat_sessions : posee
    users {
        uuid id PK
        varchar document_number UK
        varchar email UK
    }
    addresses {
        uuid id PK
        uuid user_id FK
    }
    chat_sessions {
        uuid id PK
        uuid user_id FK
    }
    service_clients {
        uuid id PK
        varchar client_id UK
    }
    refresh_tokens {
        char token_hash PK
        timestamp expires_at
    }
```

`service_clients` y `refresh_tokens` se muestran sin relaciones porque sus
modelos no declaran claves foráneas. Cada dirección y sesión pertenece a un
usuario; al eliminarlo, PostgreSQL elimina sus direcciones y sesiones en
cascada. Para el detalle del historial, ver [chats](chats-agentes.md) y
[ejecuciones](executions.md).

## `test.users`

Cuenta de usuario utilizada para autenticación y propiedad de chats.

| Columna | Tipo PostgreSQL | Nulo | Valor predeterminado o clave | Descripción |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | PK; UUID generado por Prisma | Identificador de la cuenta. |
| `document_number` | `varchar(50)` | No | Único | Número de documento. |
| `document_type` | `test.document_type` | No | — | Enum: `CC`, `CE`, `NIT` o `PT`. |
| `full_name` | `varchar(150)` | No | — | Nombre completo. |
| `email` | `varchar(150)` | No | Único | Correo empleado en el login. |
| `phone` | `varchar(20)` | Sí | — | Teléfono. |
| `password_hash` | `text` | No | — | Hash de la contraseña. |
| `has_pin` | `boolean` | No | `false` | Indica si tiene PIN. |
| `pin_hash` | `text` | Sí | — | Hash del PIN, cuando existe. |
| `status` | `boolean` | No | `true` | Estado de la cuenta; el login exige que esté activa. |
| `created_at` | `timestamp(6)` | No | `CURRENT_TIMESTAMP` | Fecha de creación. |
| `updated_at` | `timestamp(3)` | Sí | — | Fecha de actualización, si se registra. |
| `created_by` | `text` | Sí | — | Identificador de creación, si se registra. |
| `updated_by` | `text` | Sí | — | Identificador de actualización, si se registra. |

Los índices únicos son `users_document_number_key` y `users_email_key`.
El modelo no declara relaciones de clave foránea para `created_by` ni
`updated_by`, ni actualización automática de `updated_at`.

## `test.addresses`

Direcciones asociadas a una cuenta; un usuario puede tener cero o varias.

| Columna | Tipo PostgreSQL | Nulo | Valor predeterminado o clave | Descripción |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | PK; UUID generado por Prisma | Identificador de dirección. |
| `user_id` | `uuid` | No | FK a `users.id`; borrado en cascada | Usuario propietario. |
| `address` | `text` | No | — | Dirección. |
| `city` | `text` | No | — | Ciudad. |
| `is_primary` | `boolean` | No | `false` | Marca de dirección principal. |
| `created_at` | `timestamp(6)` | No | `CURRENT_TIMESTAMP` | Fecha de creación. |
| `updated_at` | `timestamp(3)` | Sí | — | Fecha de actualización, si se registra. |
| `created_by` | `text` | Sí | — | Identificador de creación, si se registra. |
| `updated_by` | `text` | Sí | — | Identificador de actualización, si se registra. |

La migración no declara un índice propio para `user_id` ni una restricción que
limite a una sola dirección principal por usuario.

## `test.service_clients`

Credenciales y permisos de clientes técnicos para autenticación entre servicios.
No son cuentas de usuario ni dueños directos de chats.

| Columna | Tipo PostgreSQL | Nulo | Valor predeterminado o clave | Descripción |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | No | PK; UUID generado por Prisma | Identificador interno. |
| `client_id` | `varchar(100)` | No | Único | Identificador público del cliente técnico. |
| `client_secret_hash` | `text` | No | — | Hash del secreto del cliente. |
| `scopes` | `text[]` | No | Arreglo vacío | Permisos asociados al cliente. |
| `status` | `boolean` | No | `true` | Estado; un cliente inactivo no obtiene token. |
| `created_at` | `timestamp(6)` | No | `CURRENT_TIMESTAMP` | Fecha de creación. |
| `updated_at` | `timestamp(3)` | Sí | — | Fecha de actualización, si se registra. |

El índice único `service_clients_client_id_key` permite buscar el cliente por
su identificador. El flujo de credenciales compara el secreto con su hash y
emite un token de acceso con los scopes del cliente. La administración permite
crear clientes, rotar el secreto y deshabilitarlos. Ver
[credenciales de cliente](../use-case/client-credentials.md).

## `test.refresh_tokens`

Registro de tokens de renovación emitidos, identificado por su hash; no guarda
el token en texto plano ni la identidad en columnas propias.

| Columna | Tipo PostgreSQL | Nulo | Valor predeterminado o clave | Descripción |
| --- | --- | --- | --- | --- |
| `token_hash` | `char(64)` | No | PK | Hash SHA-256 hexadecimal del refresh token. |
| `expires_at` | `timestamp(6)` | No | — | Vencimiento usado al validar la rotación. |

El índice `refresh_tokens_expires_at_idx` está definido sobre `expires_at`.
No hay `user_id`, `client_id` ni clave foránea: la identidad se obtiene del
token verificado y se consulta en el repositorio correspondiente. Por tanto,
esta tabla por sí sola no permite listar tokens por usuario ni eliminarlos en
cascada al borrar una cuenta.

En el login de usuario se guarda el hash del refresh token. Para renovarlo, el
caso de uso verifica el token y el estado de la identidad; el repositorio borra
el hash anterior no vencido e inserta el nuevo dentro de una transacción.
Logout elimina el hash presentado. El flujo de credenciales de cliente documentado
emite un token de acceso; no crea un refresh token en ese caso de uso. Ver
[renovación](../use-case/refresh-tokens.md) y [logout](../use-case/logout.md).

No se debe registrar ni publicar contraseñas, secretos, tokens o hashes. La
existencia del índice de vencimiento no demuestra que haya una tarea automática
de limpieza de registros vencidos.

## Fuentes

- Modelos: [usuarios](../../prisma/models/user.prisma),
  [direcciones](../../prisma/models/address.prisma),
  [clientes técnicos](../../prisma/models/service-client.prisma),
  [refresh tokens](../../prisma/models/refresh-token.prisma) y
  [chats](../../prisma/models/chat.prisma).
- Migraciones: [inicial](../../prisma/migrations/20260907070945_init/migration.sql),
  [clientes técnicos](../../prisma/migrations/20261018190000_add_service_clients/migration.sql)
  y [refresh tokens](../../prisma/migrations/20261110100000_refresh_tokens/migration.sql).
- Implementación: [repositorio de refresh tokens](../../src/infraestructure/database/repositories/refresh-token.repository.ts)
  y [caso de renovación](../../src/application/use-cases/users/refresh-token.usecase.ts).
