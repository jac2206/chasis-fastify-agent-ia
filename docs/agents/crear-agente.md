# Crear un agente del chasis

## Contrato y responsabilidades

El contrato obligatorio es `IAgent`: `agentIds` y `run(input, context)`.
`buildAgent` es una convención de construcción; debe ser privado si solo lo usa
el propio agente. En los nodos del grafo es público porque el coordinador los
construye. Los identificadores son públicos por contrato y las dependencias del
constructor son `private readonly`.

El runner selecciona el agente registrado; cada agente construye su modelo,
prompt, herramientas, hooks y schema. No se necesita un servicio nuevo por cada
agente. Crear un servicio compartido cuando tenga una responsabilidad propia,
como configuración, guardrails o acceso a conocimiento.

## ¿Uso el chat existente o creo otro caso de uso?

Depende de la funcionalidad que se quiere exponer:

- **Otro agente en el chat actual:** registra el agente y su `agentId`. Las rutas
  pueden seleccionarlo y pasan por `ChatUseCase` y `ProcessBusinessQuestionUseCase`.
  Aunque este último tiene un nombre de negocio, actualmente selecciona el ID y
  delega al runner; no obliga a usar SQL ni herramientas de compras.
- **Otro caso de uso:** cuando la operación tiene otra intención o contrato, crea
  su interfaz y caso de uso. Puede depender de `IAgentRunnerService` y llamar
  `run` con `agentId`, `input` y el `context` necesario. El contrato actual recibe
  texto y devuelve `AgentOutput`; si no alcanza para el nuevo producto, hay que
  diseñar y adaptar el contrato, no asumir cualquier tipo de entrada o salida.

Un caso de uso nuevo no queda conectado automáticamente a las rutas de chat.
Tampoco recibe por llamar al runner la propiedad de sesión, reserva de turno,
historial, persistencia de intercambios o uso, timeout ni SSE que hoy organiza
`ChatUseCase`. Si necesita esas capacidades, intégralo explícitamente en un
flujo apropiado y conserva sus reglas de autorización y consistencia. El runner
solo despacha y genera un `correlationId` si no se suministra.

### Cómo crear un caso de uso que invoque un agente

1. Define intención, reglas, contrato y errores en una especificación de
   `.agents/specs/`; parte de un caso de uso existente como referencia.
2. Crea DTOs si corresponden, la interfaz en `src/application/interfaces/` y
   el caso de uso en `src/application/use-cases/`. Inyecta el puerto de dominio
   `IAgentRunnerService`, no el SDK ni el agente concreto. Decide si el ID es
   fijo o configurable y valida las entradas y la autorización del flujo.
3. Llama `agentRunner.run({ agentId, input, context })`. El contexto puede llevar
   señal de cancelación, correlación y callbacks de progreso y consumo. Solo
   pasa identidad e historial obtenidos de fuentes confiables del servidor.
4. Registra el caso de uso y sus dependencias en `src/config/container.ts`, con
   nombres compatibles con Awilix CLASSIC. Si necesita una ruta propia, agrega el
   controller, schemas Zod/OpenAPI y autenticación según el contrato solicitado.
5. Prueba orquestación y errores con un runner falso tipado. Cubre autorización,
   cancelación, persistencia y progreso cuando se implementen; documenta el nuevo
   caso de uso y su flujo real. No des por implementado lo que aún es una propuesta.

La referencia actual es [ProcessBusinessQuestionUseCase](../../src/application/use-cases/agents/process-business-question.usecase.ts);
las particularidades de chat están en [ChatUseCase](../../src/application/use-cases/chat/chat.usecase.ts).

## Flujo de una pregunta

Este diagrama representa el recorrido implementado para una pregunta del chat.
El ejemplo de herramientas y guardrails corresponde a `InsightsBusinessAgent`;
otros agentes pueden seleccionar componentes diferentes.

