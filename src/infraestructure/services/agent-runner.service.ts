import { randomUUID } from "node:crypto";
import type {
  AgentRunRequest,
  IAgentRegistry,
  IAgentRunnerService,
} from "../../domain/interfaces/agents/agent.interface";
export class AgentRunnerService implements IAgentRunnerService {
  constructor(private readonly agentRegistry: IAgentRegistry) {}
  run(request: AgentRunRequest) {
    return this.agentRegistry.run(request.agentId, request.input, {
      ...request.context,
      correlationId: request.context?.correlationId ?? randomUUID(),
    });
  }
}
