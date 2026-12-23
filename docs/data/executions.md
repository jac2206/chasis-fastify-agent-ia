# Ejecuciones de preguntas

El flujo ahora reserva el turno en PostgreSQL antes de leer el historial.
ProcessBusinessQuestionUseCase sigue despachando al runner; cada agente conserva
su construccion, herramientas y hooks. El registro de consumo es un observador
independiente del exito de la respuesta.

## Contrato HTTP y SSE

Los POST existentes aceptan requestId UUID opcional. El frontend debe generar
una clave por pregunta y reutilizarla al reintentar esa misma peticion:

```json
{"requestId":"10000000-0000-4000-8000-000000000001","question":"Cuanto suman las compras por moneda?"}
```

Si no se envia clave, cada peticion se considera nueva. JSON devuelve requestId
y executionId con el intercambio y expone X-Request-Id tambien en errores.
CORS permite leer ese encabezado. SSE envia accepted con requestId, despues
execution_started con ambos identificadores y los eventos thinking,
tool_started, tool_finished, completed o error. Los errores posteriores al
inicio del SSE viajan en un evento error, no cambian el HTTP 200 ya enviado.
Antes de iniciar el stream, errores de autenticacion o sesion son JSON.

Las herramientas publican solo su nombre, etapa y un mensaje en espanol; no
argumentos SQL ni filas. No se transmiten tokens individuales del modelo.
El navegador debe renderizar los mensajes como texto, nunca como HTML.

GET /chasis-agent/v1/chats/:sessionId/executions/:requestId permite consultar estado,
errorCode, uso por invocacion, tokens agregados y el intercambio exitoso. La
consulta exige JWT de usuario y propiedad de la sesion. Permite reconectar
despues de cerrar el SSE sin reiniciar la generacion.

## Idempotencia y concurrencia

- Misma clave, pregunta y agente: si termino, se devuelve el mismo intercambio.
- Misma clave con otra pregunta o agente: IDEMPOTENCY_CONFLICT (409).
- Peticion duplicada aun activa, u otra pregunta activa en la sesion:
  EXECUTION_IN_PROGRESS (409). No se crea una cola en memoria.
- Una ejecucion fallida no vuelve a generar al repetir su clave: devuelve
  EXECUTION_FAILED; su error original se consulta en el endpoint de estado.
- Las sesiones distintas pueden generar en paralelo. Una sesion activa no se
  puede eliminar; devuelve EXECUTION_IN_PROGRESS.

Un indice unico parcial asegura una reserva running por sesion, incluso entre
procesos. La transaccion de adquisicion bloquea brevemente la fila de sesion;
no mantiene una transaccion abierta durante llamadas a modelos. Las transacciones
de adquisicion, cierre y borrado usan ReadCommitted explicitamente para leer los
cambios confirmados despues de esperar el bloqueo. Otra transaccion
finaliza la ejecucion y guarda el intercambio juntos. El indice parcial se define
en SQL porque Prisma no lo representa en el modelo.

AGENT_TIMEOUT_MS configura el presupuesto del agente (120000 ms por defecto,
entre 1 y 600000). Se solicita cancelacion al SDK al vencerlo. La reserva incluye
30 segundos adicionales para finalizar y registrar consumo. Si el proceso muere,
la proxima adquisicion o consulta marca la reserva vencida como failed.
El guardado de una respuesta verifica que la reserva siga activa y no vencida.
Una respuesta tardia de un intento anterior no puede crear otro intercambio.

La cancelacion del proveedor es cooperativa: no se promete detener inmediatamente
su facturacion. Desconectar el navegador no cancela la generacion. El uso tardio
que el SDK reporte puede actualizar el registro de un intento ya fallido.

## Consumo y limites

Cada instancia de agente registra un snapshot acumulado al terminar su invocacion,
tambien si termina con error. Se guarda antes de evaluar el guardrail de salida.
Un upsert por execution_id e invocation_id evita sumar dos veces el mismo snapshot.
Se conservan inputTokens, outputTokens, totalTokens y los contadores de cache que
informe el SDK. totalTokens es el total del proveedor: no agregar cache otra vez.
Si hay consumo desconocido, el agregado correspondiente es null, no cero.

