# Datos y configuración del chasis de agentes

La [gestion de ejecuciones](executions.md) agrega requestId, consumo en fallos,
exclusividad por sesion y eventos de progreso. Para extender el catalogo ver
[crear un agente](../agents/crear-agente.md).

Consultar [alineacion con la referencia](reference-alignment.md) para el catalogo
de agentes y la seleccion opcional de agentId por pregunta.

Para probar consultas de negocio y execute_sql, consultar
[agentes y datos de demostracion](business-agents.md).

Nombre del paquete y servicio: `chasis-fastify-agent-ia`.

Las carpetas de agentes separan `models/` (fabrica de modelos), `prompts/`,
`tools/` y `knowledge/`. `AgentRunnerService` selecciona el agente mediante el
registro. Cada agente construye su instancia y decide sus herramientas, hooks,
prompt y schema. La fabrica compartida recibe estas opciones sin decidirlas.
Las sesiones e historial usan ChatPrismaRepository; la finalización de ejecución
e intercambio usa AgentExecutionPrismaRepository, ambos con Prisma. SQL
directo queda para execute_sql y los operadores vectoriales de pgvector.

## Operaciones para el frontend

- `GET /chasis/v1/chats/:sessionId`: consultar una sesion propia.
- `PATCH /chasis/v1/chats/:sessionId` con `{"title":"Nuevo nombre"}`: renombrar.
- `DELETE /chasis/v1/chats/:sessionId`: elimina la sesion y su historial.
- `POST /chasis/v1/chats/:sessionId/exchanges/events`: pregunta por HTTP SSE.
  Emite `accepted`, `execution_started`, `thinking`, `tool_started`,
  `tool_finished`, comentarios de espera, y `completed` con el intercambio
  persistido o `error`. No emite texto token por token. Una desconexion del
  navegador no cancela la generacion ni impide guardar la respuesta.

Para SSE autenticado se usa `fetch` POST; EventSource nativo no permite pasar
el encabezado Authorization. CORS debe permitir el origen del frontend.

El esquema previsto es `test`, el mismo que usan los modelos existentes. Los
archivos Prisma y las migraciones describen el estado deseado del repositorio;
no demuestran que estén aplicados a ninguna base.

```mermaid
erDiagram
  users ||--o{ chat_sessions : posee
  chat_sessions ||--o{ chat_exchanges : contiene
  users {
    uuid id PK
    string document_number UK
  }
  chat_sessions {
    uuid id PK
    uuid user_id FK
    string title
    timestamptz created_at
    timestamptz updated_at
  }
  chat_exchanges {
    uuid id PK
    uuid session_id FK
    jsonb question
    jsonb answer
    string provider
    string model
    int input_tokens
    int output_tokens
    int total_tokens
    jsonb runs
    timestamptz created_at
  }
  knowledge_chunks {
    uuid id PK
    string source
    text content
    string embedding_model
    vector embedding
    jsonb metadata
    timestamptz created_at
  }
```

Los identificadores son UUID. Los campos `question` y `answer` contienen un
objeto JSON con `text`; los contadores son opcionales y se registran según el
proveedor. `updated_at` cambia cuando se guarda un intercambio. Se indexan la
propiedad y fecha de sesión, el historial por sesión y fecha, el modelo de
embeddings y la similitud vectorial. El borrado de un usuario elimina sus
sesiones e intercambios; aún deben definirse políticas de retención y recuperación.
El diagrama no se ha renderizado con un motor Mermaid.

La migración de conocimiento requiere PostgreSQL con la extensión pgvector y
soporte HNSW instalados. Las migraciones son aditivas y no se han ejecutado.
Antes de aplicarlas se deben revisar permisos de extensión, compatibilidad,
respaldo, bloqueos y plan de recuperación del entorno. Las migraciones no se
deshacen automáticamente y eliminar tablas causaría pérdida de datos.

## Uso de la API

