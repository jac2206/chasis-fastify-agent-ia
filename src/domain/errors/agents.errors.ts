export const AgentErrors = {
  CHAT_NOT_FOUND: {
    code: "CHAT_NOT_FOUND",
    message: "Chat session not found",
    statusCode: 404,
  },
  EXECUTION_NOT_FOUND: {
    code: "EXECUTION_NOT_FOUND",
    message: "Execution not found",
    statusCode: 404,
  },
  EXECUTION_IN_PROGRESS: {
    code: "EXECUTION_IN_PROGRESS",
    message: "Ya hay una pregunta en curso en esta sesion",
    statusCode: 409,
  },
  IDEMPOTENCY_CONFLICT: {
    code: "IDEMPOTENCY_CONFLICT",
    message: "El requestId pertenece a otra pregunta o agente",
    statusCode: 409,
  },
  AGENT_TIMEOUT: {
    code: "AGENT_TIMEOUT",
    message: "La ejecucion supero el tiempo permitido",
    statusCode: 504,
  },
  EXECUTION_FAILED: {
    code: "EXECUTION_FAILED",
    message:
      "La ejecucion anterior fallo; usa un requestId nuevo para volver a generar",
    statusCode: 409,
  },
  AGENT_INPUT_BLOCKED: {
    code: "AGENT_INPUT_BLOCKED",
    message: "La pregunta no cumple las politicas de contenido",
    statusCode: 422,
  },
  AGENT_OUTPUT_BLOCKED: {
    code: "AGENT_OUTPUT_BLOCKED",
    message: "La respuesta no cumple las politicas de contenido",
    statusCode: 422,
  },
  AGENT_UNAVAILABLE: {
    code: "AGENT_UNAVAILABLE",
    message: "No fue posible responder la pregunta",
    statusCode: 502,
  },
  AGENT_NOT_FOUND: {
    code: "AGENT_NOT_FOUND",
    message: "Agent is not registered",
    statusCode: 503,
  },
  AGENT_NOT_CONFIGURED: {
    code: "AGENT_NOT_CONFIGURED",
    message: "La configuracion del agente es invalida o incompleta",
    statusCode: 503,
  },
  GUARDRAIL_NOT_CONFIGURED: {
    code: "GUARDRAIL_NOT_CONFIGURED",
    message: "Configura el identificador y la version del guardrail",
    statusCode: 503,
  },
  GUARDRAIL_UNAVAILABLE: {
    code: "GUARDRAIL_UNAVAILABLE",
    message: "No fue posible evaluar las politicas de contenido",
    statusCode: 503,
  },
  INVALID_AGENT_SQL: {
    code: "INVALID_AGENT_SQL",
    message: "Only supported SELECT queries over demo tables are allowed",
    statusCode: 422,
  },
  AGENT_QUERY_FAILED: {
    code: "AGENT_QUERY_FAILED",
    message: "The demo query could not be executed",
    statusCode: 422,
  },
} as const;