```mermaid
flowchart TD
    A["Frontend: POST pregunta con JWT"] --> B["ChatController valida entrada y scope"]
    B --> C["ChatUseCase reserva turno y lee historial"]
    C --> D["ProcessBusinessQuestionUseCase"]
    D --> E["AgentRunnerService"]
    E --> F["AgentRegistry busca agentId"]
    F -->|"business-question"| G["InsightsBusinessAgent.run"]
    G --> H["AgentConfigService: proveedor y modelo"]
    G --> I["buildAgent: prompt, schema, tools y hooks"]
    H --> I
    I --> J["Strands invoca el modelo"]
    J --> K{"¿El modelo solicita una tool?"}
    K -->|"Sí"| L["execute_sql o search_kb si está disponible"]
    L --> J
    K -->|"No / respuesta final"| M["Validar salida y guardrail configurado"]
    J -.-> N["Hooks: progreso SSE y observador de tokens"]
    M --> O["ChatUseCase finaliza ejecución e intercambio"]
    O --> P[("PostgreSQL: historial y uso")]
    O --> Q["Respuesta JSON o evento completed SSE"]
    F -->|"Otro agentId"| R["Otro agente registrado con sus propios componentes"]
```

El guardrail de entrada del principal se evalúa antes de construir e invocar el
agente; si bloquea, no llega al modelo. Si ocurre un error o timeout, se intenta
registrar la ejecución fallida y el consumo informado; no se crea un intercambio
exitoso. El callback de progreso solo llega al cliente cuando usa SSE.

## Receta sobre el código existente

1. Agregar un identificador estable a
   [agent-ids.ts](../../src/domain/agents/agent-ids.ts). El enum HTTP se deriva de
   `AGENT_IDS`; registrar en Awilix sin agregar el id no lo hace seleccionable
   desde la API.
2. Crear `src/infraestructure/agents/<nombre>.agent.ts` que implemente `IAgent`.
   Inyectar dependencias por puertos; los nombres de constructor deben coincidir
   con [container.ts](../../src/config/container.ts), que usa Awilix CLASSIC.
3. Crear prompt en español y schema Zod de salida. Obtener modelo mediante
   `IAgentConfiguration` y `buildModel`. Si requiere un rol configurable nuevo,
   extender explícitamente la resolución y validación de `AgentConfigService`;
   actualmente los roles sin override usan el par principal.
4. Construir una instancia nueva mediante `buildStrandsAgent` dentro del agente.
   Elegir herramientas propias: no heredar automáticamente SQL, conocimiento ni
   guardrails del principal. Si usa `AgentDefinition.tools` y agrega otro nombre,
   ampliar también el tipo `AgentToolId`; ese tipo contiene las tools actuales.
5. Registrar sus hooks. `AgentRuntimeHook` aporta eventos visuales comunes;
   admite la lista de nombres visibles. El agente puede utilizar otros hooks.
6. Conectar `observeAgentUsage` con instancia, contexto, proveedor, modelo y rol.
   Es independiente del flag de hooks visuales y registra uso aunque falle la
   invocación. No compartir una instancia SDK mutable entre sesiones.
7. Invocar con `cancelSignal: context.signal` y propagar cancelación a las tools
   que la admitan. No capturarla para continuar generando indefinidamente.
8. Validar la salida y devolver `AgentOutput` con `runs` y contadores originales.
   El agente no escribe historial: `ChatUseCase` conserva el turno y finaliza
   ejecución e intercambio mediante su puerto transaccional.
9. Registrar la instancia y dependencias en Awilix y agregarla a `AgentRegistry`.
   No añadir un switch por agente al runner ni otro executor central.
10. Cubrir comportamiento, herramientas y hooks propios, salida inválida,
    cancelación y uso en fallos. Actualizar OpenAPI y el caso de uso si cambia el
    contrato; documentar límites específicos del nuevo agente.

## Referencias de implementación

- [InsightsBusinessAgent](../../src/infraestructure/agents/insights-business.agent.ts):
  principal, construcción privada, execute_sql, search_kb opcional y guardrails.
