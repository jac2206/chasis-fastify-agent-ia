import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentConfigService } from "../../../src/infraestructure/services/agent-config.service";

describe("selected agent configuration", () => {
  beforeEach(() => {
    for (const key of [
      "AGENT_PROVIDER",
      "AGENT_MODEL",
      "AGENT_ID",
      "RESEARCH_AGENT_PROVIDER",
      "RESEARCH_AGENT_MODEL",
      "SUMMARY_AGENT_PROVIDER",
      "SUMMARY_AGENT_MODEL",
      "KNOWLEDGE_PROVIDER",
      "BEDROCK_GUARDRAIL_ID",
      "BEDROCK_GUARDRAIL_VERSION",
      "AGENT_GUARDRAILS_ENABLED",
      "AGENT_TIMEOUT_MS",
      "OPENAI_API_KEY",
      "GOOGLE_API_KEY",
      "ANTHROPIC_API_KEY",
      "GROQ_API_KEY",
      "AWS_REGION",
    ])
      vi.stubEnv(key, undefined);
    vi.stubEnv("AGENT_GUARDRAILS_ENABLED", "true");
  });
  afterEach(() => vi.unstubAllEnvs());
  it("rejects unsupported providers", () => {
    vi.stubEnv("AGENT_PROVIDER", "unknown");
    vi.stubEnv("AGENT_MODEL", "demo");
    expect(() => new AgentConfigService().validate()).toThrow();
  });
  it("requires credentials only for the selected direct provider", () => {
    vi.stubEnv("AGENT_PROVIDER", "gemini");
    vi.stubEnv("AGENT_MODEL", "demo");
    vi.stubEnv("GOOGLE_API_KEY", "");
    expect(() => new AgentConfigService().validate()).toThrow();
    vi.stubEnv("GOOGLE_API_KEY", "synthetic-key");
    expect(() => new AgentConfigService().validate()).not.toThrow();
  });
  it("rejects invalid execution budgets", () => {
    vi.stubEnv("AGENT_TIMEOUT_MS", "0");
    expect(() => new AgentConfigService().executionTimeoutMs()).toThrow();
  });
});
