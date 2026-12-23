import fastifyCors from "@fastify/cors";
import fastifySwagger from "@fastify/swagger";
import fastifySwaggerUi from "@fastify/swagger-ui";
import {
  jsonSchemaTransform,
  jsonSchemaTransformObject,
  serializerCompiler,
  validatorCompiler,
} from "@fastify/type-provider-zod";
import fastify from "fastify";
import { env } from "./config/env";
import healthController from "./infraestructure/controllers/health.controller";
import v1Controllers from "./infraestructure/controllers/v1";
import { registerErrorHandler } from "./infraestructure/hooks/error.hook";
import { requestLoggingPlugin } from "./infraestructure/plugins/request-logging.plugin";
import { requestScopePlugin } from "./infraestructure/plugins/request-scope.plugin";

const API_PREFIX = "/chasis-agent";
const API_V1_PREFIX = `${API_PREFIX}/v1`;

export const createServer = () => {
  const app = fastify({ logger: false });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.register(fastifyCors, {
    origin: (origin, callback) => {
      if (!origin || env.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error("Not allowed by CORS"), false);
    },
    credentials: true,
    exposedHeaders: ["X-Request-Id"],
  });

  app.register(fastifySwagger, {
    openapi: {
      info: { title: "Chasis Fastify Agent IA API", version: "1.0.0" },
      components: {
        securitySchemes: {
          bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
        },
      },
    },
    transform: (input) => {
      const result = jsonSchemaTransform(input);
      if (input.url.endsWith("/exchanges/events") && result.schema.response) {
        const responses = result.schema.response as Record<string, unknown>;
        responses["200"] = {
          description: "Eventos SSE de progreso y resultado",
          content: { "text/event-stream": { schema: { type: "string" } } },
        };
      }
      return result;
    },
    transformObject: jsonSchemaTransformObject,
  });

  app.register(fastifySwaggerUi, {
    routePrefix: "/docs",
    uiConfig: { persistAuthorization: true, displayRequestDuration: true },
  });

  app.register(requestScopePlugin);
  app.register(requestLoggingPlugin);
  app.register(healthController, { prefix: API_PREFIX });
  app.register(v1Controllers, { prefix: API_V1_PREFIX });

  app.setNotFoundHandler((_request, reply) => {
    return reply.status(404).send({ message: "Route not found", code: 404 });
  });

  registerErrorHandler(app);

  return app;
};
