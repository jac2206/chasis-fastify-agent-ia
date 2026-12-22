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
