import { MotionPreferences } from "@/components/shared/MotionPreferences";
import { InteractionFeedback } from "@/components/shared/InteractionFeedback";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import "./App.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { createSyncStoragePersister } from "@tanstack/query-sync-storage-persister";
import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, useNavigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { SaveStatusProvider } from "@/contexts/SaveStatusContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { FocusProvider } from "@/contexts/FocusContext";
import { OverrunSheet } from "@/components/focus/OverrunSheet";
import { EarlyFinishSheet } from "@/components/focus/EarlyFinishSheet";
import { NoSpaceDialog } from "@/components/piano/NoSpaceDialog";
import { useSlotOverrun } from "@/hooks/useSlotOverrun";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import Landing from "./pages/Landing";
import { SplashScreen } from "@/components/shared/SplashScreen";
import { AccessibilityProvider } from "@/contexts/AccessibilityContext";
import { shouldPersistLessonQuery } from "@/lib/lessonQueryPersistence";
import { QUERY_CACHE_STORAGE_KEY, registerSessionPurger } from "@/lib/sessionLifecycle";

// La landing resta nel primo caricamento; le aree dell'app vengono scaricate
// solo quando servono. In questo modo chi visita la pagina pubblica non deve
// attendere anche calendario, lettore PDF, esercizi e impostazioni.
const Index = lazy(() => import("./pages/Index"));
const Login = lazy(() => import("./pages/Login"));
const ChangePassword = lazy(() => import("./pages/ChangePassword"));
const Registrati = lazy(() => import("./pages/Registrati"));
const NotFound = lazy(() => import("./pages/NotFound"));
const OAuthConsent = lazy(() => import("./pages/OAuthConsent"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const SettingsIndex = lazy(() => import("./pages/settings/SettingsIndex"));
const SettingsAccount = lazy(() => import("./pages/settings/SettingsAccount"));
const SettingsAppearance = lazy(() => import("./pages/settings/SettingsAppearance"));
const SettingsAccessibility = lazy(() => import("./pages/settings/SettingsAccessibility"));
const SettingsTerms = lazy(() => import("./pages/settings/SettingsTerms"));
const SettingsLanguage = lazy(() => import("./pages/settings/SettingsLanguage"));
const FocusStats = lazy(() => import("./pages/FocusStats"));
const Profile = lazy(() => import("./pages/Profile"));
const Privacy = lazy(() => import("./pages/legal/Privacy"));
const Terms = lazy(() => import("./pages/legal/Terms"));
// SOLO in sviluppo (import.meta.env.DEV): non esiste nella build di produzione.

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes — istantaneo tra le tab
      gcTime: 30 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      refetchOnReconnect: true,
      retry: 1,
    },
    mutations: {
      retry: 2,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
    },
  },
});

// 🗄️ P16: la dispensa nel telefono — lezioni e contesti già scaricati restano
// sul dispositivo 24 ore. Cambiare percorso o riaprire l'app mostra SUBITO
// quello che c'è, e il cloud aggiorna in silenzio sullo sfondo.
const persister = createSyncStoragePersister({
  storage: window.localStorage,
  key: QUERY_CACHE_STORAGE_KEY,
});

// Uscita o cambio account: la dispensa dell'utente precedente non deve restare
// né in memoria né su disco (vedi lib/sessionLifecycle.ts).
registerSessionPurger(() => {
  queryClient.clear();
  try {
    window.localStorage.removeItem(QUERY_CACHE_STORAGE_KEY);
  } catch {
    /* storage non disponibile */
  }
});

