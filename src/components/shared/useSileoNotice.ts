import { useCallback, useRef, useState } from "react";
import { sileo } from "sileo";
import { triggerHaptic } from "@/utils/haptics";

export type SileoNoticeKind = "success" | "warning" | "error";

/** Stato di UN avviso Sileo top-center alla volta: usato da PianoView (eventi calendario) e Studio (percorso creato). */
export function useSileoNotice() {
  const [toastId, setToastId] = useState<string | null>(null);
  const [coversSheet, setCoversSheet] = useState(false);
  const toastIdRef = useRef<string | null>(null);

  const requestClose = useCallback(() => {
    const current = toastIdRef.current;
    if (current) sileo.dismiss(current);
  }, []);

  const handleClosed = useCallback((id: string) => {
    if (toastIdRef.current !== id) return;
    toastIdRef.current = null;
    setToastId(null);
    setCoversSheet(false);
  }, []);

  const show = useCallback((kind: SileoNoticeKind, title: string, description: string) => {
    triggerHaptic(kind === "error" ? "error" : "success");
    const current = toastIdRef.current;
    if (current) sileo.dismiss(current);
    const id = sileo[kind]({
      title,
      description,
      position: "top-center",
      styles: { title: "!normal-case" },
    });
    toastIdRef.current = id;
    setToastId(id);
    setCoversSheet(kind === "error");
  }, []);

  return { toastId, coversSheet, show, requestClose, handleClosed };
}
