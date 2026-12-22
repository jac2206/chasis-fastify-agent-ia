import { asClass, asFunction, asValue, createContainer, InjectionMode } from "awilix";
import { ProcessBusinessQuestionUseCase } from "../application/use-cases/agents/process-business-question.usecase";
import { ClientCredentialsUseCase } from "../application/use-cases/auth/client-credentials.usecase";
import { LogoutUseCase } from "../application/use-cases/auth/logout.usecase";
import { ManageServiceClientUseCase } from "../application/use-cases/auth/manage-service-client.usecase";
import { ChatUseCase } from "../application/use-cases/chat/chat.usecase";
import { GetAllUsersUseCase } from "../application/use-cases/users/get-all-users.usecase";
import { GetMeUseCase } from "../application/use-cases/users/get-me-user.usecase";
import { LoginUserUseCase } from "../application/use-cases/users/login-user.usecase";
import { RefreshTokenUseCase } from "../application/use-cases/users/refresh-token.usecase";
import { RegisterUserUseCase } from "../application/use-cases/users/register-user.usecase";
import { AgentRegistry } from "../infraestructure/agents/agent.registry";
import { GraphExampleAgent } from "../infraestructure/agents/graph-example.agent";
import { GraphExampleResearchAgent } from "../infraestructure/agents/graph-example-research.agent";
import { GraphExampleSummarizeAgent } from "../infraestructure/agents/graph-example-summarize.agent";
import { InsightsBusinessAgent } from "../infraestructure/agents/insights-business.agent";
import { AgentExecutionPrismaRepository } from "../infraestructure/database/repositories/agent-execution-prisma.repository";
import { PostgresAgentSqlRepository } from "../infraestructure/database/repositories/agent-sql.repository";
import { ChatPrismaRepository } from "../infraestructure/database/repositories/chat-prisma.repository";
import { RefreshTokenRepository } from "../infraestructure/database/repositories/refresh-token.repository";
import { ServiceClientPrismaRepository } from "../infraestructure/database/repositories/service-client-prisma.repository";
import { UserPrismaRepository } from "../infraestructure/database/repositories/user-prisma.repository";
import { HttpClient } from "../infraestructure/http/http-client";
import { WinstonLogger } from "../infraestructure/logger/wiston.logger";
import { BcryptPasswordHasher } from "../infraestructure/security/bcrypt-password-hasher";
import { JwtAuthService } from "../infraestructure/security/jwt-auth.service";
import { AgentConfigService } from "../infraestructure/services/agent-config.service";
import { AgentRunnerService } from "../infraestructure/services/agent-runner.service";
import { ConfigurableGuardrailService } from "../infraestructure/services/guardrail.service";
import { ConfigurableKnowledgeBaseService } from "../infraestructure/services/knowledge-base.service";
import { tokenDurations } from "./token-durations";

export const container = createContainer({
  injectionMode: InjectionMode.CLASSIC,
});

container.register({
  guardrailService: asClass(ConfigurableGuardrailService).singleton(),
  processBusinessQuestionUseCase: asClass(ProcessBusinessQuestionUseCase).scoped(),
  agentConfigService: asClass(AgentConfigService).singleton(),
  knowledgeBaseService: asClass(ConfigurableKnowledgeBaseService).singleton(),
  insightsBusinessAgent: asClass(InsightsBusinessAgent).singleton(),
  graphResearchAgent: asClass(GraphExampleResearchAgent).singleton(),
  graphSummarizeAgent: asClass(GraphExampleSummarizeAgent).singleton(),
  graphExampleAgent: asClass(GraphExampleAgent).singleton(),
  agentRegistry: asFunction(
    (
      insightsBusinessAgent: InsightsBusinessAgent,
      graphResearchAgent: GraphExampleResearchAgent,
      graphSummarizeAgent: GraphExampleSummarizeAgent,
      graphExampleAgent: GraphExampleAgent,
    ) =>
      new AgentRegistry([
        insightsBusinessAgent,
        graphResearchAgent,
        graphSummarizeAgent,
        graphExampleAgent,
      ]),
  ).scoped(),
  sqlQueryRepository: asClass(PostgresAgentSqlRepository).singleton(),
  chatUseCase: asClass(ChatUseCase).scoped(),
  chatRepository: asClass(ChatPrismaRepository).singleton(),
  agentExecutionRepository: asClass(AgentExecutionPrismaRepository).singleton(),
  agentRunner: asClass(AgentRunnerService).scoped(),
  // Use cases
  loginUserUseCase: asClass(LoginUserUseCase).scoped(),
  registerUserUseCase: asClass(RegisterUserUseCase).scoped(),
  getMeUseCase: asClass(GetMeUseCase).scoped(),
  getAllUsersUseCase: asClass(GetAllUsersUseCase).scoped(),
  refreshTokenUseCase: asClass(RefreshTokenUseCase).scoped(),
  clientCredentialsUseCase: asClass(ClientCredentialsUseCase).scoped(),
  manageServiceClientUseCase: asClass(ManageServiceClientUseCase).scoped(),
  logoutUseCase: asClass(LogoutUseCase).scoped(),

  // Services
  authService: asClass(JwtAuthService).singleton(),
  passwordHasher: asClass(BcryptPasswordHasher).singleton(),
  tokenDurations: asValue(tokenDurations),

  // Adapter

  httpClient: asClass(HttpClient).singleton(),
});

container.register({
  logger: asClass(WinstonLogger).singleton(),
});

container.register({
  // userRepository: asClass(UserRepository).scoped(),
  userRepository: asClass(UserPrismaRepository).scoped(),
  serviceClientRepository: asClass(ServiceClientPrismaRepository).scoped(),
  refreshTokenRepository: asClass(RefreshTokenRepository).scoped(),
});
