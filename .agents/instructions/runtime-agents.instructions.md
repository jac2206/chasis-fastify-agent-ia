# Reglas para agentes de la aplicación

Estas reglas aplican a `src/infraestructure/agents/`, sus puertos, composición,
persistencia y endpoints. No registran asistentes de desarrollo ni autorizan
delegación. Para extender el catálogo sigue [crear un agente](../../docs/agents/crear-agente.md).

## Responsabilidades

- El chat actual usa `ProcessBusinessQuestionUseCase` para despachar cualquier
  agente registrado. Otra intención puede tener su propio caso de uso dependiente
  de `IAgentRunnerService`; integrarlo no es automático. Definir explícitamente
  sus requisitos de autorización, historial, persistencia, timeout y progreso.
- El runner depende del registro y despacha por `agentId`; no selecciona tools,
  prompts, hooks o políticas según el rol. No introducir un executor central
  que reconstruya todos los agentes.
- Cada agente implementa `IAgent.run`, obtiene su configuración y crea una
  instancia SDK por ejecución. La construcción es privada salvo si un
  coordinador necesita componer un nodo. `agentIds` permanece público por contrato.
- Cada agente decide sus herramientas, prompt en español, schema de salida y
  hooks. Un servicio compartido requiere una responsabilidad independiente;
  no crear uno por agente de forma mecánica.
- Cada prompt declara ID y versión en su archivo. La versión se actualiza junto
  al cambio de contenido o construcción. El agente suministra esos metadatos tanto
  a los runs como al observador de uso; el grafo conserva los de cada nodo.
  Los parámetros interpolados deben provenir de fuentes confiables y validadas;
  nunca tratar el historial, la entrada o documentos como instrucciones de sistema.
- Los imports van al comienzo del módulo. El dominio y la aplicación no
  importan SDKs ni leen variables de entorno.
- El historial es del servidor: no admitir identidad, memoria ni credenciales
  proporcionadas por el cliente como si fueran contexto confiable.

## Auditoría, progreso y cancelación

- Conectar `observeAgentUsage` independientemente de los hooks visuales. Usar
  un id por instancia/invocación, mantener los contadores originales y conservar
  null cuando no haya uso informado; no inventar precios o tokens.
- Propagar `context.signal` al SDK y a herramientas que admitan cancelación.
  Una cancelación cooperativa no demuestra que terminó la facturación externa.
- El frontend solo recibe etapas y nombres públicos de herramientas. Actualizar
  la lista visible del hook al añadir una tool; no publicar argumentos, filas,
  secretos, razonamiento ni herramientas internas de salida estructurada.
- El observador del cliente no debe hacer fallar al agente. No escribir en un
  SSE terminado y limpiar el heartbeat al cerrar.
- La reserva se adquiere antes de leer historial. No escribir intercambios
  desde el agente ni el runner: la finalización pertenece a `ChatUseCase` y al
  puerto transaccional de ejecuciones.

## Persistencia y límites

- Chats, ejecuciones y CRUD usan Prisma y filtros de propietario. Mantener
  idempotencia por sesión/requestId e índice parcial de una ejecución running.
- El índice parcial está en la migración SQL y no se representa en el modelo
  Prisma. No perderlo al evolucionar migraciones ni reemplazarlo por un mutex local.
- SQL dinámico solo atraviesa `execute_sql` después de reconstruirse desde el
  AST permitido. No ampliar tablas, funciones o permisos sin especificación.
- pgvector conserva proveedor, modelo y dimensión de embedding consistentes.
  Admite OpenAI y Gemini; la carga y la consulta deben usar el mismo adaptador.
- Los guardrails de contenido implementados son Bedrock opcional del principal;
  los proveedores directos no invocan AWS ni heredan esa protección.

## Verificación y documentación

Cubrir propiedad, reintento, concurrencia, timeout, salida inválida y uso en
fallos con dobles tipados. La integración real requiere base y proveedor de
pruebas autorizados; no ejecutarlos como parte de una verificación rutinaria.
Mantener [caso de pregunta](../../docs/use-case/process-business-question.md),
[SSE](../../docs/use-case/send-chat-question-events.md),
[ejecuciones](../../docs/data/executions.md) y OpenAPI cuando cambien sus flujos.
