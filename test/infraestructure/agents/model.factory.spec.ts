import { afterEach, describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  bedrock: vi.fn(),
  gemini: vi.fn(),
  anthropic: vi.fn(),
  openai: vi.fn(),
}));
vi.mock("@strands-agents/sdk/models/bedrock", () => ({
  BedrockModel: class {
    constructor(options: unknown) {
      calls.bedrock(options);
    }
  },
}));
vi.mock("@strands-agents/sdk/models/google", () => ({
  GoogleModel: class {
    constructor(options: unknown) {
      calls.gemini(options);
    }
  },
}));
vi.mock("@strands-agents/sdk/models/anthropic", () => ({
  AnthropicModel: class {
    constructor(options: unknown) {
      calls.anthropic(options);
    }
  },
}));
vi.mock("@strands-agents/sdk/models/openai", () => ({
  OpenAIModel: class {
    constructor(options: unknown) {
      calls.openai(options);
    }
  },
}));

import { buildModel } from "../../../src/infraestructure/agents/models/model.factory";

describe("model provider factory", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("uses the AWS region for the configured Bedrock model", () => {
    vi.stubEnv("AWS_REGION", "region-test");
    buildModel("bedrock", "bedrock-model");
    expect(calls.bedrock).toHaveBeenCalledWith({
      modelId: "bedrock-model",
      region: "region-test",
    });
  });

  it.each([
    ["gemini", "GOOGLE_API_KEY", "gemini"],
    ["anthropic", "ANTHROPIC_API_KEY", "anthropic"],
  ] as const)("selects the credential of %s", (provider, key, target) => {
    vi.stubEnv(key, "test-key");
    buildModel(provider, "model-test");
    expect(calls[target]).toHaveBeenCalledWith({
      modelId: "model-test",
      apiKey: "test-key",
    });
  });

  it("uses OpenAI chat with the OpenAI credential", () => {
    vi.stubEnv("OPENAI_API_KEY", "openai-test");
    buildModel("openai", "model-test");
    expect(calls.openai).toHaveBeenCalledWith({
      modelId: "model-test",
      api: "chat",
      apiKey: "openai-test",
    });
  });

  it("uses the Groq endpoint and credential independently of OpenAI", () => {
    vi.stubEnv("OPENAI_API_KEY", "openai-test");
    vi.stubEnv("GROQ_API_KEY", "groq-test");
    buildModel("groq", "model-test");
    expect(calls.openai).toHaveBeenCalledWith({
      modelId: "model-test",
      api: "chat",
      apiKey: "groq-test",
      clientConfig: { baseURL: "https://api.groq.com/openai/v1" },
    });
  });

  it("rejects unsupported providers without creating a model", () => {
    expect(() => buildModel("unknown", "model-test")).toThrow();
    expect(calls.openai).not.toHaveBeenCalled();
  });
});
