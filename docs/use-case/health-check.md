# Caso de uso: Verificación de salud

> **Endpoint:** GET `/chasis-agent/health`<br>
> **Versión:** sin versión

## Descripción

Permite comprobar que la API responde.

## Detalles del endpoint

| Método | Ruta | Content-Type |
| --- | --- | --- |
| GET | `/chasis-agent/health` | No aplica |

## Actores

- **Cliente HTTP:** solicita el estado de la API.

## Precondiciones y prerrequisitos

- No se requiere autenticación y el controlador no consulta la base de datos. Sin embargo, `src/main.ts` solo inicia el listener después de conectar Prisma, así que la API no sirve esta ruta cuando falla la conexión inicial.

## Parámetros de entrada

No recibe headers, parámetros de ruta, query ni body documentados.

## Flujo principal

1. Fastify despacha `GET /health` al handler registrado por `healthController` bajo el prefijo `/chasis-agent`.
2. El handler devuelve una respuesta JSON literal.

## Respuestas

### Éxito (`200`)

```json
{ "status": "ok", "service": "chasis-fastify-agent-ia" }
```

### Errores

No hay errores específicos definidos por este caso de uso. Los errores inesperados se manejan globalmente como `500/INTERNAL_SERVER_ERROR`.

## Reglas específicas

- La respuesta no representa una comprobación activa de PostgreSQL; el controlador devuelve valores constantes.

## Detalles de implementación

- Controller/plugin HTTP: `src/infraestructure/controllers/health.controller.ts`.

## Diagrama de flujo

```mermaid
flowchart TD
    A[Cliente HTTP] --> B[GET /chasis-agent/health]
    B --> C[healthController: GET /health]
    C --> D[Respuesta 200: status ok]
```
