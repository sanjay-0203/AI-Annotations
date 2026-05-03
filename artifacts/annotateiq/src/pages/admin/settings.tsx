import { useState, useEffect } from "react";
import { AppLayout } from "@/components/app-layout";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Settings, Palette, Type, Image, Save, Loader2, RotateCcw, Cpu, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

interface PlatformSettings {
  platform_name: string;
  primary_color: string;
  logo_url: string;
}

function authHeader() {
  return { Authorization: `Bearer ${localStorage.getItem("auth_token")}`, "Content-Type": "application/json" };
}

const PRESET_COLORS = [
  { name: "Violet", hex: "#7C3AED" },
  { name: "Indigo", hex: "#4F46E5" },
  { name: "Blue", hex: "#2563EB" },
  { name: "Cyan", hex: "#0891B2" },
  { name: "Emerald", hex: "#059669" },
  { name: "Rose", hex: "#E11D48" },
  { name: "Orange", hex: "#EA580C" },
];

export default function SettingsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState<PlatformSettings>({ platform_name: "AnnotateIQ", primary_color: "#7C3AED", logo_url: "" });
  const [gpuEndpoint, setGpuEndpoint] = useState("");

  const settings = useQuery<PlatformSettings>({
    queryKey: ["platform-settings"],
    queryFn: async () => (await fetch("/api/settings", { headers: authHeader() })).json(),
  });

  useEffect(() => {
    if (settings.data) setForm(settings.data);
  }, [settings.data]);

  const saveSettings = useMutation({
    mutationFn: async (data: PlatformSettings) => {
      const res = await fetch("/api/settings", { method: "PATCH", headers: authHeader(), body: JSON.stringify(data) });
      return res.json();
    },
    onSuccess: (data) => {
      qc.setQueryData(["platform-settings"], data);
      toast({ title: "Settings saved", description: "Platform settings updated." });
    },
  });

  const isDirty = settings.data && (
    form.platform_name !== settings.data.platform_name ||
    form.primary_color !== settings.data.primary_color ||
    form.logo_url !== settings.data.logo_url
  );

  return (
    <AppLayout title="Platform Settings" breadcrumb={[{ label: "Settings" }]}>
      <div className="p-6 space-y-5 max-w-2xl">

        {/* Branding */}
        <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl p-5 space-y-5">
          <div className="flex items-center gap-3 pb-3 border-b border-[#7C3AED]/8">
            <div className="w-8 h-8 rounded-lg bg-[#7C3AED]/15 flex items-center justify-center">
              <Palette className="w-4 h-4 text-[#A78BFA]" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Branding & White-Label</p>
              <p className="text-[11px] text-slate-500">Customize the platform to match your company identity.</p>
            </div>
          </div>

          {/* Platform name */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-[11px] text-slate-400"><Type className="w-3.5 h-3.5" /> Platform Name</label>
            <input value={form.platform_name} onChange={(e) => setForm((f) => ({ ...f, platform_name: e.target.value }))}
              className="w-full bg-[#1C1730] border border-[#7C3AED]/15 rounded-xl px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-[#7C3AED]/40 transition-colors" />
            <p className="text-[10px] text-slate-600">Shown in the sidebar header and browser tab</p>
          </div>

          {/* Logo URL */}
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-[11px] text-slate-400"><Image className="w-3.5 h-3.5" /> Logo URL</label>
            <input value={form.logo_url} onChange={(e) => setForm((f) => ({ ...f, logo_url: e.target.value }))}
              placeholder="https://your-cdn.com/logo.png"
              className="w-full bg-[#1C1730] border border-[#7C3AED]/15 rounded-xl px-3 py-2.5 text-sm text-slate-300 placeholder-slate-600 outline-none focus:border-[#7C3AED]/40 transition-colors" />
            {form.logo_url && (
              <img src={form.logo_url} alt="Logo preview" className="h-10 mt-2 rounded-lg object-contain bg-[#09071A] p-1" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
            )}
          </div>

          {/* Primary color */}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-[11px] text-slate-400"><Palette className="w-3.5 h-3.5" /> Primary Color</label>
            <div className="flex flex-wrap gap-2">
              {PRESET_COLORS.map((c) => (
                <button key={c.hex} onClick={() => setForm((f) => ({ ...f, primary_color: c.hex }))}
                  title={c.name}
                  className={cn("w-8 h-8 rounded-lg border-2 transition-all", form.primary_color === c.hex ? "border-white scale-110" : "border-transparent hover:scale-105")}
                  style={{ backgroundColor: c.hex }} />
              ))}
              <div className="flex items-center gap-2 ml-2">
                <input type="color" value={form.primary_color} onChange={(e) => setForm((f) => ({ ...f, primary_color: e.target.value }))}
                  className="w-8 h-8 rounded-lg cursor-pointer border-0 bg-transparent" />
                <input value={form.primary_color} onChange={(e) => setForm((f) => ({ ...f, primary_color: e.target.value }))}
                  className="w-24 bg-[#1C1730] border border-[#7C3AED]/15 rounded-lg px-2 py-1 text-xs text-slate-300 font-mono outline-none focus:border-[#7C3AED]/40" />
              </div>
            </div>
            {/* Preview pill */}
            <div className="flex items-center gap-2 mt-2 pt-3 border-t border-[#7C3AED]/8">
              <span className="text-[11px] text-slate-500">Preview:</span>
              <button className="px-3 py-1 rounded-lg text-white text-xs font-semibold" style={{ backgroundColor: form.primary_color }}>
                Primary button
              </button>
              <span className="text-xs font-medium" style={{ color: form.primary_color }}>Accent text</span>
              <div className="w-4 h-4 rounded" style={{ backgroundColor: `${form.primary_color}20`, border: `1px solid ${form.primary_color}40` }} />
            </div>
          </div>

          {/* Save */}
          <div className="flex items-center gap-2 pt-2">
            <button onClick={() => saveSettings.mutate(form)} disabled={!isDirty || saveSettings.isPending}
              className={cn("flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all",
                isDirty ? "bg-[#7C3AED] hover:bg-[#6D28D9] text-white" : "bg-[#7C3AED]/20 text-[#A78BFA]/40 cursor-not-allowed")}>
              {saveSettings.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save Changes
            </button>
            {isDirty && (
              <button onClick={() => settings.data && setForm(settings.data)} className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-300 transition-colors">
                <RotateCcw className="w-3.5 h-3.5" /> Discard
              </button>
            )}
          </div>
        </div>

        {/* AI / GPU Settings */}
        <div className="bg-[#120E22] border border-[#7C3AED]/10 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-[#7C3AED]/8">
            <div className="w-8 h-8 rounded-lg bg-[#7C3AED]/15 flex items-center justify-center">
              <Cpu className="w-4 h-4 text-[#A78BFA]" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">AI Inference Engine</p>
              <p className="text-[11px] text-slate-500">Connect your GPU inference service to enable pre-annotation.</p>
            </div>
            <span className="ml-auto text-[10px] bg-amber-500/15 text-amber-400 px-2 py-0.5 rounded-lg font-semibold">GPU Required</span>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] text-slate-400">Inference Service URL</label>
            <div className="flex gap-2">
              <input value={gpuEndpoint} onChange={(e) => setGpuEndpoint(e.target.value)}
                placeholder="https://your-modal-endpoint.com/predict"
                className="flex-1 bg-[#1C1730] border border-[#7C3AED]/15 rounded-xl px-3 py-2.5 text-sm text-slate-300 placeholder-slate-600 outline-none focus:border-[#7C3AED]/40 transition-colors" />
              <button className="px-4 py-2 rounded-xl bg-[#7C3AED]/20 text-[#A78BFA] text-sm font-medium hover:bg-[#7C3AED]/30 transition-colors">
                Test
              </button>
            </div>
            <p className="text-[10px] text-slate-600">Accepts POST with {"{ image_url, model }"} — returns bounding box predictions.</p>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] text-slate-400">Available Models</label>
            {[
              { id: "yolov8", name: "YOLOv8", desc: "Fast bounding box detection (80+ classes)", ready: false },
              { id: "sam2", name: "SAM 2", desc: "Click-to-segment polygons (Meta AI)", ready: false },
              { id: "paddleocr", name: "PaddleOCR", desc: "Text detection for document AI", ready: false },
            ].map((m) => (
              <div key={m.id} className="flex items-center gap-3 px-4 py-3 bg-[#1C1730] rounded-xl border border-[#7C3AED]/8">
                <Zap className="w-4 h-4 text-[#7C3AED]/40 flex-shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-300">{m.name}</p>
                  <p className="text-[11px] text-slate-500">{m.desc}</p>
                </div>
                <span className="text-[10px] bg-slate-500/15 text-slate-500 px-2 py-0.5 rounded-lg">Awaiting GPU</span>
              </div>
            ))}
          </div>
        </div>

        {/* Danger zone */}
        <div className="bg-[#120E22] border border-red-500/10 rounded-2xl p-5 space-y-3">
          <p className="text-sm font-semibold text-red-400">Danger Zone</p>
          <div className="flex items-center justify-between py-3 border-b border-red-500/8">
            <div>
              <p className="text-xs font-medium text-slate-300">Export all audit logs</p>
              <p className="text-[11px] text-slate-500">Download the full audit trail as JSON</p>
            </div>
            <button className="px-3 py-1.5 rounded-lg border border-red-500/20 text-red-400 text-xs hover:bg-red-500/10 transition-colors">Download</button>
          </div>
          <div className="flex items-center justify-between py-3">
            <div>
              <p className="text-xs font-medium text-slate-300">Reset platform settings</p>
              <p className="text-[11px] text-slate-500">Restore all branding to factory defaults</p>
            </div>
            <button onClick={() => setForm({ platform_name: "AnnotateIQ", primary_color: "#7C3AED", logo_url: "" })}
              className="px-3 py-1.5 rounded-lg border border-red-500/20 text-red-400 text-xs hover:bg-red-500/10 transition-colors">Reset</button>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
