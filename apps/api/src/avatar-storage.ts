import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { newId, type AvatarStorage } from "@lokale/core";

export function createAvatarStorage(env: NodeJS.ProcessEnv): (AvatarStorage & { close(): void }) | undefined {
  const {
    S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_FORCE_PATH_STYLE, AVATAR_PUBLIC_BASE_URL,
  } = env;
  if (!S3_BUCKET && !AVATAR_PUBLIC_BASE_URL) return undefined;
  if (!S3_BUCKET || !AVATAR_PUBLIC_BASE_URL || !S3_REGION || Boolean(S3_ACCESS_KEY_ID) !== Boolean(S3_SECRET_ACCESS_KEY)) {
    throw new Error("Avatar storage requires S3_BUCKET, S3_REGION, AVATAR_PUBLIC_BASE_URL and a complete credential pair if configured.");
  }
  const publicUrl = new URL(AVATAR_PUBLIC_BASE_URL);
  if (!["http:", "https:"].includes(publicUrl.protocol) || publicUrl.search || publicUrl.hash || publicUrl.username || publicUrl.password) {
    throw new Error("AVATAR_PUBLIC_BASE_URL must be an HTTP(S) URL without credentials, a query, or a fragment.");
  }
  const base = publicUrl.href.replace(/\/+$/, "");
  const client = new S3Client({
    region: S3_REGION,
    endpoint: S3_ENDPOINT || undefined,
    forcePathStyle: S3_FORCE_PATH_STYLE === "true",
    requestChecksumCalculation: "WHEN_REQUIRED",
    credentials: S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY
      ? { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY }
      : undefined,
  });
  return {
    async put(userId, image) {
      const filename = `${newId()}.webp`;
      await client.send(new PutObjectCommand({
        Bucket: S3_BUCKET, Key: `avatars/${userId}/${filename}`, Body: image,
        ContentType: "image/webp", CacheControl: "public, max-age=31536000, immutable",
      }));
      return `${base}/avatars/${encodeURIComponent(userId)}/${filename}`;
    },
    async remove(userId, url) {
      const prefix = `${base}/avatars/${encodeURIComponent(userId)}/`;
      if (!url.startsWith(prefix)) return;
      const filename = url.slice(prefix.length);
      if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\.webp$/i.test(filename)) return;
      await client.send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: `avatars/${userId}/${filename}` }));
    },
    close() {
      client.destroy();
    },
  };
}
