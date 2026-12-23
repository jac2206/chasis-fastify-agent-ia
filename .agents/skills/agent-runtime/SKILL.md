---
name: agent-runtime
description: >
  Crea y actualiza agentes de aplicación de este backend Fastify usando el
  runtime Strands, registro, configuración, herramientas, hooks y pruebas existentes.
  Úsala al agregar o modificar un agente que se ejecuta dentro de la API.
metadata:
  version: "1.0.0"
---

# Agentes de aplicación en este backend

## Propósito

Implementar agentes compatibles con el runtime del repositorio, respetando la
selección independiente de modelo, herramientas, prompt, hooks y salida de cada uno.

## Cuándo usarla

Al crear o modificar un agente, un nodo de grafo o su integración con el runtime
en `src/infraestructure/agents/`. No se usa para diseñar asistentes de desarrollo
en `.agents/agents/`, rutas Fastify generales ni skills independientes.

## Entradas y resultados

Parte del comportamiento solicitado, el identificador del agente, la evidencia
disponible y el alcance autorizado. Determina las herramientas, el acceso a datos,
la configuración del modelo, la salida, el progreso y el manejo de fallos a partir
de la solicitud y el código. Si falta una regla de negocio o permiso determinante,
haz una pregunta concreta y continúa el trabajo independiente; no inventes reglas
ni interpretes el silencio como consentimiento. Conserva los valores existentes
salvo que la tarea indique cambiarlos.

Entrega la implementación solicitada, pruebas significativas y documentación
aplicable; informa las verificaciones realizadas, sus límites y las decisiones
pendientes. No crees un agente de ejemplo solo por invocar esta skill para revisión.

## Procedimiento

1. Lee `AGENTS.md`, `.agents/AGENTS.md`, la especificación aplicable,
   `.agents/instructions/runtime-agents.instructions.md` y
   `docs/agents/crear-agente.md`. Antes de elegir un diseño, revisa el agente más
   parecido, sus pruebas, registro, runner, configuración y contenedor. Para cambios
   de negocio, sigue las reglas del proyecto sobre especificación previa.
   Distingue un agente nuevo para el chat existente de una operación con caso de
   uso propio: este último puede depender de `IAgentRunnerService`, pero debe
   integrar explícitamente las capacidades de chat que necesite.
2. Define la responsabilidad y agrega un ID estable a `AGENT_IDS` cuando deba
   seleccionarse desde la API. Implementa `IAgent` y registra la instancia en
   Awilix y `AgentRegistry`; los nombres del constructor deben coincidir con el
   contenedor. El runner despacha, sin switches por agente ni construcción del SDK.
3. Cada agente elige su prompt en español, herramientas, hooks y schema de salida.
   Declara ID y versión junto al prompt; pasa los mismos metadatos al observador
   y a los runs, y actualiza la versión al modificar el texto o su construcción.
   Si requiere parámetros, usa solo valores del servidor validados y documenta
   sus límites; no conviertas entrada externa en instrucciones de sistema.
   Construye una instancia nueva del SDK por ejecución con la fábrica existente.
   Mantén `buildAgent` privado salvo que un coordinador lo necesite para composición.
   Crea un servicio compartido solo si tiene una responsabilidad independiente.
   Actualiza `AgentToolId` si declaras una herramienta en `AgentDefinition.tools`.
4. Resuelve el modelo mediante `IAgentConfiguration` y `buildModel`. Los roles
   existentes sin configuración propia usan el modelo principal; agrega el mapeo
   y la validación de un rol solo si se solicita configuración independiente. No
   asumas que todos tienen el SQL, conocimiento o guardrails Bedrock del principal.
5. Usa `AgentRuntimeHook` o hooks propios cuando se requiera progreso y expón solo
   nombres públicos de herramientas aprobados. Conecta `observeAgentUsage` aparte
   de los hooks visuales y conserva como `null` el consumo desconocido. Propaga
   `context.signal` a la invocación y herramientas que admitan cancelación. Valida
   la salida y devuelve `AgentOutput`; la persistencia del chat queda fuera del agente.
6. Cubre el comportamiento modificado y los casos relevantes de herramientas,
   salida, cancelación, consumo, registro y errores con dobles tipados. Aplica
   `.agents/skills/vitest-backend/SKILL.md` para pruebas; usa las skills de Fastify
   u OpenAPI solo si cambian contratos HTTP. Actualiza ejemplos de configuración,
   documentación de usuario y OpenAPI cuando corresponda.
7. Ejecuta las verificaciones pertinentes; para cambios normales de implementación
   ejecuta `npm run build` y `npm run test:run` según las instrucciones del proyecto.
   No ejecutes migraciones, semillas, despliegues ni integraciones reales con
   proveedores como comprobaciones rutinarias. Informa fallos e integraciones no ejecutadas.

## Restricciones

- Respeta los límites de las capas y mantén los imports del SDK en infraestructura.
- No confíes en identidad, credenciales o historial del cliente como contexto del servidor.
- No publiques argumentos de herramientas, SQL, filas, secretos ni razonamiento
  interno en SSE o logs. El guardrail existente es opcional y específico de Bedrock
  para el principal; no afirmes protección equivalente para otros proveedores.
- Conserva la propiedad del chat, idempotencia, límites transaccionales e índice
  parcial SQL; no guardes intercambios desde el agente ni el runner.
- No leas `.env`, edites código generado de Prisma, agregues dependencias ni
  contactes servicios externos sin la autorización aplicable.

## Criterios de calidad

- [ ] La responsabilidad, el ID, el registro y el modelo corresponden a la solicitud.
- [ ] Los componentes, validación de salida, cancelación y consumo respetan los contratos y comportamiento real.
- [ ] Los fallos y límites de seguridad relevantes se prueban sin llamadas externas.
- [ ] La documentación y los contratos reflejan los cambios y se conserva el trabajo ajeno.

## Verificación

Revisa el diff y sigue el recorrido ID → contenedor → registro → agente; compara
su configuración, hooks y consumo con el agente de referencia elegido. Ejecuta
las comprobaciones exigidas por el alcance e informa resultados reales. Distingue
las pruebas unitarias de las integraciones no ejecutadas con PostgreSQL o un proveedor real.

Consulta la [guía de uso](examples/usage.md).
