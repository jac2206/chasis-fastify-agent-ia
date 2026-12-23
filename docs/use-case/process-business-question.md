# Caso de uso: Procesar una pregunta de negocio

> **Endpoint:** POST `/chasis-agent/v1/chats/:sessionId/exchanges`<br>
> **Versión:** v1

## Descripción

Responde una pregunta dentro de una sesión propia y guarda el intercambio.
`ChatUseCase` administra el turno, historial y persistencia;
`ProcessBusinessQuestionUseCase` despacha al runner; el agente seleccionado
construye su propia instancia. Por defecto es `InsightsBusinessAgent`, que
puede generar SQL, llamar `execute_sql` y responder en español en un mismo bucle.

## Detalles del endpoint

POST con body y respuesta `application/json`. La respuesta espera de forma
asíncrona el resultado; no crea un trabajo en una cola ni responde 202.
Para progreso usar el [endpoint SSE](send-chat-question-events.md).

## Actores, precondiciones y prerrequisitos

- Usuario con JWT de acceso, scope `user` y claim `sub` con su documento.
- Sesión propia; esquema y migraciones aplicados en PostgreSQL.
- Proveedor, modelo y credencial configurados; el modelo debe admitir las tools
  y la salida estructurada del agente. Para cifras demo, semilla de negocio cargada.
- Conocimiento y guardrails son opcionales según proveedor y configuración.

## Parámetros de entrada

`Authorization: Bearer <token>` y `Content-Type: application/json`.
`sessionId` debe ser UUID.

| Campo JSON | Requerido | Validación y significado |
| --- | --- | --- |
| `question` | Sí | String con trim, entre 1 y 16000 caracteres |
| `agentId` | No | Uno de los ids definidos en `AGENT_IDS`; por defecto `AGENT_ID` o `business-question` |
| `requestId` | No | UUID; identifica un intento en la sesión, se genera si se omite |

El cliente no proporciona propietario, historial, credenciales ni SQL a esta
ruta. El historial lo obtiene el servidor. El agente recibe la pregunta y puede
decidir llamar su herramienta SQL.

## Flujo principal

1. Fastify valida params y body; `authenticateJWT` y `authorizeScopes` verifican
   el acceso. El handler toma al usuario desde `sub` y fija `X-Request-Id`.
2. `ChatUseCase.send` resuelve agente y deadline y llama
   `AgentExecutionPrismaRepository.acquire`. La transacción bloquea la sesión
   propia, marca reservas vencidas y compara clave y contenido.
3. Si la clave ya terminó con éxito, retorna su intercambio sin invocar al modelo.
   Si cambió la pregunta/agente o hay un turno activo, rechaza con 409. Un intento
   fallido con esa clave también responde 409 y requiere otra clave para generar.
4. Al adquirir, registra `running` y emite `execution_started` para observadores.
   Solo entonces lee hasta los 100 intercambios recientes. Se inicia un deadline
   que cubre lectura del historial e invocación; al vencer solicita cancelación.
5. `ProcessBusinessQuestionUseCase.execute` pasa pregunta, historial y contexto a
   `AgentRunnerService`. `AgentRegistry` selecciona el agente por id.
6. En el principal, `InsightsBusinessAgent` obtiene modelo por rol
   `business-tools` y evalúa guardrail de entrada cuando corresponde. Construye
   modelo, prompt en español, herramientas, schema estructurado y hooks propios.
7. El modelo decide las llamadas a `execute_sql` y, si se configuró, `search_kb`.
   SQL se valida y reconstruye desde un AST restringido; el repositorio ejecuta
   un SELECT de solo lectura sobre las tablas demo, con máximo 100 filas y
   timeout de sentencia de 3 segundos. No accede a tablas de login ni chats.
8. El observador de uso persiste snapshots por invocación, incluso si la
   invocación termina con error. Después se valida la salida estructurada y el
   guardrail de salida del principal. Una respuesta bloqueada no crea intercambio.
9. `ChatUseCase` reintenta persistir el uso observado. El repositorio verifica
   que la reserva siga vigente y, en una transacción, marca `succeeded`, crea
   `chat_exchanges`, enlaza la ejecución y actualiza la sesión.
10. Devuelve el intercambio con `executionId` y `requestId` y HTTP 201.

Si falla, se intenta conservar el uso y marcar `failed` con un código seguro.
No se guarda una respuesta exitosa. La cancelación del SDK es cooperativa y una
respuesta tardía no puede insertar otro intercambio si perdió su reserva.

## Respuestas

### Éxito: 201

Campos: `id`, `executionId`, `requestId`, `question`, `answer`, `provider`,
`model`, `inputTokens`, `outputTokens`, `totalTokens`, `runs` y `createdAt`.
Los contadores pueden ser null. `runs` contiene rol, proveedor, modelo,
identificación opcional del prompt y tokens informados. El nombre del proveedor
y modelo agregado puede indicar composición cuando intervienen varios agentes.
La repetición exitosa también devuelve 201 con el mismo intercambio.

