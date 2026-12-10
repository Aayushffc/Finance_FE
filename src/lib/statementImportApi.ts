import { API_ROOT, ApiClientError, getStoredAccessToken } from "@/lib/api";
import type {
  ApiErrorBody,
  StatementImportCommitRequest,
  StatementImportCommitResponse,
  StatementImportJobQueuedResponse,
  StatementImportJobStatusResponse,
  StatementImportPreviewRequest,
  StatementImportPreviewResponse,
} from "@/types/api";

async function requestStatementJson<T>(
  path: string,
  method: "GET" | "POST",
  body?: unknown,
): Promise<T> {
  const url = `${API_ROOT}${path}`;
  const token = getStoredAccessToken();
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (method === "POST") {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: method === "POST" ? JSON.stringify(body ?? {}) : undefined,
      cache: "no-store",
    });
  } catch (err) {
    throw new ApiClientError(
      `Network error reaching ${url}: ${err instanceof Error ? err.message : "Failed to fetch"}`,
      { status: 0, code: "network_error" },
    );
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errBody =
      parsed && typeof parsed === "object" && "error" in parsed
        ? (parsed as ApiErrorBody).error
        : undefined;
    throw new ApiClientError(errBody?.message ?? `Request failed (${response.status})`, {
      status: response.status,
      code: errBody?.code ?? "http_error",
      details: errBody?.details,
      requestId: errBody?.request_id ?? null,
    });
  }

  return parsed as T;
}

export function previewStatementImport(
  payload: StatementImportPreviewRequest,
): Promise<StatementImportPreviewResponse> {
  return requestStatementJson<StatementImportPreviewResponse>(
    "/statements/import/preview",
    "POST",
    payload,
  );
}

export function previewAttachmentStatementImport(
  attachmentId: string,
  payload?: { account_id?: string | null; password?: string | null; use_llm?: boolean },
): Promise<StatementImportPreviewResponse> {
  return requestStatementJson<StatementImportPreviewResponse>(
    `/statements/import/preview-attachment/${encodeURIComponent(attachmentId)}`,
    "POST",
    payload ?? { use_llm: true },
  );
}

export function commitStatementImport(
  payload: StatementImportCommitRequest,
): Promise<StatementImportCommitResponse> {
  return requestStatementJson<StatementImportCommitResponse>(
    "/statements/import/commit",
    "POST",
    payload,
  );
}

export function queueStatementPreviewJob(
  payload: StatementImportPreviewRequest,
): Promise<StatementImportJobQueuedResponse> {
  return requestStatementJson<StatementImportJobQueuedResponse>(
    "/statements/import/preview-job",
    "POST",
    payload,
  );
}

export function queueAttachmentPreviewJob(
  attachmentId: string,
  payload?: { account_id?: string | null; password?: string | null; use_llm?: boolean },
): Promise<StatementImportJobQueuedResponse> {
  return requestStatementJson<StatementImportJobQueuedResponse>(
    `/statements/import/preview-attachment-job/${encodeURIComponent(attachmentId)}`,
    "POST",
    payload ?? { use_llm: true },
  );
}

export function queueStatementCommitJob(
  payload: StatementImportCommitRequest,
): Promise<StatementImportJobQueuedResponse> {
  return requestStatementJson<StatementImportJobQueuedResponse>(
    "/statements/import/commit-job",
    "POST",
    payload,
  );
}

export function getStatementImportJobStatus(
  jobId: string,
): Promise<StatementImportJobStatusResponse> {
  return requestStatementJson<StatementImportJobStatusResponse>(
    `/statements/import/jobs/${encodeURIComponent(jobId)}`,
    "GET",
  );
}
