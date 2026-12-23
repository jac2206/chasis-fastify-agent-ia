import { GoogleGenAI } from "@google/genai";
import OpenAI from "openai";

export type EmbeddingProvider = "openai" | "gemini";
export type EmbeddingPurpose = "document" | "query";
export const EMBEDDING_DIMENSIONS = 1536;

export function embeddingSettings(env: NodeJS.ProcessEnv = process.env) {
  const provider = env.EMBEDDING_PROVIDER || "openai";
  if (provider !== "openai" && provider !== "gemini")
    throw new Error("Unsupported embedding provider");
  const model =
    env.EMBEDDING_MODEL?.trim() ||
    (provider === "gemini" ? "gemini-embedding-001" : "text-embedding-3-small");
  const apiKey = provider === "gemini" ? env.GOOGLE_API_KEY : env.OPENAI_API_KEY;
  if (!apiKey?.trim()) throw new Error("Embedding provider credentials are required");
  // Preserve old OpenAI rows while keeping Gemini vectors in a separate space.
  const storageModel = provider === "gemini" ? `gemini:${model}` : model;
  if (
    storageModel.length > 200 ||
    (provider === "openai" && model.startsWith("gemini:"))
  )
    throw new Error("Invalid embedding model identifier");
  return { provider, model, apiKey, storageModel };
}

export async function createEmbedding(
  text: string,
  purpose: EmbeddingPurpose,
  settings: ReturnType<typeof embeddingSettings>,
): Promise<number[]> {
  let vector: number[] | undefined;
  if (settings.provider === "gemini") {
    const client = new GoogleGenAI({ apiKey: settings.apiKey });
    const isModel001 =
      settings.model.replace(/^models\//, "") === "gemini-embedding-001";
    const contents = isModel001
      ? text
      : purpose === "query"
        ? `task: search result | query: ${text}`
        : `title: none | text: ${text}`;
    const result = await client.models.embedContent({
      model: settings.model,
      contents,
      config: {
        outputDimensionality: EMBEDDING_DIMENSIONS,
        ...(isModel001
          ? { taskType: purpose === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT" }
          : {}),
      },
    });
    vector = result.embeddings?.[0]?.values;
  } else {
    const client = new OpenAI({ apiKey: settings.apiKey });
    const result = await client.embeddings.create({
      model: settings.model,
      input: text,
      dimensions: EMBEDDING_DIMENSIONS,
    });
    vector = result.data[0]?.embedding;
  }
  if (
    !vector ||
    vector.length !== EMBEDDING_DIMENSIONS ||
    vector.some((v) => !Number.isFinite(v))
  )
    throw new Error("Invalid embedding");
  const norm = Math.hypot(...vector);
  if (!Number.isFinite(norm) || norm === 0) throw new Error("Invalid embedding");
  return settings.provider === "gemini" ? vector.map((value) => value / norm) : vector;
}
