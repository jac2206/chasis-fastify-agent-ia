CREATE TYPE "test"."agent_execution_status" AS ENUM ('running', 'succeeded', 'failed');
CREATE TABLE "test"."agent_executions" (
 id UUID PRIMARY KEY, session_id UUID NOT NULL, request_id UUID NOT NULL,
 request_hash VARCHAR(64) NOT NULL, question JSONB NOT NULL, agent_id VARCHAR(100) NOT NULL,
 status "test"."agent_execution_status" NOT NULL DEFAULT 'running', error_code VARCHAR(100), exchange_id UUID,
 started_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, finished_at TIMESTAMPTZ(6), expires_at TIMESTAMPTZ(6) NOT NULL,
 CONSTRAINT agent_executions_session_id_fkey FOREIGN KEY (session_id) REFERENCES "test"."chat_sessions"(id) ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT agent_executions_exchange_id_fkey FOREIGN KEY (exchange_id) REFERENCES "test"."chat_exchanges"(id) ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX agent_executions_session_id_request_id_key ON "test"."agent_executions"(session_id, request_id);
CREATE UNIQUE INDEX agent_executions_exchange_id_key ON "test"."agent_executions"(exchange_id);
-- Database-only invariant: Prisma does not model this partial unique index.
CREATE UNIQUE INDEX agent_executions_one_running_per_session ON "test"."agent_executions"(session_id) WHERE status = 'running';
CREATE INDEX agent_executions_session_id_started_at_idx ON "test"."agent_executions"(session_id, started_at);
CREATE TABLE "test"."agent_execution_usage" (
 id UUID PRIMARY KEY, execution_id UUID NOT NULL, invocation_id VARCHAR(150) NOT NULL, data JSONB NOT NULL,
 created_at TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMPTZ(6) NOT NULL,
 CONSTRAINT agent_execution_usage_execution_id_fkey FOREIGN KEY (execution_id) REFERENCES "test"."agent_executions"(id) ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX agent_execution_usage_execution_id_invocation_id_key ON "test"."agent_execution_usage"(execution_id, invocation_id);
