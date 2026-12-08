"use client";

import React from "react";
import { Calendar, Award, ArrowRight, ArrowLeftRight, Lock, Sparkles } from "lucide-react";
import { CycleType } from "../lib/types";
import { formatCycleLabel } from "../lib/helpers";

export interface CycleModeGateProps {
  title: string;
  subtitle: string;
  monthlyLabel: string;
  monthlyStage?: string;
  monthlyDisabled?: boolean;
  monthlyDisabledReason?: string;
  annualKey: string;
  annualStage?: string;
  annualDisabled?: boolean;
  annualDisabledReason?: string;
  onSelect: (mode: CycleType) => void;
}

const stageBadgeLabel = (stage?: string) => {
  switch (stage) {
    case "nomination":
      return "Nominations Open";
    case "validation":
      return "HOD Endorsement";
    case "judging":
      return "Panel Scoring";
    case "announced":
      return "Winners Declared";
    default:
      return "Active Cycle";
  }
};

export const CycleModeGate: React.FC<CycleModeGateProps> = ({
  title,
  subtitle,
  monthlyLabel,
  monthlyStage,
  monthlyDisabled = false,
  monthlyDisabledReason,
  annualKey,
  annualStage,
  annualDisabled = false,
  annualDisabledReason,
  onSelect,
}) => {
  const annualLabel = formatCycleLabel(annualKey);

  return (
    <div className="max-w-4xl mx-auto my-6 sm:my-10 space-y-6">
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-sky-900">
          <Sparkles size={12} className="text-sky-600" />
          <span>Select Award Cycle</span>
        </div>
        <h2 className="text-xl sm:text-2xl font-black tracking-tight text-blue-950">{title}</h2>
        <p className="text-xs sm:text-sm text-slate-500 max-w-xl mx-auto">{subtitle}</p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {/* Box 1: Monthly Awards */}
        <button
          type="button"
          disabled={monthlyDisabled}
          onClick={() => !monthlyDisabled && onSelect("monthly")}
          className={`group text-left rounded-2xl border p-6 transition-all duration-200 flex flex-col justify-between space-y-5 shadow-xs ${
            monthlyDisabled
              ? "border-slate-200 bg-slate-50/70 opacity-65 cursor-not-allowed"
              : "border-blue-900/15 bg-white hover:border-blue-600 hover:shadow-lg hover:-translate-y-0.5 cursor-pointer"
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-900/10 text-blue-900 group-hover:bg-blue-900 group-hover:text-white transition">
                <Calendar size={24} />
              </div>
              <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[10px] font-bold uppercase text-blue-900">
                {stageBadgeLabel(monthlyStage)}
              </span>
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-blue-950">Monthly Awards</h3>
              <p className="text-xs font-semibold text-blue-700 mt-0.5">{monthlyLabel}</p>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Monthly R&amp;R cycle across 4 categories (Customer Service, Eagle Eye, Employee of the Month, Best New Comer).
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold">
            {monthlyDisabled ? (
              <span className="inline-flex items-center gap-1.5 text-slate-500">
                <Lock size={13} />
                {monthlyDisabledReason || "Unavailable"}
              </span>
            ) : (
              <>
                <span className="text-blue-900">Enter Monthly</span>
                <ArrowRight size={16} className="text-blue-700 group-hover:translate-x-1 transition" />
              </>
            )}
          </div>
        </button>

        {/* Box 2: Annual Awards (Once a Year) */}
        <button
          type="button"
          disabled={annualDisabled}
          onClick={() => !annualDisabled && onSelect("annual")}
          className={`group text-left rounded-2xl border p-6 transition-all duration-200 flex flex-col justify-between space-y-5 shadow-xs ${
            annualDisabled
              ? "border-slate-200 bg-slate-50/70 opacity-65 cursor-not-allowed"
              : "border-amber-300/80 bg-gradient-to-br from-white via-amber-50/30 to-sky-50/40 hover:border-amber-500 hover:shadow-lg hover:-translate-y-0.5 cursor-pointer"
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-800 group-hover:bg-amber-500 group-hover:text-white transition">
                <Award size={24} />
              </div>
              <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[10px] font-bold uppercase text-amber-950">
                Once a Year · {stageBadgeLabel(annualStage)}
              </span>
            </div>
            <div>
              <h3 className="text-lg font-extrabold text-blue-950">Annual Awards</h3>
              <p className="text-xs font-semibold text-amber-800 mt-0.5">{annualLabel}</p>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                Annual awards covering Best New Comer, Employee of the Year, Woman Achiever, Customer Service, Torch Bearer (MAHLE Values), and Best Project – CFT.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-amber-200/60 flex items-center justify-between text-xs font-bold">
            {annualDisabled ? (
              <span className="inline-flex items-center gap-1.5 text-slate-500">
                <Lock size={13} />
                {annualDisabledReason || "Unavailable"}
              </span>
            ) : (
              <>
                <span className="text-amber-900">Enter Annual</span>
                <ArrowRight size={16} className="text-amber-700 group-hover:translate-x-1 transition" />
              </>
            )}
          </div>
        </button>
      </div>
    </div>
  );
};

export interface CycleModeBannerProps {
  mode: CycleType;
  cycleLabel: string;
  onSwitch: () => void;
}

export const CycleModeBanner: React.FC<CycleModeBannerProps> = ({
  mode,
  cycleLabel,
  onSwitch,
}) => {
  const isAnnual = mode === "annual";
  return (
    <div
      className={`mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 text-xs shadow-2xs ${
        isAnnual
          ? "border-amber-300 bg-gradient-to-r from-amber-50 via-white to-sky-50 text-amber-950"
          : "border-blue-900/15 bg-white text-blue-950"
      }`}
    >
      <div className="flex items-center gap-2.5">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
            isAnnual
              ? "bg-amber-400/30 text-amber-950 border border-amber-400/60"
              : "bg-blue-900/10 text-blue-950 border border-blue-900/15"
          }`}
        >
          {isAnnual ? <Award size={12} /> : <Calendar size={12} />}
          {isAnnual ? "Annual Mode (Once a Year)" : "Monthly Mode"}
        </span>
        <span className="font-bold text-blue-950">{cycleLabel}</span>
      </div>

      <button
        type="button"
        onClick={onSwitch}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-bold text-blue-950 hover:bg-slate-50 hover:border-blue-700/40 transition cursor-pointer shadow-2xs"
      >
        <ArrowLeftRight size={12} className="text-blue-700" />
        <span>Switch Monthly / Annual</span>
      </button>
    </div>
  );
};

export default CycleModeGate;
