import { Agent, type MessageData, type Model, type Tool } from "@strands-agents/sdk";
import type { z } from "zod";
export function buildStrandsAgent(
  model: Model,
  systemPrompt: string,
  tools: Tool[],
  options: {
    id?: string;
    messages?: MessageData[];
    structuredOutputSchema?: z.ZodType;
  } = {},
) {
  return new Agent({ model, systemPrompt, tools, printer: false, ...options });
}
