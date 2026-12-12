import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { sileo, Toaster } from "sileo";

/**
 * Avviso Sileo top-center con velo di sfondo animato. Nel pacchetto il tema
 * `light` è la pillola nera (sfondo scuro, testo chiaro); il titolo usa il
 * colore dello stato (success = verde) e la descrizione resta bianco al 50%.
 */
export function SileoNotice({
  toastId,
  coverSheet,
  dismissLabel,
  onRequestClose,
  onClosed,
}: {
  toastId: string | null;
  coverSheet: boolean;
  dismissLabel: string;
  onRequestClose: () => void;
  onClosed: (id: string) => void;
}) {
  const [leaveFor, setLeaveFor] = useState<string | null>(null);
  const leaving = toastId !== null && leaveFor === toastId;

  useEffect(() => () => {
    sileo.clear("top-center");
  }, []);

  useEffect(() => {
    const viewport = document.querySelector("[data-sileo-viewport]");
    if (!(viewport instanceof HTMLElement)) return;
    viewport.style.zIndex = coverSheet ? "70" : "";
  }, [coverSheet, toastId]);

  useEffect(() => {
    if (!toastId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setLeaveFor(toastId);
      onRequestClose();
    };
    window.addEventListener("keydown", onKey, true);
    let seen = false;
    const sync = () => {
      const toasts = document.querySelectorAll("[data-sileo-toast]");
      if (toasts.length === 0) {
        if (seen) onClosed(toastId);
        return;
      }
      seen = true;
      // Un toast in uscita non spegne il velo se ne è già visibile un altro.
      const live = Array.from(toasts).some((node) => node.getAttribute("data-exiting") !== "true");
      if (!live) setLeaveFor(toastId);
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-exiting"],
      childList: true,
      subtree: true,
    });
    sync();
    return () => {
      window.removeEventListener("keydown", onKey, true);
      observer.disconnect();
    };
  }, [toastId, onRequestClose, onClosed]);

  return createPortal(
    <>
      {toastId ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label={dismissLabel}
          className={`fixed inset-0 ${coverSheet ? "z-[60]" : "z-[48]"} cursor-default border-0 bg-scrim/30 p-0 motion-reduce:animate-none ${
            leaving
              ? "pointer-events-none animate-out fade-out-0 fill-mode-forwards duration-500 ease-out motion-reduce:opacity-0"
              : "animate-in fade-in-0 duration-500 ease-out"
          }`}
          onClick={() => {
            setLeaveFor(toastId);
            onRequestClose();
          }}
        />
      ) : null}
      <Toaster position="top-center" theme="light" />
    </>,
    document.body,
  );
}