Estos contadores son consumo informado, no una factura. Una llamada que falla
sin reportar uso no permite inferir tokens. Tampoco se garantiza recuperar un
snapshot no guardado si el proceso muere o la base permanece indisponible. Los
fallos de persistencia se registran con el identificador, sin contenido sensible.
Eliminar una sesion elimina tambien sus ejecuciones y uso; no es un ledger de
facturacion con retencion independiente.

## Modelo y diccionario

```mermaid
erDiagram
  chat_sessions ||--o{ agent_executions : registra
  agent_executions ||--o{ agent_execution_usage : mide
  chat_exchanges |o--o| agent_executions : resultado
  agent_executions {
    uuid id PK
    uuid session_id FK
    uuid request_id
    varchar request_hash
    jsonb question
    varchar agent_id
    enum status
    varchar error_code
    uuid exchange_id FK,UK
    timestamptz started_at
    timestamptz finished_at
    timestamptz expires_at
  }
  agent_execution_usage {
    uuid id PK
    uuid execution_id FK
    varchar invocation_id
    jsonb data
    timestamptz created_at
    timestamptz updated_at
  }
```

Todos los campos son obligatorios salvo error_code, exchange_id y finished_at.
id es UUID generado por Prisma. session_id referencia una sesion y determina
su propietario. request_id es la clave UUID del cliente, unica junto a session_id.
request_hash VARCHAR(64) compara la pregunta y el agente sin aceptar cambios de
contenido bajo una clave existente; question JSONB conserva text. agent_id tiene
hasta 100 caracteres. status admite running, succeeded y failed. error_code
VARCHAR(100) conserva un codigo seguro; exchange_id es unico y opcional.
started_at y created_at usan el reloj de PostgreSQL por defecto; finished_at,
expires_at y updated_at usan instantes calculados por la aplicacion. Los procesos
deben mantener sus relojes sincronizados. Todas las fechas nuevas son TIMESTAMPTZ(6).
Se indexan session_id/started_at y las unicidades descritas.

En uso, execution_id referencia la ejecucion; invocation_id VARCHAR(150) identifica
el snapshot y es unico dentro de ella. data JSONB conserva un AgentRun validado.
updated_at cambia en cada upsert. La eliminacion de sesion elimina ambos registros;
eliminar un intercambio deja exchange_id nulo. Un exito sin intercambio no se
regenera automaticamente con la misma clave.

## Aplicacion y verificacion

La migracion 20261221230000_agent_executions es aditiva y no requiere convertir
el historial existente. Debe aplicarse antes de desplegar esta version. Al activar
la exclusividad deben retirarse las instancias antiguas que escriban preguntas
sin reservar ejecucion. Revisar permisos, respaldo y despliegue antes de aplicar.
Eliminar las tablas para revertir pierde el registro de intentos y consumo.

El usuario reportó haber ejecutado migraciones y probado chats en su base local;
el estado de cada migración no se verificó directamente en esta revisión. Las pruebas con dobles validan
filtros, transacciones y estados, pero no demuestran la concurrencia real de
PostgreSQL. Falta comprobar en una base desechable: dos peticiones paralelas,
reintento de clave, expiracion, fallo de guardrail con consumo y recuperacion
despues de reiniciar el proceso. El diagrama no se ha renderizado.

## Navegación y campos públicos

El [caso de pregunta](../use-case/process-business-question.md), el
[stream SSE](../use-case/send-chat-question-events.md) y la
[consulta de ejecución](../use-case/get-agent-execution.md) documentan cada
entrada HTTP. Los contadores de caché se conservan en snapshots JSONB y el
schema HTTP de runs/usage declara `cacheReadInputTokens` y
`cacheWriteInputTokens` como opcionales y anulables, junto con los demás
contadores y metadatos. No asumir que el proveedor siempre los informa.
