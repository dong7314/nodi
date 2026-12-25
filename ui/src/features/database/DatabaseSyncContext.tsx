import { createContext, type ReactNode } from "react";
import type { DatabaseState } from "./database-model";

export type InlineDatabaseSyncContextValue = {
  enabled: boolean;
  pageId: string | null;
  collaborative?: boolean;
  readOnly?: boolean;
  initialStates?: Record<string, DatabaseState>;
};

export const InlineDatabaseSyncContext =
  createContext<InlineDatabaseSyncContextValue>({
    enabled: false,
    pageId: null,
    collaborative: false,
    readOnly: false,
  });

export function InlineDatabaseSyncProvider({
  enabled,
  pageId,
  collaborative = false,
  readOnly = false,
  initialStates,
  children,
}: InlineDatabaseSyncContextValue & { children: ReactNode }) {
  return (
    <InlineDatabaseSyncContext.Provider
      value={{ enabled, pageId, collaborative, readOnly, initialStates }}
    >
      {children}
    </InlineDatabaseSyncContext.Provider>
  );
}
