# Alineacion con la referencia

InsightsBusinessAgent es el agente principal, como en pco-agent-ia-poc-back.
Su definicion declara execute_sql, search_kb, hooks y guardrails. En un mismo
bucle interpreta la pregunta, genera SQL, consulta PostgreSQL y responde en
lenguaje natural. No hay ChatAgent, LegacyInsightsAgent ni TextToSqlAgent.

ProcessBusinessQuestionUseCase llama al runner con el agentId seleccionado;
business-question es el predeterminado.
El registro despacha al agente, que construye su instancia Strands con su modelo,
prompt, herramientas, hooks y schema. La fabrica compartida solo recibe las
opciones del agente; no existe un executor que determine politicas por rol. ChatUseCase
administra sesiones, propiedad, reserva del turno, historial, auditoría del uso
y finalización transaccional del intercambio.

## Configuracion principal

- AGENT_PROVIDER y AGENT_MODEL: proveedor y modelo principal.
- AGENT_ID: opcional; business-question por defecto.
- KNOWLEDGE_PROVIDER: bedrock o pgvector; sin valor no se registra search_kb.
- BEDROCK_GUARDRAIL_ID y BEDROCK_GUARDRAIL_VERSION: guardrail opcional para
  modelos Bedrock. Configurar ambos. Sin ambos no hay evaluacion de contenido.
- AGENT_GUARDRAILS_ENABLED=false: desactiva las evaluaciones de contenido.

Con modelos directos (Gemini, OpenAI, Anthropic o Groq) no se invoca Bedrock
para guardrails, aunque haya variables de guardrail configuradas. Si Bedrock
esta seleccionado y falta solo uno de los valores, la ejecucion falla antes
llamar al modelo. Una evaluacion fallida devuelve GUARDRAIL_UNAVAILABLE;
contenido bloqueado devuelve AGENT_INPUT_BLOCKED o AGENT_OUTPUT_BLOCKED.
La respuesta bloqueada no se entrega ni se almacena como respuesta del chat.
Sin guardrail configurado no se afirma que haya proteccion de contenido;
continuan activas la validacion HTTP y las restricciones de execute_sql.

Los hooks registran inicio y fin de invocaciones y herramientas con correlacion,
sin guardar SQL, filas, preguntas ni respuestas completas en logs. Los tokens
se guardan por invocacion en PostgreSQL, incluidos los fallos con uso informado,
y los intercambios exitosos conservan su agregado. Los hooks tambien publican
estados seguros para el frontend. Ver [ejecuciones](executions.md).

## Datos para probar

[seeds/business-data.json](../../seeds/business-data.json) define ocho clientes
ficticios y 33 compras. npm run seed:business los inserta o actualiza usando
DATABASE_URL. No usa modelos ni crea usuarios de autenticacion. Las consultas
solo acceden a agent_demo.customers y agent_demo.transactions; se conservan
solo lectura, validacion AST, timeout y maximo 100 filas. La migracion y las
semillas son archivos versionados: no se aplican al iniciar el servidor.

Pregunta inicial: Cuanto suman las compras por moneda? Tras cargar la semilla,
las compras suman 2445000 COP y 325 USD por separado en una base demo limpia.

## Componentes opcionales

El grafo de investigacion y resumen permanece disponible como ejemplo multiagente
con los ids example.graph-workflow, example.graph-research y example.graph-summarize.
RESEARCH_AGENT_PROVIDER/MODEL y SUMMARY_AGENT_PROVIDER/MODEL permiten modelos
por nodo. No usa execute_sql ni los guardrails del agente principal.

Bedrock Knowledge Bases, pgvector y el modelo conversacional se seleccionan
independientemente. Los embeddings pgvector admiten OpenAI o Gemini de 1536
dimensiones. La memoria es el historial PostgreSQL de la sesion autenticada;
no se introducen DynamoDB, AgentCore, SQS ni WebSockets de API Gateway.
Se mantienen HTTP y SSE, sin transmitir tokens individuales.
