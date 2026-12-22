import { readFile } from "node:fs/promises";
import OpenAI from "openai";
import pg from "pg";

// This script writes synthetic examples and calls the embedding provider.
// Supply DATABASE_URL and OPENAI_API_KEY in the process environment.
if (!process.env.DATABASE_URL || !process.env.OPENAI_API_KEY)
  throw new Error("DATABASE_URL and OPENAI_API_KEY are required");
const model = process.env.EMBEDDING_MODEL ?? "text-embedding-3-small";
const documents = JSON.parse(
  await readFile(new URL("../seeds/knowledge.json", import.meta.url), "utf8"),
);
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  for (const doc of documents) {
    const result = await openai.embeddings.create({
      model,
      input: doc.content,
      dimensions: 1536,
    });
    const vector = result.data[0]?.embedding;
    if (
      !vector ||
      vector.length !== 1536 ||
      vector.some((item) => !Number.isFinite(item))
    )
      throw new Error("Invalid embedding");
    await client.query(
      'INSERT INTO "test"."knowledge_chunks" (id, source, content, embedding_model, embedding, metadata) VALUES ($1::uuid, $2, $3, $4, $5::vector, $6::jsonb) ON CONFLICT (id) DO UPDATE SET source = EXCLUDED.source, content = EXCLUDED.content, embedding_model = EXCLUDED.embedding_model, embedding = EXCLUDED.embedding, metadata = EXCLUDED.metadata',
      [
        doc.id,
        doc.source,
        doc.content,
        model,
        `[${vector.join(",")}]`,
        JSON.stringify(doc.metadata),
      ],
    );
  }
} finally {
  await client.end();
}
