CREATE SCHEMA IF NOT EXISTS agent_demo;
CREATE TABLE agent_demo.customers (
 id UUID PRIMARY KEY, name VARCHAR(120) NOT NULL, city VARCHAR(100) NOT NULL
);
CREATE TABLE agent_demo.transactions (
 id UUID PRIMARY KEY,
 customer_id UUID NOT NULL REFERENCES agent_demo.customers(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
 currency VARCHAR(3) NOT NULL,
 category VARCHAR(80) NOT NULL,
 occurred_at TIMESTAMPTZ(6) NOT NULL
);
CREATE INDEX transactions_customer_id_occurred_at_idx ON agent_demo.transactions(customer_id, occurred_at);