### Errores

| HTTP | Código | Causa |
| --- | --- | --- |
| 401 / 403 | `UNAUTHORIZED` / `INVALID_TOKEN` / `FORBIDDEN` | Token o scope insuficiente |
| 404 | `CHAT_NOT_FOUND` | Sesión inexistente o de otro propietario |
| 409 | `EXECUTION_IN_PROGRESS` | Hay un intento activo en esa sesión |
| 409 | `IDEMPOTENCY_CONFLICT` | Misma clave con otra pregunta o agente |
| 409 | `EXECUTION_FAILED` | La clave corresponde a un intento fallido |
| 422 | `VALIDATION_ERROR` | Entrada inválida |
| 422 | `AGENT_INPUT_BLOCKED` / `AGENT_OUTPUT_BLOCKED` | Contenido bloqueado por guardrail configurado |
| 502 | `AGENT_UNAVAILABLE` | Fallo del agente o salida inválida |
| 503 | `AGENT_NOT_CONFIGURED` / `AGENT_NOT_FOUND` | Configuración o registro no disponible |
| 503 | `GUARDRAIL_NOT_CONFIGURED` / `GUARDRAIL_UNAVAILABLE` | Configuración incompleta o fallo de evaluación |
| 504 | `AGENT_TIMEOUT` | Deadline agotado o reserva no vigente al finalizar |
| 500 | `INTERNAL_SERVER_ERROR` | Fallo inesperado, por ejemplo de persistencia |

Los errores de SQL ocurren dentro de una tool; el SDK puede entregarlos al
modelo y este puede responder explicando el fallo. Un HTTP 201 no demuestra
por sí solo que se ejecutó SQL correctamente. Ver [restricciones SQL](../data/business-agents.md).

## Diagrama de flujo

```mermaid
flowchart TD
    A["POST pregunta: validar Zod, JWT y scope user"] --> B{"¿Entrada y acceso válidos?"}
    B -->|No| ERR["Error HTTP: 422 / 401 / 403"]
    B -->|Sí| C["ChatUseCase: acquire sobre sesión propia"]
    C -.-> DB[("PostgreSQL: sesión y ejecuciones")]
    C --> D{"¿Propiedad y clave permiten continuar?"}
    D -->|No| CONFLICT["404 o 409"]
    D -->|Éxito previo| REPLAY["Devolver intercambio existente: 201"]
    D -->|Reserva nueva| H["Leer historial y despachar al runner y registro"]
    H --> I["Agente seleccionado construye modelo, tools y hooks"]
    I --> J["Principal: evaluar entrada si guardrail activo"]
    J -->|Bloqueada / error| FAIL["Intentar persistir uso y marcar failed"]
    J -->|Permitida u otro agente| K["Invocar modelo y herramientas según la pregunta"]
    K -.-> DATA[("PostgreSQL: SELECT restringido en agent_demo")]
    K -.-> KB["Conocimiento opcional"]
    K -.-> SDK["Modelo configurado"]
    K --> U["Observador persiste uso por invocación"]
    U -.-> DB
    U --> O["Validar salida y guardrail de salida del principal"]
    O -->|Error / bloqueo| FAIL
    K -->|Error o deadline| FAIL
    H -->|Error o deadline| FAIL
    O -->|Válida| F["Finalizar ejecución e intercambio en transacción"]
    F -.-> DB
    F -->|Reserva vigente| OK["201: respuesta e identificadores"]
    F -->|Reserva vencida / fallo| FAIL
    FAIL -.-> DB
    FAIL --> E["Error HTTP sin respuesta exitosa"]
```

El diagrama detalla el principal y el punto de despacho a otros agentes; los
nodos del grafo tienen sus propias herramientas y no heredan SQL ni guardrails.

## Evidencia y límites

[Controller](../../src/infraestructure/controllers/v1/chat.controller.ts),
[schema](../../src/infraestructure/schemas/chat.schema.ts),
[ChatUseCase](../../src/application/use-cases/chat/chat.usecase.ts),
[despacho](../../src/application/use-cases/agents/process-business-question.usecase.ts),
[agente principal](../../src/infraestructure/agents/insights-business.agent.ts) y
[repositorio de ejecuciones](../../src/infraestructure/database/repositories/agent-execution-prisma.repository.ts).
Pruebas en `test/application/use-cases/chat`, `test/infraestructure/agents` y
`test/infraestructure/http/server.fastify.spec.ts`. Son verificaciones aisladas;
ver [puesta en marcha](../operations/puesta-en-marcha.md) para aceptación real.
