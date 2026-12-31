import { useEffect, useState } from "react";
import { displayText } from "@/lib/safeText";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { Mail, Lock, Eye, EyeOff, Brain, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { isPasswordTooLong, oauthCallbackUrl, safeNextPath } from "@/lib/auth";
import { retireExistingSession } from "@/lib/sessionLifecycle";
import { cn } from "@/lib/utils";
import { useTranslation, Trans } from "react-i18next";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { SeoHead } from "@/components/SeoHead";

// P21d ERGA OPAL: come il Login, la registrazione parla il dizionario
// dei temi. Le spunte di validazione ora restano ad alto contrasto.
// Logica (signUp, OAuth, controlli password, i18n) intatta.

export default function Registrati() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [registered, setRegistered] = useState(false);

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, isLoading } = useAuth();
  const { toast } = useToast();
  const { t } = useTranslation();

  const nextPath = safeNextPath(searchParams.get("next"));

  // Dopo il login OAuth (flusso popup/preview) la sessione arriva subito:
  // porta l'utente alla destinazione, come fa già il Login.
  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate(nextPath, { replace: true });
    }
  }, [isAuthenticated, isLoading, navigate, nextPath]);

  const isLengthValid = password.length >= 8;
  const passwordsMatch = password === confirmPassword && confirmPassword.length > 0;
  const canSubmit = isLengthValid && passwordsMatch && email.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (isPasswordTooLong(password)) {
      toast({ title: t("login.errorTitle"), description: t("signup.passwordTooLong"), variant: "destructive" });
      return;
    }
    setIsSubmitting(true);

    const { data: breachCheck } = await supabase.functions.invoke("check-password-breach", {
      body: { password },
    });
    if (breachCheck?.breached) {
      toast({
        title: t("login.errorTitle"),
        description: t("signup.passwordBreached"),
        variant: "destructive",
      });
      setIsSubmitting(false);
      return;
    }

    await retireExistingSession(supabase);
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: `${window.location.origin}/app` },
    });

    if (error) {
      toast({
        title: t("login.errorTitle"),
        description: displayText(error.message, 300),
        variant: "destructive",
      });
      setIsSubmitting(false);
    } else {
      setRegistered(true);
    }
  };

  const handleOAuthSignIn = async (provider: "google" | "apple" | "microsoft") => {
    setIsSubmitting(true);
    const providerLabel = provider === "google" ? "Google" : provider === "apple" ? "Apple" : "Microsoft";

    try {
      // Login OAuth nativo di Supabase (sostituisce il broker di Lovable,
      // non più disponibile dopo la migrazione). Stesso contratto del
      // Login: il browser viene rimandato al provider e poi su
      // /auth/callback.
      await retireExistingSession(supabase);
      const { error } = await supabase.auth.signInWithOAuth({
        provider: provider === "microsoft" ? "azure" : provider,
        options: {
          redirectTo: oauthCallbackUrl(nextPath),
          queryParams: provider === "google" ? { prompt: "select_account" } : undefined,
        },
      });

      if (error) throw error;
      return;
    } catch (error: unknown) {
      toast({
        title: `Errore ${providerLabel}`,
        description:
          error instanceof Error
            ? displayText(error.message, 300)
            : `Impossibile collegarsi a ${providerLabel}`,
        variant: "destructive",
      });
    }
    setIsSubmitting(false);
  };

  if (registered) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="w-full max-w-sm text-center animate-fade-up space-y-4">
          <div className="w-14 h-14 rounded-full bg-secondary flex items-center justify-center mx-auto">
            <Mail className="w-6 h-6 text-foreground" strokeWidth={1.75} />
          </div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">{t("signup.checkEmail")}</h2>
          <p className="text-muted-foreground text-sm">
            <Trans
              i18nKey="signup.confirmSent"
              values={{ email: displayText(email, 254) }}
              tOptions={{ interpolation: { escapeValue: true } }}
              shouldUnescape
              components={{ 1: <strong /> }}
            />
          </p>
          <Button variant="outline" onClick={() => navigate("/login")} className="mt-4">
            {t("signup.backToLogin")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <SeoHead
        title="Registrati — Erga"
        description="Crea il tuo account Erga e trasforma i tuoi materiali in lezioni brevi, esercizi e un piano di studio personalizzato."
        path="/registrati"
      />
      <div className="w-full max-w-sm animate-fade-up">
        <div className="flex justify-end mb-2"><LanguageSwitcher /></div>
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 rounded-full bg-primary flex items-center justify-center mb-4">
            <Brain className="w-6 h-6 text-primary-foreground" strokeWidth={1.75} />
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground text-center">
            {t("signup.title")}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">{t("signup.subtitle")}</p>
        </div>

        <div className="squircle-corners rounded-card bg-card shadow-level-1 p-6">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label className="text-sm font-medium text-foreground">{t("signup.email")}</Label>
              <div className="relative">
                <Mail className="absolute left-4 top-3.5 w-4 h-4 text-muted-foreground" />
                <Input
                  type="email"
                  placeholder={t("login.emailPlaceholder")}
                  className="pl-11 h-12 rounded-2xl bg-secondary/70 border-transparent focus:border-border transition-colors"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-foreground">{t("signup.password")}</Label>
              <div className="relative">
                <Lock className="absolute left-4 top-3.5 w-4 h-4 text-muted-foreground" />
                <Input
                  type={showPassword ? "text" : "password"}
                  className="pl-11 pr-12 h-12 rounded-2xl bg-secondary/70 border-transparent focus:border-border transition-colors"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={t(showPassword ? "common.hidePassword" : "common.showPassword")}
                  aria-pressed={showPassword}
                  className="absolute right-1 top-1/2 grid h-11 min-h-[44px] w-11 min-w-[44px] -translate-y-1/2 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
              <div className={cn("flex items-center gap-1 text-xs", isLengthValid ? "text-tertiary" : "text-muted-foreground")}>
                {isLengthValid && <Check className="w-3 h-3" strokeWidth={2.5} />}
                <span>{t("signup.minChars")}</span>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-foreground">{t("signup.confirm")}</Label>
              <div className="relative">
                <Lock className="absolute left-4 top-3.5 w-4 h-4 text-muted-foreground" />
                <Input
                  type={showPassword ? "text" : "password"}
                  className="pl-11 h-12 rounded-2xl bg-secondary/70 border-transparent focus:border-border transition-colors"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
              </div>
              {confirmPassword.length > 0 && (
                <div className={cn("flex items-center gap-1 text-xs", passwordsMatch ? "text-tertiary" : "text-destructive")}>
                  {passwordsMatch && <Check className="w-3 h-3" strokeWidth={2.5} />}
                  <span>{passwordsMatch ? t("signup.match") : t("signup.noMatch")}</span>
                </div>
              )}
            </div>

            <Button type="submit" variant="filled" className="w-full h-12 text-base" disabled={!canSubmit || isSubmitting}>
              {isSubmitting ? t("signup.submitting") : t("signup.submit")}
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              {t("signup.haveAccount")}{" "}
              <Link to="/login" className="inline-flex min-h-[44px] items-center py-3 text-brand-deep font-medium hover:underline">
                {t("signup.goLogin")}
              </Link>
            </p>

            <div className="relative my-5">
              <Separator className="bg-border/40" />
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-3 py-0.5 rounded-full text-xs text-muted-foreground">{t("login.or")}</span>
            </div>

            <div className="flex flex-col gap-3">
              <Button type="button" variant="outline" className="w-full h-12 border-border/60 hover:bg-secondary transition-colors" onClick={() => handleOAuthSignIn("google")} disabled={isSubmitting}>
                <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
                  <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                {t("login.google")}
              </Button>

              <Button type="button" variant="outline" className="w-full h-12 border-border/60 hover:bg-secondary transition-colors" onClick={() => handleOAuthSignIn("apple")} disabled={isSubmitting}>
                <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/>
                </svg>
                {t("login.apple")}
              </Button>

              <Button type="button" variant="outline" className="w-full h-12 border-border/60 hover:bg-secondary transition-colors" onClick={() => handleOAuthSignIn("microsoft")} disabled={isSubmitting}>
                <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M11.4 0H0v11.4h11.4V0zm12.6 0H12.6v11.4H24V0zM11.4 12.6H0V24h11.4V12.6zm12.6 0H12.6V24H24V12.6z"/>
                </svg>
                {t("login.microsoft")}
              </Button>
            </div>

            <p className="mt-5 text-center text-sm text-muted-foreground">
              Registrandoti accetti i{" "}
              <Link to="/termini" className="text-brand-deep font-medium underline underline-offset-2">Termini di servizio</Link>{" "}
              e confermi di aver letto l'
              <Link to="/privacy" className="text-brand-deep font-medium underline underline-offset-2">Informativa sulla privacy</Link>.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
