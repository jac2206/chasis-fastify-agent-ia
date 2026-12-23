import { readFile } from "node:fs/promises";
import pg from "pg";
import {
  createEmbedding,
  embeddingSettings,
} from "../src/infraestructure/agents/knowledge/embedding.service.ts";

// This script writes synthetic examples and calls the embedding provider.
// Supply DATABASE_URL and the selected provider credentials in the process environment.
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const settings = embeddingSettings();
const documents = JSON.parse(
  await readFile(new URL("../seeds/knowledge.json", import.meta.url), "utf8"),
);
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  for (const doc of documents) {
    const vector = await createEmbedding(doc.content, "document", settings);
    await client.query(
      'INSERT INTO "test"."knowledge_chunks" (id, source, content, embedding_model, embedding, metadata) VALUES ($1::uuid, $2, $3, $4, $5::vector, $6::jsonb) ON CONFLICT (id) DO UPDATE SET source = EXCLUDED.source, content = EXCLUDED.content, embedding_model = EXCLUDED.embedding_model, embedding = EXCLUDED.embedding, metadata = EXCLUDED.metadata',
      [
        doc.id,
        doc.source,
        doc.content,
        settings.storageModel,
        `[${vector.join(",")}]`,
        JSON.stringify(doc.metadata),
      ],
    );
  }
} finally {
  await client.end();
}
