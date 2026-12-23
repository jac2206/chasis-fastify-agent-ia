# Caso de uso: Preguntar con progreso SSE

> **Endpoint:** POST `/chasis-agent/v1/chats/:sessionId/exchanges/events`<br>
> **Versión:** v1

## Descripción y prerrequisitos

Ofrece el mismo flujo de [procesar una pregunta](process-business-question.md)
mediante un stream HTTP. Usa JWT de acceso, scope `user`, sesión propia y los
mismos requisitos de base y modelos. No necesita WebSocket ni un bus de eventos.

## Parámetros de entrada

`sessionId` UUID, `Authorization: Bearer <token>` y JSON con `question`
(trim, 1–16000 caracteres), `agentId` opcional y `requestId` UUID opcional.
Se recomienda generar una clave por pregunta y conservarla para reintentos.
La validación es la misma del POST JSON.

## Flujo principal

1. Fastify valida la entrada y los hooks autentican y autorizan. El controller
   llama `ChatUseCase.find` antes de iniciar el stream para comprobar propiedad.
2. Abre HTTP 200 con `Content-Type: text/event-stream`, `Cache-Control: no-cache`
   y `X-Accel-Buffering: no`. Publica `accepted` con sesión y requestId.
3. Llama `ChatUseCase.send` pasando un callback de progreso. `accepted` confirma
   el transporte, no que se haya reservado una ejecución o encolado un trabajo.
4. Una reserva nueva produce `execution_started`. Los hooks habilitados de cada
   agente publican sus etapas y herramientas visibles. Se escriben comentarios
   `: waiting` cada 15 segundos para mantener la conexión.
5. Tras persistir el intercambio, publica `completed`. Si falla la ejecución,
   publica `error`. Finaliza el stream y limpia el heartbeat.

Una repetición de un intento ya exitoso puede producir accepted y completed
sin eventos de herramientas. Un conflicto después de abrir el stream produce
error dentro de HTTP 200. El cierre del navegador limpia el heartbeat, pero no
cancela la generación ni su persistencia. Los eventos tardíos no escriben en un
stream ya terminado.

## Respuestas y eventos

| Evento | Datos |
| --- | --- |
| `accepted` | `sessionId`, `requestId` |
| `execution_started` | `type`, mensaje y los identificadores `executionId` / `requestId` |
| `thinking` | Mensaje de etapa; identificadores y agente cuando están disponibles |
| `tool_started` | Nombre público de herramienta, mensaje e identificadores |
| `tool_finished` | Nombre público de herramienta, mensaje e identificadores |
| `completed` | Intercambio persistido, executionId y requestId |
| `error` | `code` y `message` seguros |

Los hooks visuales son configurables por agente; no se garantiza una llamada
a tool en toda pregunta. Por defecto se muestran execute_sql y search_kb.
No se publican argumentos, filas SQL, resultados internos, razonamiento ni
deltas individuales del modelo.

Antes de abrir SSE los errores se devuelven como JSON con su HTTP habitual:
422 por validación, 401/403 por acceso y 404 por sesión. Después de abrirlo los
códigos del [flujo de preguntas](process-business-question.md#errores) viajan
en `event: error` y no cambian el HTTP 200 ya enviado.

## Diagrama de flujo

```mermaid
flowchart TD
    A["POST /exchanges/events"] --> B["Zod, JWT y scope user"]
    B -->|Error| E["Error JSON con HTTP correspondiente"]
    B --> C["ChatUseCase.find: comprobar sesión propia"]
    C -->|No existe / ajena| E
    C -->|Propia| D["Abrir HTTP 200 SSE y emitir accepted"]
    D --> S["ChatUseCase.send: reserva y flujo de pregunta"]
    S -.-> P["Eventos execution_started y hooks de progreso"]
    P -.-> F["Frontend"]
    D -.-> HB["Heartbeat cada 15 segundos"]
    HB -.-> F
    S -->|Intercambio persistido| OK["completed"]
    S -->|Error| FAIL["error con code y message"]
    OK --> END["Limpiar heartbeat y cerrar stream"]
    FAIL --> END
```

## Integración del frontend

Usar `fetch` POST con Bearer y leer `response.body` incrementalmente. Un bloque
SSE termina con una línea vacía; los chunks de red no coinciden necesariamente
con los eventos. Ignorar comentarios y representar mensajes como texto.
EventSource nativo no permite enviar este POST con el encabezado Authorization.

Al reconectar, consultar la [ejecución por requestId](get-agent-execution.md).
No se conserva una secuencia de eventos para reproducir progreso anterior.
Configurar CORS y comprobar buffering/timeouts en el proxy de despliegue.

## Evidencia

[Controller](../../src/infraestructure/controllers/v1/chat.controller.ts),
[hook de agentes](../../src/infraestructure/agents/hooks/agent-runtime.hook.ts),
[OpenAPI SSE](../../src/server.ts) y las pruebas HTTP y de progreso en `test/`.
