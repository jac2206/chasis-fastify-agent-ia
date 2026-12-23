# Chasis Fastify Agent IA: visión general

## Propósito y alcance

Backend reutilizable de agentes con conversaciones persistentes por usuario.
El flujo principal responde preguntas de compras sintéticas mediante SQL de
solo lectura y una respuesta en español. Conserva autenticación, usuarios y
clientes técnicos como capacidades de soporte. No incluye frontend, cola de
trabajos, DynamoDB ni WebSocket; la comunicación de progreso usa HTTP SSE.

## Componentes y ejecución

```mermaid
flowchart TB
    HTTP["Cliente HTTP / frontend"] --> API["Fastify: Zod, JWT y scopes"]
    API --> CHAT["ChatUseCase"]
    CHAT --> EXEC["AgentExecutionPrismaRepository: reservar turno"]
    EXEC -.-> DB[("PostgreSQL: sesiones, ejecuciones, uso e historial")]
    CHAT --> UC["ProcessBusinessQuestionUseCase"]
    UC --> RUN["AgentRunnerService y AgentRegistry"]
    RUN --> AGENT["Agente seleccionado: instancia propia de Strands 1.25"]
    AGENT -.-> MODEL["Modelo configurado: Bedrock / Gemini / OpenAI / Anthropic / Groq"]
    AGENT --> TOOLS["Herramientas y hooks propios"]
    TOOLS -.-> DATA[("agent_demo: clientes y compras")]
    TOOLS -.-> KB["Conocimiento opcional: Bedrock KB / pgvector"]
    AGENT --> AUDIT["Observador de uso y resultado"]
    AUDIT --> CHAT
    CHAT --> FIN["Finalizar ejecución e intercambio en transacción"]
    FIN -.-> DB
    CHAT --> OUT["JSON o eventos SSE"]
    OUT --> HTTP
```

La vista muestra el recorrido exitoso. Las ramas de error y reintento se
explican en el [caso de uso principal](use-case/process-business-question.md).

| Área | Implementación observada |
| --- | --- |
| HTTP | Fastify 5, prefijo `/chasis-agent/v1`; controllers como plugins |
| Contratos | Zod con validación y serialización; OpenAPI desde las rutas |
| Aplicación | `ChatUseCase` orquesta sesiones y ejecuciones; `ProcessBusinessQuestionUseCase` despacha al runner |
| Agentes | `IAgent.run`, registro por id; cada agente declara construcción, herramientas y hooks |
| Persistencia | Prisma 7 y PostgreSQL; SQL directo restringido para tools y pgvector |
| Composición | Awilix CLASSIC: nombres de constructor coinciden con el registro |
| Seguridad | JWT HS256, scopes y filtros de propietario en chats |
| Observabilidad | Winston y eventos seguros de progreso; uso de tokens reportado por SDK |
| Verificación | Vitest, app.inject, cobertura V8, Biome y compilación TypeScript |

## Agentes, modelos y conocimiento

`business-question` selecciona `InsightsBusinessAgent` por defecto. El agente
puede utilizar `execute_sql` sobre `agent_demo.customers` y
`agent_demo.transactions`; `search_kb` se registra cuando hay conocimiento
configurado. No se garantiza que todo mensaje produzca una consulta: el modelo
decide las llamadas según la pregunta, el prompt y las herramientas disponibles.

El chat actual despacha todos los agentes mediante `ProcessBusinessQuestionUseCase`.
Un caso de uso distinto puede invocar el puerto del runner, pero debe implementar
o integrar explícitamente la persistencia, autorización y progreso que requiera.
La [guía de agentes](agents/crear-agente.md) describe las dos opciones.

Los ids `example.graph-workflow`, `example.graph-research` y
`example.graph-summarize` permiten probar investigación y resumen. El grafo
nativo de Strands enlaza dos nodos y tiene un límite propio de 120 segundos,
además del deadline general del chat. No usa la herramienta SQL del principal.

El proveedor conversacional y el de conocimiento son independientes. pgvector
usa embeddings OpenAI o Gemini de 1536 dimensiones y filtra por proveedor y modelo.
Los guardrails implementados evalúan entrada y salida únicamente para el agente
principal con modelo Bedrock y configuración completa. No existe un guardrail
universal de contenido para proveedores directos.

## Datos y consistencia

- `test`: usuarios, direcciones, clientes técnicos, refresh tokens, chats,
  intercambios, ejecuciones, snapshots de uso y fragmentos de conocimiento.
- `agent_demo`: clientes y transacciones sintéticas compartidas. No son cuentas
  de autenticación ni datos privados de cada usuario.
- El índice único parcial impide dos ejecuciones `running` por sesión. La
  reserva se toma antes de leer historial; el cierre exitoso y el intercambio
  se confirman juntos. No hay una transacción abierta mientras responde el modelo.
