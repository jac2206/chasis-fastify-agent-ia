import { vi } from "vitest";

vi.hoisted(() => {
  process.env.JWT_SECRET = "test-only-secret";
  process.env.JWT_ACCESS_EXPIRES_IN = "15m";
  process.env.JWT_REFRESH_EXPIRES_IN = "7d";
});

import { asValue } from "awilix";
import type { FastifyInstance } from "fastify";
import { afterEach, describe, expect, it } from "vitest";
import { container } from "../../../src/config/container";
import { DomainException } from "../../../src/domain/exceptions/domain.exception";
import { JwtAuthService } from "../../../src/infraestructure/security/jwt-auth.service";
import { createServer } from "../../../src/server";

const base = "/chasis-agent/v1";
const sessionId = "13ec26bf-64ac-4e45-89d5-23795059f1af";
const requestId = "10000000-0000-4000-8000-000000000001";
const session = { id: sessionId, title: "Chat", createdAt: "now", updatedAt: "now" };
const tokenResult = {
  token: "access-test",
  refreshToken: "refresh-test",
  tokenType: "Bearer",
  expiresIn: 900,
  refreshExpiresIn: 3600,
};
const bearer = (scopes: string[]) => ({
  authorization: `Bearer ${new JwtAuthService().generateToken({ sub: "owner", type: "access", scopes })}`,
});

