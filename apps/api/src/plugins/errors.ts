import { HTTP_STATUS, isRepoError, type ErrorBody } from "@lokale/contracts";
import type { FastifyInstance } from "fastify";

export function registerErrorHandlers(app: FastifyInstance): void {
  app.setNotFoundHandler((_request, reply) => {
    const body: ErrorBody = { code: "NOT_FOUND", message: "API route not found." };
    return reply.code(HTTP_STATUS.NOT_FOUND).send(body);
  });

  app.setErrorHandler((error, request, reply) => {
    if (isRepoError(error)) {
      const body: ErrorBody = { code: error.code, message: error.message };
      return reply.code(HTTP_STATUS[error.code]).send(body);
    }

    const status = error instanceof Error && "statusCode" in error ? error.statusCode : undefined;
    if (status === HTTP_STATUS.VALIDATION) {
      const body: ErrorBody = { code: "VALIDATION", message: "The request contains invalid data." };
      return reply.code(status).send(body);
    }
    if (typeof status === "number" && Number.isInteger(status) && status >= 401 && status < 500) {
      return reply.code(status).send({ code: "INVALID_REQUEST", message: "The request could not be processed." });
    }

    request.log.error({ err: error }, "API request failed");
    return reply.code(500).send({
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred.",
    });
  });
}
