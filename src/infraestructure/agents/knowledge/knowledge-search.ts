import {
  BedrockAgentRuntimeClient,
  RetrieveCommand,
} from "@aws-sdk/client-bedrock-agent-runtime";
import { prisma } from "../../database/prisma";
import { createEmbedding, embeddingSettings } from "./embedding.service";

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
    const settings = embeddingSettings();
    const model = settings.storageModel;
    const embedding = await createEmbedding(query, "query", settings);
    const vector = `[${embedding.join(",")}]`;
    return prisma.$queryRaw<
      Array<{ text: string; score: number }>
    >`SELECT content AS text, 1 - (embedding <=> ${vector}::vector) AS score FROM "test"."knowledge_chunks" WHERE embedding_model = ${model} ORDER BY embedding <=> ${vector}::vector LIMIT 5`;
  }
  throw new Error("Unsupported knowledge provider");
}
