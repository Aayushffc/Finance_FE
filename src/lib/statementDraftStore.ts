import type {
  AccountType,
  StatementImportPreviewResponse,
  StatementPreviewLine,
} from "@/types/api";

export interface PersistedStatementDraft {
  preview: StatementImportPreviewResponse | null;
  lines: StatementPreviewLine[];
  fileName: string | null;
  accountMode: "existing" | "create";
  targetAccountId: string;
  newAccountName: string;
  newAccountType: AccountType;
  institution: string;
  maskedNumber: string;
  lastFour: string;
  creditLimit: string;
  updateBalance: boolean;
  indexRag: boolean;
  activeJobId: string | null;
  activeJobKind: "preview" | "commit" | null;
  activeJobStartedAt: number | null;
}

const DRAFT_KEY_PREFIX = "finsight_stmt_draft_v1_";
const IDB_NAME = "finsight_stmt_files_db";
const IDB_STORE = "files";

function draftStorageKey(userId?: string): string {
  return `${DRAFT_KEY_PREFIX}${userId || "anon"}`;
}

export function saveStatementDraft(userId: string | undefined, draft: PersistedStatementDraft): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(draftStorageKey(userId), JSON.stringify(draft));
  } catch {
    // Ignore storage quota exceptions silently
  }
}

export function loadStatementDraft(userId?: string): PersistedStatementDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(draftStorageKey(userId));
    if (!raw) return null;
    return JSON.parse(raw) as PersistedStatementDraft;
  } catch {
    return null;
  }
}

export function clearStatementDraft(userId?: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(draftStorageKey(userId));
  } catch {
    // Ignore storage errors
  }
}

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveDraftFileBase64(
  userId: string | undefined,
  data: { fileName: string; contentBase64: string } | null,
): Promise<void> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return;
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      const store = tx.objectStore(IDB_STORE);
      const key = draftStorageKey(userId);
      if (data === null) {
        store.delete(key);
      } else {
        store.put(data, key);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Fallback silently if IndexedDB unavailable
  }
}

export async function loadDraftFileBase64(
  userId?: string,
): Promise<{ fileName: string; contentBase64: string } | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  try {
    const db = await openDraftDb();
    const res = await new Promise<{ fileName: string; contentBase64: string } | null>(
      (resolve, reject) => {
        const tx = db.transaction(IDB_STORE, "readonly");
        const store = tx.objectStore(IDB_STORE);
        const req = store.get(draftStorageKey(userId));
        req.onsuccess = () =>
          resolve((req.result as { fileName: string; contentBase64: string } | undefined) ?? null);
        req.onerror = () => reject(req.error);
      },
    );
    db.close();
    return res;
  } catch {
    return null;
  }
}
