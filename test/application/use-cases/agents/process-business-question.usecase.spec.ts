import { describe, expect, it, vi } from "vitest";
import { ProcessBusinessQuestionUseCase } from "../../../../src/application/use-cases/agents/process-business-question.usecase";

describe("ProcessBusinessQuestionUseCase", () => {
  it("dispatches the question and owned history to the principal agent", async () => {
    const run = vi.fn().mockResolvedValue({ answer: "250000 COP" });
    const useCase = new ProcessBusinessQuestionUseCase(
      { run },
      { defaultAgentId: () => "business-question", model: vi.fn() },
    );
    const result = await useCase.execute("Total de compras", [], {
      actorId: "owner",
      sessionId: "session",
    });
    expect(run).toHaveBeenCalledWith({
      agentId: "business-question",
      input: "Total de compras",
      context: { actorId: "owner", sessionId: "session", history: [] },
    });
    expect(result.answer).toBe("250000 COP");
  });
});
