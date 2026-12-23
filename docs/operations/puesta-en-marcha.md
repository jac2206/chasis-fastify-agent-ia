# Puesta en marcha y despliegue

## Alcance

Esta guía indica pasos para cuando se inicie el entorno. No es un script de
arranque ni demuestra que esos pasos se hayan ejecutado. La API, Compose y CI
no aplican migraciones ni semillas automáticamente.

## Base local con pgvector

Compose usa `pgvector/pgvector:1.0.0-pg15-bookworm`: conserva PostgreSQL 15 e
incluye los binarios de la extensión. La imagen se seleccionó a partir de las
[etiquetas oficiales de pgvector](https://github.com/pgvector/pgvector#docker).
La migración `20261221210000_knowledge_chunks` ejecuta `CREATE EXTENSION vector`;
el rol de migración debe tener permiso para ello. El requisito existe incluso
si `KNOWLEDGE_PROVIDER` está desactivado, porque esa migración forma parte de
la historia completa.

Compose inicia `db` antes de la API, pero no espera a que PostgreSQL esté listo.
Si la conexión inicial falla, iniciar nuevamente la API cuando la base responda.
No se montan scripts de inicialización automática de la aplicación en la base.

La base inicial se llama `agent_db`. `POSTGRES_DB` solo se aplica al inicializar
un volumen vacío: cambiarlo no renombra ni crea una base en un volumen existente.
Si el volumen ya contiene `test_db`, conserva sus datos y prepara `agent_db`
explícitamente antes de apuntar la aplicación a ella; no elimines el volumen.

Cuando se decida iniciar, levantar solo la base:

```bash
docker compose up -d db
```

Si existe un volumen de la imagen Alpine anterior, respaldar y comprobar su
compatibilidad y collations antes de reutilizarlo con Bookworm. Se conserva el
volumen `postgres_data`; no se cambia su contenido durante esta configuración.
No usar `down -v` ni reset para resolver un problema de compatibilidad.

## Preparación explícita de la base, pendiente del inicio

Usar un entorno con Node.js 24, las dependencias de desarrollo y acceso a la
base de destino. Revisar destino y permisos antes de los siguientes pasos:

1. Inyectar `DATABASE_URL` en ese proceso; los scripts de semillas no cargan
   archivos de entorno por su cuenta.
2. Instalar con `npm ci`, validar con `npm run prisma:validate` y generar con
   `npm run prisma:generate`.
3. Aplicar las migraciones versionadas con `npm run prisma:deploy`. No utilizar
   `migrate dev` en un entorno de despliegue.
4. Para probar SQL sobre datos sintéticos, ejecutar `npm run seed:business`.
   No crea usuarios de login. La carga utiliza UUID estables y upserts.
5. Solo para conocimiento pgvector, configurar `EMBEDDING_PROVIDER` y la clave
   correspondiente. Con Gemini basta `EMBEDDING_PROVIDER=gemini` y
   `GOOGLE_API_KEY`; opcionalmente establecer `EMBEDDING_MODEL`. Ejecutar
   `node --env-file=.env --import tsx scripts/seed-knowledge.mjs` para cargar
   variables al proceso. El comando llama al proveedor y puede generar consumo.
6. Crear un usuario mediante [registro](../use-case/register-user.md) y obtener
   un token mediante [login](../use-case/login-user.md), con la API ya iniciada.

La imagen runtime solo contiene la aplicación y dependencias de producción;
los pasos de migración y semillas se ejecutan desde un entorno separado con
las herramientas necesarias. No hay un release job automático para ellos.

## Aplicación y proveedores

Configurar `DATABASE_URL`, `JWT_SECRET`, `AGENT_PROVIDER`, `AGENT_MODEL` y la
credencial correspondiente. El modelo seleccionado debe admitir las
herramientas y salida estructurada utilizadas. Configurar `CORS_ORIGINS` con
el origen real del frontend y `PORT` si no se usa 3000.

La [tabla de configuración](../data/chats-agentes.md#configuración) detalla
modelos por rol, conocimiento y guardrails. No imprimir secretos para comprobar
la configuración. El bootstrap rechaza pares de configuración incompletos.
La guía de [proveedores de modelos](proveedores-llm.md) explica dónde obtener
credenciales y modelos para Bedrock, Gemini, OpenAI, Anthropic y Groq.

La vía de desarrollo más directa es base en Docker y API con `npm run dev`.
El bloque `app.environment` de Compose conserva valores de desarrollo y AWS
local; no incluye automáticamente todas las variables del equipo. Para probar
la API dentro de Compose, suministrar explícitamente las variables del proveedor
y sustituir el JWT y la configuración AWS local mediante un override revisado.
No dirigir modelos Bedrock reales al endpoint Floci.

Floci y SQS Admin son utilidades locales heredadas; no son necesarios para
Gemini, OpenAI, Anthropic, Groq ni la persistencia de chats. No se ha verificado
que Floci simule las llamadas Bedrock de este proyecto.

## Aceptación funcional

| Prueba | Resultado que debe comprobarse |
| --- | --- |
| Health | `GET /chasis-agent/health` responde con el nombre de este paquete |
| Registro, login y chat | Usuario autenticado crea una sesión propia |
| SQL de demostración | En una base demo limpia, el total por moneda es 2445000 COP y 325 USD después de cargar la semilla |
| Seguimiento | Otra pregunta puede referirse al historial; se conservan los intercambios |
| Consumo | Se persiste uso informado; lo desconocido queda en null |
| SSE | Se observan progreso y completed/error con fetch autenticado |
| Idempotencia | Repetir clave, pregunta y agente devuelve el mismo intercambio exitoso |
| Concurrencia | Dos preguntas en una sesión no generan dos turnos activos |
| Aislamiento | Un segundo usuario no consulta ni modifica la sesión del primero |
| Fallos | Probar timeout, proveedor indisponible y guardrail de salida con uso informado |
| Recuperación | Tras desconexión o reinicio, consultar estado y resultado por requestId |

Probar también la conexión a través del proxy real: permitir el tiempo de la
pregunta, desactivar buffering SSE y comprobar heartbeats. Los eventos son
mensajes de estado, no streaming del razonamiento ni texto token por token.

## Construcción y entrega

Las pipelines están comentadas; sus verificaciones previstas se describen en
[CI/CD](../../.agents/ci-cd/pipelines.md), sin Docker ni servicios PostgreSQL.
La construcción de la imagen es una operación local de entrega separada. El comando
`docker build --tag chasis-fastify-agent-ia:local .` construye la imagen sin
iniciar servicios; no prueba la conexión a PostgreSQL ni al modelo.

El destino Railway debe tener un servicio existente, un token de proyecto y
las variables runtime de la aplicación. Al reactivarse, ambas pipelines apuntarían al servicio
`chasis-fastify-agent-ia`. Mantener un solo publicador por destino para evitar
despliegues duplicados. Preparar la base antes del primer push que active Deploy.

`railway up --ci` carga el código y sigue la construcción; un build exitoso no
sustituye comprobar el despliegue y hacer una pregunta real. Ver
[referencia de Railway](https://docs.railway.com/cli/up).

El adaptador Prisma actual configura `ssl: false`. Si el destino exige TLS,
revisar esa configuración antes de desplegar; esta tarea no cambió la política
TLS. El backend tampoco define todavía límites de consumo por usuario ni una
política de retención; esos valores dependen del entorno y producto.

## Estado de verificación

La preparación de una base real, las semillas y el despliegue quedan pendientes
por decisión del usuario. Las verificaciones locales y sus límites se reportan
al entregar cada cambio; no inferir disponibilidad de Docker Engine o resultados
de proveedores a partir de un YAML válido.
