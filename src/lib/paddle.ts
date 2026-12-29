import { safeLinkHref } from "@/lib/safeUrl";
import { supabase } from "@/integrations/supabase/client";

const clientToken = import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN as string | undefined;

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Paddle: any;
  }
}

export function getPaddleEnvironment(): "sandbox" | "live" {
  return clientToken?.startsWith("test_") ? "sandbox" : "live";
}

let initPromise: Promise<void> | null = null;

export function initializePaddle(): Promise<void> {
  if (initPromise) return initPromise;
  if (!clientToken) return Promise.reject(new Error("VITE_PAYMENTS_CLIENT_TOKEN is not set"));
  initPromise = new Promise<void>((resolve, reject) => {
    // Script di terze parti con host FISSO. Con la CSP di vite-csp.ts (`script-src 'self'`) il browser
    // lo blocca: riattivando i pagamenti vanno aggiunti https://cdn.paddle.com in script-src, frame-src
    // e connect-src (vite-csp.ts + public/_headers). Lo verifica src/test/domSinks.test.tsx.
    const script = document.createElement("script");
    script.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    script.onload = () => {
      window.Paddle.Environment.set(getPaddleEnvironment() === "sandbox" ? "sandbox" : "production");
      window.Paddle.Initialize({ token: clientToken });
      resolve();
    };
    script.onerror = (e) => {
      initPromise = null;
      reject(e);
    };
    document.head.appendChild(script);
  });
  return initPromise;
}

export async function getPaddlePriceId(priceId: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke("get-paddle-price", {
    body: { priceId, environment: getPaddleEnvironment() },
  });
  if (error || !data?.paddleId) throw new Error(`Failed to resolve price: ${priceId}`);
  return data.paddleId;
}

export async function openCustomerPortal(): Promise<void> {
  const { data, error } = await supabase.functions.invoke("customer-portal", {
    body: { environment: getPaddleEnvironment() },
  });
  const url = safeLinkHref(data?.url);
  if (error || !url || !url.startsWith("https://")) throw new Error("portal_unavailable");
  window.open(url, "_blank", "noopener,noreferrer");
}
