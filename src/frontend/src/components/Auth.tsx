import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { supabase } from "@/utils/supabase";
import type { User } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  type FormEvent,
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

type Mode = "signin" | "signup" | "forgot" | "reset";
const titles = {
  signin: "Sign in",
  signup: "Create account",
  forgot: "Send reset link",
  reset: "Update password",
};
// Keep the cooldown across dialog closes without storing email addresses.
let emailRetryAt = 0;
const AuthContext = createContext<{
  user: User | null;
  login: () => void;
  signOut: () => Promise<void>;
} | null>(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AuthProvider is missing");
  return value;
}

function AccountDialog({
  mode,
  open,
  opener,
  setMode,
}: {
  mode: Mode;
  open: boolean;
  opener: HTMLElement | null;
  setMode: (mode: Mode | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const submitting = useRef(false);
  const sendsEmail = mode === "signup" || mode === "forgot";
  const [now, setNow] = useState(Date.now);
  const seconds = sendsEmail
    ? Math.max(0, Math.ceil((emailRetryAt - now) / 1000))
    : 0;
  const coolingDown = seconds > 0;
  useEffect(() => {
    if (!coolingDown) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [coolingDown]);

  function pauseEmail() {
    const time = Date.now();
    emailRetryAt = time + 60_000;
    setNow(time);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || (sendsEmail && Date.now() < emailRetryAt)) return;
    submitting.current = true;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    const redirectTo =
      window.location.origin +
      window.location.pathname +
      window.location.search;
    setBusy(true);
    setError("");
    try {
      if (mode === "forgot") {
        const result = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo,
        });
        if (result.error) throw result.error;
        pauseEmail();
        setMessage("Check your email for a password reset link.");
      } else if (mode === "reset") {
        const result = await supabase.auth.updateUser({ password });
        if (result.error) throw result.error;
        toast.success("Password updated.");
        setMode(null);
      } else if (mode === "signup") {
        const result = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (result.error) throw result.error;
        if (!result.data.session) {
          pauseEmail();
          setMessage("Check your email to confirm your account, then sign in.");
        }
      } else {
        const result = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (result.error) throw result.error;
      }
    } catch (err) {
      if (
        sendsEmail &&
        err instanceof Error &&
        (("code" in err && err.code === "over_email_send_rate_limit") ||
          /email rate limit exceeded/i.test(err.message))
      ) {
        pauseEmail();
        setError(
          "The email limit has been reached. Check your inbox and spam folder for an earlier link. If you already confirmed your account, sign in with your password. Otherwise, try again later.",
        );
      } else {
        setError(err instanceof Error ? err.message : "Please try again.");
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(open) => {
        if (!open && !busy) setMode(null);
      }}
    >
      <DialogContent
        overlayClassName="auth-dialog-backdrop bg-foreground/20"
        className="auth-dialog max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[420px] gap-6 overflow-y-auto rounded-[28px] border-border bg-card p-6 shadow-elevated sm:max-w-[420px] sm:p-8"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (event.currentTarget instanceof HTMLElement) {
            event.currentTarget.focus({ preventScroll: true });
          }
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!open) opener?.focus({ preventScroll: true });
        }}
      >
        <DialogHeader className="text-left">
          <DialogTitle className="pr-10 font-display text-[30px] leading-tight tracking-tight">
            {mode === "signin" ? "Sign in to Pool" : titles[mode]}
          </DialogTitle>
          <DialogDescription>
            {message ||
              (mode === "forgot"
                ? "Enter the email you use for Pool."
                : mode === "reset"
                  ? "Choose a new password for Pool."
                  : "Request a seat, publish a ride or manage your trips.")}
          </DialogDescription>
        </DialogHeader>
        {!message && (
          <form onSubmit={submit} className="space-y-4">
            {mode !== "reset" && (
              <label
                htmlFor="account-email"
                className="block text-sm font-medium"
              >
                Email
                <Input
                  id="account-email"
                  className="mt-2 h-12 rounded-xl bg-muted/30 px-3 text-base"
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                />
              </label>
            )}
            {mode !== "forgot" && (
              <label
                htmlFor="account-password"
                className="block text-sm font-medium"
              >
                {mode === "reset" ? "New password" : "Password"}
                <Input
                  id="account-password"
                  className="mt-2 h-12 rounded-xl bg-muted/30 px-3 text-base"
                  type="password"
                  name="password"
                  autoComplete={
                    mode === "signin" ? "current-password" : "new-password"
                  }
                  minLength={mode === "signin" ? 1 : 8}
                  required
                />
              </label>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy || coolingDown}
              className="h-12 w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-ring disabled:opacity-60"
            >
              {busy
                ? "Please wait…"
                : coolingDown
                  ? `Wait ${seconds}s before retrying`
                  : titles[mode]}
            </button>
          </form>
        )}
        {mode !== "reset" && (
          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 border-t border-border pt-3 text-sm font-medium text-primary">
            <button
              type="button"
              className="min-h-9 rounded-md hover:underline focus-ring disabled:opacity-60"
              disabled={busy}
              onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
            >
              {mode === "signin" ? "Create account" : "Back to sign in"}
            </button>
            {mode === "signin" && (
              <button
                type="button"
                className="min-h-9 rounded-md hover:underline focus-ring disabled:opacity-60"
                disabled={busy}
                onClick={() => setMode("forgot")}
              >
                Forgot password?
              </button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function SessionQueries({ children }: { children: ReactNode }) {
  const [client] = useState(
    () => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }),
  );
  useEffect(() => () => client.clear(), [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>();
  const [dialog, setDialog] = useState({
    mode: "signin" as Mode,
    open: false,
    session: 0,
  });
  const opener = useRef<HTMLElement | null>(null);

  const setMode = useCallback((mode: Mode | null) => {
    setDialog((current) =>
      mode
        ? { mode, open: true, session: current.session + Number(!current.open) }
        : { ...current, open: false },
    );
  }, []);
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user ?? null);
      if (event === "PASSWORD_RECOVERY") setMode("reset");
      if (event === "SIGNED_IN")
        setDialog((current) =>
          current.mode === "reset" ? current : { ...current, open: false },
        );
      if (event === "SIGNED_OUT") setMode(null);
    });
    return () => subscription.unsubscribe();
  }, [setMode]);

  async function signOut() {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) toast.error(error.message);
  }

  if (user === undefined)
    return (
      <output className="block p-10 text-center">Loading your session…</output>
    );
  return (
    <AuthContext.Provider
      value={{
        user,
        login: () => {
          opener.current =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
          setMode("signin");
        },
        signOut,
      }}
    >
      <SessionQueries key={user?.id ?? "guest"}>{children}</SessionQueries>
      {dialog.session > 0 && (
        <AccountDialog
          key={`${dialog.session}-${dialog.mode}`}
          mode={dialog.mode}
          open={dialog.open}
          opener={opener.current}
          setMode={setMode}
        />
      )}
    </AuthContext.Provider>
  );
}

export function AuthenticatedApp({
  children,
  title,
  description,
  className,
  buttonClassName,
}: {
  children: ReactNode;
  title: string;
  description: string;
  className: string;
  buttonClassName: string;
}) {
  const { user, login } = useAuth();
  if (user) return children;
  return (
    <section aria-label="Sign in" data-ocid="auth.panel" className={className}>
      <h1 className="font-display text-3xl font-semibold">{title}</h1>
      <p className="max-w-md text-muted-foreground">{description}</p>
      <button
        type="button"
        className={buttonClassName}
        data-ocid="auth.button"
        onClick={login}
      >
        Sign in
      </button>
    </section>
  );
}
