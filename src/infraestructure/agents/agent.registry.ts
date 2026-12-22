import { DomainErrors } from "../../domain/errors/domain-errors";
import { DomainException } from "../../domain/exceptions/domain.exception";
import type {
  AgentRunContext,
  IAgent,
  IAgentRegistry,
} from "../../domain/interfaces/agents/agent.interface";
export class AgentRegistry implements IAgentRegistry {
  private readonly agents = new Map<string, IAgent>();
  constructor(agents: IAgent[]) {
    for (const agent of agents)
      for (const id of agent.agentIds) {
        if (this.agents.has(id)) throw new Error(`Duplicate agentId: ${id}`);
        this.agents.set(id, agent);
      }
  }
  list() {
    return [...this.agents.keys()];
  }
  run(agentId: string, input: string, context: AgentRunContext) {
    const agent = this.agents.get(agentId);
    if (!agent) throw DomainException.from(DomainErrors.AGENT_NOT_FOUND);
    return agent.run(input, { ...context, agentId });
  }
}
