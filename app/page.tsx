// app/page.tsx
import Link from "next/link";
import { ShieldCheck, Zap, BarChart3, ArrowRight } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col justify-between bg-[#080F20] text-white px-6 py-8">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between">
        <BrandLogo showTagline />
        <Link
          href="/admin/login"
          className="inline-flex items-center gap-2 rounded-xl bg-[#1769FF] hover:bg-[#2B79FF] px-4 py-2.5 text-sm font-semibold text-white transition"
        >
          Admin Console <ArrowRight className="h-4 w-4" />
        </Link>
      </header>

      <main className="max-w-4xl w-full mx-auto my-16 text-center space-y-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#1E3256] bg-[#111E36] px-4 py-1.5 text-xs font-medium text-[#60A5FA]">
          Edge-Verified Content Unlocking Infrastructure
        </div>
        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-tight">
          Monetize & Protect Every Link with{" "}
          <span className="text-[#60A5FA]">KODEZ UNLOCK</span>
        </h1>
        <p className="text-base sm:text-lg text-[#94A3B8] max-w-2xl mx-auto">
          Server-enforced countdown verification, centralized advertisement rotation, and real-time conversion analytics deployed globally without a VPS.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 text-left">
          <div className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-5 space-y-2">
            <ShieldCheck className="h-6 w-6 text-[#60A5FA]" />
            <h2 className="font-semibold text-white">Tamper-Proof Timers</h2>
            <p className="text-xs text-[#94A3B8]">
              Cryptographic unlock sessions validate elapsed waiting time server-side before releasing destination URLs.
            </p>
          </div>
          <div className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-5 space-y-2">
            <Zap className="h-6 w-6 text-[#60A5FA]" />
            <h2 className="font-semibold text-white">Central Ad Library</h2>
            <p className="text-xs text-[#94A3B8]">
              Update sponsor URLs once and propagate changes instantly across every active unlock link.
            </p>
          </div>
          <div className="rounded-2xl border border-[#1E3256] bg-[#111E36] p-5 space-y-2">
            <BarChart3 className="h-6 w-6 text-[#60A5FA]" />
            <h2 className="font-semibold text-white">Conversion Analytics</h2>
            <p className="text-xs text-[#94A3B8]">
              Track page views, unlock clicks, completed timers, and destination accesses in real time.
            </p>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center text-xs text-[#94A3B8]">
        Powered by <span className="font-semibold text-white">KODEZ</span> | Build. Automate. Scale.
      </footer>
    </div>
  );
}
