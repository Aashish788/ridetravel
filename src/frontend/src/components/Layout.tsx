import { useAuth } from "@/components/Auth";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { driverInitials, shortUserId } from "@/lib/ride-format";
import { cn } from "@/lib/utils";

import { Link, useNavigate } from "@tanstack/react-router";
import { CarFront, LogOut, Plus } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

const NAV_ITEMS = [
  { to: "/", label: "Browse", ocid: "nav.browse.link" },
  { to: "/publish", label: "Publish a ride", ocid: "nav.publish.link" },
  { to: "/trips", label: "My trips", ocid: "nav.trips.link" },
] as const;

export const pillButtonClass =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-smooth hover:-translate-y-px hover:shadow-elevated active:translate-y-0 focus-ring disabled:pointer-events-none disabled:opacity-60";

function AccountControl() {
  const { user, login, signOut } = useAuth();
  const navigate = useNavigate();
  if (!user)
    return (
      <button
        type="button"
        data-ocid="auth.sign_in_button"
        className="h-10 rounded-2xl border border-white/65 bg-card/65 px-5 text-sm font-semibold text-primary shadow-sm transition-colors hover:bg-card focus-ring"
        onClick={login}
      >
        Sign in
      </button>
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          data-ocid="auth.account_button"
          aria-label="Open account menu"
          className="flex size-10 items-center justify-center rounded-full border border-border bg-card text-foreground font-display text-sm font-semibold shadow-subtle transition-smooth hover:shadow-elevated focus-ring"
        >
          {driverInitials(user.id)}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        data-ocid="auth.dropdown_menu"
        className="w-60 rounded-2xl p-2"
      >
        <DropdownMenuLabel className="font-normal">
          <p className="text-xs text-muted-foreground">Signed in as</p>
          <p className="truncate text-sm">
            {user.email ?? shortUserId(user.id)}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="rounded-xl"
          onSelect={() => void navigate({ to: "/trips" })}
        >
          <CarFront className="mr-2 size-4" /> My trips
        </DropdownMenuItem>
        <DropdownMenuItem
          className="rounded-xl"
          onSelect={() => void navigate({ to: "/publish" })}
        >
          <Plus className="mr-2 size-4" /> Publish a ride
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          data-ocid="auth.sign_out_button"
          className="rounded-xl"
          onSelect={() => void signOut()}
        >
          <LogOut className="mr-2 size-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FloatingHeader() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 16);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!panel.current?.contains(event.target as Node)) setOpen(false);
    }
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);
  return (
    <div className="sticky top-3 z-40 mx-3 mt-3 h-16 sm:top-5 sm:mt-5">
      <header
        ref={panel}
        className={cn(
          "mx-auto overflow-hidden rounded-[24px] border pool-glass text-foreground backdrop-blur-xl backdrop-saturate-125 transition-[max-width,box-shadow,border-color,background-color] duration-300 motion-reduce:transition-none",
          scrolled
            ? "border-border/80 bg-card/85 shadow-[0_14px_38px_oklch(var(--foreground)/0.1),0_0_0_1px_oklch(var(--primary)/0.08)]"
            : "border-white/65 shadow-[0_8px_28px_oklch(var(--primary)/0.12),0_0_0_1px_oklch(var(--primary)/0.08)]",
          open ? "max-w-[660px]" : "max-w-[640px]",
        )}
      >
        <div className="flex h-[62px] items-center gap-2 pl-5 pr-2.5">
          <Link
            to="/"
            data-ocid="nav.home.link"
            onClick={() => setOpen(false)}
            className="mr-auto font-display text-[27px] font-bold tracking-tighter focus-ring"
          >
            pool<span className="text-primary">.</span>
          </Link>
          <div onPointerDownCapture={() => setOpen(false)}>
            <AccountControl />
          </div>
          <button
            ref={toggle}
            type="button"
            aria-expanded={open}
            aria-controls="pool-navigation"
            aria-label={open ? "Close navigation" : "Open navigation"}
            onClick={() => setOpen(!open)}
            className="relative grid size-11 place-items-center rounded-full border border-primary/15 bg-card/50 transition-colors hover:bg-card focus-ring"
          >
            <span
              className={cn(
                "absolute h-0.5 w-[18px] rounded-full bg-current transition-transform duration-300 motion-reduce:transition-none",
                open ? "rotate-45" : "-translate-y-[3px]",
              )}
            />
            <span
              className={cn(
                "absolute h-0.5 w-[18px] rounded-full bg-current transition-transform duration-300 motion-reduce:transition-none",
                open ? "-rotate-45" : "translate-y-[3px]",
              )}
            />
          </button>
        </div>
        <nav
          aria-label="Main"
          id="pool-navigation"
          inert={!open}
          className={cn(
            "grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none",
            open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
          )}
        >
          <div className="min-h-0 overflow-hidden">
            <div className="mx-3 grid gap-1 border-t border-primary/15 py-3 sm:grid-cols-3">
              {NAV_ITEMS.map((item, i) => (
                <Link
                  key={item.to}
                  to={item.to}
                  data-ocid={item.ocid}
                  onClick={() => setOpen(false)}
                  activeOptions={{ exact: true }}
                  activeProps={{ className: "bg-primary/10 text-primary" }}
                  style={{ transitionDelay: open ? `${40 + i * 40}ms` : "0ms" }}
                  className={cn(
                    "group/nav rounded-2xl px-3.5 py-3 text-sm font-semibold transition-all duration-200 hover:bg-card/70 focus-ring motion-reduce:transition-none",
                    open
                      ? "translate-y-0 opacity-100"
                      : "-translate-y-2 opacity-0",
                  )}
                >
                  {({ isActive }) => (
                    <>
                      <span className="flex items-center gap-2">
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="size-1.5 rounded-full bg-primary"
                          />
                        )}
                        {item.label}
                      </span>
                      <span className="mt-1 block text-xs font-normal text-muted-foreground">
                        {
                          [
                            "Find a seat",
                            "Share your route",
                            "Manage requests",
                          ][i]
                        }
                      </span>
                    </>
                  )}
                </Link>
              ))}
            </div>
          </div>
        </nav>
      </header>
    </div>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const year = new Date().getFullYear();

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <FloatingHeader />

      <main className="flex-1 bg-background">{children}</main>

      <footer className="border-t border-border bg-muted/50">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-4 px-5 py-8 text-sm text-muted-foreground md:flex-row md:items-center md:justify-between md:px-8">
          <p>© {year} Pool</p>
          <nav aria-label="Footer" className="flex gap-5">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="rounded transition-smooth hover:text-foreground focus-ring"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </div>
  );
}
