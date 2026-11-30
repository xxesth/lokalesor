// GET /events?token=…&channels=a,b (EventSource başlık gönderemediği için token query'de, ADR-019).
import type { ErrorBody } from "@lokale/contracts";
import Fastify, { type FastifyServerOptions } from "fastify";
import { authorizeChannels } from "./channels";
import type { Connection, Hub } from "./hub";
import { verifyRealtimeToken } from "./token";

export interface ServerOptions {
  hub: Hub;
  key: Uint8Array;
  logger?: FastifyServerOptions["logger"];
}

const err = (code: ErrorBody["code"], message: string): ErrorBody => ({ code, message });

export function buildServer({ hub, key, logger = false }: ServerOptions) {
  const app = Fastify({ logger });

  app.get("/healthz", async () => ({ ok: true, connections: hub.size }));

  app.get<{ Querystring: { token?: string; channels?: string } }>("/events", async (request, reply) => {
    const userId = request.query.token ? await verifyRealtimeToken(key, request.query.token) : null;
    if (!userId) return reply.code(401).send(err("UNAUTHENTICATED", "Bağlantı süren doldu, yeniden bağlanılıyor."));

    const check = authorizeChannels(request.query.channels, userId);
    if (!check.ok) {
      return check.reason === "forbidden"
        ? reply.code(403).send(err("FORBIDDEN", "Bu kanalı dinleyemezsin."))
        : reply.code(400).send(err("VALIDATION", "Kanal listesi geçersiz."));
    }

    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      // no-transform: proxy'ler (Next dev, Caddy) sıkıştırıp olayları tamponlamasın
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    // İstemci koparsa 3 sn sonra dener (event-source.ts kendi geri çekilmesini de uygular).
    res.write("retry: 3000\n\n");

    const conn: Connection = {
      userId,
      channels: check.channels,
      write: (chunk) => res.write(chunk),
      pending: () => res.writableLength,
      close: () => res.end(),
    };
    hub.add(conn);
    request.raw.on("close", () => hub.remove(conn));
  });

  return app;
}
