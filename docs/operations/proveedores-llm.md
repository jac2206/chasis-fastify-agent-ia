# Configurar proveedores de modelos

Esta guía explica cómo obtener credenciales, elegir un modelo y configurar los
proveedores que admite el chasis: Bedrock, Gemini, OpenAI, Anthropic y Groq.
Los catálogos, precios, permisos y disponibilidad pueden cambiar: consulta los
enlaces oficiales antes de elegir. Un modelo presente en un catálogo no queda
validado automáticamente para este proyecto.

## Antes de elegir un proveedor

1. Prepara PostgreSQL, migraciones y variables comunes como `DATABASE_URL` y
   `JWT_SECRET` siguiendo la [puesta en marcha](puesta-en-marcha.md). Si aún no
   existe, crea `.env` a partir de `.env.example` como explica la
   [guía de variables](variables-entorno.md); no sobrescribas uno existente.
2. Elige **un** proveedor conversacional de las secciones siguientes y sustituye
   los valores entre `< >` en tu archivo local. Los ejemplos son fragmentos:
   conservan el resto de variables comunes de la aplicación.
3. Escoge un modelo al que tenga acceso tu cuenta y que admita las herramientas
   y la salida estructurada que usa el agente. Verifica también cuotas, región,
   condiciones y costos. Los IDs son específicos de cada proveedor y pueden
   cambiar; no copies un ID de Bedrock en la API directa de otro proveedor.
4. Reinicia la API después de modificar el entorno. Si usas Compose para la API,
   suministra estas variables al contenedor: el `.env` del equipo no se inyecta
   automáticamente completo. Comprueba que las credenciales sigan siendo válidas.

Las claves van en el servidor, nunca en el frontend, Git, mensajes o registros.
Una clave expuesta debe revocarse y reemplazarse desde el proveedor. Al cambiar
de proveedor, revisa también los overrides de investigación y resumen: sus
credenciales y pares se validan si están configurados, aunque el principal cambie.

## Bedrock: AWS

Bedrock es el proveedor por defecto **si se define `AGENT_MODEL` y se omite
`AGENT_PROVIDER`**. Si ambos están vacíos, no hay modelo conversacional listo
para responder. Para evitar ambigüedad, puedes indicar el proveedor explícitamente.

