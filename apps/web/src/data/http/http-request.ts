import { IDEMPOTENCY_HEADER, REPO_ERROR_CODES, RepoError } from "@lokale/contracts";
import { z } from "zod";

const errorBody = z.object({ code: z.enum(REPO_ERROR_CODES), message: z.string() });
const unavailableBody = z.object({
  code: z.enum(["DEV_CLOCK_UNAVAILABLE", "AVATAR_STORAGE_UNAVAILABLE", "REALTIME_UNAVAILABLE", "AUTH_UNAVAILABLE"]),
  message: z.string(),
});

export interface HttpRoute {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  path: string;
}

interface RequestOptions {
  id?: string;
  query?: Record<string, string | undefined>;
  body?: object | FormData;
  retryNetwork?: boolean;
}

function routeUrl(route: HttpRoute, { id, query }: RequestOptions): string {
  const path = id === undefined ? route.path : route.path.replace(/:[a-zA-Z]+/u, encodeURIComponent(id));
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined) params.set(key, value);
  }
  return params.size ? `${path}?${params}` : path;
}

async function send(url: string, request: RequestInit, retryNetwork: boolean) {
  async function attempt() {
    const response = await fetch(url, request);
    return { response, body: await response.text() };
  }

  try {
    return await attempt();
  } catch {
    if (retryNetwork) {
      try {
        return await attempt();
      } catch {
        // Report the same localized error after the retry.
      }
    }
    throw new Error("Sunucuya ulaşılamadı. Tekrar dene.");
  }
}

export async function httpRequest<T = void>(route: HttpRoute, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (route.method !== "GET") headers[IDEMPOTENCY_HEADER] = crypto.randomUUID();
  const { body } = options;
  const multipart = body instanceof FormData;
  if (body !== undefined && !multipart) headers["Content-Type"] = "application/json";
  const request: RequestInit = { method: route.method, credentials: "same-origin" };
  if (Object.keys(headers).length) request.headers = headers;
  if (body !== undefined) request.body = multipart ? body : JSON.stringify(body);
  const result = await send(routeUrl(route, options), request, options.retryNetwork ?? false);
  let data: unknown;
  try {
    data = result.body ? JSON.parse(result.body) : undefined;
  } catch {
    if (result.response.ok) throw new Error("Sunucudan geçersiz bir yanıt geldi.");
  }
  if (result.response.ok) return data as T;

  if (result.response.status === 413) throw new RepoError("VALIDATION", "Dosya boyutu sınırı aşıldı.");
  const error = errorBody.safeParse(data);
  if (error.success) throw new RepoError(error.data.code, error.data.message);
  const unavailable = unavailableBody.safeParse(data);
  if (unavailable.success && result.response.status === 503) throw new Error(unavailable.data.message);
  if (result.response.status === 429) throw new Error("Çok fazla deneme yaptın. Biraz bekleyip tekrar dene.");
  throw new Error(`İstek başarısız oldu (HTTP ${result.response.status}).`);
}
