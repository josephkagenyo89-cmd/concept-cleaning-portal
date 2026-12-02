import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, Lock, Mail, Phone, Sparkles, User } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";

const safePath = (value: string | null) =>
  value && value.startsWith("/") && !value.startsWith("//") ? value : "/portal";

export default function CustomerAuth() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, loading: authLoading, isAdmin, isAgent } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">(params.get("mode") === "signup" ? "signup" : "login");
  const [form, setForm] = useState({ full_name: "", phone: "", email: "", password: "" });
  const [submitting, setSubmitting] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const next = safePath(params.get("next"));

  useEffect(() => {
    if (authLoading || !user) return;
    if (isAdmin) navigate("/admin", { replace: true });
    else if (isAgent) navigate("/agent", { replace: true });
    else navigate(next, { replace: true });
  }, [authLoading, user, isAdmin, isAgent, navigate, next]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: form.email.trim(),
          password: form.password,
          options: {
            emailRedirectTo: `${window.location.origin}/portal`,
            data: {
              full_name: form.full_name.trim(),
              phone: form.phone.trim(),
              whatsapp_number: form.phone.trim(),
              referral_code: params.get("ref") || undefined,
            },
          },
        });
        if (error) throw error;
        if (data.session) {
          toast({ title: "Welcome to the Concept Cleaning family" });
          navigate("/portal", { replace: true });
        } else {
          setConfirmationSent(true);
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: form.email.trim(),
          password: form.password,
        });
        if (error) throw error;
        toast({ title: "Welcome back", description: "Opening your member portal…" });
      }
    } catch (error) {
      toast({
        title: mode === "signup" ? "Account creation failed" : "Sign in failed",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const signInWithGoogle = async () => {
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth?next=${encodeURIComponent(next)}` },
    });
    if (error) {
      toast({ title: "Google sign-in failed", description: error.message, variant: "destructive" });
      setSubmitting(false);
    }
  };

  if (confirmationSent) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-background px-4 py-12">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10"><Mail className="h-6 w-6 text-primary" /></div>
            <CardTitle>Check your email</CardTitle>
            <CardDescription>We sent a confirmation link to {form.email}. Confirm your email, then sign in to access your member portal.</CardDescription>
          </CardHeader>
          <CardContent><Button className="w-full" onClick={() => { setConfirmationSent(false); setMode("login"); }}>Return to sign in</Button></CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-primary/5 to-background px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-7 text-center">
          <Link to="/" className="mb-5 inline-flex items-center gap-2 text-primary">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary"><Sparkles className="h-5 w-5 text-primary-foreground" /></span>
            <span className="text-left leading-tight"><span className="block font-semibold">Concept</span><span className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Cleaning Services</span></span>
          </Link>
          <h1 className="text-3xl font-bold text-primary">{mode === "signup" ? "Join the Family" : "Welcome Back"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{mode === "signup" ? "Create your premium customer account" : "Sign in to your customer portal"}</p>
        </div>
        <Card className="rounded-3xl shadow-lg">
          <CardContent className="space-y-4 p-6 sm:p-8">
            <Button type="button" variant="outline" className="w-full" disabled={submitting} onClick={signInWithGoogle}>
              <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.24 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.2 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z"/></svg>
              Continue with Google
            </Button>
            <div className="flex items-center gap-3 text-xs uppercase tracking-widest text-muted-foreground"><span className="h-px flex-1 bg-border" />or use email<span className="h-px flex-1 bg-border" /></div>
            <form onSubmit={submit} className="space-y-3">
              {mode === "signup" && <>
                <div className="relative"><User className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-10" placeholder="Full name" autoComplete="name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} required /></div>
                <div className="relative"><Phone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-10" placeholder="Phone number" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required /></div>
              </>}
              <div className="relative"><Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-10" placeholder="Email address" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></div>
              <div className="relative"><Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-10" placeholder="Password" type="password" minLength={6} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required /></div>
              {mode === "login" && <div className="text-right"><Link to="/forgot-password" className="text-xs text-primary hover:underline">Forgot password?</Link></div>}
              <Button type="submit" className="w-full" disabled={submitting}>{submitting ? "Please wait…" : mode === "signup" ? "Create customer account" : "Sign in"} <ArrowRight className="ml-1 h-4 w-4" /></Button>
            </form>
            <p className="pt-1 text-center text-sm text-muted-foreground">
              {mode === "signup" ? "Already a member? " : "New to Concept? "}
              <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setMode(mode === "signup" ? "login" : "signup")}>{mode === "signup" ? "Sign in" : "Join the Family"}</button>
            </p>
          </CardContent>
        </Card>
        <p className="mt-5 text-center text-xs text-muted-foreground">For staff and administrator access, use <Link to="/login" className="font-medium text-primary hover:underline">Staff Login</Link>.</p>
      </div>
    </main>
  );
}
