import type { Model } from "@strands-agents/sdk";
import { AnthropicModel } from "@strands-agents/sdk/models/anthropic";
import { BedrockModel } from "@strands-agents/sdk/models/bedrock";
import { GoogleModel } from "@strands-agents/sdk/models/google";
import { OpenAIModel } from "@strands-agents/sdk/models/openai";
import { DomainErrors } from "../../../domain/errors/domain-errors";
import { DomainException } from "../../../domain/exceptions/domain.exception";
export function buildModel(provider: string, modelId: string) {
  let model: Model;
  switch (provider) {
    case "bedrock": {
      model = new BedrockModel({ modelId, region: process.env.AWS_REGION });
      break;
    }
    case "gemini": {
      model = new GoogleModel({ modelId, apiKey: process.env.GOOGLE_API_KEY });
      break;
    }
    case "anthropic": {
      model = new AnthropicModel({ modelId, apiKey: process.env.ANTHROPIC_API_KEY });
      break;
    }
    case "openai":
    case "groq": {
      model = new OpenAIModel({
        modelId,
        api: "chat",
        apiKey:
          provider === "groq" ? process.env.GROQ_API_KEY : process.env.OPENAI_API_KEY,
        ...(provider === "groq"
          ? { clientConfig: { baseURL: "https://api.groq.com/openai/v1" } }
          : {}),
      });
      break;
    }
    default:
      throw DomainException.from(DomainErrors.AGENT_NOT_CONFIGURED);
  }
  return model;
}
