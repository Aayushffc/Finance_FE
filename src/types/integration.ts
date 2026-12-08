export type ConnectionProvider = "gmail";

export type ConnectionStatus = "pending" | "active" | "expired" | "revoked" | "error";

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
}

export interface DbHealthResponse {
  status: string;
  database: string;
}

export interface GmailConnectResponse {
  provider: ConnectionProvider;
  authorization_url: string;
  state: string;
}

export interface FinancialConnection {
  id: string;
  provider: ConnectionProvider;
  account_email: string | null;
  display_name: string | null;
  status: ConnectionStatus;
  scopes: string[];
  last_synced_at: string | null;
  sync_cursor: string | null;
  last_error: string | null;
  has_refresh_token: boolean;
  token_expires_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConnectionListResponse {
  items: FinancialConnection[];
  total: number;
}

export interface GmailProfileVerifyResponse {
  connection_id: string;
  account_email: string;
  messages_total: number;
  threads_total: number;
  history_id: string | null;
  token_refreshed: boolean;
}

export interface DisconnectResponse {
  connection_id: string;
  status: ConnectionStatus;
  remote_revoked: boolean;
  message: string;
}

export interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
    request_id?: string | null;
  };
}