Las rutas requieren JWT de usuario: `POST /chasis/v1/chats`,
`GET /chasis/v1/chats`, `GET /chasis/v1/chats/:sessionId/exchanges` y
`POST /chasis/v1/chats/:sessionId/exchanges`. El cuerpo de esta última es
`{"question":"..."}`. La respuesta HTTP espera de forma asíncrona la ejecución
del agente; no hay cola ni WebSocket. Se recuperan hasta los 100 intercambios
más recientes y se envían los 20 últimos al modelo. Se deben coordinar las
peticiones desde el cliente: el servidor admite una pregunta activa por sesión
y rechaza otra con 409. `requestId` permite reintentar sin repetir una ejecución
exitosa. El endpoint de estado permite recuperar el resultado tras desconectarse.

## Configuración

Variables suministradas por el entorno de despliegue. AgentConfigService valida
proveedores y modelos seleccionados, credenciales necesarias, deadline y pares
de guardrail antes de abrir el servidor. Una instalación sin IA seleccionada
puede iniciar autenticación y health; las preguntas requieren modelo.

- `AGENT_PROVIDER`: `bedrock`, `gemini`, `openai`, `anthropic` o `groq`.
- `AGENT_MODEL`: identificador del modelo del proveedor seleccionado.
- `AGENT_ID`: agente predeterminado; business-question si se omite. Los ids
  registrados también se pueden seleccionar por pregunta mediante agentId.
- `RESEARCH_AGENT_PROVIDER` / `RESEARCH_AGENT_MODEL` y
  `SUMMARY_AGENT_PROVIDER` / `SUMMARY_AGENT_MODEL`: pares opcionales por nodo
  del grafo. Cada par debe estar completo; si se omite hereda el principal.
- `AGENT_TIMEOUT_MS`: presupuesto de ejecución entre 1 y 600000 ms; por defecto
  120000. La cancelación se solicita al SDK al vencer ese plazo.
- `OPENAI_API_KEY`, `GOOGLE_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`:
  solo las claves de los proveedores utilizados.
- `AWS_REGION` y credenciales estándar de AWS cuando se usa Bedrock.
- `BEDROCK_GUARDRAIL_ID` y `BEDROCK_GUARDRAIL_VERSION`: par opcional para
  evaluar entrada/salida del agente principal Bedrock. Sin ambos se omite la
  evaluación; con solo uno la configuración es inválida.
- `AGENT_GUARDRAILS_ENABLED=false` desactiva esa evaluación; admite true/false
  y por defecto está habilitada si hay guardrail completo. Los modelos directos
  no llaman Bedrock para guardrails.
- `KNOWLEDGE_PROVIDER`: vacío para desactivar búsqueda, `bedrock` o `pgvector`.
- `BEDROCK_KNOWLEDGE_BASE_ID`: identificador de la base si se usa Bedrock.
- `EMBEDDING_MODEL`: modelo de embeddings OpenAI para pgvector; por defecto
  `text-embedding-3-small`, con 1536 dimensiones. Se requiere `OPENAI_API_KEY`
  para embeddings aunque el modelo conversacional sea de otro proveedor.

`npm run seed:knowledge` llama al proveedor de embeddings y escribe el documento
sintético de `seeds/knowledge.json` en la base indicada por `DATABASE_URL`.
El identificador estable permite repetir la carga actualizando el ejemplo.
No ejecutarlo en producción sin revisar los datos y el destino. Cambiar el
modelo de embeddings exige reindexar los documentos correspondientes.

La selección de modelos es global por proceso. `runs` conserva el proveedor,
modelo y tokens de cada agente; los totales del intercambio solo se suman si
todas las invocaciones los informan. La paginación, el aislamiento de documentos por
usuario y los proveedores adicionales de embeddings quedan pendientes.

## Operación y documentación relacionada

Compose incluye PostgreSQL 15 con pgvector; instalar los binarios no crea las
tablas ni carga información. La historia de migraciones requiere la extensión
incluso si la búsqueda se desactiva. Ver [puesta en marcha](../operations/puesta-en-marcha.md).
El índice de todos los contratos HTTP está en [visión general](../main.md).
Los intentos, snapshots y el índice único parcial se describen en
[ejecuciones](executions.md), junto con sus límites de retención y recuperación.
