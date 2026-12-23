import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  send: vi.fn(),
  command: vi.fn(),
  client: vi.fn(),
  query: vi.fn(),
  settings: vi.fn(),
  embedding: vi.fn(),
}));
vi.mock("@aws-sdk/client-bedrock-agent-runtime", () => ({
  BedrockAgentRuntimeClient: class {
    constructor(options: unknown) {
      fake.client(options);
    }
    send = fake.send;
  },
  RetrieveCommand: class {
    constructor(input: unknown) {
      fake.command(input);
    }
  },
}));
vi.mock("../../../src/infraestructure/database/prisma", () => ({
  prisma: { $queryRaw: fake.query },
}));
vi.mock("../../../src/infraestructure/agents/knowledge/embedding.service", () => ({
  embeddingSettings: fake.settings,
  createEmbedding: fake.embedding,
}));

import { searchKnowledge } from "../../../src/infraestructure/agents/knowledge/knowledge-search";

describe("knowledge search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("retrieves Bedrock results, dropping empty text and preserving missing scores", async () => {
    vi.stubEnv("KNOWLEDGE_PROVIDER", "bedrock");
    vi.stubEnv("BEDROCK_KNOWLEDGE_BASE_ID", "kb-test");
    vi.stubEnv("AWS_REGION", "region-test");
    fake.send.mockResolvedValue({
      retrievalResults: [
        { content: { text: "Definición" }, score: 0.8 },
        { content: { text: "Sin puntaje" } },
        { content: {} },
      ],
    });
    await expect(searchKnowledge("consulta")).resolves.toEqual([
      { text: "Definición", score: 0.8 },
      { text: "Sin puntaje", score: null },
    ]);
    expect(fake.client).toHaveBeenCalledWith({ region: "region-test" });
    expect(fake.command).toHaveBeenCalledWith({
      knowledgeBaseId: "kb-test",
      retrievalQuery: { text: "consulta" },
      retrievalConfiguration: { vectorSearchConfiguration: { numberOfResults: 5 } },
    });
  });

  it("does not call Bedrock when its knowledge base ID is missing", async () => {
    vi.stubEnv("KNOWLEDGE_PROVIDER", "bedrock");
    vi.stubEnv("BEDROCK_KNOWLEDGE_BASE_ID", "");
    await expect(searchKnowledge("consulta")).rejects.toThrow(
      "Knowledge base is not configured",
    );
    expect(fake.send).not.toHaveBeenCalled();
  });

  it("uses a query embedding and parameterizes vector and model identity", async () => {
    vi.stubEnv("KNOWLEDGE_PROVIDER", "pgvector");
    const settings = { storageModel: "gemini:model-test" };
    fake.settings.mockReturnValue(settings);
    fake.embedding.mockResolvedValue([0.1, 0.2]);
    fake.query.mockResolvedValue([{ text: "Fragmento", score: 0.9 }]);
    await expect(searchKnowledge("consulta")).resolves.toEqual([
      { text: "Fragmento", score: 0.9 },
    ]);
    expect(fake.embedding).toHaveBeenCalledWith("consulta", "query", settings);
    const [strings, vector, model, secondVector] = fake.query.mock.calls[0];
    expect(strings.join("?")).toContain("embedding_model = ?");
    expect([vector, model, secondVector]).toEqual([
      "[0.1,0.2]",
      "gemini:model-test",
      "[0.1,0.2]",
    ]);
  });

  it("rejects an unsupported provider without querying either backend", async () => {
    vi.stubEnv("KNOWLEDGE_PROVIDER", "other");
    await expect(searchKnowledge("consulta")).rejects.toThrow(
      "Unsupported knowledge provider",
    );
    expect(fake.query).not.toHaveBeenCalled();
    expect(fake.send).not.toHaveBeenCalled();
  });
});
