import { DomainErrors } from "../../../domain/errors/domain-errors";
import { DomainException } from "../../../domain/exceptions/domain.exception";
import type {
  ChatExchange,
  ChatRepository,
  ChatSession,
} from "../../../domain/interfaces/services/chat.service.interface";
import { prisma } from "../prisma";
import { exchangeDto, sessionDto } from "./chat.mapper";

export class ChatPrismaRepository implements ChatRepository {
  async find(user: string, session: string): Promise<ChatSession | null> {
    const row = await prisma.chat_sessions.findFirst({
      where: { id: session, user: { document_number: user } },
    });
    return row ? sessionDto(row) : null;
  }
  async rename(
    user: string,
    session: string,
    title: string,
  ): Promise<ChatSession | null> {
    const rows = await prisma.chat_sessions.updateManyAndReturn({
      where: { id: session, user: { document_number: user } },
      data: { title, updated_at: new Date() },
    });
    return rows[0] ? sessionDto(rows[0]) : null;
  }
  async remove(user: string, session: string): Promise<boolean> {
    return prisma.$transaction(
      async (tx) => {
        const owned = await tx.chat_sessions.updateMany({
          where: { id: session, user: { document_number: user } },
          data: { updated_at: new Date() },
        });
        if (!owned.count) return false;
        const active = await tx.agent_executions.count({
          where: {
            session_id: session,
            status: "running",
            expires_at: { gt: new Date() },
          },
        });
        if (active) throw DomainException.from(DomainErrors.EXECUTION_IN_PROGRESS);
        const result = await tx.chat_sessions.deleteMany({
          where: { id: session, user: { document_number: user } },
        });
        return result.count > 0;
      },
      { isolationLevel: "ReadCommitted" },
    );
  }
  async create(user: string, title: string | null): Promise<ChatSession> {
    const owner = await prisma.users.findUnique({
      where: { document_number: user },
      select: { id: true },
    });
    if (!owner) {
      const error = DomainErrors.USER_NOT_FOUND;
      throw new DomainException(error.code, error.message, error.statusCode);
    }
    return sessionDto(
      await prisma.chat_sessions.create({ data: { user_id: owner.id, title } }),
    );
  }
  async list(user: string): Promise<ChatSession[]> {
    const rows = await prisma.chat_sessions.findMany({
      where: { user: { document_number: user } },
      orderBy: [{ updated_at: "desc" }, { id: "desc" }],
      take: 100,
    });
    return rows.map(sessionDto);
  }
  async history(user: string, session: string): Promise<ChatExchange[] | null> {
    const row = await prisma.chat_sessions.findFirst({
      where: { id: session, user: { document_number: user } },
      select: {
        exchanges: { orderBy: [{ created_at: "desc" }, { id: "desc" }], take: 100 },
      },
    });
    return row ? row.exchanges.reverse().map(exchangeDto) : null;
  }
}
