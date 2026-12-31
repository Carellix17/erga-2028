import { displayText } from "@/lib/safeText";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Lock, Eye, EyeOff, Shield, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { isPasswordBreached } from "@/lib/passwordBreach";
import { isPasswordTooLong } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { SeoHead } from "@/components/SeoHead";
import { useTranslation } from "react-i18next";

export default function ChangePassword() {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { currentEmail, isGoogleUser } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  // 💌 P41: chi arriva dal link "reimposta password" atterra qui con ?code=:
  // lo scambiamo con una sessione vera, poi updateUser può salvare la nuova
  // password. Link scaduto o già usato → il form resta, l'errore arriva da
  // updateUser al momento dell'invio.
  useEffect(() => {
    const code = searchParams.get("code");
    if (!code) return;
    // Il codice è monouso, ma non deve restare nell'URL (cronologia, referrer,
    // screenshot): dopo lo scambio si toglie dall'indirizzo.
    void supabase.auth
      .exchangeCodeForSession(code)
      .catch(() => {})
      .finally(() => setSearchParams({}, { replace: true }));
  }, [searchParams, setSearchParams]);

  const isLengthValid = newPassword.length >= 8;
  const passwordsMatch = newPassword === confirmPassword && confirmPassword.length > 0;
  const canSubmit = isLengthValid && passwordsMatch;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    if (isGoogleUser) {
      toast({ title: "Errore", description: "Usa le impostazioni di Google per cambiare password", variant: "destructive" });
      navigate("/");
      return;
    }

    if (isPasswordTooLong(newPassword)) {
      toast({ title: "Errore", description: t("signup.passwordTooLong"), variant: "destructive" });
      return;
    }

    setIsSubmitting(true);

    if (await isPasswordBreached(newPassword)) {
      toast({ title: "Errore", description: t("signup.passwordBreached"), variant: "destructive" });
      setIsSubmitting(false);
      return;
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });

    if (error) {
      toast({ title: "Errore", description: displayText(error.message, 300), variant: "destructive" });
    } else {
      // Chiude le altre sessioni aperte (altri browser/dispositivi): chi aveva
      // la vecchia password o un token rubato non resta dentro. Quella corrente
      // resta attiva. Un errore qui non deve far sembrare fallito il cambio.
      try {
        await supabase.auth.signOut({ scope: "others" });
      } catch {
        /* la password è già stata cambiata */
      }
      toast({ title: "Password aggiornata", description: "La tua nuova password è stata salvata!" });
      navigate("/");
    }
    setIsSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <SeoHead
        title="Cambia password — Erga"
        description="Imposta una nuova password per il tuo account Erga."
        path="/cambia-password"
        noindex
      />
      <div className="w-full max-w-sm animate-fade-up">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-accent flex items-center justify-center mb-4">
            <Shield className="w-8 h-8 text-accent-foreground" />
          </div>
          <h1 className="text-xl font-semibold">Cambia password</h1>
          <p className="text-muted-foreground text-sm mt-1 text-center">
            Ciao <span className="font-medium text-foreground">{currentEmail}</span>!
          </p>
        </div>

        <Card className="border-0 shadow-soft-lg">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">Nuova password</CardTitle>
            <CardDescription>La password deve avere almeno 8 caratteri</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <Input id="new-password" type={showPassword ? "text" : "password"} placeholder="Nuova password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="pl-10 pr-12" autoComplete="new-password" required />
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
                <div className={cn("flex items-center gap-1 text-xs", isLengthValid ? "text-brand-deep" : "text-muted-foreground")}>
                  {isLengthValid && <Check className="w-3 h-3" />}
                  <span>Minimo 8 caratteri</span>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirm-password">Conferma password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                  <Input id="confirm-password" type={showPassword ? "text" : "password"} placeholder="Ripeti la password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="pl-10" autoComplete="new-password" required />
                </div>
                {confirmPassword.length > 0 && (
                  <div className={cn("flex items-center gap-1 text-xs", passwordsMatch ? "text-brand-deep" : "text-destructive")}>
                    {passwordsMatch && <Check className="w-3 h-3" />}
                    <span>{passwordsMatch ? "Le password corrispondono" : "Le password non corrispondono"}</span>
                  </div>
                )}
              </div>

              <Button type="submit" variant="filled" className="w-full" size="lg" disabled={!canSubmit || isSubmitting}>
                {isSubmitting ? "Salvataggio..." : "Salva nuova password"}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
