import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { useAuth, logout } from "@/hooks/use-auth";
import {
  LayoutDashboard,
  FolderOpen,
  Users,
  Building2,
  Download,
  ListTodo,
  LogOut,
  Target,
  ChevronRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const adminNav = [
  { href: "/", icon: LayoutDashboard, label: "Dashboard" },
  { href: "/projects", icon: FolderOpen, label: "Projects" },
  { href: "/tasks", icon: ListTodo, label: "Tasks" },
  { href: "/clients", icon: Building2, label: "Clients" },
  { href: "/workforce", icon: Users, label: "Workforce" },
  { href: "/exports", icon: Download, label: "Exports" },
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

  const nav = user?.role === "admin" ? adminNav
    : (user?.role === "annotator" || user?.role === "reviewer") ? annotatorNav
    : clientNav;

  const roleColor = user?.role === "admin" ? "bg-violet-500/20 text-violet-300"
    : user?.role === "annotator" ? "bg-teal-500/20 text-teal-300"
    : user?.role === "reviewer" ? "bg-amber-500/20 text-amber-300"
    : "bg-blue-500/20 text-blue-300";

  return (
    <div className="flex h-screen bg-[#0F1117] overflow-hidden">
      {/* Sidebar */}
      <aside className="w-[220px] flex-shrink-0 bg-[#13151C] border-r border-white/5 flex flex-col">
        {/* Logo */}
        <div className="px-5 py-5 border-b border-white/5">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[#06B6D4] flex items-center justify-center flex-shrink-0">
              <Target className="w-4 h-4 text-[#0F1117]" />
            </div>
            <span className="font-bold text-white tracking-tight text-sm">AnnotateIQ</span>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
          {nav.map((item) => {
            const isActive = location === item.href || (item.href !== "/" && item.href !== "/annotator" && item.href !== "/client" && location.startsWith(item.href));
            return (
              <Link key={item.href} href={item.href}>
                <div
                  className={cn(
                    "flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-all cursor-pointer",
                    isActive
                      ? "bg-[#06B6D4]/15 text-[#06B6D4]"
                      : "text-slate-400 hover:text-slate-200 hover:bg-white/5"
                  )}
                >
                  <item.icon className="w-4 h-4 flex-shrink-0" />
                  {item.label}
                </div>
              </Link>
            );
          })}
        </nav>

        {/* User */}
        <div className="px-3 py-4 border-t border-white/5">
          <div className="flex items-center gap-2.5 px-2 py-2 rounded-md mb-2">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-[#06B6D4] to-[#8B5CF6] flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
              {user?.name?.charAt(0)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-white truncate">{user?.name}</p>
              <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-medium", roleColor)}>
                {user?.role}
              </span>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={logout}
            className="w-full justify-start text-slate-500 hover:text-slate-300 hover:bg-white/5 text-xs px-2"
          >
            <LogOut className="w-3.5 h-3.5 mr-2" />
            Sign out
          </Button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top bar */}
        {(title || breadcrumb) && (
          <header className="px-6 py-4 border-b border-white/5 bg-[#0F1117] flex-shrink-0">
            {breadcrumb && (
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                {breadcrumb.map((crumb, i) => (
                  <span key={i} className="flex items-center gap-1.5">
                    {i > 0 && <ChevronRight className="w-3 h-3" />}
                    {crumb.href ? (
                      <Link href={crumb.href}>
                        <span className="hover:text-slate-300 cursor-pointer transition-colors">{crumb.label}</span>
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

        {/* Page content */}
        <div className="flex-1 overflow-y-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
