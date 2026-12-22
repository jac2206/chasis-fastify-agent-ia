import { tool } from "@strands-agents/sdk";
import { z } from "zod";
import type { KnowledgeBaseService } from "../../../domain/interfaces/services/knowledge-base.service.interface";
export function buildSearchKbTool(service: KnowledgeBaseService) {
  return tool({
    name: "search_kb",
    description:
      "Busca definiciones y contexto en la base de conocimiento configurada.",
    inputSchema: z.object({ query: z.string().min(1).max(2000) }),
    callback: async ({ query }) => JSON.stringify(await service.search(query)),
  });
}
