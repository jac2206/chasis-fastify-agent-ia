import { randomUUID } from "node:crypto";
import type { FastifyPluginAsyncZod } from "@fastify/type-provider-zod";
import type { FastifyRequest } from "fastify";
import { z } from "zod";
import type { IChatUseCase } from "../../../application/interfaces/chat/chat.usecase.interface";
import { DomainException } from "../../../domain/exceptions/domain.exception";
import { authenticateJWT, authorizeScopes } from "../../hooks/auth.hook";
import {
  agentExecutionSchema,
  chatExchangeSchema,
  chatParamsSchema,
  chatSessionSchema,
  createChatSchema,
  executionParamsSchema,
  sendChatSchema,
} from "../../schemas/chat.schema";
import { errorResponseSchema, sharedErrorResponses } from "../../schemas/error.schema";

function userId(request: FastifyRequest): string {
  if (!request.user?.sub)
    throw new DomainException("UNAUTHORIZED", "Missing token", 401);
  return request.user.sub;
}

const chatController: FastifyPluginAsyncZod = async (app) => {
  app.addHook("preHandler", authenticateJWT);
  app.addHook("preHandler", authorizeScopes(["user"]));
  const common = { tags: ["Chats"], security: [{ bearerAuth: [] }] };
  const sessionErrors = {
    ...sharedErrorResponses,
    404: errorResponseSchema,
    409: errorResponseSchema,
  };
  app.get(
    "/:sessionId/executions/:requestId",
    {
      schema: {
        ...common,
        params: executionParamsSchema,
        response: { ...sessionErrors, 200: agentExecutionSchema },
      },
    },
    async (request) =>
      request.scopedContainer
        .resolve<IChatUseCase>("chatUseCase")
        .execution(userId(request), request.params.sessionId, request.params.requestId),
  );
  app.post(
    "/:sessionId/exchanges/events",
    {
      schema: {
        ...common,
        params: chatParamsSchema,
        body: sendChatSchema,
        description:
          "SSE autenticado: accepted, execution_started, thinking, tool_started, tool_finished y completed/error. Completed incluye el intercambio persistido. Sin deltas de tokens.",
        response: { ...sessionErrors, 200: z.string().describe("text/event-stream") },
      },
    },
    async (request, reply) => {
      const useCase = request.scopedContainer.resolve<IChatUseCase>("chatUseCase");
      const user = userId(request);
      await useCase.find(user, request.params.sessionId);
      reply.hijack();
      for (const [name, value] of Object.entries(reply.getHeaders())) {
        if (value !== undefined) reply.raw.setHeader(name, value);
      }
      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        "X-Accel-Buffering": "no",
      });
      const emit = (event: string, data: unknown) => {
        if (!reply.raw.destroyed && !reply.raw.writableEnded)
          reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };
      const requestId = request.body.requestId ?? randomUUID();
      emit("accepted", { sessionId: request.params.sessionId, requestId });
      const heartbeat = setInterval(() => {
        if (!reply.raw.destroyed && !reply.raw.writableEnded)
          reply.raw.write(": waiting\n\n");
      }, 15000);
      const cleanup = () => clearInterval(heartbeat);
      reply.raw.on("close", cleanup);
      try {
        const exchange = await useCase.send(
          user,
          request.params.sessionId,
          request.body.question,
          request.body.agentId,
          { requestId, onProgress: (event) => emit(event.type, event) },
        );
        emit("completed", exchange);
      } catch (error) {
        emit("error", {
          code: error instanceof DomainException ? error.code : "INTERNAL_SERVER_ERROR",
          message: error instanceof DomainException ? error.message : "Request failed",
        });
      } finally {
        cleanup();
        if (!reply.raw.destroyed && !reply.raw.writableEnded) reply.raw.end();
      }
    },
  );
  app.get(
    "/:sessionId",
    {
      schema: {
        ...common,
        params: chatParamsSchema,
        response: { ...sessionErrors, 200: chatSessionSchema },
      },
    },
    async (request) =>
      request.scopedContainer
        .resolve<IChatUseCase>("chatUseCase")
        .find(userId(request), request.params.sessionId),
  );
  app.patch(
    "/:sessionId",
    {
      schema: {
        ...common,
        params: chatParamsSchema,
        body: z.object({ title: z.string().trim().min(1).max(200) }),
        response: { ...sessionErrors, 200: chatSessionSchema },
      },
    },
    async (request) =>
      request.scopedContainer
        .resolve<IChatUseCase>("chatUseCase")
        .rename(userId(request), request.params.sessionId, request.body.title),
  );
  app.delete(
    "/:sessionId",
    {
      schema: {
        ...common,
        params: chatParamsSchema,
        response: { ...sessionErrors, 204: z.null() },
      },
    },
    async (request, reply) => {
      await request.scopedContainer
        .resolve<IChatUseCase>("chatUseCase")
        .remove(userId(request), request.params.sessionId);
      return reply.status(204).send(null);
    },
  );
  app.post(
    "/",
    {
      schema: {
        ...common,
        body: createChatSchema,
        response: { ...sharedErrorResponses, 201: chatSessionSchema },
      },
    },
    async (request, reply) => {
      const result = await request.scopedContainer
        .resolve<IChatUseCase>("chatUseCase")
        .create(userId(request), request.body.title ?? null);
      return reply.status(201).send(result);
    },
  );
  app.get(
    "/",
    {
      schema: {
        ...common,
        response: { ...sharedErrorResponses, 200: z.array(chatSessionSchema) },
      },
    },
    async (request) =>
      request.scopedContainer
        .resolve<IChatUseCase>("chatUseCase")
        .list(userId(request)),
  );
  app.get(
    "/:sessionId/exchanges",
    {
      schema: {
        ...common,
        params: chatParamsSchema,
        response: {
          ...sharedErrorResponses,
          404: errorResponseSchema,
          200: z.array(chatExchangeSchema),
        },
      },
    },
    async (request) =>
      request.scopedContainer
        .resolve<IChatUseCase>("chatUseCase")
        .history(userId(request), request.params.sessionId),
  );
  app.post(
    "/:sessionId/exchanges",
    {
      schema: {
        ...common,
        params: chatParamsSchema,
        body: sendChatSchema,
        response: {
          ...sharedErrorResponses,
          404: errorResponseSchema,
          502: errorResponseSchema,
          503: errorResponseSchema,
          504: errorResponseSchema,
          409: errorResponseSchema,
          201: chatExchangeSchema,
        },
      },
    },
    async (request, reply) => {
      const requestId = request.body.requestId ?? randomUUID();
      reply.header("X-Request-Id", requestId);
      const result = await request.scopedContainer
        .resolve<IChatUseCase>("chatUseCase")
        .send(
          userId(request),
          request.params.sessionId,
          request.body.question,
          request.body.agentId,
          { requestId },
        );
      return reply.status(201).send(result);
    },
  );
};

export default chatController;
