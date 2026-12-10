"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeftRight,
  Bot,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  FileText,
  Landmark,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Sparkles,
  X,
} from "lucide-react";

import { useAuth } from "@/components/providers/AppProviders";
import { LoadingSkeleton } from "@/components/ui/state-views";
import { listConnections } from "@/lib/api";
import { cn, formatRelativeTime } from "@/lib/utils";

interface NavItem {
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: "OVERVIEW",
    items: [
      { label: "Dashboard", href: "/", icon: LayoutDashboard },
      { label: "AI Assistant", href: "/assistant", icon: Bot },
    ],
  },
  {
    heading: "FINANCES",
    items: [
      { label: "Transactions", href: "/transactions", icon: ArrowLeftRight },
      { label: "Accounts & Cards", href: "/accounts", icon: CreditCard },
      { label: "Recurring & Cashflow", href: "/recurring", icon: CalendarClock },
      { label: "Statements", href: "/statements", icon: Landmark },
    ],
  },
  {
    heading: "INTELLIGENCE",
    items: [
      { label: "Documents", href: "/documents", icon: FileText },
      { label: "Review Queue", href: "/review-queue", icon: ClipboardCheck },
    ],
  },
  {
    heading: "ACCOUNT",
    items: [
      { label: "Connections & Sync", href: "/connections", icon: Link2 },
      { label: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading, isAuthenticated, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isLoading, isAuthenticated, router]);

  const connectionsQuery = useQuery({
    queryKey: ["connections", user?.id],
    queryFn: () => listConnections("gmail"),
    enabled: isAuthenticated,
  });

  if (isLoading || !isAuthenticated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#eef2f6] px-4">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">FinSight AI</p>
              <p className="text-xs text-slate-500">Verifying your session...</p>
            </div>
          </div>
          <LoadingSkeleton className="h-4 w-3/4" />
          <LoadingSkeleton className="h-20 w-full" />
        </div>
      </div>
    );
  }

  const activeGmail = connectionsQuery.data?.items.find((c) => c.status === "active");

  async function handleSignOut() {
    await logout();
    router.replace("/login");
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-slate-900 px-3.5 py-5 text-slate-200">
      <div>
        <Link href="/" className="flex items-center gap-3 px-2.5 pb-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-tight text-white">FinSight AI</p>
            <p className="text-[11px] font-medium text-slate-400">Personal Finance OS</p>
          </div>
        </Link>

        <nav className="space-y-5">
          {NAV_GROUPS.map((group) => (
            <div key={group.heading}>
              <p className="px-2.5 pb-1.5 text-[10px] font-semibold tracking-wider text-slate-500 uppercase">
                {group.heading}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className={cn(
                          "flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition",
                          active
                            ? "bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-500/30"
                            : "text-slate-300 hover:bg-slate-800/80 hover:text-white",
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-4 w-4 shrink-0",
                            active ? "text-emerald-400" : "text-slate-400",
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="space-y-2.5 border-t border-slate-800 pt-4">
        <div className="rounded-xl border border-slate-800 bg-slate-800/60 p-3">
          <p className="truncate text-xs font-semibold text-white">
            {user?.full_name || user?.email}
          </p>
          <p className="truncate text-[11px] text-slate-400">{user?.email}</p>
          <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-slate-400">
            <span>{user?.default_currency}</span>
            <span className="truncate pl-2">{user?.timezone}</span>
          </div>
        </div>
        <button
          onClick={handleSignOut}
          className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-rose-500/15 hover:text-rose-300"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#eef2f6] text-slate-900 lg:grid lg:grid-cols-[248px_1fr]">
      {/* Desktop Sidebar */}
      <aside className="hidden border-r border-slate-800 bg-slate-900 lg:sticky lg:top-0 lg:block lg:h-screen lg:overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-2xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r border-slate-800 bg-slate-900 shadow-2xl">
            <button
              aria-label="Close navigation"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-3 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-xs">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <button
                aria-label="Open navigation"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
                  {title}
                </h1>
                {subtitle ? (
                  <p className="line-clamp-1 text-xs text-slate-500">{subtitle}</p>
                ) : null}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Link
                href="/connections"
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition",
                  activeGmail
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70"
                    : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100/70",
                )}
              >
                {activeGmail ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" />
                    Gmail {formatRelativeTime(activeGmail.last_synced_at)}
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3 w-3" />
                    Connect Gmail
                  </>
                )}
              </Link>
              {actions}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
