CREATE TABLE "test"."chat_sessions" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "title" VARCHAR(200),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chat_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chat_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "test"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "test"."chat_exchanges" (
  "id" UUID NOT NULL,
  "session_id" UUID NOT NULL,
  "question" JSONB NOT NULL,
  "answer" JSONB NOT NULL,
  "provider" VARCHAR(50) NOT NULL,
  "model" VARCHAR(200) NOT NULL,
  "input_tokens" INTEGER,
  "output_tokens" INTEGER,
  "total_tokens" INTEGER,
  "runs" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chat_exchanges_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chat_exchanges_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "test"."chat_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chat_exchanges_nonnegative_tokens" CHECK (("input_tokens" IS NULL OR "input_tokens" >= 0) AND ("output_tokens" IS NULL OR "output_tokens" >= 0) AND ("total_tokens" IS NULL OR "total_tokens" >= 0))
);

CREATE INDEX "chat_sessions_user_id_updated_at_idx" ON "test"."chat_sessions"("user_id", "updated_at");
CREATE INDEX "chat_exchanges_session_id_created_at_id_idx" ON "test"."chat_exchanges"("session_id", "created_at", "id");
