import { Lock } from "lucide-react";

export function BrandLogo({ showTagline = false }: { showTagline?: boolean }) {
  return (
    <div className="inline-flex items-center gap-3 select-none">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#1769FF] to-[#0E46B5] shadow-glow border border-[#60A5FA]/30">
        <Lock className="h-5 w-5 text-white" />
      </div>
      <div className="flex flex-col">
        <span className="text-lg font-bold tracking-wider text-white">
          KODEZ <span className="text-[#60A5FA]">UNLOCK</span>
        </span>
        {showTagline && (
          <span className="text-[11px] font-medium tracking-widest uppercase text-[#94A3B8]">
            Build. Automate. Scale.
          </span>
        )}
      </div>
    </div>
  );
}
