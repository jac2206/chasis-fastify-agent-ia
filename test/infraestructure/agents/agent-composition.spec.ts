import { describe, expect, it } from "vitest";
import { container } from "../../../src/config/container";
import type { AgentRegistry } from "../../../src/infraestructure/agents/agent.registry";
import type { AgentRunnerService } from "../../../src/infraestructure/services/agent-runner.service";

describe("agent composition", () => {
  it("resolves the full catalog and generic runner without provider credentials or network calls", () => {
    const scope = container.createScope();
    expect(scope.resolve<AgentRegistry>("agentRegistry").list()).toEqual(
      expect.arrayContaining([
        "business-question",
        "example.graph-workflow",
        "example.graph-research",
        "example.graph-summarize",
      ]),
    );
    expect(scope.resolve<AgentRunnerService>("agentRunner").run).toBeTypeOf("function");
  });
});
