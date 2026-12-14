import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { toast } from "sonner";
import { BookOpen, Loader2, ArrowUpRight, ShieldCheck } from "lucide-react";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email").max(255),
  password: z.string().min(6, "At least 6 characters").max(72),
});

const safeNext = (value: string | null) =>
  value && value.startsWith("/") && !value.startsWith("//") ? value : "/";

const Auth = () => {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const next = safeNext(new URLSearchParams(window.location.search).get("next"));

  useEffect(() => {
    if (!loading && user) {
      if (next !== "/") window.location.replace(next);
      else navigate("/", { replace: true });
    }
  }, [user, loading, navigate, next]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = schema.safeParse({ email, password });
    if (!parsed.success) {
      toast.error(parsed.error.errors[0].message);
      return;
    }
    setSubmitting(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: parsed.data.email,
          password: parsed.data.password,
          options: { emailRedirectTo: `${window.location.origin}${next}` },
        });
        if (error) throw error;
        toast.success("Account created! Check your email to confirm.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: parsed.data.email,
          password: parsed.data.password,
        });
        if (error) throw error;
        toast.success("Welcome back");
        if (next !== "/") window.location.replace(next);
        else navigate("/", { replace: true });
      }
    } catch (err: any) {
      toast.error(err.message ?? "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setSubmitting(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: `${window.location.origin}${next}`,
    });
    if (result.error) {
      toast.error("Google sign-in failed");
      setSubmitting(false);
      return;
    }
    if (result.redirected) return;
    if (next !== "/") window.location.replace(next);
    else navigate("/", { replace: true });
  };

  return (
    <main className="auth-shell">
      <div className="auth-layout">
        <section className="auth-brand">
          <div className="studio-enter"><div className="flex items-center gap-2 text-xs uppercase tracking-widest mb-8"><BookOpen className="h-5 w-5" /> A space of your own</div><h1 className="auth-brand-name font-bold">TOTE<br/>NOTEPAD<span className="text-accent">.</span></h1><p className="text-sm mt-5 opacity-70">Make room for your next idea.</p></div>
          <div className="auth-visual" aria-hidden="true"><div className="auth-notebook"><p className="text-xs uppercase tracking-widest">Volume 01 / Personal</p><p className="font-display text-4xl mt-9">A little<br/>space.<br/>Big ideas.</p><div className="notebook-lines"/><div className="notebook-stamp"><ArrowUpRight className="h-7 w-7"/></div></div></div>
          <a href="https://syntaxoverride.base44.app/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-xs opacity-70 hover:opacity-100">Syntax Override <ArrowUpRight className="h-3 w-3"/></a>
        </section>
        <section className="auth-form-band"><div className="w-full max-w-sm studio-enter">
        <div className="flex items-center gap-2 mb-10 text-xs uppercase tracking-widest text-muted-foreground"><ShieldCheck className="h-4 w-4 text-primary"/> Your private workspace</div>
        <div>
          <h1 className="text-3xl mb-2 font-display font-bold">{mode === "signin" ? "Welcome back" : "Start your notepad"}</h1>
          <p className="text-muted-foreground mb-6 text-sm">
            {mode === "signin" ? "Sign in to your private notes" : "Create an account in seconds"}
          </p>

          <Button
            type="button"
            variant="outline"
            className="w-full mb-4"
            onClick={handleGoogle}
            disabled={submitting}
          >
            <svg className="h-4 w-4 mr-2" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
            Continue with Google
          </Button>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">or with email</span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={255} />
            </div>
            <div>
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} maxLength={72} />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {mode === "signin" ? "Sign in" : "Create account"}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground mt-6">
            {mode === "signin" ? "New here?" : "Already have an account?"}{" "}
            <Button
              variant="link"
              type="button"
              onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
              className="text-primary font-medium hover:underline"
            >
              {mode === "signin" ? "Create an account" : "Sign in"}
            </Button>
          </p>
        </div>

        <p className="text-center text-xs text-muted-foreground mt-6">
          Part of the{" "}
          <a
            href="https://syntaxoverride.base44.app/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary font-medium hover:underline underline-offset-4"
          >
            Syntax Override
          </a>{" "}
          ecosystem
        </p>
      </div></section></div>
    </main>
  );
};

export default Auth;
