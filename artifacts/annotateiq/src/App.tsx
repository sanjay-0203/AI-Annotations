import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/use-auth";
import LoginPage from "@/pages/login";
import NotFound from "@/pages/not-found";
import AdminDashboard from "@/pages/admin/dashboard";
import ProjectsPage from "@/pages/admin/projects";
import ProjectDetailPage from "@/pages/admin/project-detail";
import ClientsPage from "@/pages/admin/clients";
import ClientDetailPage from "@/pages/admin/client-detail";
import WorkforcePage from "@/pages/admin/workforce";
import WorkforceDetailPage from "@/pages/admin/workforce-detail";
import ExportsPage from "@/pages/admin/exports";
import TasksPage from "@/pages/admin/tasks";
import AuditLogPage from "@/pages/admin/audit";
import WebhooksPage from "@/pages/admin/webhooks";
import SettingsPage from "@/pages/admin/settings";
import AnnotatorDashboard from "@/pages/annotator/dashboard";
import AnnotationWorkspace from "@/pages/annotator/workspace";
import ClientPortal from "@/pages/client/portal";
import ClientProjectDetail from "@/pages/client/project-detail";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function ProtectedRoutes() {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#09071A]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-[#7C3AED] border-t-transparent rounded-full animate-spin" />
          <span className="text-sm text-slate-400">Loading AnnotateIQ...</span>
        </div>
      </div>
    );
  }

  if (!user) return <LoginPage />;

  return (
    <Switch>
      {user.role === "admin" && (
        <>
          <Route path="/" component={AdminDashboard} />
          <Route path="/projects" component={ProjectsPage} />
          <Route path="/projects/:id" component={ProjectDetailPage} />
          <Route path="/clients" component={ClientsPage} />
          <Route path="/clients/:id" component={ClientDetailPage} />
          <Route path="/workforce" component={WorkforcePage} />
          <Route path="/workforce/:id" component={WorkforceDetailPage} />
          <Route path="/exports" component={ExportsPage} />
          <Route path="/tasks" component={TasksPage} />
          <Route path="/audit" component={AuditLogPage} />
          <Route path="/webhooks" component={WebhooksPage} />
          <Route path="/settings" component={SettingsPage} />
        </>
      )}
      {(user.role === "annotator" || user.role === "reviewer") && (
        <>
          <Route path="/" component={AnnotatorDashboard} />
          <Route path="/annotator" component={AnnotatorDashboard} />
          <Route path="/annotator/tasks/:id" component={AnnotationWorkspace} />
        </>
      )}
      {user.role === "client" && (
        <>
          <Route path="/" component={ClientPortal} />
          <Route path="/client" component={ClientPortal} />
          <Route path="/client/projects/:id" component={ClientProjectDetail} />
        </>
      )}
      <Route component={NotFound} />
    </Switch>
  );
}

function AppContent() {
  return (
    <Switch>
      <Route path="/login" component={LoginPage} />
      <Route component={ProtectedRoutes} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AppContent />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
