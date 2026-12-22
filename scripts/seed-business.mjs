import { readFile } from "node:fs/promises";
import pg from "pg";

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
const data = JSON.parse(
  await readFile(new URL("../seeds/business-data.json", import.meta.url), "utf8"),
);
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query("BEGIN");
  for (const row of data.customers)
    await client.query(
      "INSERT INTO agent_demo.customers(id,name,city) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name, city=EXCLUDED.city",
      [row.id, row.name, row.city],
    );
  for (const row of data.transactions)
    await client.query(
      "INSERT INTO agent_demo.transactions(id,customer_id,amount,currency,category,occurred_at) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(id) DO UPDATE SET customer_id=EXCLUDED.customer_id, amount=EXCLUDED.amount, currency=EXCLUDED.currency, category=EXCLUDED.category, occurred_at=EXCLUDED.occurred_at",
      [
        row.id,
        row.customer_id,
        row.amount,
        row.currency,
        row.category,
        row.occurred_at,
      ],
    );
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
