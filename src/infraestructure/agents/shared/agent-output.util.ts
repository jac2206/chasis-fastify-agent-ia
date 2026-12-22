import type { AgentRun } from "../../../domain/interfaces/services/chat.service.interface";
export function agentOutput(answer: string, runs: AgentRun[]) {
  const final = runs[runs.length - 1];
  const sum = (key: "inputTokens" | "outputTokens" | "totalTokens") =>
    runs.every((run) => run[key] !== null)
      ? runs.reduce((total, run) => total + (run[key] ?? 0), 0)
      : null;
  return {
    answer,
    runs,
    provider: final.provider,
    model: final.model,
    inputTokens: sum("inputTokens"),
    outputTokens: sum("outputTokens"),
    totalTokens: sum("totalTokens"),
  };
}
