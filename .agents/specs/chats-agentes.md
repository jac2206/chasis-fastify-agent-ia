# Conversaciones con agentes

Ejecuciones: se registra cada intento antes de invocar al modelo. Estados
running, succeeded y failed. Cada sesion admite una ejecucion running mediante
indice unico parcial en PostgreSQL. requestId UUID es opcional; si no se envia,
se genera uno. Se garantiza unicidad por sesion y requestId. Repetirlo con la
misma pregunta y agente reutiliza el resultado terminal; con otro contenido
responde 409. Un intento running responde 409 y no duplica generacion.
El bloqueo incluye la lectura del historial posterior a adquirir el turno.
Deadline configurable AGENT_TIMEOUT_MS, por defecto 120000 ms; la reserva vence
30 segundos despues. Los intentos vencidos pasan a failed al consultar o
adquirir otro turno. Un intento vencido no puede guardar un intercambio tardio.
No hay reintentos automaticos de errores: una nueva generacion requiere nueva
clave. Cancelacion cooperativa al llegar al deadline; desconectar el navegador
no cancela la generacion. Los tokens observados se guardan por invocacion con
upsert independiente del exito del intercambio. Consumo no informado es null;
no se prometen contadores que el proveedor no entrega.
SSE emite execution_started, thinking, tool_started y tool_finished ademas de
accepted/completed/error. Nunca expone argumentos ni resultados de tools.
Se agrega consulta de ejecucion por requestId con verificacion de propietario.
Los errores se centralizan y los casos de uso dependen de contratos explicitos.
La configuracion seleccionada se valida al iniciar; IA sin seleccionar permite
arrancar health y autenticacion sin credenciales de modelos.

Responsabilidades: el runner selecciona el agente por registro. Cada agente
construye su instancia Strands con modelo, prompt, herramientas, schema y hooks
propios. Se retira StrandsAgentExecutor. Las fabricas compartidas no deciden
politicas ni herramientas. Los imports de modulos y tipos van al inicio.
El CRUD de sesiones e intercambios utiliza Prisma con filtros de propietario;
SQL directo se reserva a execute_sql y busqueda vectorial no soportada por ORM.

Consolidacion solicitada: InsightsBusinessAgent es el agente principal por
defecto. Su bucle genera SELECT, llama execute_sql y responde en lenguaje
natural. Se eliminan ChatAgent, LegacyInsightsAgent y TextToSqlAgent. El caso
de uso despacha business-question al runner. La definicion del agente declara
herramientas, hooks y guardrails. Los prompts del sistema estan en espanol.
Los guardrails Bedrock se evaluan antes y despues de la generacion solo con
modelo Bedrock y configuracion completa. Sin guardrail configurado se declara
deshabilitado; errores del proveedor de guardrails bloquean la respuesta.
Los proveedores directos no invocan AWS para guardrails. La herramienta SQL
mantiene validacion AST, solo lectura y limites sobre datos sinteticos.

El registro por agentId conserva el contrato run(input, context). El runner
no depende de Strands. Los datos de clientes y compras son sinteticos y
compartidos; no representan usuarios de login. El JSON se carga mediante un
script independiente. La herramienta solo consulta agent_demo.customers y
agent_demo.transactions con validacion AST y transaccion de solo lectura.
La memoria y los tokens se guardan por propietario y sesion en PostgreSQL.

Ampliacion: el propietario puede consultar una sesion, renombrarla y eliminarla
junto con sus intercambios. Sesiones inexistentes o ajenas responden 404.
HTTP ofrece un POST de preguntas normal y otro con eventos SSE: accepted,
completed o error, con comentarios de mantenimiento de conexion. El frontend
consume SSE mediante fetch autenticado. Los eventos completed contienen el
intercambio persistido; no se prometen deltas de tokens. Desconectar el cliente
no cancela la generacion ni su persistencia. Se retira la integracion PokeAPI.

Esta especificación describe el alcance solicitado para el chasis de agentes.
El usuario autenticado crea sesiones y consulta únicamente sus propias sesiones
e intercambios. Cada intercambio conserva pregunta, respuesta, proveedor, modelo,
fecha y uso de tokens informado por el proveedor; los valores desconocidos no se
interpretan como cero. La invocación HTTP espera de forma asíncrona la respuesta.

La ejecución usa agentes Strands 1.25 configurables y permite emplear Bedrock,
Gemini, OpenAI, Anthropic o Groq. La recuperación de conocimiento es configurable
entre Bedrock Knowledge Bases y PostgreSQL con pgvector; los embeddings de una
colección deben usar el mismo modelo y dimensión para indexar y consultar.
PostgreSQL conserva sesiones y conversaciones. El SQL generado solo se admite
en los modos de negocio con las restricciones descritas. Una instalación
sin configuración de IA no debe requerir credenciales
de proveedores no seleccionados.

Los resultados se documentan en OpenAPI. Las pruebas deben cubrir aislamiento
entre usuarios, validación, errores de proveedores, historial y conteo de tokens.
Las migraciones y semillas son artefactos versionados; no se ejecutan en bases
reales como parte de la verificación. Retención adicional, recuperación de conversaciones eliminadas,
precios y límites de consumo necesitan definición específica del despliegue.
