import { useState } from "react";
import { useLocation } from "wouter";
import { useLogin } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetMeQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Target, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

const DEMO_ACCOUNTS = [
  { label: "Admin", email: "admin@annotateiq.com", description: "Full platform access" },
  { label: "Annotator", email: "annotator@annotateiq.com", description: "Task queue & workspace" },
  { label: "Client", email: "client@annotateiq.com", description: "Project portal" },
];

export default function LoginPage() {
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState("admin@annotateiq.com");
  const [password, setPassword] = useState("password");
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const login = useLogin();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    try {
      const result = await login.mutateAsync({ data: { email, password } });
      localStorage.setItem("auth_token", result.token);
      localStorage.setItem("auth_user", JSON.stringify(result.user));
      await queryClient.invalidateQueries({ queryKey: getGetMeQueryKey() });
      const role = result.user.role;
      if (role === "admin") setLocation("/");
      else if (role === "annotator" || role === "reviewer") setLocation("/annotator");
      else setLocation("/client");
    } catch {
      toast({ title: "Login failed", description: "Invalid email or password", variant: "destructive" });
    }
  }

  function quickLogin(acc: typeof DEMO_ACCOUNTS[0]) {
    setEmail(acc.email);
    setPassword("password");
  }

  return (
    <div className="min-h-screen bg-[#09071A] flex">
      {/* Left panel */}
      <div className="hidden lg:flex flex-col justify-between w-[480px] bg-[#0D0A1E] border-r border-[#7C3AED]/10 p-12">
        <div>
          <div className="flex items-center gap-3 mb-16">
            <div className="w-9 h-9 rounded-xl bg-[#7C3AED] flex items-center justify-center">
              <Target className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-white text-lg tracking-tight">AnnotateIQ</span>
          </div>
          <h2 className="text-3xl font-bold text-white leading-tight mb-4">
            The operating system for annotation service companies.
          </h2>
          <p className="text-slate-400 text-sm leading-relaxed">
            Manage projects, clients, and annotators in one unified platform. Built for teams running at scale.
          </p>

          {/* Decorative gradient orb */}
          <div className="mt-12 w-48 h-48 rounded-full bg-gradient-to-br from-[#7C3AED]/30 to-[#4C1D95]/20 blur-3xl" />
        </div>

        <div className="space-y-3">
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">Platform Stats</p>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Active Projects", value: "4" },
              { label: "Total Tasks", value: "100" },
              { label: "Active Annotators", value: "4" },
              { label: "Approval Rate", value: "96%" },
            ].map((stat) => (
              <div key={stat.label} className="bg-[#7C3AED]/8 rounded-xl p-3 border border-[#7C3AED]/15">
                <p className="text-xl font-bold text-white">{stat.value}</p>
                <p className="text-xs text-slate-500 mt-0.5">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <div className="lg:hidden flex items-center gap-2.5 mb-10">
            <div className="w-8 h-8 rounded-lg bg-[#7C3AED] flex items-center justify-center">
              <Target className="w-4 h-4 text-white" />
            </div>
            <span className="font-bold text-white tracking-tight">AnnotateIQ</span>
          </div>

          <div className="mb-8">
            <h1 className="text-2xl font-bold text-white mb-1">Welcome back</h1>
            <p className="text-sm text-slate-400">Sign in to your annotation platform</p>
          </div>

          {/* Demo account switcher */}
          <div className="mb-6">
            <p className="text-xs text-slate-500 mb-2 font-semibold uppercase tracking-wider">Demo accounts</p>
            <div className="grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.label}
                  onClick={() => quickLogin(acc)}
                  className={`text-left p-2.5 rounded-xl border text-xs transition-all ${
                    email === acc.email
                      ? "border-[#7C3AED]/60 bg-[#7C3AED]/15 text-[#A78BFA]"
                      : "border-[#7C3AED]/15 bg-[#7C3AED]/5 text-slate-400 hover:border-[#7C3AED]/30 hover:text-slate-300"
                  }`}
                >
                  <p className="font-semibold">{acc.label}</p>
                  <p className="text-[10px] opacity-70 mt-0.5">{acc.description}</p>
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <Label htmlFor="email" className="text-xs text-slate-400 mb-1.5 block font-medium">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="bg-[#1C1730] border-[#7C3AED]/20 text-white placeholder:text-slate-600 focus:border-[#7C3AED]/60"
                required
              />
            </div>
            <div>
              <Label htmlFor="password" className="text-xs text-slate-400 mb-1.5 block font-medium">Password</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="bg-[#1C1730] border-[#7C3AED]/20 text-white placeholder:text-slate-600 focus:border-[#7C3AED]/60"
                required
              />
            </div>
            <Button
              type="submit"
              disabled={login.isPending}
              className="w-full bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold rounded-xl"
            >
              {login.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Sign in"}
            </Button>
          </form>

          <p className="text-center text-xs text-slate-600 mt-6">
            All demo accounts use password: <span className="text-slate-400 font-mono">password</span>
          </p>
        </div>
      </div>
    </div>
  );
}
