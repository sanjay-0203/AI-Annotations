import { Link } from "wouter";
import { Target } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen bg-[#0F1117] flex items-center justify-center">
      <div className="text-center">
        <div className="w-12 h-12 rounded-xl bg-[#06B6D4]/10 flex items-center justify-center mx-auto mb-4">
          <Target className="w-6 h-6 text-[#06B6D4]" />
        </div>
        <h1 className="text-4xl font-bold text-white mb-2">404</h1>
        <p className="text-slate-400 text-sm mb-6">The page you're looking for doesn't exist.</p>
        <Link href="/">
          <span className="text-sm text-[#06B6D4] hover:text-[#0891B2] font-medium cursor-pointer transition-colors">
            ← Back to Dashboard
          </span>
        </Link>
      </div>
    </div>
  );
}
