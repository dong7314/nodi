import { useCallback, useEffect, useState, type SetStateAction } from "react";
import { APP_NOTICE_EVENT } from "../../attachment-storage";

type Notice = {
  message: string;
  closing: boolean;
};

export type ShowNotice = (message: string) => void;

export function useWorkspaceNotices() {
  const [notice, setCurrent] = useState<Notice | null>(null);

  // Each action gets its own lifetime, even when its text is unchanged.
  const setNotice = useCallback((next: SetStateAction<string | null>) => {
    setCurrent((current) => {
      const message =
        typeof next === "function" ? next(current?.message ?? null) : next;
      return message ? { message, closing: false } : null;
    });
  }, []);

  const dismiss = useCallback(() => {
    setCurrent((current) =>
      current && !current.closing ? { ...current, closing: true } : current,
    );
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(
      () => {
        setCurrent((current) => {
          if (current !== notice) return current;
          return current.closing ? null : { ...current, closing: true };
        });
      },
      notice.closing ? 150 : 2200,
    );
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const showAppNotice = (event: Event) =>
      setNotice((event as CustomEvent<string>).detail);
    window.addEventListener(APP_NOTICE_EVENT, showAppNotice);
    return () => window.removeEventListener(APP_NOTICE_EVENT, showAppNotice);
  }, [setNotice]);

  return { notice, setNotice, dismiss };
}
