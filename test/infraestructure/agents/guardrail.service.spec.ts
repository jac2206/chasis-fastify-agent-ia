import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({ send: vi.fn(), create: vi.fn(), destroy: vi.fn() }));
vi.mock("@aws-sdk/client-bedrock-runtime", () => ({
  BedrockRuntimeClient: class {
    constructor() {
      fake.create();
    }
    send = fake.send;
    destroy = fake.destroy;
  },
  ApplyGuardrailCommand: class {
    constructor(public input: unknown) {}
  },
}));

import { ConfigurableGuardrailService } from "../../../src/infraestructure/services/guardrail.service";

describe("conditional Bedrock guardrails", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("BEDROCK_GUARDRAIL_ID", "demo");
    vi.stubEnv("BEDROCK_GUARDRAIL_VERSION", "1");
    vi.stubEnv("AGENT_GUARDRAILS_ENABLED", "true");
  });
  afterEach(() => vi.unstubAllEnvs());
  it("does not instantiate AWS clients for direct providers", async () => {
    expect(
      await new ConfigurableGuardrailService().assessInput("question", "gemini"),
    ).toBe(true);
    expect(fake.create).not.toHaveBeenCalled();
  });
  it("evaluates input and output using the configured guardrail", async () => {
    fake.send
      .mockResolvedValueOnce({ action: "NONE" })
      .mockResolvedValueOnce({ action: "GUARDRAIL_INTERVENED" });
    const service = new ConfigurableGuardrailService();
    expect(await service.assessInput("question", "bedrock")).toBe(true);
    expect(await service.assessOutput("answer", "bedrock")).toBe(false);
    expect(fake.send.mock.calls[0][0].input).toMatchObject({
      source: "INPUT",
      guardrailIdentifier: "demo",
      guardrailVersion: "1",
    });
    expect(fake.send.mock.calls[1][0].input.source).toBe("OUTPUT");
    expect(fake.destroy).toHaveBeenCalledTimes(2);
  });
  it("fails closed if guardrail evaluation fails", async () => {
    fake.send.mockRejectedValue(new Error("unavailable"));
    await expect(
      new ConfigurableGuardrailService().assessInput("question", "bedrock"),
    ).rejects.toMatchObject({ code: "GUARDRAIL_UNAVAILABLE" });
  });
  it("rejects incomplete configuration for Bedrock", async () => {
    vi.stubEnv("BEDROCK_GUARDRAIL_VERSION", "");
    await expect(
      new ConfigurableGuardrailService().assessInput("question", "bedrock"),
    ).rejects.toMatchObject({ code: "GUARDRAIL_NOT_CONFIGURED" });
    expect(fake.send).not.toHaveBeenCalled();
  });
});
