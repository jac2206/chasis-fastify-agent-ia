import {
  BedrockAgentRuntimeClient,
  RetrieveCommand,
} from "@aws-sdk/client-bedrock-agent-runtime";
import OpenAI from "openai";
import { prisma } from "../../database/prisma";

export async function searchKnowledge(
  query: string,
): Promise<Array<{ text: string; score: number | null }>> {
  const provider = process.env.KNOWLEDGE_PROVIDER;
  if (provider === "bedrock") {
    const knowledgeBaseId = process.env.BEDROCK_KNOWLEDGE_BASE_ID;
    if (!knowledgeBaseId) throw new Error("Knowledge base is not configured");
    const client = new BedrockAgentRuntimeClient({ region: process.env.AWS_REGION });
    const result = await client.send(
      new RetrieveCommand({
        knowledgeBaseId,
        retrievalQuery: { text: query },
        retrievalConfiguration: { vectorSearchConfiguration: { numberOfResults: 5 } },
      }),
    );
    return (result.retrievalResults ?? [])
      .filter((item) => item.content?.text)
      .map((item) => ({ text: item.content?.text ?? "", score: item.score ?? null }));
  }
  if (provider === "pgvector") {
    const model = process.env.EMBEDDING_MODEL ?? "text-embedding-3-small";
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const result = await client.embeddings.create({
      model,
      input: query,
      dimensions: 1536,
    });
    const embedding = result.data[0]?.embedding;
    if (
      embedding?.length !== 1536 ||
      embedding.some((value) => !Number.isFinite(value))
    )
      throw new Error("Invalid embedding");
    const vector = `[${embedding.join(",")}]`;
    return prisma.$queryRaw<
      Array<{ text: string; score: number }>
    >`SELECT content AS text, 1 - (embedding <=> ${vector}::vector) AS score FROM "test"."knowledge_chunks" WHERE embedding_model = ${model} ORDER BY embedding <=> ${vector}::vector LIMIT 5`;
  }
  throw new Error("Unsupported knowledge provider");
}
