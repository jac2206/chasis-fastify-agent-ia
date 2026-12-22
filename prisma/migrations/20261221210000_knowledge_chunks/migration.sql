-- Requires the pgvector extension to be available on the PostgreSQL server.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE "test"."knowledge_chunks" (
  "id" UUID NOT NULL,
  "source" VARCHAR(200) NOT NULL,
  "content" TEXT NOT NULL,
  "embedding_model" VARCHAR(200) NOT NULL,
  "embedding" vector(1536) NOT NULL,
  "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "knowledge_chunks_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "knowledge_chunks_embedding_model_idx" ON "test"."knowledge_chunks"("embedding_model");
CREATE INDEX "knowledge_chunks_embedding_hnsw_idx" ON "test"."knowledge_chunks" USING hnsw ("embedding" vector_cosine_ops);
