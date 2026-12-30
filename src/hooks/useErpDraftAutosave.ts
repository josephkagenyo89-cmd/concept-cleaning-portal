import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type SaveState = "saved" | "saving" | "restored" | "idle";

/**
 * Device-local recovery for unfinished ERP forms.
 * Drafts are scoped by signed-in user + module + form key and are only
 * removed after an explicit successful submit/reset.
 */
export function useErpDraftAutosave<T>(userId: string | undefined, moduleKey: string, initialValue: T, delay = 700) {
  const storageKey = useMemo(() => userId ? `erp-draft:${userId}:${moduleKey}` : null, [userId, moduleKey]);
  const [value, setValue] = useState<T>(() => {
    if (typeof window === "undefined" || !userId) return initialValue;
    try {
      const raw = window.localStorage.getItem(`erp-draft:${userId}:${moduleKey}`);
      if (!raw) return initialValue;
      const parsed = JSON.parse(raw);
      return parsed && parsed.version === 1 ? parsed.value as T : initialValue;
    } catch { return initialValue; }
  });
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const skipNextSave = useRef(false);
  const [hasRecovery, setHasRecovery] = useState(() => {
    if (typeof window === "undefined" || !userId) return false;
    try { return !!window.localStorage.getItem(`erp-draft:${userId}:${moduleKey}`); } catch { return false; }
  });

  useEffect(() => {
    if (!storageKey) return;
    setSaveState("saving");
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify({ version: 1, savedAt: new Date().toISOString(), value }));
        setSaveState("saved");
        setHasRecovery(true);
      } catch { setSaveState("idle"); }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [value, storageKey, delay]);

  const clearDraft = useCallback(() => {
    if (storageKey) {
      try { window.localStorage.removeItem(storageKey); } catch { /* storage may be unavailable */ }
    }
    setHasRecovery(false);
    setSaveState("idle");
    setValue(initialValue);
  }, [storageKey, initialValue]);

  const discardRecovery = useCallback(() => {
    if (storageKey) {
      try { window.localStorage.removeItem(storageKey); } catch { /* storage may be unavailable */ }
    }
    setHasRecovery(false);
    setSaveState("idle");
  }, [storageKey]);

  return { value, setValue, saveState, hasRecovery, clearDraft, discardRecovery };
}
