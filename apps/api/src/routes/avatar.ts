import type { ZodTypeProvider } from "@fastify/type-provider-zod";
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES, ROUTES, RepoError, avatarResponse } from "@lokale/contracts";
import { removeAvatar, uploadAvatar, type AvatarStorage, type CoreContext } from "@lokale/core";
import type { FastifyInstance, FastifyRequest } from "fastify";
import sharp from "sharp";
import { z } from "zod";
import type { createSessionReader } from "@/plugins/session";

const mimeByFormat = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;
const unavailable = { code: "AVATAR_STORAGE_UNAVAILABLE" as const, message: "Profil fotoğrafı deposu şu anda kullanılamıyor." };
const unavailableResponse = z.object({ code: z.literal(unavailable.code), message: z.string() });

async function readAvatar(request: FastifyRequest): Promise<Buffer> {
  if (!request.isMultipart()) throw new RepoError("VALIDATION", "Fotoğrafı multipart/form-data olarak gönder.");
  let source: { data: Buffer; mime: string } | undefined;
  for await (const part of request.parts({ limits: { fileSize: AVATAR_MAX_BYTES + 1, parts: 2 } })) {
    if (source || part.type !== "file" || part.fieldname !== "file") {
      if (part.type === "file") part.file.resume();
      throw new RepoError("VALIDATION", "file alanında yalnızca bir fotoğraf gönder.");
    }
    if (!AVATAR_MIME_TYPES.some((mime) => mime === part.mimetype)) {
      part.file.resume();
      throw new RepoError("VALIDATION", "JPEG, PNG veya WebP biçiminde bir fotoğraf seç.");
    }
    const data = await part.toBuffer();
    if (data.length > AVATAR_MAX_BYTES) throw new RepoError("VALIDATION", "Fotoğraf en fazla 1 MB olabilir.");
    source = { data, mime: part.mimetype };
  }
  if (!source) throw new RepoError("VALIDATION", "Bir fotoğraf seç.");

  try {
    const image = sharp(source.data, { limitInputPixels: 40_000_000 });
    const { format } = await image.metadata();
    if ((format !== "jpeg" && format !== "png" && format !== "webp") || mimeByFormat[format] !== source.mime) {
      throw new Error("Image type does not match the uploaded file.");
    }
    return await image.autoOrient().resize(256, 256, { fit: "cover" }).webp().toBuffer();
  } catch {
    throw new RepoError("VALIDATION", "Fotoğraf işlenemedi. Geçerli bir JPEG, PNG veya WebP fotoğrafı seç.");
  }
}

export function registerAvatarRoutes(instance: FastifyInstance, core: CoreContext, auth: ReturnType<typeof createSessionReader>, storage?: AvatarStorage): void {
  const app = instance.withTypeProvider<ZodTypeProvider>();
  app.route({
    method: ROUTES.uploadAvatar.method,
    url: ROUTES.uploadAvatar.path,
    schema: {
      description: "file alanında en fazla 1 MB boyutunda JPEG, PNG veya WebP fotoğrafı yükler.",
      consumes: ["multipart/form-data"],
      response: { 200: avatarResponse, 503: unavailableResponse },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      if (!storage) return reply.code(503).send(unavailable);
      const image = await readAvatar(request);
      return reply.code(200).send(await uploadAvatar(core, storage, session.user.id, image));
    },
  });
  app.route({
    method: ROUTES.removeAvatar.method,
    url: ROUTES.removeAvatar.path,
    schema: {
      description: "Oturum açan kullanıcının profil fotoğrafını kaldırır.",
      response: { 204: z.null().describe("Profil fotoğrafı kaldırıldı."), 503: unavailableResponse },
    },
    async handler(request, reply) {
      const { session } = await auth.require(request);
      if (!storage) return reply.code(503).send(unavailable);
      await removeAvatar(core, storage, session.user.id);
      return reply.code(204).send(null);
    },
  });
}