describe("auth and chat HTTP contracts", () => {
  let app: FastifyInstance | undefined;
  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it("registers a user and returns the authenticated user's profile", async () => {
    const originalRegister = container.registrations.registerUserUseCase;
    const originalMe = container.registrations.getMeUseCase;
    const registration = {
      documentType: "CC",
      documentNumber: "123456",
      fullName: "Usuario Demo",
      email: "user@example.com",
      password: "test-password",
    };
    const registered = {
      id: "user-id",
      email: "user@example.com",
      fullName: "Usuario Demo",
      message: "Creado",
    };
    const profile = {
      documentType: "CC",
      documentNumber: "123456",
      fullName: "Usuario Demo",
      email: "user@example.com",
      phone: null,
    };
    const register = vi.fn().mockResolvedValue(registered);
    const me = vi.fn().mockResolvedValue(profile);
    container.register({
      registerUserUseCase: asValue({ execute: register }),
      getMeUseCase: asValue({ execute: me }),
    });
    try {
      app = createServer();
      const created = await app.inject({
        method: "POST",
        url: `${base}/users/register`,
        payload: registration,
      });
      expect(created.statusCode).toBe(201);
      expect(created.json()).toEqual(registered);
      expect(register).toHaveBeenCalledWith(registration);
      const current = await app.inject({
        method: "GET",
        url: `${base}/users/me`,
        headers: bearer(["user"]),
      });
      expect(current.statusCode).toBe(200);
      expect(current.json()).toEqual(profile);
      expect(me).toHaveBeenCalledWith("owner");
    } finally {
      container.register({
        registerUserUseCase: originalRegister,
        getMeUseCase: originalMe,
      });
    }
  });

  it("passes valid login, refresh and client credentials to their use cases", async () => {
    const originals = {
      loginUserUseCase: container.registrations.loginUserUseCase,
      refreshTokenUseCase: container.registrations.refreshTokenUseCase,
      clientCredentialsUseCase: container.registrations.clientCredentialsUseCase,
    };
    const login = vi.fn().mockResolvedValue(tokenResult);
    const refresh = vi.fn().mockResolvedValue(tokenResult);
    const credentials = vi.fn().mockResolvedValue({
      token: "service-token",
      tokenType: "Bearer",
      expiresIn: 900,
    });
    container.register({
      loginUserUseCase: asValue({ execute: login }),
      refreshTokenUseCase: asValue({ execute: refresh }),
      clientCredentialsUseCase: asValue({ execute: credentials }),
    });
    try {
      app = createServer();
      const loginBody = { email: "user@example.com", password: "test-password" };
      const loginResponse = await app.inject({
        method: "POST",
        url: `${base}/auth/login`,
        payload: loginBody,
      });
      expect(loginResponse.statusCode).toBe(200);
      expect(loginResponse.json()).toEqual(tokenResult);
      expect(login).toHaveBeenCalledWith(loginBody);
      const refreshResponse = await app.inject({
        method: "POST",
        url: `${base}/auth/refresh`,
        payload: { refreshToken: "refresh-test" },
      });
      expect(refreshResponse.statusCode).toBe(200);
      expect(refreshResponse.json()).toEqual(tokenResult);
      expect(refresh).toHaveBeenCalledWith({ refreshToken: "refresh-test" });
      const clientBody = { clientId: "client-demo", clientSecret: "secret-test" };
      const clientResponse = await app.inject({
        method: "POST",
        url: `${base}/auth/client-credentials`,
        payload: clientBody,
      });
      expect(clientResponse.statusCode).toBe(200);
      expect(clientResponse.json()).toEqual({
        token: "service-token",
        tokenType: "Bearer",
        expiresIn: 900,
      });
      expect(credentials).toHaveBeenCalledWith(clientBody);
      expect(
        (
          await app.inject({
            method: "POST",
            url: `${base}/auth/client-credentials`,
            payload: { clientId: "client-demo" },
          })
        ).statusCode,
      ).toBe(422);
      expect(credentials).toHaveBeenCalledTimes(1);
    } finally {
      container.register(originals);
    }
  });

  it("enforces administrative scope and supports creating, rotating and disabling a service client", async () => {
    const original = container.registrations.manageServiceClientUseCase;
    const create = vi.fn().mockResolvedValue({
      clientId: "client-demo",
      clientSecret: "secret-test",
      scopes: ["users:read"],
    });
    const rotateSecret = vi
      .fn()
      .mockResolvedValue({ clientId: "client-demo", clientSecret: "new-secret-test" });
    const disable = vi
      .fn()
      .mockResolvedValue({ clientId: "client-demo", status: false });
    container.register({
      manageServiceClientUseCase: asValue({ create, rotateSecret, disable }),
    });
    try {
      app = createServer();
      const payload = { clientId: "client-demo", scopes: ["users:read"] };
      const rejected = await app.inject({
        method: "POST",
        url: `${base}/auth/service-clients`,
        headers: bearer(["user"]),
        payload,
      });
      expect(rejected.statusCode).toBe(403);
      expect(create).not.toHaveBeenCalled();
      const headers = bearer(["service-clients:manage"]);
      const created = await app.inject({
        method: "POST",
        url: `${base}/auth/service-clients`,
        headers,
        payload,
      });
      expect(created.statusCode).toBe(201);
      expect(created.json()).toEqual({
        clientId: "client-demo",
        clientSecret: "secret-test",
        scopes: ["users:read"],
      });
      expect(create).toHaveBeenCalledWith(payload);
      const rotated = await app.inject({
        method: "POST",
        url: `${base}/auth/service-clients/client-demo/rotate-secret`,
        headers,
      });
      expect(rotated.statusCode).toBe(200);
      expect(rotated.json()).toEqual({
        clientId: "client-demo",
        clientSecret: "new-secret-test",
      });
      expect(rotateSecret).toHaveBeenCalledWith("client-demo");
      const disabled = await app.inject({
        method: "PATCH",
        url: `${base}/auth/service-clients/client-demo/disable`,
        headers,
      });
      expect(disabled.statusCode).toBe(200);
      expect(disabled.json()).toEqual({ clientId: "client-demo", status: false });
      expect(disable).toHaveBeenCalledWith("client-demo");
    } finally {
      container.register({ manageServiceClientUseCase: original });
    }
  });

  it("creates and lists owned chats, returns history and retrieves an execution", async () => {
    const original = container.registrations.chatUseCase;
    const create = vi.fn().mockResolvedValue(session);
    const list = vi.fn().mockResolvedValue([session]);
    const history = vi.fn().mockResolvedValue([]);
    const execution = vi.fn().mockResolvedValue({
      id: sessionId,
      sessionId,
      requestId,
      agentId: "business-question",
      status: "running",
      errorCode: null,
      startedAt: "now",
      finishedAt: null,
      usage: [],
      inputTokens: null,
      outputTokens: null,
      totalTokens: null,
      exchange: null,
    });
    container.register({ chatUseCase: asValue({ create, list, history, execution }) });
    try {
      app = createServer();
      const headers = bearer(["user"]);
      const created = await app.inject({
        method: "POST",
        url: `${base}/chats/`,
        headers,
        payload: {},
      });
      expect(created.statusCode).toBe(201);
      expect(created.json()).toEqual(session);
      expect(create).toHaveBeenCalledWith("owner", null);
      const listed = await app.inject({
        method: "GET",
        url: `${base}/chats/`,
        headers,
      });
      expect(listed.json()).toEqual([session]);
      expect(list).toHaveBeenCalledWith("owner");
      const exchanges = await app.inject({
        method: "GET",
        url: `${base}/chats/${sessionId}/exchanges`,
        headers,
      });
      expect(exchanges.statusCode).toBe(200);
      expect(exchanges.json()).toEqual([]);
      expect(history).toHaveBeenCalledWith("owner", sessionId);
      const status = await app.inject({
        method: "GET",
        url: `${base}/chats/${sessionId}/executions/${requestId}`,
        headers,
      });
      expect(status.statusCode).toBe(200);
      expect(status.json()).toMatchObject({ sessionId, requestId, status: "running" });
      expect(execution).toHaveBeenCalledWith("owner", sessionId, requestId);
    } finally {
      container.register({ chatUseCase: original });
    }
  });

  it("sends a JSON exchange and retains the client request identifier", async () => {
    const original = container.registrations.chatUseCase;
    const result = {
      id: sessionId,
      executionId: sessionId,
      requestId,
      question: "Hola",
      answer: "Respuesta",
      provider: "gemini",
      model: "demo",
      inputTokens: 1,
      outputTokens: 2,
      totalTokens: 3,
      runs: [],
      createdAt: "now",
    };
    const send = vi.fn().mockResolvedValue(result);
    container.register({ chatUseCase: asValue({ send }) });
    try {
      app = createServer();
      const response = await app.inject({
        method: "POST",
        url: `${base}/chats/${sessionId}/exchanges`,
        headers: bearer(["user"]),
        payload: { question: "Hola", requestId, agentId: "business-question" },
      });
      expect(response.statusCode).toBe(201);
      expect(response.headers["x-request-id"]).toBe(requestId);
      expect(response.json()).toEqual(result);
      expect(send).toHaveBeenCalledWith(
        "owner",
        sessionId,
        "Hola",
        "business-question",
        { requestId },
      );
    } finally {
      container.register({ chatUseCase: original });
    }
  });

  it("returns a JSON 404 before starting SSE when the session is inaccessible", async () => {
    const original = container.registrations.chatUseCase;
    const find = vi
      .fn()
      .mockRejectedValue(
        new DomainException("CHAT_NOT_FOUND", "Chat no encontrado", 404),
      );
    const send = vi.fn();
    container.register({ chatUseCase: asValue({ find, send }) });
    try {
      app = createServer();
      const response = await app.inject({
        method: "POST",
        url: `${base}/chats/${sessionId}/exchanges/events`,
        headers: bearer(["user"]),
        payload: { question: "Hola" },
      });
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({
        code: "CHAT_NOT_FOUND",
        message: "Chat no encontrado",
      });
      expect(response.headers["content-type"]).not.toContain("text/event-stream");
      expect(send).not.toHaveBeenCalled();
    } finally {
      container.register({ chatUseCase: original });
    }
  });

  it.each([
    [
      new DomainException("AGENT_UNAVAILABLE", "Agente no disponible", 503),
      "AGENT_UNAVAILABLE",
      "Agente no disponible",
    ],
    [new Error("sensitive detail"), "INTERNAL_SERVER_ERROR", "Request failed"],
  ])(
    "sends an SSE error after the response starts without exposing internal errors",
    async (failure, code, message) => {
      const original = container.registrations.chatUseCase;
      const find = vi.fn().mockResolvedValue(session);
      const send = vi.fn().mockRejectedValue(failure);
      container.register({ chatUseCase: asValue({ find, send }) });
      try {
        app = createServer();
        const response = await app.inject({
          method: "POST",
          url: `${base}/chats/${sessionId}/exchanges/events`,
          headers: bearer(["user"]),
          payload: { question: "Hola", requestId },
        });
        expect(response.statusCode).toBe(200);
        expect(response.body).toContain("event: accepted");
        expect(response.body).toContain("event: error");
        expect(response.body).toContain(JSON.stringify({ code, message }));
        expect(response.body).not.toContain("sensitive detail");
        expect(response.body).not.toContain("event: completed");
      } finally {
        container.register({ chatUseCase: original });
      }
    },
  );
});
