import type {
  ApiErrorBody,
  ConnectionListResponse,
  ConnectionProvider,
  DbHealthResponse,
  DisconnectResponse,
  FinancialConnection,
  GmailConnectResponse,
  GmailProfileVerifyResponse,
  HealthResponse,
} from "@/types/integration";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8000"
).replace(/\/$/, "");

const API_V1_PREFIX = process.env.NEXT_PUBLIC_API_V1_PREFIX ?? "/api/v1";

export const BACKEND_ORIGIN = API_BASE_URL;
export const API_ROOT = `${API_BASE_URL}${API_V1_PREFIX}`;

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;
  readonly requestId: string | null;

  constructor(
    message: string,
    options: {
      status: number;
      code: string;
      details?: unknown;
      requestId?: string | null;
    },
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
    this.requestId = options.requestId ?? null;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_ROOT}${path}`;
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init?.headers ?? {}),
      },
      cache: "no-store",
    });
  } catch (err) {
    throw new ApiClientError(
      err instanceof Error ? `Network error reaching ${url}: ${err.message}` : "Network error",
      { status: 0, code: "network_error" },
    );
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!response.ok) {
    const errBody = (parsed && typeof parsed === "object" ? parsed : {}) as ApiErrorBody;
    throw new ApiClientError(
      errBody.error?.message ?? `Request failed with HTTP ${response.status}`,
      {
        status: response.status,
        code: errBody.error?.code ?? `http_${response.status}`,
        details: errBody.error?.details,
        requestId: errBody.error?.request_id ?? response.headers.get("x-request-id"),
      },
    );
  }

  return parsed as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/health");
}

export function fetchDbHealth(): Promise<DbHealthResponse> {
  return requestJson<DbHealthResponse>("/health/db");
}

export function listConnections(provider?: ConnectionProvider): Promise<ConnectionListResponse> {
  const qs = provider ? `?provider=${encodeURIComponent(provider)}` : "";
  return requestJson<ConnectionListResponse>(`/integrations${qs}`);
}

export function startGmailConnect(options?: {
  loginHint?: string;
  nextUrl?: string;
}): Promise<GmailConnectResponse> {
  const params = new URLSearchParams();
  if (options?.loginHint?.trim()) {
    params.set("login_hint", options.loginHint.trim());
  }
  if (options?.nextUrl) {
    params.set("next_url", options.nextUrl);
  }
  const query = params.toString();
  return requestJson<GmailConnectResponse>(`/integrations/gmail/connect${query ? `?${query}` : ""}`);
}

export function getConnection(connectionId: string): Promise<FinancialConnection> {
  return requestJson<FinancialConnection>(`/integrations/${encodeURIComponent(connectionId)}`);
}

export function verifyGmailConnection(connectionId: string): Promise<GmailProfileVerifyResponse> {
  return requestJson<GmailProfileVerifyResponse>(
    `/integrations/${encodeURIComponent(connectionId)}/verify`,
    { method: "POST" },
  );
}

export function disconnectConnection(connectionId: string): Promise<DisconnectResponse> {
  return requestJson<DisconnectResponse>(`/integrations/${encodeURIComponent(connectionId)}`, {
    method: "DELETE",
  });
}
