import type { AgentRunContext } from "../../../domain/interfaces/agents/agent.interface";
import type { ILogger } from "../../../domain/interfaces/logger.interface";
export class AgentRuntimeHook {
  constructor(
    private readonly logger: ILogger,
    private readonly context: AgentRunContext,
    private readonly role: string,
    private readonly visibleTools: readonly string[] = ["execute_sql", "search_kb"],
  ) {}
  private progress(
    type: "thinking" | "tool_started" | "tool_finished",
    message: string,
    tool?: string,
  ) {
    try {
      this.context.onProgress?.({ type, message, tool, agentId: this.context.agentId });
    } catch {
      /* A disconnected observer must not fail the agent. */
    }
  }
  before = () => {
    this.progress("thinking", "Pensando...");
    this.logger.info("agent", "invocation_started", {
      correlationId: this.context.correlationId,
      agentId: this.context.agentId,
      role: this.role,
    });
  };
  after = () => {
    this.logger.info("agent", "invocation_finished", {
      correlationId: this.context.correlationId,
      agentId: this.context.agentId,
      role: this.role,
    });
  };
  beforeTool = (event: { toolUse: { name: string } }) => {
    if (this.visibleTools.includes(event.toolUse.name))
      this.progress(
        "tool_started",
        `Ejecutando ${event.toolUse.name}...`,
        event.toolUse.name,
      );
    this.logger.info("agent", "tool_started", {
      correlationId: this.context.correlationId,
      agentId: this.context.agentId,
      role: this.role,
      tool: event.toolUse.name,
    });
  };
  afterTool = (event: { toolUse: { name: string }; error?: Error }) => {
    if (this.visibleTools.includes(event.toolUse.name))
      this.progress(
        "tool_finished",
        event.error
          ? `No fue posible completar ${event.toolUse.name}`
          : `Finalizo ${event.toolUse.name}`,
        event.toolUse.name,
      );
    this.logger.info("agent", "tool_finished", {
      correlationId: this.context.correlationId,
      agentId: this.context.agentId,
      role: this.role,
      tool: event.toolUse.name,
      failed: Boolean(event.error),
    });
  };
}
