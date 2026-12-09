export function useSubscription() {
  const view = new URLSearchParams(window.location.search).get("view");
  if (view === "focus-pro") return { tier: "pro", isPro: true, loading: false };
  if (view === "focus-free") return { tier: "free", isPro: false, loading: false };
  return { tier: "beta", isPro: true, loading: false };
}
