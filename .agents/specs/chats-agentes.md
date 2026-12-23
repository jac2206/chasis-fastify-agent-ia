# Conversaciones con agentes

Trazabilidad de prompts: cada prompt de sistema declara un identificador y una
versión junto a su texto. El agente pasa los mismos metadatos a los runs y al
observador de uso, incluidos los nodos del grafo; no se reescriben registros
anteriores. Cambiar el contenido o su construcción requiere actualizar la versión.
El constructor del prompt de negocio acepta un parámetro de esquema de tipo
`string`; el agente actual pasa `agent_demo` desde el servidor. Cambiar el texto
del prompt no amplía la lista SQL permitida ni el contrato HTTP: otro esquema
requiere definir y validar su fuente y actualizar la autorización SQL y permisos.
La versión no almacena el texto completo ni valores de parámetros variables.

Embeddings pgvector: EMBEDDING_PROVIDER admite `openai` o `gemini`; si se
omite usa openai para preservar instalaciones existentes. EMBEDDING_MODEL se
elige por proveedor (openai: text-embedding-3-small; gemini:
gemini-embedding-001). Carga y consulta comparten configuración, solicitan
1536 dimensiones y validan vectores finitos no nulos. Gemini usa tipos de
tarea de documento/consulta para gemini-embedding-001. Cada proveedor/modelo
usa una identidad separada al buscar; los modelos OpenAI existentes conservan
su identificador previo. Cambiar proveedor o modelo exige reindexar contenidos.
No se requieren credenciales OpenAI cuando se selecciona Gemini. No cambia la
estructura de base ni se ejecutan migraciones ni semillas durante las pruebas.

Datos de prueba: ocho clientes y 33 compras sintéticas con monedas COP y USD;
ocho fragmentos de conocimiento. Los totales esperados de la semilla en una
base demo sin otras transacciones son 2445000 COP y 325 USD por separado.
Los scripts conservan otras filas y no forman parte del arranque automático.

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
Si AGENT_PROVIDER se omite o esta vacio, el proveedor principal es Bedrock.
AGENT_MODEL sigue siendo explicito: sin proveedor ni modelo configurados pueden
iniciar health y autenticacion, pero una pregunta devuelve AGENT_NOT_CONFIGURED.
Si hay modelo Bedrock se exige AWS_REGION; para Gemini se selecciona gemini y
se requieren su modelo y GOOGLE_API_KEY. Los roles del grafo heredan el par.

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
