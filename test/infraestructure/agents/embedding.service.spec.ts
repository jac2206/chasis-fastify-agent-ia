import { afterEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({ gemini: vi.fn(), openai: vi.fn() }));
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { embedContent: sdk.gemini };
  },
}));
vi.mock("openai", () => ({
  default: class {
    embeddings = { create: sdk.openai };
  },
}));

import {
  createEmbedding,
  embeddingSettings,
} from "../../../src/infraestructure/agents/knowledge/embedding.service";

describe("configurable embeddings", () => {
  afterEach(() => vi.clearAllMocks());
  it("preserves existing OpenAI model identities and requests 1536 dimensions", async () => {
    const config = embeddingSettings({ OPENAI_API_KEY: "test" });
    sdk.openai.mockResolvedValue({ data: [{ embedding: Array(1536).fill(1) }] });
    await createEmbedding("document", "document", config);
    expect(config.storageModel).toBe("text-embedding-3-small");
    expect(sdk.openai).toHaveBeenCalledWith({
      model: "text-embedding-3-small",
      input: "document",
      dimensions: 1536,
    });
  });
  it("uses Gemini document and query tasks and a separate model identity", async () => {
    const config = embeddingSettings({
      EMBEDDING_PROVIDER: "gemini",
      GOOGLE_API_KEY: "test",
    });
    sdk.gemini.mockResolvedValue({ embeddings: [{ values: Array(1536).fill(1) }] });
    const result = await createEmbedding("document", "document", config);
    await createEmbedding("query", "query", config);
    expect(config.storageModel).toBe("gemini:gemini-embedding-001");
    expect(sdk.gemini).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        config: { outputDimensionality: 1536, taskType: "RETRIEVAL_DOCUMENT" },
      }),
    );
    expect(sdk.gemini).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        config: { outputDimensionality: 1536, taskType: "RETRIEVAL_QUERY" },
      }),
    );
    expect(result.reduce((sum, value) => sum + value * value, 0)).toBeCloseTo(1);
  });
  it("rejects invalid vectors and unsupported or unconfigured providers", async () => {
    expect(() => embeddingSettings({ EMBEDDING_PROVIDER: "other" })).toThrow();
    expect(() => embeddingSettings({ EMBEDDING_PROVIDER: "gemini" })).toThrow();
    sdk.gemini.mockResolvedValue({ embeddings: [{ values: [1] }] });
    await expect(
      createEmbedding(
        "query",
        "query",
        embeddingSettings({ EMBEDDING_PROVIDER: "gemini", GOOGLE_API_KEY: "test" }),
      ),
    ).rejects.toThrow("Invalid embedding");
  });
});