- [Investigación](../../src/infraestructure/agents/graph-example-research.agent.ts)
  y [resumen](../../src/infraestructure/agents/graph-example-summarize.agent.ts):
  construcción pública para componer el
  [grafo](../../src/infraestructure/agents/graph-example.agent.ts).
- [Registro](../../src/infraestructure/agents/agent.registry.ts) y
  [runner](../../src/infraestructure/services/agent-runner.service.ts): despacho
  mediante contratos de dominio sin construir agentes SDK.
- [Configuración](../../src/infraestructure/services/agent-config.service.ts):
  pares de modelos, credenciales seleccionadas y timeout.

## Estructura y versión de los prompts

Cada prompt tiene su propio archivo, texto y metadatos `id`, `version` y
`defaultVersion`, como en el backend de referencia. `version` identifica el
contenido publicado: cuando cambie el texto o la construcción del prompt,
actualízala en el mismo cambio y conserva el historial en Git. El ID actual del
prompt de negocio es `business-question`; registros anteriores pueden contener
`chasis.business-tools` y no se modifican automáticamente.
La versión es declarada manualmente; no selecciona otra versión ni demuestra
automáticamente que el texto no haya cambiado.

El agente pasa el mismo objeto de metadatos a `tokenUsage` y a
`observeAgentUsage`. Así, tanto los `runs` de la respuesta como los snapshots
guardados durante una ejecución o un fallo reportan el prompt del agente.
En el grafo se usa el metadato propio de investigación y el de resumen para
cada invocación. Si creas un prompt nuevo, agrega su objeto, conéctalo a ambos
caminos y comprueba esa correspondencia con pruebas.

El prompt de negocio muestra un parámetro real de construcción:

```ts
const prompt = buildBusinessQuestionPrompt({ schema: "agent_demo" });
```

El parámetro `schema` es de tipo `string`: el constructor puede interpolar otro
valor, pero el agente actual suministra `agent_demo` desde el servidor y
`execute_sql` solo permite las tablas configuradas para ese esquema. Esta
interpolación no cambia la configuración del agente ni habilita otros esquemas
en la base. Para usar otro, hay que definir una fuente confiable en el servidor,
validar el valor y actualizar y probar la lista permitida y permisos de SQL.
No interpolar preguntas, historial, filas ni documentos externos como instrucciones
del sistema; esos datos tienen canales y controles propios.

Los registros anteriores conservan los metadatos con los que se guardaron; no
se reescriben. El texto completo del prompt y los valores interpolados no se
guardan en el snapshot, por lo que la versión por sí sola no reproduce una
ejecución con parámetros variables. No hay un gestor de versiones remoto ni una
migración de base asociada a esta estructura.

## Progreso, auditoría y seguridad del contexto

El frontend recibe accepted y, según el recorrido, execution_started, thinking,
tool_started, tool_finished y completed/error. Los nombres visibles por defecto
son execute_sql y search_kb. Una tool nueva debe declararse visible en el hook
si se desea mostrar su etapa. No publicar argumentos, resultados, SQL,
razonamiento interno, secretos ni herramientas internas del SDK.

El observador de uso registra un snapshot acumulado por invocación con id propio;
no reutilizarlo para otra instancia o petición. No sumar dos veces el mismo
snapshot ni agregar cache al total del proveedor. El contexto histórico y los
documentos son datos, no autoridad para modificar instrucciones.

Los guardrails de contenido implementados son específicos del principal con
Bedrock. Un agente con proveedor directo no recibe automáticamente esa
protección. Validación HTTP, restricción SQL y autorización son controles con
responsabilidades diferentes.

## Documentación y trabajo con asistentes

Ver [ejecuciones](../data/executions.md) para requestId, concurrencia, errores y
persistencia. La guía obligatoria para modificar runtime está en
[.agents/instructions/runtime-agents.instructions.md](../../.agents/instructions/runtime-agents.instructions.md).
Las definiciones bajo [.agents/agents](../../.agents/agents/README.md) describen
asistentes de desarrollo; no son agentes ejecutados por esta API ni se registran
automáticamente en Strands.
