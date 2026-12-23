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
      "EMBEDDING_PROVIDER",
      "EMBEDDING_MODEL",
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
  it("defaults to Bedrock when a model is supplied without a provider", () => {
    vi.stubEnv("AGENT_MODEL", "bedrock-model");
    vi.stubEnv("AWS_REGION", "us-east-1");
    const config = new AgentConfigService();
    expect(config.model("business-tools")).toEqual({
      provider: "bedrock",
      modelId: "bedrock-model",
    });
    expect(config.model("graph-research")).toEqual({
      provider: "bedrock",
      modelId: "bedrock-model",
    });
  });
  it("allows startup without model configuration but rejects an agent invocation", () => {
    const config = new AgentConfigService();
    expect(() => config.validate()).not.toThrow();
    expect(() => config.model("business-tools")).toThrow();
  });
  it("requires a region for a configured default Bedrock model", () => {
    vi.stubEnv("AGENT_MODEL", "bedrock-model");
    expect(() => new AgentConfigService().validate()).toThrow();
  });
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
  it("requires the selected embedding provider credentials only for pgvector", () => {
    vi.stubEnv("KNOWLEDGE_PROVIDER", "pgvector");
    vi.stubEnv("EMBEDDING_PROVIDER", "gemini");
    expect(() => new AgentConfigService().validate()).toThrow();
    vi.stubEnv("GOOGLE_API_KEY", "synthetic-key");
    expect(() => new AgentConfigService().validate()).not.toThrow();
    vi.stubEnv("EMBEDDING_PROVIDER", "other");
    expect(() => new AgentConfigService().validate()).toThrow();
  });
});
