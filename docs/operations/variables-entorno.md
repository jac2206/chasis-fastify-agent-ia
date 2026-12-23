# Variables de entorno

## Crear la configuración local

El archivo [`.env.example`](../../.env.example) enumera las variables sin claves
reales. Si todavía no tienes `.env`, copia el ejemplo desde PowerShell:

```powershell
Copy-Item .env.example .env
```

Edita `.env` localmente y completa los valores. No lo subas al repositorio ni
compartas claves. No sobrescribas un `.env` existente con el comando anterior.
La aplicación carga `.env` por defecto. `DOTENV_CONFIG_PATH` permite seleccionar
otro archivo para el backend; `.env.local` no se carga automáticamente. Prisma
usa su propia configuración `dotenv/config` y las semillas necesitan variables
en su proceso; no asumas que todos cargan el mismo archivo alternativo.

## Aplicación, HTTP y autenticación

| Variable | Uso y valor predeterminado |
| --- | --- |
| `NODE_ENV` | Nombre del entorno; `development` si se omite. |
| `PORT` | Puerto HTTP; `3000` si se omite. |
| `DATABASE_URL` | Conexión PostgreSQL; obligatoria. La URL del equipo usa `localhost`; dentro de Compose usa el servicio `db`. |
| `JWT_SECRET` | Secreto para firmar JWT; obligatorio y propio del entorno. |
| `JWT_ACCESS_EXPIRES_IN` | Vigencia del token de acceso; `15m` por defecto. |
| `JWT_REFRESH_EXPIRES_IN` | Vigencia del refresh token; `30d` por defecto. |
| `CORS_ORIGINS` | Orígenes permitidos separados por comas; por defecto los orígenes locales de `src/config/env.ts`. |
| `LOG_LEVEL` | Nivel de Winston; `info` por defecto. |
| `SHOW_ENV` | Si es `true`, imprime la configuración de aplicación filtrada; por defecto `false`. |
| `HTTP_TIME_OUT` | Timeout del cliente HTTP de salida en milisegundos; `20000` por defecto. No es el deadline del agente. |
| `DOTENV_CONFIG_PATH` | Ruta alternativa de archivo para la aplicación y pruebas; opcional. |

## Agentes y modelos conversacionales

Para obtener claves, elegir modelos y configurar cada proveedor paso a paso,
consulta [proveedores de modelos](proveedores-llm.md).

| Variable | Uso y valor predeterminado |
| --- | --- |
| `AGENT_ID` | Agente predeterminado del chat; `business-question` si se omite. La petición puede indicar otro ID registrado. |
| `AGENT_PROVIDER` | `bedrock`, `gemini`, `openai`, `anthropic` o `groq`. Si falta y se define `AGENT_MODEL`, se usa Bedrock. |
| `AGENT_MODEL` | Identificador del modelo principal. Sin modelo, health/auth pueden iniciar, pero la pregunta no puede ejecutarse. |
| `AGENT_TIMEOUT_MS` | Deadline del agente, entero entre 1 y 600000 ms; `120000` por defecto. Si se define, no dejar vacío. |
| `GOOGLE_API_KEY` | Clave para el modelo Gemini y/o embeddings Gemini seleccionados. |
| `OPENAI_API_KEY` | Clave para el modelo OpenAI y/o embeddings OpenAI seleccionados. |
| `ANTHROPIC_API_KEY` | Clave requerida si se selecciona Anthropic. |
| `GROQ_API_KEY` | Clave requerida si se selecciona Groq. |
| `AWS_REGION` | Región requerida para modelo Bedrock o Bedrock Knowledge Bases. La identidad AWS se resuelve mediante la cadena estándar del SDK. |
| `RESEARCH_AGENT_PROVIDER`, `RESEARCH_AGENT_MODEL` | Par opcional para investigación. Configurar ambos; si se omiten, heredan el principal. |
| `SUMMARY_AGENT_PROVIDER`, `SUMMARY_AGENT_MODEL` | Par opcional para resumen. Configurar ambos; si se omiten, heredan el principal. |

Un proveedor explícito sin modelo, o un par parcial de research/summary, hace
fallar la validación. Que una clave exista no demuestra que el modelo esté
habilitado o que admita herramientas y salida estructurada: se prueba con el
proveedor real.

## Conocimiento y embeddings

| Variable | Uso y valor predeterminado |
| --- | --- |
| `KNOWLEDGE_PROVIDER` | Vacío: sin `search_kb`; `pgvector`: PostgreSQL; `bedrock`: Bedrock Knowledge Bases. |
| `BEDROCK_KNOWLEDGE_BASE_ID` | Identificador requerido si el conocimiento seleccionado es Bedrock; también requiere `AWS_REGION`. |
| `EMBEDDING_PROVIDER` | Para pgvector: `openai` o `gemini`; `openai` si se omite. Es independiente de `AGENT_PROVIDER`. |
| `EMBEDDING_MODEL` | Modelo de embeddings. Por defecto `text-embedding-3-small` con OpenAI o `gemini-embedding-001` con Gemini. Debe admitir salida de 1536 dimensiones. |
| `AGENT_GUARDRAILS_ENABLED` | `true` o `false`; `true` por defecto. Controla el guardrail Bedrock del agente principal, si está configurado. Si se define, no dejar vacío. |
| `BEDROCK_GUARDRAIL_ID`, `BEDROCK_GUARDRAIL_VERSION` | Par opcional para evaluar entrada y salida del principal cuando usa modelo Bedrock. Sin ambos se omite la evaluación; no configurar solo uno. |

Para Gemini con pgvector se puede usar la misma `GOOGLE_API_KEY` para chat y
embeddings. No se requiere OpenAI salvo que se seleccione como proveedor de
modelo o embeddings. Cambiar proveedor o modelo de embeddings requiere volver a
indexar los textos: las búsquedas filtran por su identidad. Ver
[datos y configuración](../data/chats-agentes.md).

## Ejemplo de selección para Gemini

Además de `DATABASE_URL` y `JWT_SECRET` propios del entorno, configura:

```env
AGENT_PROVIDER=gemini
AGENT_MODEL=<modelo-conversacional-habilitado>
GOOGLE_API_KEY=<clave-local>
KNOWLEDGE_PROVIDER=pgvector
EMBEDDING_PROVIDER=gemini
EMBEDDING_MODEL=gemini-embedding-001
```

Los valores entre `< >` son marcadores, no credenciales utilizables. Las
llamadas y semillas de embeddings pueden generar consumo. Para probar solo
SQL deja `KNOWLEDGE_PROVIDER` vacío y no necesitas cargar conocimiento.

## Compose y semillas

La sección `environment` de `docker-compose.yml` define las variables del
contenedor `app`; un `.env` del host no inyecta automáticamente todas las
variables del proveedor en ese contenedor. La API con `npm run dev` sí carga
su archivo local por defecto. El script de negocio y el de conocimiento no
leen `.env` por sí mismos: ver los comandos concretos en
[puesta en marcha](puesta-en-marcha.md). No ejecutar semillas contra un destino
sin revisar; la de conocimiento realiza llamadas externas y actualiza filas con
los mismos UUID.