1. Entra a [Amazon Bedrock](https://console.aws.amazon.com/bedrock/) con tu cuenta
   AWS y selecciona la región. En el catálogo identifica un modelo o perfil de
   inferencia que sea compatible con tu caso de uso y esté disponible allí.
   Consulta [modelos e identificadores](https://docs.aws.amazon.com/bedrock/latest/userguide/models-get-info.html)
   y [acceso a modelos](https://docs.aws.amazon.com/bedrock/latest/userguide/model-access.html).
2. Configura una identidad de AWS para el proceso mediante la cadena estándar del
   SDK, por ejemplo un perfil local o un rol en AWS. Concede los permisos de
   inferencia necesarios y, si corresponde, acceso a la base de conocimiento o
   guardrail. El chasis no necesita `ANTHROPIC_API_KEY` para usar un modelo de
   Anthropic a través de Bedrock. Ver [requisitos de inferencia](https://docs.aws.amazon.com/bedrock/latest/userguide/inference-prereq.html).
3. Configura el ID exacto de modelo o perfil que corresponda a esa cuenta y región:

```env
AGENT_PROVIDER=bedrock
AGENT_MODEL=<id-de-modelo-o-perfil-bedrock>
AWS_REGION=<region-aws>
```

La integración usa `BedrockModel` y credenciales AWS del SDK; no asumas que
una clave de API de Bedrock se configure con las variables de Gemini o Anthropic.
`AWS_REGION` es obligatoria para este proyecto. Si usas Bedrock real, revisa que
el proceso no esté dirigido al endpoint de Floci configurado para desarrollo local.

## Gemini: Google AI Studio

1. Inicia sesión en [Google AI Studio: API keys](https://aistudio.google.com/api-keys),
   selecciona o crea un proyecto y crea una clave. Google explica el proceso en su
   [guía de inicio](https://ai.google.dev/gemini-api/docs/get-started).
2. Consulta los IDs en el [catálogo de modelos Gemini](https://ai.google.dev/gemini-api/docs/models)
   y comprueba las capacidades y acceso de tu proyecto.
3. Configura:

```env
AGENT_PROVIDER=gemini
AGENT_MODEL=<id-de-modelo-gemini>
GOOGLE_API_KEY=<clave-de-google-ai-studio>
```

El chasis lee `GOOGLE_API_KEY`, aunque otras guías de Google puedan usar otro
nombre de variable. La misma clave puede servir para embeddings Gemini si la
cuenta tiene acceso a ese modelo; revisa la sección de conocimiento.

## OpenAI

1. Inicia sesión en la [plataforma de OpenAI](https://platform.openai.com/),
   selecciona tu proyecto y crea una clave desde [API keys](https://platform.openai.com/api-keys).
   Los permisos dependen del proyecto y de la clave; consulta la
   [guía de proyectos](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform).
2. Revisa el [catálogo de modelos](https://platform.openai.com/docs/models) y
   escoge un ID accesible que admita las capacidades requeridas.
3. Configura:

```env
AGENT_PROVIDER=openai
AGENT_MODEL=<id-de-modelo-openai>
OPENAI_API_KEY=<clave-de-openai>
```

La suscripción a un producto de chat y el acceso a su API son configuraciones
distintas; comprueba las condiciones y facturación de tu proyecto API. El chasis
usa el adaptador OpenAI con la API de chat, así que valida compatibilidad con
ese modo además de herramientas y salida estructurada.

## Anthropic: API directa de Claude

1. Inicia sesión en Claude Console y crea una clave para el workspace desde la
   [página de claves](https://platform.claude.com/keys/api-keys). Sigue la
   [guía oficial](https://platform.claude.com/docs/en/get-api-key) y verifica
   que la cuenta y el rol puedan llamar a la API.
2. Busca el ID para la **API directa** en el [catálogo de modelos Claude](https://platform.claude.com/docs/en/models/overview).
3. Configura:

```env
AGENT_PROVIDER=anthropic
AGENT_MODEL=<id-de-modelo-claude-api>
ANTHROPIC_API_KEY=<clave-de-anthropic>
```

Este camino usa `AnthropicModel` directamente. Si eliges Claude en Bedrock,
sigue la sección Bedrock y utiliza su propio identificador y credenciales AWS.

## Groq

1. Inicia sesión en [GroqCloud](https://console.groq.com/) y crea una clave en
   [API Keys](https://console.groq.com/keys). La creación depende de tu rol y
   proyecto; consulta el [inicio rápido](https://console.groq.com/docs/quickstart).
2. Elige el ID exacto en [modelos disponibles](https://console.groq.com/docs/models)
   y revisa las capacidades necesarias para herramientas y salida estructurada.
3. Configura:

```env
AGENT_PROVIDER=groq
AGENT_MODEL=<id-de-modelo-en-groq>
GROQ_API_KEY=<clave-de-groq>
```

El chasis usa `OpenAIModel` con la API compatible de Groq; se necesita la clave
de Groq, no `OPENAI_API_KEY`, para el modelo conversacional seleccionado.

## Modelos de investigación y resumen

El grafo de ejemplo puede tener proveedores y modelos distintos por nodo. Cada
par se configura completo o se deja vacío para heredar el principal:

```env
RESEARCH_AGENT_PROVIDER=<proveedor-de-investigacion>
RESEARCH_AGENT_MODEL=<modelo-de-investigacion>
SUMMARY_AGENT_PROVIDER=<proveedor-de-resumen>
SUMMARY_AGENT_MODEL=<modelo-de-resumen>
```

Configura también la clave o región de cada proveedor seleccionado. Estos pares
corresponden a roles del grafo; no cambian el agente principal por sí solos.

## Base de conocimiento y embeddings

El proveedor conversacional y el de conocimiento son decisiones independientes:

| Configuración | Resultado y credenciales adicionales |
| --- | --- |
| `KNOWLEDGE_PROVIDER=` | Sin búsqueda de conocimiento; no requiere embeddings. La migración de pgvector sigue formando parte de la historia de la base. |
| `KNOWLEDGE_PROVIDER=bedrock` | Usa Bedrock Knowledge Bases. Requiere `BEDROCK_KNOWLEDGE_BASE_ID`, `AWS_REGION` e identidad AWS con acceso. La KB y su indexación se administran en Bedrock. |
| `KNOWLEDGE_PROVIDER=pgvector` | Usa PostgreSQL y un proveedor de embeddings **Gemini u OpenAI**. Requiere su clave aunque el modelo conversacional sea Bedrock, Anthropic o Groq. |

Para usar la misma clave de Gemini en chat y embeddings, si el proyecto tiene
acceso a ambos modelos:

```env
KNOWLEDGE_PROVIDER=pgvector
EMBEDDING_PROVIDER=gemini
EMBEDDING_MODEL=gemini-embedding-001
```

Para OpenAI usa `EMBEDDING_PROVIDER=openai`, `OPENAI_API_KEY` y, opcionalmente,
`EMBEDDING_MODEL=text-embedding-3-small`. Si se omite `EMBEDDING_PROVIDER`, el
valor por defecto es `openai`. Se solicitan 1536 dimensiones; el modelo elegido
debe soportarlas. El adaptador actual de embeddings no ofrece Bedrock, Anthropic
ni Groq como opciones directas para pgvector.

La [puesta en marcha](puesta-en-marcha.md#preparación-explícita-de-la-base-pendiente-del-inicio)
explica cómo cargar la semilla de conocimiento con las variables del proceso.
La semilla hace llamadas al proveedor y escribe en la base de destino. Al cambiar
el proveedor o modelo de embeddings hay que volver a indexar: la búsqueda filtra
por su identidad y la semilla actualiza los UUID existentes, no crea una copia
paralela. Antes de ejecutarla, revisa el destino y el consumo esperado.

## Probar y resolver problemas

1. Con la base ya preparada y la configuración elegida, inicia la API con
   `npm run dev`. Health comprueba que el servicio responda, pero por sí solo no
   demuestra conectividad al modelo ni a la base de conocimiento.
2. Registra un usuario, inicia sesión, crea un chat y envía una pregunta siguiendo
   [registro](../use-case/register-user.md), [login](../use-case/login-user.md),
   [crear chat](../use-case/create-chat.md) y [preguntar](../use-case/process-business-question.md).
   Para SQL de prueba, pregunta «¿Cuánto suman las compras por moneda?» después
   de cargar la semilla de negocio. Para conocimiento, pregunta por una categoría
   de los documentos ya indexados.
3. Revisa el proveedor, modelo, respuesta y uso reportados, así como el historial.
   Que una respuesta sea correcta no demuestra por sí solo qué herramienta se usó:
   observa el progreso SSE o las trazas disponibles sin exponer datos sensibles.

Si aparece `AGENT_NOT_CONFIGURED` al iniciar, revisa el par proveedor/modelo,
la clave seleccionada, región de Bedrock, pares research/summary y configuración
de conocimiento. Si el arranque pasa pero la pregunta falla, comprueba ID, acceso,
región, cuota, red y compatibilidad de herramientas/salida estructurada. No copies
claves ni respuestas sensibles al compartir el diagnóstico. La integración real
de cada combinación debe probarse: una configuración válida no garantiza acceso.