- `requestId` identifica un intento por sesión. Una repetición exitosa devuelve
  el intercambio existente; no vuelve a generar. Un fallo exige una nueva clave.
- El uso se persiste por invocación y puede existir sin intercambio exitoso.
  Valores desconocidos son `null`; estos contadores no son una factura.
- Eliminar la sesión elimina historial, ejecuciones y uso. No hay retención
  independiente de auditoría ni aislamiento por usuario de los documentos de KB.

Ver [datos y configuración](data/chats-agentes.md), [ejecuciones](data/executions.md)
y [usuarios y autenticación](data/usuarios-autenticacion.md).

## Casos de uso implementados

| Módulo | Caso de uso |
| --- | --- |
| Agentes | [Procesar pregunta y guardar respuesta](use-case/process-business-question.md) |
| Agentes / frontend | [Preguntar y recibir progreso SSE](use-case/send-chat-question-events.md) |
| Chats | [Crear sesión](use-case/create-chat.md) · [Listar sesiones](use-case/list-chats.md) |
| Chats | [Consultar sesión](use-case/get-chat.md) · [Renombrar](use-case/rename-chat.md) · [Eliminar](use-case/delete-chat.md) |
| Chats | [Consultar historial](use-case/get-chat-history.md) · [Consultar ejecución](use-case/get-agent-execution.md) |
| Usuarios | [Registrar](use-case/register-user.md) · [Listar](use-case/list-users.md) · [Consultar perfil](use-case/get-current-user.md) |
| Autenticación | [Login](use-case/login-user.md) · [Renovar tokens](use-case/refresh-tokens.md) · [Logout](use-case/logout.md) |
| Clientes técnicos | [Obtener token](use-case/client-credentials.md) · [Crear cliente](use-case/create-service-client.md) |
| Clientes técnicos | [Rotar secreto](use-case/rotate-service-client-secret.md) · [Deshabilitar](use-case/disable-service-client.md) |
| Operación | [Health](use-case/health-check.md) |

Las rutas de chats requieren scope `user` y toman el propietario del claim `sub`.
Un token técnico no sustituye automáticamente la identidad de un usuario del chat.
El listado de usuarios exige `users:read`; la administración de clientes exige
`service-clients:manage`. El registro público no concede esos permisos administrativos.

## HTTP, errores y frontend

Los handlers usan datos validados y resuelven casos de uso desde el scope Awilix.
El error handler responde `{ code, message }` sin detalles internos; entradas
inválidas reciben `422 VALIDATION_ERROR`. Los errores después de iniciar SSE
viajan como evento `error` dentro del HTTP 200 ya abierto.

SSE publica etapas, nombres públicos de herramientas y mensajes; no publica
argumentos SQL, filas, razonamiento interno ni deltas de tokens. El cliente usa
`fetch` POST con Bearer; el cierre del navegador no cancela la generación.
CORS permite los orígenes configurados y expone `X-Request-Id`.

## Infraestructura y entrega

Compose contiene la API, PostgreSQL 15 con pgvector y utilidades Floci/SQS
para el entorno AWS local. La API no usa SQS, DynamoDB ni EventBridge para el
chat. La imagen Docker compila con Node.js 24 y copia `dist` a un runtime que
solo instala dependencias de producción. No contiene Prisma CLI ni semillas.

Las definiciones de pipelines están comentadas y no ejecutan sus etapas. Al
reactivarlas, conservarían generación de Prisma, cobertura y compilación; Azure
añadiría Biome y GitHub análisis Sonar. No preparan la base automáticamente.
El health HTTP no consulta activamente la
base; el bootstrap sí exige una conexión inicial antes de abrir el listener.

## Navegación y límites de evidencia

- [Inicio y despliegue](operations/puesta-en-marcha.md).
- [Variables de entorno y configuración por proveedor](operations/variables-entorno.md).
- [Guía de proveedores de modelos](operations/proveedores-llm.md).
- [Crear un agente](agents/crear-agente.md).
- [Datos sintéticos y SQL](data/business-agents.md).
- [Relación con el backend de referencia](data/reference-alignment.md).
- [Instrucciones para colaboradores](../AGENTS.md).

Los modelos, migraciones y pipelines describen artefactos del repositorio,
no prueban que exista una base preparada o un despliegue. La integración con
PostgreSQL, modelos reales, proxy SSE y concurrencia entre procesos debe
validarse al iniciar el entorno. Los diagramas describen código; su revisión
sintáctica o renderizado se informa por separado.

La [arquitectura del chasis](architecture/architecture.md) incluye los
componentes actuales y una propuesta AWS separada del despliegue observado.
