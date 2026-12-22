import { randomUUID } from "node:crypto";
import { DomainErrors } from "../../../domain/errors/domain-errors";
import { DomainException } from "../../../domain/exceptions/domain.exception";
import type { IAgentConfiguration } from "../../../domain/interfaces/agents/agent.interface";
import type { ILogger } from "../../../domain/interfaces/logger.interface";
import type { AgentExecutionRepository } from "../../../domain/interfaces/repositories/agent-execution.repository.interface";
import type {
  AgentRun,
  ChatRepository,
} from "../../../domain/interfaces/services/chat.service.interface";
import type { IProcessBusinessQuestionUseCase } from "../../interfaces/agents/process-business-question.usecase.interface";
import type {
  ChatSendOptions,
  IChatUseCase,
} from "../../interfaces/chat/chat.usecase.interface";

export class ChatUseCase implements IChatUseCase {
  constructor(
    private readonly chatRepository: ChatRepository,
    private readonly processBusinessQuestionUseCase: IProcessBusinessQuestionUseCase,
    private readonly agentExecutionRepository: AgentExecutionRepository,
    private readonly agentConfigService: IAgentConfiguration,
    private readonly logger: ILogger,
  ) {}

  create(user: string, title: string | null) {
    return this.chatRepository.create(user, title);
  }
  list(user: string) {
    return this.chatRepository.list(user);
  }
  async find(user: string, session: string) {
    const result = await this.chatRepository.find(user, session);
    if (!result) throw DomainException.from(DomainErrors.CHAT_NOT_FOUND);
    return result;
  }
  async rename(user: string, session: string, title: string) {
    const result = await this.chatRepository.rename(user, session, title);
    if (!result) throw DomainException.from(DomainErrors.CHAT_NOT_FOUND);
    return result;
  }
  async remove(user: string, session: string) {
    if (!(await this.chatRepository.remove(user, session)))
      throw DomainException.from(DomainErrors.CHAT_NOT_FOUND);
  }
  async history(user: string, session: string) {
    const history = await this.chatRepository.history(user, session);
    if (!history) throw DomainException.from(DomainErrors.CHAT_NOT_FOUND);
    return history;
  }
  async execution(user: string, session: string, requestId: string) {
    const record = await this.agentExecutionRepository.find(user, session, requestId);
    if (!record) throw DomainException.from(DomainErrors.EXECUTION_NOT_FOUND);
    return record;
  }
  async send(
    user: string,
    session: string,
    question: string,
    agentId?: string,
    options: ChatSendOptions = {},
  ) {
    const requestId = options.requestId ?? randomUUID();
    const selectedAgent = agentId ?? this.agentConfigService.defaultAgentId();
    const timeoutMs = this.agentConfigService.executionTimeoutMs();
    const { execution, acquired } = await this.agentExecutionRepository.acquire(
      user,
      session,
      requestId,
      question,
      selectedAgent,
      timeoutMs,
    );
    if (!acquired) {
      if (execution.status === "running")
        throw DomainException.from(DomainErrors.EXECUTION_IN_PROGRESS);
      if (execution.status === "succeeded" && execution.exchange)
        return { ...execution.exchange, executionId: execution.id, requestId };
      throw DomainException.from(DomainErrors.EXECUTION_FAILED);
    }
    const progress: NonNullable<ChatSendOptions["onProgress"]> = (event) => {
      try {
        options.onProgress?.({ ...event, executionId: execution.id, requestId });
      } catch {
        /* Client observation is optional. */
      }
    };
    progress({ type: "execution_started", message: "Pregunta aceptada" });
    const observed = new Map<string, AgentRun>();
    const flush = async () => {
      for (const [id, usage] of observed)
        await this.agentExecutionRepository.recordUsage(execution.id, id, usage);
    };
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // The turn is acquired before reading history, so concurrent callers cannot use a stale snapshot.
      const deadline = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          abort.abort();
          reject(DomainException.from(DomainErrors.AGENT_TIMEOUT));
        }, timeoutMs);
      });
      const history = await Promise.race([this.history(user, session), deadline]);
      const output = await Promise.race([
        this.processBusinessQuestionUseCase.execute(question, history, {
          actorId: user,
          sessionId: session,
          agentId: selectedAgent,
          correlationId: execution.id,
          signal: abort.signal,
          onProgress: progress,
          onUsage: async (id, usage) => {
            observed.set(id, usage);
            try {
              await this.agentExecutionRepository.recordUsage(execution.id, id, usage);
            } catch {
              this.logger.warn("agent", "usage_persistence_pending", {
                executionId: execution.id,
              });
            }
          },
        }),
        deadline,
      ]);
      for (const [index, usage] of output.runs.entries())
        if (
          ![...observed.values()].some(
            (item) =>
              item.role === usage.role &&
              item.provider === usage.provider &&
              item.model === usage.model,
          )
        )
          observed.set(`result:${index}`, usage);
      await flush();
      if (abort.signal.aborted) throw DomainException.from(DomainErrors.AGENT_TIMEOUT);
      const exchange = await this.agentExecutionRepository.succeed(user, execution.id, {
        question,
        ...output,
      });
      return { ...exchange, executionId: execution.id, requestId };
    } catch (error) {
      const failure = abort.signal.aborted
        ? DomainException.from(DomainErrors.AGENT_TIMEOUT)
        : error instanceof DomainException
          ? error
          : DomainException.from(DomainErrors.AGENT_UNAVAILABLE);
      try {
        await flush();
      } catch {
        this.logger.error("agent", "usage_persistence_failed", {
          executionId: execution.id,
        });
      }
      try {
        await this.agentExecutionRepository.fail(execution.id, failure.code);
      } catch {
        this.logger.error("agent", "execution_failure_not_persisted", {
          executionId: execution.id,
        });
      }
      throw failure;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
