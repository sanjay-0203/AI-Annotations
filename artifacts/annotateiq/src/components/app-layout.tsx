import { useState, useEffect, useCallback } from "react";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { useAuth, logout } from "@/hooks/use-auth";
import {
  LayoutDashboard, FolderOpen, Users, Building2, Download,
  ListTodo, LogOut, Target, ChevronRight, Shield, Webhook,
  Settings, Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CommandPalette } from "@/components/command-palette";

const adminNav = [
  { href: "/", icon: LayoutDashboard, label: "Dashboard" },
  { href: "/projects", icon: FolderOpen, label: "Projects" },
  { href: "/tasks", icon: ListTodo, label: "Tasks" },
  { href: "/clients", icon: Building2, label: "Clients" },
  { href: "/workforce", icon: Users, label: "Workforce" },
  { href: "/exports", icon: Download, label: "Exports" },
];

const adminSecondaryNav = [
  { href: "/audit", icon: Shield, label: "Audit Log" },
  { href: "/webhooks", icon: Webhook, label: "Webhooks" },
  { href: "/settings", icon: Settings, label: "Settings" },
];

const annotatorNav = [
  { href: "/annotator", icon: LayoutDashboard, label: "My Queue" },
];

const clientNav = [
  { href: "/client", icon: LayoutDashboard, label: "Projects" },
];

interface AppLayoutProps {
  children: React.ReactNode;
  title?: string;
  breadcrumb?: { label: string; href?: string }[];
}

export function AppLayout({ children, title, breadcrumb }: AppLayoutProps) {
  const { user } = useAuth();
  const [location] = useLocation();
  const [cmdOpen, setCmdOpen] = useState(false);

  const nav = user?.role === "admin" ? adminNav
    : (user?.role === "annotator" || user?.role === "reviewer") ? annotatorNav
    : clientNav;

  const roleColor = user?.role === "admin" ? "bg-violet-500/20 text-violet-300"
    : user?.role === "annotator" ? "bg-fuchsia-500/20 text-fuchsia-300"
    : user?.role === "reviewer" ? "bg-amber-500/20 text-amber-300"
    : "bg-indigo-500/20 text-indigo-300";

  const handleKey = useCallback((e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "k") {
      e.preventDefault();
      setCmdOpen((o) => !o);
    }
  }, []);

  useEffect(() => {
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [handleKey]);

  const isActive = (href: string) =>
    location === href || (href !== "/" && href !== "/annotator" && href !== "/client" && location.startsWith(href));

  return (
    <div className="flex h-screen bg-[#09071A] overflow-hidden">
      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />

      {/* Sidebar */}
      <aside className="w-[220px] flex-shrink-0 bg-[#0D0A1E] border-r border-[#7C3AED]/10 flex flex-col">
        {/* Logo */}
        <div className="px-5 py-5 border-b border-[#7C3AED]/10">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#7C3AED] flex items-center justify-center flex-shrink-0">
              <Target className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-white tracking-tight text-sm">AnnotateIQ</span>
          </div>
        </div>

        {/* Search / Cmd+K */}
        {user?.role === "admin" && (
          <div className="px-3 pt-3">
            <button
              onClick={() => setCmdOpen(true)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg bg-[#1C1730] border border-[#7C3AED]/10 text-xs text-slate-500 hover:border-[#7C3AED]/25 hover:text-slate-400 transition-all"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="flex-1 text-left">Search…</span>
              <kbd className="text-[10px] bg-[#09071A] px-1 rounded border border-[#7C3AED]/10">⌘K</kbd>
            </button>
          </div>
        )}

        {/* Nav */}
        <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
          {nav.map((item) => (
            <Link key={item.href} href={item.href}>
              <div className={cn(
                "flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer",
                isActive(item.href) ? "bg-[#7C3AED]/20 text-[#A78BFA]" : "text-slate-400 hover:text-slate-200 hover:bg-[#7C3AED]/10"
              )}>
                <item.icon className="w-4 h-4 flex-shrink-0" />
                {item.label}
              </div>
            </Link>
          ))}

          {/* Admin secondary nav */}
          {user?.role === "admin" && (
            <>
              <div className="pt-3 pb-1 px-3">
                <p className="text-[10px] font-semibold text-slate-600 uppercase tracking-wider">System</p>
              </div>
              {adminSecondaryNav.map((item) => (
                <Link key={item.href} href={item.href}>
                  <div className={cn(
                    "flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer",
                    isActive(item.href) ? "bg-[#7C3AED]/20 text-[#A78BFA]" : "text-slate-400 hover:text-slate-200 hover:bg-[#7C3AED]/10"
                  )}>
                    <item.icon className="w-4 h-4 flex-shrink-0" />
                    {item.label}
                  </div>
                </Link>
              ))}
            </>
          )}
        </nav>

        {/* User */}
        <div className="px-3 py-4 border-t border-[#7C3AED]/10">
          <div className="flex items-center gap-2.5 px-2 py-2 rounded-lg mb-2">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#7C3AED] to-[#4C1D95] flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
              {user?.name?.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-white truncate">{user?.name}</p>
              <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-medium", roleColor)}>
                {user?.role}
              </span>
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={logout}
            className="w-full justify-start text-slate-500 hover:text-slate-300 hover:bg-[#7C3AED]/10 text-xs px-2">
            <LogOut className="w-3.5 h-3.5 mr-2" />
            Sign out
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {(title || breadcrumb) && (
          <header className="px-6 py-4 border-b border-[#7C3AED]/10 bg-[#09071A] flex-shrink-0">
            {breadcrumb && (
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                {breadcrumb.map((crumb, i) => (
                  <span key={i} className="flex items-center gap-1.5">
                    {i > 0 && <ChevronRight className="w-3 h-3" />}
                    {crumb.href ? (
                      <Link href={crumb.href}>
                        <span className="hover:text-[#A78BFA] cursor-pointer transition-colors">{crumb.label}</span>
                      </Link>
                    ) : (
                      <span className="text-slate-400">{crumb.label}</span>
                    )}
                  </span>
                ))}
              </div>
            )}
            {title && <h1 className="text-lg font-semibold text-white">{title}</h1>}
          </header>
        )}
        <div className="flex-1 overflow-y-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
