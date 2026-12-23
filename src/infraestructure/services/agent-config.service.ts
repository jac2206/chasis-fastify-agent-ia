import { z } from "zod";
import { AGENT_IDS } from "../../domain/agents/agent-ids";
import { DomainErrors } from "../../domain/errors/domain-errors";
import { DomainException } from "../../domain/exceptions/domain.exception";
import type { IAgentConfiguration } from "../../domain/interfaces/agents/agent.interface";
import { embeddingSettings } from "../agents/knowledge/embedding.service";

const provider = z.enum(["bedrock", "gemini", "openai", "anthropic", "groq"]);
const optionalText = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.string().trim().min(1).optional(),
);
const optionalProvider = z.preprocess(
  (value) => (value === "" ? undefined : value),
  provider.optional(),
);
const schema = z
  .object({
    agentId: z.preprocess(
      (value) => value || "business-question",
      z.enum(Object.values(AGENT_IDS)),
    ),
    primaryProvider: optionalProvider,
    primaryModel: optionalText,
    researchProvider: optionalProvider,
    researchModel: optionalText,
    summaryProvider: optionalProvider,
    summaryModel: optionalText,
    timeout: z.coerce.number().int().min(1).max(600000).default(120000),
    knowledge: z.preprocess(
      (value) => value || undefined,
      z.enum(["bedrock", "pgvector"]).optional(),
    ),
    region: optionalText,
    kbId: optionalText,
    guardrailId: optionalText,
    guardrailVersion: optionalText,
    guardrails: z.enum(["true", "false"]).default("true"),
    openaiKey: optionalText,
    googleKey: optionalText,
    anthropicKey: optionalText,
    groqKey: optionalText,
  })
  .superRefine((settings, ctx) => {
    const invalid = () =>
      ctx.addIssue({
        code: "custom",
        message: "Configuracion seleccionada incompleta",
      });
    const credentials = (selected?: string) => {
      if (selected === "bedrock" && !settings.region) invalid();
      if (selected === "openai" && !settings.openaiKey) invalid();
      if (selected === "gemini" && !settings.googleKey) invalid();
      if (selected === "anthropic" && !settings.anthropicKey) invalid();
      if (selected === "groq" && !settings.groqKey) invalid();
    };
    for (const [p, m] of [
      [settings.primaryProvider, settings.primaryModel],
      [settings.researchProvider, settings.researchModel],
      [settings.summaryProvider, settings.summaryModel],
    ]) {
      if (Boolean(p) !== Boolean(m)) invalid();
      if (p) credentials(p);
    }
    if (settings.knowledge === "pgvector") {
      try {
        embeddingSettings();
      } catch {
        invalid();
      }
    }
    if (settings.knowledge === "bedrock" && (!settings.kbId || !settings.region))
      invalid();
    if (
      settings.primaryProvider === "bedrock" &&
      settings.guardrails === "true" &&
      Boolean(settings.guardrailId) !== Boolean(settings.guardrailVersion)
    )
      invalid();
  });
export class AgentConfigService implements IAgentConfiguration {
  private settings() {
    const result = schema.safeParse({
      agentId: process.env.AGENT_ID,
      primaryProvider:
        process.env.AGENT_PROVIDER || (process.env.AGENT_MODEL ? "bedrock" : undefined),
      primaryModel: process.env.AGENT_MODEL,
      researchProvider: process.env.RESEARCH_AGENT_PROVIDER,
      researchModel: process.env.RESEARCH_AGENT_MODEL,
      summaryProvider: process.env.SUMMARY_AGENT_PROVIDER,
      summaryModel: process.env.SUMMARY_AGENT_MODEL,
      timeout: process.env.AGENT_TIMEOUT_MS,
      knowledge: process.env.KNOWLEDGE_PROVIDER,
      region: process.env.AWS_REGION,
      kbId: process.env.BEDROCK_KNOWLEDGE_BASE_ID,
      guardrailId: process.env.BEDROCK_GUARDRAIL_ID,
      guardrailVersion: process.env.BEDROCK_GUARDRAIL_VERSION,
      guardrails: process.env.AGENT_GUARDRAILS_ENABLED,
      openaiKey: process.env.OPENAI_API_KEY,
      googleKey: process.env.GOOGLE_API_KEY,
      anthropicKey: process.env.ANTHROPIC_API_KEY,
      groqKey: process.env.GROQ_API_KEY,
    });
    if (!result.success) throw DomainException.from(DomainErrors.AGENT_NOT_CONFIGURED);
    return result.data;
  }
  validate() {
    this.settings();
  }
  model(role: string) {
    const s = this.settings();
    const selected =
      role === "graph-research"
        ? [s.researchProvider ?? s.primaryProvider, s.researchModel ?? s.primaryModel]
        : role === "graph-summarize"
          ? [s.summaryProvider ?? s.primaryProvider, s.summaryModel ?? s.primaryModel]
          : [s.primaryProvider, s.primaryModel];
    if (!selected[0] || !selected[1])
      throw DomainException.from(DomainErrors.AGENT_NOT_CONFIGURED);
    return { provider: selected[0], modelId: selected[1] };
  }
  defaultAgentId() {
    return this.settings().agentId;
  }
  executionTimeoutMs() {
    return this.settings().timeout;
  }
}
