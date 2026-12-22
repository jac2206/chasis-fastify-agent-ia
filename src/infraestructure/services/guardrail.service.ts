import {
  ApplyGuardrailCommand,
  BedrockRuntimeClient,
} from "@aws-sdk/client-bedrock-runtime";
import { DomainErrors } from "../../domain/errors/domain-errors";
import { DomainException } from "../../domain/exceptions/domain.exception";
import type { GuardrailService } from "../../domain/interfaces/services/guardrail.service.interface";
export class ConfigurableGuardrailService implements GuardrailService {
  assessInput(text: string, modelProvider: string) {
    return this.assess(text, "INPUT", modelProvider);
  }
  assessOutput(text: string, modelProvider: string) {
    return this.assess(text, "OUTPUT", modelProvider);
  }
  private async assess(
    text: string,
    source: "INPUT" | "OUTPUT",
    modelProvider: string,
  ) {
    if (modelProvider !== "bedrock" || process.env.AGENT_GUARDRAILS_ENABLED === "false")
      return true;
    const identifier = process.env.BEDROCK_GUARDRAIL_ID;
    const version = process.env.BEDROCK_GUARDRAIL_VERSION;
    if (!identifier && !version) return true;
    if (!identifier || !version)
      throw DomainException.from(DomainErrors.GUARDRAIL_NOT_CONFIGURED);
    try {
      const client = new BedrockRuntimeClient({ region: process.env.AWS_REGION });
      try {
        const result = await client.send(
          new ApplyGuardrailCommand({
            guardrailIdentifier: identifier,
            guardrailVersion: version,
            source,
            content: [{ text: { text } }],
          }),
        );
        if (result.action !== "NONE" && result.action !== "GUARDRAIL_INTERVENED")
          throw new Error("Unknown guardrail action");
        return result.action === "NONE";
      } finally {
        client.destroy();
      }
    } catch {
      throw DomainException.from(DomainErrors.GUARDRAIL_UNAVAILABLE);
    }
  }
}
