import { useState } from "react";
import { Link } from "wouter";
import { AppLayout } from "@/components/app-layout";
import { useListAnnotators, getListAnnotatorsQueryKey } from "@workspace/api-client-react";
import { Loader2, Users, ChevronRight, Star, TrendingUp, Flame } from "lucide-react";
import { cn } from "@/lib/utils";

const TIER_COLORS: Record<string, string> = {
  junior: "bg-slate-500/15 text-slate-400",
  senior: "bg-blue-500/15 text-blue-400",
  lead: "bg-violet-500/15 text-violet-400",
};

function AccuracyBar({ score }: { score: number }) {
  const color = score >= 95 ? "bg-emerald-500" : score >= 85 ? "bg-[#06B6D4]" : "bg-amber-500";
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-white/5 rounded-full">
        <div className={cn("h-full rounded-full", color)} style={{ width: `${score}%` }} />
      </div>
      <span className="text-xs font-semibold text-white w-10 text-right">{score.toFixed(1)}%</span>
    </div>
  );
}

export default function WorkforcePage() {
  const [tierFilter, setTierFilter] = useState("all");
  const annotators = useListAnnotators({ query: { queryKey: getListAnnotatorsQueryKey() } });

  const filtered = (annotators.data ?? []).filter((a) =>
    tierFilter === "all" || a.tier === tierFilter
  );

  return (
    <AppLayout title="Workforce">
      <div className="p-6">
        <div className="flex items-center gap-2 mb-6">
          {["all", "junior", "senior", "lead"].map((t) => (
            <button
              key={t}
              onClick={() => setTierFilter(t)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-medium transition-all",
                tierFilter === t
                  ? "bg-[#06B6D4]/20 text-[#06B6D4]"
                  : "text-slate-500 hover:text-slate-300 hover:bg-white/5"
              )}
            >
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>

        {annotators.isLoading ? (
          <div className="flex items-center gap-2 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 text-slate-500">
            <Users className="w-10 h-10 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No annotators found</p>
          </div>
        ) : (
          <div className="bg-[#13151C] border border-white/5 rounded-xl divide-y divide-white/5">
            {/* Header */}
            <div className="grid grid-cols-12 gap-3 px-5 py-2.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
              <div className="col-span-3">Annotator</div>
              <div className="col-span-2">Accuracy</div>
              <div className="col-span-1 text-center">Done</div>
              <div className="col-span-1 text-center">Active</div>
              <div className="col-span-1 text-center">Rejections</div>
              <div className="col-span-1 text-center">Avg Time</div>
              <div className="col-span-1 text-center">Streak</div>
              <div className="col-span-2" />
            </div>

            {filtered.map((a) => (
              <Link key={a.id} href={`/workforce/${a.id}`}>
                <div className="grid grid-cols-12 gap-3 items-center px-5 py-3.5 hover:bg-white/5 transition-colors cursor-pointer group">
                  <div className="col-span-3 flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#06B6D4]/30 to-[#8B5CF6]/30 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                      {a.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate group-hover:text-[#06B6D4] transition-colors">{a.name}</p>
                      <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-semibold", TIER_COLORS[a.tier])}>
                        {a.tier}
                      </span>
                    </div>
                  </div>
                  <div className="col-span-2">
                    <AccuracyBar score={a.accuracyScore} />
                  </div>
                  <div className="col-span-1 text-center">
                    <p className="text-sm font-bold text-white">{a.tasksCompleted.toLocaleString()}</p>
                  </div>
                  <div className="col-span-1 text-center">
                    <p className="text-sm font-bold text-white">{a.tasksInProgress}</p>
                  </div>
                  <div className="col-span-1 text-center">
                    <p className={cn("text-sm font-bold", a.rejectionRate > 10 ? "text-red-400" : a.rejectionRate > 5 ? "text-amber-400" : "text-emerald-400")}>
                      {a.rejectionRate}%
                    </p>
                  </div>
                  <div className="col-span-1 text-center">
                    <p className="text-sm font-semibold text-white">{a.avgTimePerTask.toFixed(1)}m</p>
                  </div>
                  <div className="col-span-1 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <Flame className={cn("w-3.5 h-3.5", a.streakDays > 20 ? "text-orange-400" : "text-slate-600")} />
                      <p className="text-sm font-semibold text-white">{a.streakDays}</p>
                    </div>
                  </div>
                  <div className="col-span-2 flex items-center justify-end">
                    <div className={cn("w-2 h-2 rounded-full mr-3", a.isActive ? "bg-emerald-400" : "bg-slate-600")} />
                    <ChevronRight className="w-4 h-4 text-slate-600 group-hover:text-slate-400" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