function FocusSessionSheets() {
  const flow = useSlotOverrun();
  const navigate = useNavigate();
  const overrun = flow.overrun;

  return (
    <>
      <div className="sr-only" aria-live="assertive" aria-atomic="true">{flow.announcement}</div>
      <OverrunSheet
        open={flow.open}
        subject={overrun?.subject ?? ""}
        lessonLabel={overrun?.lessonLabel ?? null}
        nextItem={overrun?.nextItem ?? null}
        extensionMinutes={overrun?.extensionMinutes ?? 0}
        extensionLimit={overrun?.extensionLimit ?? { minutes: 0, time: null, item: null }}
        isSaving={flow.isSaving}
        onExtend={(minutes) => { void flow.extendSlot(minutes); }}
        onFinish={flow.finishSession}
        onStop={() => { void flow.stopHere(); }}
        onDismiss={flow.dismissOverrun}
      />
      <EarlyFinishSheet
        prompt={flow.earlyFinish}
        isSaving={flow.isSaving}
        onMarkDone={flow.markEarlyFinishDone}
        onStartNext={flow.startNextStudy}
        onStartBreak={flow.startBreak}
        onLeaveFree={flow.leaveFree}
        onDismiss={flow.dismissEarlyFinish}
      />
      <NoSpaceDialog
        prompt={flow.noSpacePrompt}
        isApplying={flow.isSaving}
        onDismiss={flow.dismissNoSpace}
        onKeep={flow.dismissNoSpace}
        onSplit={flow.dismissNoSpace}
        onChooseTime={() => flow.navigateToPlan(navigate)}
        onShortenSessions={() => flow.navigateToPlan(navigate)}
      />
    </>
  );
}

const App = () => (
  <PersistQueryClientProvider
    client={queryClient}
    persistOptions={{
      persister,
      maxAge: 24 * 60 * 60 * 1000,
      dehydrateOptions: {
        // Solo il dominio "lessons" (liste, contesti, singole lezioni, scorte):
        // le chiavi contengono già l'id utente → niente mescolamenti tra persone.
        shouldDehydrateQuery: shouldPersistLessonQuery,
      },
    }}
  >
    <TooltipProvider>
      <AuthProvider>
        <SaveStatusProvider>
          <ThemeProvider>
            <AccessibilityProvider>
            <MotionPreferences>
            <FocusProvider>
              <InteractionFeedback />
              <Toaster />
              <Sonner />
              <BrowserRouter>
              <PaymentTestModeBanner />
              <FocusSessionSheets />
            <ErrorBoundary>
          <Suspense fallback={<SplashScreen />}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/privacy" element={<Privacy />} />
            <Route path="/termini" element={<Terms />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/registrati" element={<Registrati />} />
            <Route path="/cambia-password" element={<ChangePassword />} />
            <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
            <Route path="/" element={<Landing />} />
            <Route
              path="/app"
              element={
                <ProtectedRoute>
                  <Index />
                </ProtectedRoute>
              }
            >
              {/* Impostazioni: route FIGLIE di /app — Index (con scheda attiva,
                  scroll e cache dati) resta montato mentre l'utente è nelle
                  impostazioni. Prima erano route separate: uscendo, l'intera
                  app si smontava e si rimontava da zero (skeleton, stato e
                  scroll persi) = la «ricaricata» segnalata dal proprietario. */}
              <Route path="impostazioni" element={<SettingsIndex />} />
              <Route path="impostazioni/account" element={<SettingsAccount />} />
              <Route path="impostazioni/generale" element={<SettingsAccount />} />
              <Route path="impostazioni/aspetto" element={<SettingsAppearance />} />
              <Route path="impostazioni/accessibilita" element={<SettingsAccessibility />} />
              <Route path="impostazioni/lingua" element={<SettingsLanguage />} />
              <Route path="impostazioni/termini" element={<SettingsTerms />} />
            </Route>
            <Route path="/app/profilo" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            <Route path="/app/ritmo" element={<ProtectedRoute><FocusStats /></ProtectedRoute>} />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
            </ErrorBoundary>
              </BrowserRouter>
            </FocusProvider>
            </MotionPreferences>
            </AccessibilityProvider>
          </ThemeProvider>
        </SaveStatusProvider>
      </AuthProvider>
    </TooltipProvider>
  </PersistQueryClientProvider>
);

export default App;
