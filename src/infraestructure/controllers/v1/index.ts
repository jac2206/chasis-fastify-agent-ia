import type { FastifyPluginAsyncZod } from "@fastify/type-provider-zod";
import authController from "./auth.controller";
import chatController from "./chat.controller";
import usersController from "./users.controller";

const v1Controllers: FastifyPluginAsyncZod = async (app) => {
  await app.register(authController, { prefix: "/auth" });
  await app.register(usersController, { prefix: "/users" });
  await app.register(chatController, { prefix: "/chats" });
};

export default v1Controllers;
