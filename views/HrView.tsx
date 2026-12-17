"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Download,
  ChevronRight,
  Calendar,
  Clock,
  Plus,
  RotateCcw,
  User,
  Users,
  UserCheck,
  Edit3,
  Search,
  Key,
  Trash2,
  UserPlus,
  X,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Trophy,
  ClipboardList,
  ShieldCheck,
  Scale,
  Sliders,
  Image as ImageIcon,
  Lock,
  FileText,
  Eye,
  Building2,
  History,
} from "lucide-react";
import { STAGES, POINTS, UNITS, CATEGORIES, catById, unitById, getDynamicUnits, getPanelSizeForCycle } from "../lib/constants";
import {
  results,
  getTopWinners,
  isScoreTie,
  endorsedList,
  panelScore,
  getCycleTimeline,
  getEffectiveEndDate,
  getAutoStageFromTimeline,
  addDaysToDateStr,
  formatDatePretty,
  isAnnualCycle,
  formatCycleLabel,
  getCftScoreKey,
  getCftUniqueParticipants,
  normalizeJudges,
} from "../lib/helpers";
import { saveBranding, savePoints } from "../lib/storage";
import { Cycle, Nomination, PointsState, Branding, CycleTimeline, PhaseTimeline } from "../lib/types";
import Card from "../components/Card";
import Label from "../components/Label";
import Button from "../components/Button";
import Pill from "../components/Pill";
import BrandMark from "../components/BrandMark";

const inputCls =
  "w-full rounded-xl border border-blue-900/15 bg-white px-3 py-2 text-xs font-medium text-blue-950 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/20 shadow-xs";

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <label className="block space-y-1">
    <Label>{label}</Label>
    {children}
  </label>
);

interface HodEmployee {
  code: string;
  name: string;
  unitId: string;
  role?: string;
  isPanelJudge?: boolean;
}

export interface EmployeeRecord {
  _id?: string;
  code: string;
  name: string;
  unitId: string;
  role: "employee" | "hod" | "hr" | "admin";
  isHOD?: boolean;
  isPanelJudge?: boolean;
  isAdmin?: boolean;
  gender?: string;
  designation?: string;
  email?: string;
  location?: string;
}

export interface HrViewProps {
  cycle: Cycle;
  commit: (next: Cycle) => void;
  points: PointsState;
  setPoints: React.Dispatch<React.SetStateAction<PointsState>>;
  monthLabel: string;
  brand: Branding;
  setBrand: React.Dispatch<React.SetStateAction<Branding>>;
  month?: string;
  setMonth?: (m: string) => void;
  monthOptions?: { value: string; label: string }[];
  annualYear?: string;
  activeAnnualYear?: string;
  annualYearOptions?: string[];
  onSelectAnnualYear?: (year: string) => void;
  onEnableAnnualYearEverywhere?: (year: string) => Promise<void>;
  onNavigateToEmployees?: () => void;
  onNavigateToApplied?: () => void;
  onNavigateToHistory?: () => void;
  onNavigateToEndorse?: () => void;
}

export const HrView: React.FC<HrViewProps> = ({
  cycle,
  commit,
  points,
  setPoints,
  monthLabel,
  brand,
  setBrand,
  month,
  setMonth,
  monthOptions,
  annualYear = "2026",
  activeAnnualYear = "2026",
  annualYearOptions = ["2026", "2027", "2028"],
  onSelectAnnualYear,
  onEnableAnnualYearEverywhere,
  onNavigateToEmployees,
  onNavigateToApplied,
  onNavigateToHistory,
  onNavigateToEndorse,
}) => {
  const [logoDraft, setLogoDraft] = useState(brand.logoUrl || "");
  const [logoSaved, setLogoSaved] = useState(false);
  const [enablingAnnualYear, setEnablingAnnualYear] = useState(false);
  const isAnnual = isAnnualCycle(cycle);
  const panelSize = getPanelSizeForCycle(isAnnual);
  const panelJudges = useMemo(
    () => normalizeJudges(cycle.judges, isAnnual),
    [cycle.judges, isAnnual]
  );

  // Employee data for HOD & Judge resolution
  const [allEmployees, setAllEmployees] = useState<EmployeeRecord[]>([]);
  const [empLoading, setEmpLoading] = useState(false);

  const hodsList = useMemo(() => {
    const hodsOnly = allEmployees.filter((e) => e.isHOD || e.role === "hod");
    const source = hodsOnly.length > 0 ? hodsOnly : allEmployees;
    return source.map((e) => ({
      code: e.code,
      name: e.name,
      unitId: e.unitId,
      role: e.role,
      isPanelJudge: e.isPanelJudge,
    }));
  }, [allEmployees]);

  // Quick HOD Assignment Modal States
  const [assignHodUnitId, setAssignHodUnitId] = useState<string | null>(null);
  const [assignHodEmpCode, setAssignHodEmpCode] = useState<string>("");
  const [assignHodSearch, setAssignHodSearch] = useState<string>("");
  const [assignHodPassword, setAssignHodPassword] = useState<string>("");
  const [assignHodError, setAssignHodError] = useState<string | null>(null);
  const [assignHodSaving, setAssignHodSaving] = useState<boolean>(false);
  const [assignHodSuccess, setAssignHodSuccess] = useState<string | null>(null);

  const handleAssignHodSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignHodUnitId || !assignHodEmpCode) {
      setAssignHodError("Please select an employee to assign as HOD.");
      return;
    }
    if (!assignHodPassword.trim()) {
      setAssignHodError("Admin password is required to save changes.");
      return;
    }

    setAssignHodSaving(true);
    setAssignHodError(null);

    const targetEmp = allEmployees.find((emp) => emp.code === assignHodEmpCode);

    try {
      const res = await fetch("/api/employees", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: assignHodEmpCode,
          unitId: assignHodUnitId,
          isHOD: true,
          adminPassword: assignHodPassword.trim(),
        }),
      });

      const data = await res.json();
      setAssignHodSaving(false);

      if (!res.ok) {
        setAssignHodError(data.error || "Failed to assign HOD.");
      } else {
        const unitName = unitById(assignHodUnitId)?.name || assignHodUnitId;
        setAssignHodSuccess(`${targetEmp?.name || assignHodEmpCode} assigned as HOD for ${unitName}!`);
        fetchEmployees();
        setTimeout(() => {
          setAssignHodUnitId(null);
          setAssignHodEmpCode("");
          setAssignHodPassword("");
          setAssignHodSuccess(null);
        }, 1200);
      }
    } catch (err) {
      setAssignHodSaving(false);
      setAssignHodError("Network error while assigning HOD.");
    }
  };

  const fetchEmployees = async () => {
    setEmpLoading(true);
    try {
      const res = await fetch("/api/employees?t=" + Date.now());
      if (res.ok) {
        const data = await res.json();
        setAllEmployees(data.employees || []);
      }
    } catch (e) {
      /* ignore */
    } finally {
      setEmpLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  // Stage & Winner Password Verification Modal States
  const [stageAuthAction, setStageAuthAction] = useState<
    | { type: "change_stage"; targetStage: string; title: string; warning?: string | null }
    | { type: "announce_winner"; title: string; warning?: string | null }
    | null
  >(null);
  const [stageAuthPassword, setStageAuthPassword] = useState("");
  const [stageAuthError, setStageAuthError] = useState<string | null>(null);
  const [stageAuthSubmitting, setStageAuthSubmitting] = useState(false);
  const [stageSuccessMsg, setStageSuccessMsg] = useState<string | null>(null);

  const handleStageChangeClick = (targetStage: string) => {
    if (targetStage === cycle.stage) return;

    let title = "Change Cycle Stage";
    let warning: string | null = null;

    if (targetStage === "validation") {
      title = "Advance Cycle Stage to HOD Validation";
      warning = "Advancing to HOD Validation will close the self-nomination submission window. Employees will no longer be able to submit new self-nominations, and HODs will be unlocked to review and endorse nominees.";
    } else if (targetStage === "judging") {
      title = "Open Panel Scoring Stage";
      warning = "Opening Panel Scoring will lock HOD validation & endorsements. Panel judges will be able to log in and score endorsed nominations.";
    } else if (targetStage === "nomination") {
      title = "Revert Cycle Stage to Nominations";
      warning = "Reverting to Nominations will re-open self-nomination submissions for employees and allow editing citations.";
    } else if (targetStage === "announced") {
      title = "Declare Winners & Publish Results";
      warning = "Declaring winners will finalize the award cycle and publish public leaderboard results.";
    }

    setStageAuthAction({
      type: "change_stage",
      targetStage,
      title,
      warning,
    });
    setStageAuthPassword("");
    setStageAuthError(null);
  };

  const handleAnnounceClick = () => {
    setStageAuthAction({
      type: "announce_winner",
      title: "Declare Winners & Publish Results",
      warning: "Declaring winners will finalize the award cycle and publish public leaderboard results.",
    });
    setStageAuthPassword("");
    setStageAuthError(null);
  };

  const handleRevertDeclaredResultClick = (targetStage = "judging") => {
    setStageAuthAction({
      type: "change_stage",
      targetStage,
      title: "Revert Declared Result to Normal",
      warning:
        "Reverting declared results will unpublish official winners from the public leaderboard and results view, return the cycle to normal evaluation (Panel Scoring / Judging), and roll back all LSIP ledger points recorded for this month.",
    });
    setStageAuthPassword("");
    setStageAuthError(null);
  };

  const executeStageAuthAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stageAuthAction || !stageAuthPassword.trim()) {
      setStageAuthError("Admin password is required.");
      return;
    }

    setStageAuthSubmitting(true);
    setStageAuthError(null);

    try {
      const response = await fetch("/api/auth/verify-admin-pass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminPassword: stageAuthPassword.trim() }),
      });

      const data = await response.json();
      setStageAuthSubmitting(false);

      if (!response.ok) {
        setStageAuthError(data.error || "Incorrect Admin Password or authorization error.");
      } else {
        const action = stageAuthAction;
        setStageAuthAction(null);

        if (action.type === "change_stage") {
          // When reverting FROM announced to any other stage, clear LSIP points for this cycle month (Monthly only)
          if (!isAnnual && cycle.stage === "announced" && action.targetStage !== "announced") {
            const cleanedPoints = { ...points };
            Object.keys(cleanedPoints).forEach((empCode) => {
              const rec = cleanedPoints[empCode];
              if (!rec) return;
              const winsForMonth = rec.wins.filter((w) => w.month === cycle.month);
              if (winsForMonth.length > 0) {
                // Subtract points that were added for this month
                const monthPoints = winsForMonth.reduce((sum, w) => sum + (w.score || 0), 0);
                rec.points = Math.round((rec.points - monthPoints) * 10) / 10;
                rec.wins = rec.wins.filter((w) => w.month !== cycle.month);
                // Remove employee record entirely if no wins remain
                if (rec.wins.length === 0) {
                  delete cleanedPoints[empCode];
                }
              }
            });
            setPoints(cleanedPoints);
            try {
              await savePoints(cleanedPoints);
            } catch (e) {
              /* ignore */
            }
          }
          commit({ ...cycle, stage: action.targetStage, announcedAt: action.targetStage === "announced" ? cycle.announcedAt : null });
          if (cycle.stage === "announced" && action.targetStage !== "announced") {
            setStageSuccessMsg("Declared results successfully reverted! Cycle returned to normal evaluation stage and LSIP points were rolled back.");
            setTimeout(() => setStageSuccessMsg(null), 6000);
          } else {
            setStageSuccessMsg(`Cycle stage updated to "${action.targetStage}".`);
            setTimeout(() => setStageSuccessMsg(null), 6000);
          }
        } else if (action.type === "announce_winner") {
          await announce();
          setStageSuccessMsg("Winners officially declared and published! Public leaderboard is now live.");
          setTimeout(() => setStageSuccessMsg(null), 6000);
        }
      }
    } catch (err) {
      setStageAuthSubmitting(false);
      setStageAuthError("Network error while authorizing action.");
    }
  };

  const allUnits = useMemo(() => getDynamicUnits(allEmployees), [allEmployees]);



  const exportNominationsCsv = () => {
    const rows: string[][] = [
      [
        "Month",
        "Employee Code",
        "Employee Name",
        "Gender",
        "Department / Unit",
        "Location",
        "Target HOD",
        "Award Category",
        "Sub-Value / CFT Project",
        "MAFS Value",
        "HOD Endorsement Status",
        "Projects / Key Contribution",
        "Business Impact",
        "Submission Timestamp",
      ],
    ];

    (cycle?.nominations || []).forEach((n) => {
      const isEndorsed = Object.values(cycle.endorsed?.[n.unit] || {}).includes(n.id)
        ? "HOD Endorsed"
        : "Submitted / Pending";
      const unitName = unitById(n.unit)?.name || n.unit;
      const catName = catById(n.category)?.name || n.category;
      const subOrProject = n.projectName
        ? `Project: ${n.projectName}`
        : n.torchBearerValue || "";

      rows.push([
        cycle.month,
        n.code,
        n.name,
        n.gender || "",
        unitName,
        n.location || "",
        n.targetHod || "",
        catName,
        subOrProject,
        n.mafsValue || "",
        isEndorsed,
        (n.citation || "").replace(/"/g, '""'),
        (n.businessImpact || "").replace(/"/g, '""'),
        n.submittedAt ? new Date(n.submittedAt).toLocaleString("en-IN") : "",
      ]);
    });

    const csv = rows
      .map((r) => r.map((c) => `"${String(c ?? "")}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `All_Nominations_${cycle.month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };



  const saveLogo = async () => {
    const next = { ...brand, logoUrl: logoDraft.trim() };
    setBrand(next);
    setLogoSaved(false);
    try {
      await saveBranding(next);
      setLogoSaved(true);
    } catch (e) {
      setLogoSaved(false);
    }
  };

  const res = useMemo(() => results(cycle), [cycle]);
  const pool = endorsedList(cycle);
  const pending = cycle.nominations.filter((n) => n.validated === null).length;
  const timeline = getCycleTimeline(cycle);

  const updatePhaseTimeline = (
    phaseKey: keyof CycleTimeline,
    updates: Partial<PhaseTimeline>
  ) => {
    const currentTimeline = getCycleTimeline(cycle);
    const currentPhase = currentTimeline[phaseKey];
    const nextPhase: PhaseTimeline = { ...currentPhase, ...updates };
    if (updates.isExtended === false) {
      nextPhase.isExtended = false;
      delete (nextPhase as any).extendedUntil;
    }
    const nextTimeline: CycleTimeline = {
      ...currentTimeline,
      [phaseKey]: nextPhase,
    };
    const nextStage = isAnnual && cycle.stage !== "announced"
      ? (getAutoStageFromTimeline({ ...cycle, timeline: nextTimeline }) || cycle.stage)
      : cycle.stage;
    commit({
      ...cycle,
      stage: nextStage,
      timeline: nextTimeline,
    });
  };

  const extendPhaseByDays = (phaseKey: keyof CycleTimeline, days: number) => {
    const currentTimeline = getCycleTimeline(cycle);
    const currentPhase = currentTimeline[phaseKey];
    const baseEnd = getEffectiveEndDate(currentPhase);
    const today = new Date().toISOString().slice(0, 10);
    // If the current end date is already in the past, extend from today instead
    // so the admin can reopen a phase that has expired
    const effectiveBase = today > baseEnd ? today : baseEnd;
    const nextEnd = addDaysToDateStr(effectiveBase, days);
    updatePhaseTimeline(phaseKey, {
      isExtended: true,
      extendedUntil: nextEnd,
    });
  };

  const resetPhaseExtension = (phaseKey: keyof CycleTimeline) => {
    updatePhaseTimeline(phaseKey, {
      isExtended: false,
      extendedUntil: undefined,
    });
  };

  const setJudge = async (slotId: string, empCode: string) => {
    const nextJudges = panelJudges.map((j) => {
      if (j.id !== slotId) return j;
      const matchHod = allEmployees.find((h) => h.code === empCode);
      return {
        ...j,
        code: empCode,
        name: matchHod ? matchHod.name : "",
      };
    });

    commit({
      ...cycle,
      judges: nextJudges,
    });

    try {
      await fetch("/api/employees/panel", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ judges: nextJudges }),
      });
      fetchEmployees();
    } catch (e) {
      /* ignore */
    }
  };

  const announce = async () => {
    if (!isAnnual) {
      const allScored = res
        .flatMap((r) => r.ranked)
        .filter((w) => w && w.nom && w.avg !== null && w.count > 0);
      const next = { ...points };
      allScored.forEach((w) => {
        const k = w.nom.code;
        const scoreVal = Math.round(w.avg! * 10) / 10;
        const isWinner = res.some((r) => {
          const catWinners = r.winners || getTopWinners(r.ranked);
          return catWinners.some((cw) => cw.nom.id === w.nom.id);
        });

        next[k] = next[k] || {
          name: w.nom.name,
          unit: w.nom.unit,
          points: 0,
          wins: [],
        };
        const existingWin = next[k].wins.find(
          (win) => win.month === cycle.month && win.category === w.nom.category
        );
        if (existingWin) {
          existingWin.score = scoreVal;
          existingWin.isWinner = isWinner;
        } else {
          next[k].points = Math.round((next[k].points + scoreVal) * 10) / 10;
          next[k].wins.push({
            month: cycle.month,
            category: w.nom.category,
            score: scoreVal,
            isWinner,
          });
        }
      });
      setPoints(next);
      try {
        await savePoints(next);
      } catch (e) {
        /* ignore */
      }
    }
    commit({
      ...cycle,
      stage: "announced",
      announcedAt: new Date().toISOString(),
    });
  };

  const syncLedgerFromCurrentCycle = async () => {
    const confirmed = window.confirm(
      `Sync panel scores from ${cycle.month} into the Annual LSIP Ledger?\n\nThis will permanently record each evaluated employee's panel score for this cycle. If scores already exist for this month they will be skipped.`
    );
    if (!confirmed) return;
    const allScored = res
      .flatMap((r) => r.ranked)
      .filter((w) => w && w.nom && w.avg !== null && w.count > 0);

    const next = { ...points };
    let addedCount = 0;
    allScored.forEach((w) => {
      const k = w.nom.code;
      const scoreVal = Math.round(w.avg! * 10) / 10;
      const isWinner = res.some((r) => {
        const catWinners = r.winners || getTopWinners(r.ranked);
        return catWinners.some((cw) => cw.nom.id === w.nom.id);
      });

      next[k] = next[k] || {
        name: w.nom.name,
        unit: w.nom.unit,
        points: 0,
        wins: [],
      };
      const existingWin = next[k].wins.find(
        (win) => win.month === cycle.month && win.category === w.nom.category
      );
      if (existingWin) {
        existingWin.score = scoreVal;
        existingWin.isWinner = isWinner;
      } else {
        next[k].points = Math.round((next[k].points + scoreVal) * 10) / 10;
        next[k].wins.push({
          month: cycle.month,
          category: w.nom.category,
          score: scoreVal,
          isWinner,
        });
        addedCount++;
      }
    });

    setPoints(next);
    try {
      await savePoints(next);
    } catch (e) {
      /* ignore */
    }
    alert(
      addedCount > 0
        ? `Successfully recorded ${addedCount} employee score(s) into Annual LSIP Ledger!`
        : "Annual LSIP Ledger is already up to date with scores for this month."
    );
  };

  const exportCsv = () => {
    const rows: string[][] = [
      [
        "Month",
        "Category",
        "Gender",
        "Employee",
        "Code",
        "Department",
        ...(isAnnual
          ? [
              "Panel 1 - Judge 1",
              "Panel 1 - Judge 2",
              "Panel 1 - Judge 3",
              "Panel 2 - Judge 1",
              "Panel 2 - Judge 2",
              "Panel 2 - Judge 3",
            ]
          : ["Judge 1", "Judge 2", "Judge 3"]),
        "Panel average",
        "Result",
      ],
    ];
    res.forEach((r) => {
      const catWinners = r.winners || getTopWinners(r.ranked);
      const winnerNomIds = new Set(catWinners.map((w) => w.nom.id));
      const hasTie = catWinners.length > 1;

      r.ranked.forEach((x) => {
        const scoreTargetKey = x.projectName ? getCftScoreKey(x.projectName) : x.nom.id;
        const s = cycle.scores[scoreTargetKey] || cycle.scores[x.nom.id] || {};
        const isWinner = winnerNomIds.has(x.nom.id);
        const resultLabel = isWinner
          ? (hasTie ? "Winner (Tie)" : "Winner")
          : "";
        const uniqueCft = x.projectName
          ? (x.cftUniqueMembers || getCftUniqueParticipants(x.teamMembers || [x.nom]))
          : [];
        const displayName = x.projectName
          ? `${x.projectName} (${uniqueCft.map((m) => m.name).join(", ")})`
          : x.nom.name;
        const displayCode = x.projectName
          ? uniqueCft.map((m) => m.code || "Non-DB").join(", ")
          : x.nom.code;

        rows.push([
          cycle.month,
          r.category.name,
          r.slotLabel || x.nom.gender || "",
          displayName,
          displayCode,
          unitById(x.nom.unit)?.name || x.nom.unit,
          ...panelJudges.map((j) => String(s[j.id] ?? "")),
          x.avg === null ? "" : x.avg.toFixed(2),
          resultLabel,
        ]);
      });
    });
    const csv = rows
      .map((r) => r.map((c) => `"${String(c ?? "")}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `RR-${cycle.month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportAnnualLedgerCsv = () => {
    const rows: string[][] = [
      [
        "Employee Code",
        "Employee Name",
        "Department / Unit",
        "Monthly Wins Count",
        "Cumulative Monthly Panel Points",
        "LSIP 50% Weightage Score",
        "Winning Month(s) & Categories",
      ],
    ];

    Object.entries(points).forEach(([code, record]) => {
      const unitName = unitById(record.unit)?.name || record.unit;
      const winningWins = record.wins?.filter((w) => w.isWinner) || [];
      const winsCount = winningWins.length;
      const cumulativePoints = record.points || 0;
      const lsipWeightageScore = (cumulativePoints * 0.5).toFixed(1);
      const winsHistory = winningWins
        .map((w) => `${w.month}: ${catById(w.category)?.name || w.category}`)
        .join(" | ");

      rows.push([
        code,
        record.name,
        unitName,
        String(winsCount),
        String(cumulativePoints),
        lsipWeightageScore,
        winsHistory || "None",
      ]);
    });

    const csv = rows
      .map((r) => r.map((c) => `"${String(c ?? "")}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `Annual_LSIP_RR_Ledger.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Banner */}
      <div className="rounded-2xl border border-blue-900/10 bg-gradient-to-r from-[#0A2540] via-[#0F355C] to-[#0A2540] p-4 sm:p-5 lg:p-6 text-white shadow-xl relative overflow-hidden transition-all duration-200">
        <div className="absolute right-0 top-0 -mt-10 -mr-10 h-40 w-40 sm:h-56 sm:w-56 rounded-full bg-sky-500/10 blur-3xl pointer-events-none" />
        <div className="absolute left-1/3 bottom-0 -mb-10 h-28 w-28 sm:h-36 sm:w-36 rounded-full bg-blue-400/10 blur-2xl pointer-events-none" />

        <div className="relative z-10 flex flex-col 2xl:flex-row 2xl:items-center justify-between gap-3.5 2xl:gap-6">
          <div className="space-y-1 sm:space-y-1.5 max-w-2xl min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-300/30 bg-sky-400/10 px-2.5 py-0.5 text-[10px] sm:text-xs font-bold uppercase tracking-wider text-sky-200 backdrop-blur-md">
              <Sparkles size={11} className="text-sky-300 shrink-0" />
              <span className="truncate">MAHLE ANAND Filter System HR Admin Console</span>
            </div>
            <h1 className="text-lg sm:text-xl md:text-2xl font-black tracking-tight text-white leading-tight">
              HR Recognition Management &amp; System Controls
            </h1>
            <p className="text-xs text-sky-100/80 leading-normal max-w-2xl line-clamp-2 2xl:line-clamp-none">
              Control active cycle stages, extend nomination deadlines, assign panel judges, declare monthly winners, and manage department HODs.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 shrink-0 pt-2.5 2xl:pt-0 border-t border-white/10 2xl:border-t-0">
            {onNavigateToEmployees && (
              <button
                onClick={onNavigateToEmployees}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-400/20 border border-sky-300/30 px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-sky-200 hover:bg-sky-400/30 active:scale-95 transition-all cursor-pointer shadow-xs whitespace-nowrap"
                title="Open Employee Directory & User Administration"
              >
                <Users size={13} className="shrink-0" />
                <span><span className="hidden sm:inline">Employee </span>Directory</span>
              </button>
            )}
            <button
              onClick={exportNominationsCsv}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 border border-white/20 px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-white hover:bg-white/20 active:scale-95 transition-all shadow-xs whitespace-nowrap"
              title="Export complete list of all company nominations with citations"
            >
              <FileText size={13} className="shrink-0" />
              <span><span className="hidden sm:inline">Export </span>Nominations CSV</span>
            </button>
            <button
              onClick={exportCsv}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 border border-white/20 px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-white hover:bg-white/20 active:scale-95 transition-all shadow-xs whitespace-nowrap"
              title="Export cycle CSV"
            >
              <Download size={13} className="shrink-0" />
              <span><span className="hidden sm:inline">Export </span>Cycle CSV</span>
            </button>
            <button
              onClick={exportAnnualLedgerCsv}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 text-amber-950 px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-bold uppercase tracking-wider shadow-md hover:bg-amber-300 active:scale-95 transition-all whitespace-nowrap"
              title="Export LSIP Ledger CSV"
            >
              <Trophy size={13} className="shrink-0" />
              <span><span className="hidden sm:inline">Export </span>LSIP Ledger</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Admin Stage Controls & Metric Summary Cards */}
      <Card className="p-4 sm:p-5 border border-blue-900/10 shadow-sm bg-white space-y-3.5">
        {stageSuccessMsg && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-900 animate-in fade-in">
            <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
            <span>{stageSuccessMsg}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-900/10 pb-4">
          <div className="space-y-2">
            {isAnnual ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-extrabold uppercase tracking-wider text-blue-950 flex items-center gap-1.5">
                  <Calendar size={14} className="text-amber-600" />
                  Annual Cycle Year:
                </span>
                {onSelectAnnualYear ? (
                  <select
                    value={annualYear}
                    onChange={(e) => onSelectAnnualYear(e.target.value)}
                    className="rounded-xl border border-amber-300 bg-amber-50/80 px-3 py-1.5 text-xs font-bold text-amber-950 shadow-xs outline-none focus:border-amber-600 cursor-pointer transition"
                  >
                    {annualYearOptions.map((yr) => (
                      <option key={yr} value={yr}>
                        Annual {yr} {yr === activeAnnualYear ? "(Live Everywhere)" : ""}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-950">
                    {formatCycleLabel(cycle.month)} (Once a Year)
                  </span>
                )}

                {annualYear === activeAnnualYear ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 border border-emerald-300 px-2.5 py-1 text-[11px] font-bold text-emerald-900">
                    <CheckCircle2 size={12} className="text-emerald-700" /> Active Everywhere ({activeAnnualYear})
                  </span>
                ) : (
                  onEnableAnnualYearEverywhere && (
                    <button
                      type="button"
                      disabled={enablingAnnualYear}
                      onClick={async () => {
                        setEnablingAnnualYear(true);
                        try {
                          await onEnableAnnualYearEverywhere(annualYear);
                          setStageSuccessMsg(`Annual ${annualYear} is now enabled everywhere for all users!`);
                          setTimeout(() => setStageSuccessMsg(null), 6000);
                        } catch (e: unknown) {
                          alert(e instanceof Error ? e.message : "Failed to enable Annual year.");
                        } finally {
                          setEnablingAnnualYear(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-amber-950 px-3 py-1.5 text-xs font-extrabold shadow-xs active:scale-95 transition cursor-pointer disabled:opacity-50"
                      title={`Switch all employees, HODs, judges, and results to Annual ${annualYear}`}
                    >
                      <CheckCircle2 size={13} />
                      <span>
                        {enablingAnnualYear
                          ? `Enabling ${annualYear}…`
                          : `Enable Annual ${annualYear} Everywhere`}
                      </span>
                    </button>
                  )
                )}

                {annualYear !== activeAnnualYear && (
                  <span className="text-[11px] font-semibold text-amber-800">
                    Preview only — users currently see Annual {activeAnnualYear}
                  </span>
                )}
              </div>
            ) : month && setMonth && monthOptions ? (
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-extrabold uppercase tracking-wider text-blue-950 flex items-center gap-1.5">
                  <Calendar size={14} className="text-blue-700" />
                  Target Cycle Month:
                </span>
                <select
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  className="rounded-xl border border-blue-900/20 bg-blue-50/70 px-3 py-1.5 text-xs font-bold text-blue-950 shadow-xs outline-none focus:border-blue-700 focus:bg-white cursor-pointer transition"
                >
                  {monthOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {cycle.stage === "announced" ? (
              <>
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 shadow-xs">
                  <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
                  <span>Winners Declared &amp; Published</span>
                  {cycle.announcedAt && (
                    <span className="text-[10px] font-normal text-emerald-700 hidden sm:inline">
                      • {new Date(cycle.announcedAt).toLocaleDateString("en-IN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  )}
                </div>

                <button
                  onClick={() => handleRevertDeclaredResultClick("judging")}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-rose-800 shadow-xs hover:bg-rose-100 active:scale-95 transition"
                  title="Revert declared results and return cycle back to normal evaluation stage"
                >
                  <RotateCcw size={15} className="text-rose-600" />
                  Revert Declared Result
                </button>
              </>
            ) : (
              <button
                onClick={handleAnnounceClick}
                disabled={pool.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-amber-950 shadow-md hover:bg-amber-400 disabled:opacity-50 active:scale-95 transition"
                title={pool.length === 0 ? "Cannot declare winners with 0 endorsed candidates" : "Declare official winners and publish results"}
              >
                <Trophy size={15} /> Declare Winners <ChevronRight size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Cycle Stage Pipeline Stepper */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1 flex items-center gap-1">
              <Sliders size={13} /> Active Stage:
            </span>
            {STAGES.map((stg, idx) => {
              const isCurrent = cycle.stage === stg.id;
              return (
                <button
                  key={stg.id}
                  onClick={() => {
                    if (cycle.stage === "announced" && stg.id !== "announced") {
                      handleRevertDeclaredResultClick(stg.id);
                    } else {
                      handleStageChangeClick(stg.id);
                    }
                  }}
                  disabled={isCurrent}
                  title={isCurrent ? "Current active cycle stage" : `Click to transition cycle stage to ${stg.label}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                    isCurrent
                      ? stg.id === "announced"
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "bg-[#0A2540] text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  <span>{idx + 1}. {stg.label}</span>
                  {isCurrent && <span className="text-[10px] opacity-80">(Active)</span>}
                </button>
              );
            })}
          </div>
          {cycle.stage === "announced" && (
            <span className="text-xs text-rose-700 font-semibold flex items-center gap-1">
              <RotateCcw size={12} /> Results are live — Click &quot;Revert Declared Result&quot; to return to normal
            </span>
          )}
        </div>

        {/* 4 Summary Metric Cards */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-1">
            <div className="flex items-center justify-between text-indigo-900/70">
              <span className="text-[11px] font-bold uppercase tracking-wider">Total Applied</span>
              <ClipboardList size={18} className="text-indigo-600" />
            </div>
            <p className="text-2xl font-black text-blue-950">{cycle.nominations.length}</p>
            <span className="text-[11px] text-indigo-700 font-medium">Applied Nominations</span>
          </div>

          <div
            onClick={onNavigateToEndorse}
            className={`rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-1 transition ${
              onNavigateToEndorse ? "cursor-pointer hover:bg-emerald-100/70 hover:border-emerald-300 shadow-2xs" : ""
            }`}
            title={onNavigateToEndorse ? "Click to view and manage HOD Endorsements" : undefined}
          >
            <div className="flex items-center justify-between text-emerald-900/70">
              <span className="text-[11px] font-bold uppercase tracking-wider">HOD Endorsed</span>
              <ShieldCheck size={18} className="text-emerald-600" />
            </div>
            <p className="text-2xl font-black text-blue-950">{pool.length}</p>
            <div className="flex items-center justify-between text-[11px] text-emerald-700 font-medium">
              <span>Endorsed Candidates</span>
              {onNavigateToEndorse && (
                <span className="inline-flex items-center gap-0.5 font-bold hover:underline">
                  Manage <ChevronRight size={12} />
                </span>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-1">
            <div className="flex items-center justify-between text-amber-900/70">
              <span className="text-[11px] font-bold uppercase tracking-wider">Pending HR Review</span>
              <Clock size={18} className="text-amber-600" />
            </div>
            <p className="text-2xl font-black text-blue-950">{pending}</p>
            <span className="text-[11px] text-amber-700 font-medium">Awaiting Validation</span>
          </div>

          <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-4 space-y-1">
            <div className="flex items-center justify-between text-sky-900/70">
              <span className="text-[11px] font-bold uppercase tracking-wider">Panel Scores</span>
              <Scale size={18} className="text-sky-600" />
            </div>
            <p className="text-2xl font-black text-blue-950">
              {res.flatMap((r) => r.ranked).reduce((a, x) => a + x.count, 0)}
              <span className="text-sm text-slate-400 font-semibold">
                {" "}/ {res.flatMap((r) => r.ranked).length * panelSize}
              </span>
            </p>
            <span className="text-[11px] text-sky-700 font-medium">Panel Votes Submitted</span>
          </div>
        </div>
      </Card>



      {/* 4. Admin Timeline & Date Extension Management */}
      <Card className="p-6 border border-blue-900/10 shadow-sm bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-900/10 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Calendar size={18} className="text-blue-700" />
              <h3 className="text-base font-bold text-blue-950">
                Timeline &amp; Date Extension Controls for {monthLabel}
              </h3>
            </div>
            <p className="mt-1 text-xs text-blue-900/60">
              Set start and end dates for self-nomination, HOD endorsements, and panel scoring. Extend deadlines anytime.
            </p>
          </div>
          <Pill tone="good">Admin Access Enabled</Pill>
        </div>

        <div className="mt-5 space-y-4">
          {(
            [
              {
                key: "nomination",
                title: "1. Self-Nomination Timeline",
                desc: "Window for employees to submit self-nominations.",
                phase: timeline.nomination,
              },
              {
                key: "hodEndorsement",
                title: "2. HOD Endorsement Timeline",
                desc: "Window for HODs to endorse candidates for their department.",
                phase: timeline.hodEndorsement,
              },
              {
                key: "panelScoring",
                title: "3. Panel Scoring Timeline",
                desc: "Window for assigned HOD panel judges to enter candidate scores.",
                phase: timeline.panelScoring,
              },
            ] as const
          ).map(({ key, title, desc, phase }) => {
            const effectiveEnd = getEffectiveEndDate(phase);
            const isClosed = Boolean(phase.isClosed);
            return (
              <div
                key={key}
                className={`rounded-2xl border p-5 transition ${
                  isClosed
                    ? "border-rose-300 bg-rose-50/50 shadow-xs"
                    : phase.isExtended
                    ? "border-amber-400/80 bg-amber-50/60 shadow-xs"
                    : "border-blue-900/10 bg-slate-50/40"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-extrabold text-blue-950 uppercase tracking-wider flex items-center gap-2 flex-wrap">
                      {title}
                      {isClosed ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 border border-rose-300 px-2.5 py-0.5 text-[10px] font-bold text-rose-900">
                          <Lock size={11} /> MANUALLY CLOSED
                        </span>
                      ) : phase.isExtended ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 border border-amber-300 px-2.5 py-0.5 text-[10px] font-bold text-amber-900">
                          <Clock size={11} /> EXTENDED
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-300 px-2.5 py-0.5 text-[10px] font-bold text-emerald-900">
                          <CheckCircle2 size={11} /> ACTIVE
                        </span>
                      )}
                    </h4>
                    <p className="mt-1 text-xs text-blue-900/60">{desc}</p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`font-mono text-xs font-bold px-3 py-1 rounded-lg border ${
                        isClosed
                          ? "bg-rose-100 border-rose-300 text-rose-900"
                          : "bg-white border-blue-900/10 text-blue-950"
                      }`}
                    >
                      {isClosed
                        ? "Window Status: Closed Manually by Admin"
                        : `Active: ${formatDatePretty(phase.startDate)} – ${formatDatePretty(effectiveEnd)}`}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-end gap-3 pt-3 border-t border-blue-900/5">
                  <div className="w-36">
                    <Label>Start Date</Label>
                    <input
                      type="date"
                      value={phase.startDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
                          updatePhaseTimeline(key, { startDate: val });
                        }
                      }}
                      className={inputCls}
                    />
                  </div>

                  <div className="w-36">
                    <Label>{phase.isExtended ? "Extended Until" : "End Date"}</Label>
                    <input
                      type="date"
                      value={effectiveEnd}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return;
                        if (phase.isExtended) {
                          updatePhaseTimeline(key, { isExtended: true, extendedUntil: val });
                        } else {
                          updatePhaseTimeline(key, { endDate: val });
                        }
                      }}
                      className={`${inputCls} ${phase.isExtended ? "border-amber-500 font-semibold text-amber-950 bg-amber-50" : ""}`}
                    />
                  </div>

                  {/* Manual Close / Reopen Toggle Button */}
                  <div>
                    <Label>Window Access</Label>
                    {isClosed ? (
                      <button
                        type="button"
                        onClick={() => updatePhaseTimeline(key, { isClosed: false })}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition shadow-2xs active:scale-95"
                        title="Reopen this timeline window for submissions"
                      >
                        <CheckCircle2 size={13} /> Reopen Window
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => updatePhaseTimeline(key, { isClosed: true })}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-900 hover:bg-rose-100 hover:border-rose-400 transition shadow-2xs active:scale-95"
                        title="Close this timeline window immediately"
                      >
                        <Lock size={13} className="text-rose-700" /> Close Window Now
                      </button>
                    )}
                  </div>

                  {/* Date Extension Buttons */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-blue-900/60 mr-1">Extend Deadline:</span>
                    <button
                      type="button"
                      onClick={() => extendPhaseByDays(key, 1)}
                      className="inline-flex items-center gap-1 rounded-xl border border-blue-900/20 bg-white px-3 py-2 text-xs font-bold text-blue-950 hover:bg-blue-800 hover:text-white transition shadow-2xs active:scale-95"
                    >
                      <Plus size={12} /> 1 Day
                    </button>
                    <button
                      type="button"
                      onClick={() => extendPhaseByDays(key, 3)}
                      className="inline-flex items-center gap-1 rounded-xl border border-blue-900/20 bg-white px-3 py-2 text-xs font-bold text-blue-950 hover:bg-blue-800 hover:text-white transition shadow-2xs active:scale-95"
                    >
                      <Plus size={12} /> 3 Days
                    </button>
                    <button
                      type="button"
                      onClick={() => extendPhaseByDays(key, 7)}
                      className="inline-flex items-center gap-1 rounded-xl border border-blue-900/20 bg-white px-3 py-2 text-xs font-bold text-blue-950 hover:bg-blue-800 hover:text-white transition shadow-2xs active:scale-95"
                    >
                      <Plus size={12} /> 7 Days
                    </button>

                    {phase.isExtended && (
                      <button
                        type="button"
                        onClick={() => resetPhaseExtension(key)}
                        className="inline-flex items-center gap-1 rounded-xl border border-amber-600/40 bg-amber-100 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-200 transition shadow-2xs active:scale-95"
                        title="Reset extension to standard end date"
                      >
                        <RotateCcw size={12} /> Reset Extension
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* HOD Management by Department */}
      <Card className="p-6 border border-blue-900/10 shadow-sm bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-900/10 pb-4">
          <div>
            <h3 className="text-base font-bold text-blue-950 flex items-center gap-2">
              <ShieldCheck size={18} className="text-blue-700" />
              HOD Management — Assign Heads of Department
            </h3>
            <p className="mt-1 text-xs text-blue-900/60">
              Each department can have <strong>only one HOD</strong>. Select any department below to assign or change its Head of Department.
            </p>
          </div>
          <Pill tone="good">1 HOD Per Dept Enforced</Pill>
        </div>

        <div className="mt-5 overflow-x-auto rounded-xl border border-blue-900/10">
          <table className="w-full text-xs">
            <thead className="bg-blue-900/5 text-blue-900/70 font-bold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-4 py-3 text-left">Department / Unit</th>
                <th className="px-4 py-3 text-left">Current HOD</th>
                <th className="px-4 py-3 text-left">Emp Code</th>
                <th className="px-4 py-3 text-left">Designation</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-900/10 bg-white">
              {allUnits.map((unit) => {
                const currentHod = allEmployees.find(
                  (e) => (e.unitId || "").trim().toLowerCase() === unit.id.toLowerCase() && (e.isHOD || e.role === "hod")
                );

                return (
                  <tr key={unit.id} className="hover:bg-blue-50/40 transition">
                    <td className="px-4 py-3">
                      <span className="font-bold text-blue-950">{unit.name}</span>
                    </td>
                    <td className="px-4 py-3 font-medium text-blue-950">
                      {currentHod ? (
                        <div className="flex items-center gap-2">
                          <div className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-950 text-[10px] font-extrabold text-white">
                            {currentHod.name.charAt(0)}
                          </div>
                          <span>{currentHod.name}</span>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 border border-amber-200">
                          <AlertTriangle size={12} /> No HOD Assigned
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-blue-900/70">
                      {currentHod?.code || "—"}
                    </td>
                    <td className="px-4 py-3 text-blue-900/60">
                      {currentHod?.designation || "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          setAssignHodUnitId(unit.id);
                          setAssignHodEmpCode(currentHod?.code || "");
                          setAssignHodSearch("");
                          setAssignHodPassword("");
                          setAssignHodError(null);
                          setAssignHodSuccess(null);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition active:scale-95 shadow-2xs ${
                          currentHod
                            ? "border-blue-900/20 bg-white text-blue-900 hover:bg-blue-50"
                            : "border-blue-700 bg-blue-900 text-white hover:bg-blue-800"
                        }`}
                      >
                        {currentHod ? (
                          <>
                            <Edit3 size={13} /> Change HOD
                          </>
                        ) : (
                          <>
                            <UserPlus size={13} /> Assign HOD
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* 4. Panel 1 (Preserved) & Panel 2 (Annual Only) Judge Selection */}
      {[
        {
          id: "panel1",
          title: isAnnual
            ? `Panel 1 — HOD Judging Panel Selection for ${monthLabel}`
            : `HOD Judging Panel Selection for ${monthLabel}`,
          desc: isAnnual
            ? "Primary 3-judge panel (preserved). Existing Panel 1 appointments and scores stay intact."
            : "Select 3 registered HODs to serve on the monthly Panel Scoring Committee. Appointed judges gain access to the Panel Scoring page.",
          pill: isAnnual ? "Panel 1 · Max 3 HOD Judges" : "Max 3 HOD Judges Allowed",
          slots: isAnnual ? panelJudges.slice(0, 3) : panelJudges,
          slotPrefix: isAnnual ? "Panel 1 · HOD Judge" : "HOD Judge",
          cardCls: "p-6 border border-blue-900/10 shadow-sm bg-white",
          headerBorderCls: "border-blue-900/10",
          iconCls: "text-emerald-600",
        },
        ...(isAnnual
          ? [
              {
                id: "panel2",
                title: "Panel 2 — Additional HOD Judging Panel (Annual Only)",
                desc: "Assign up to 3 additional registered HODs in Panel 2. Scores from Panel 1 and Panel 2 average together into PanelScore for winner declaration.",
                pill: "Panel 2 · Max 3 HOD Judges",
                slots: panelJudges.slice(3, 6),
                slotPrefix: "Panel 2 · HOD Judge",
                cardCls: "p-6 border border-indigo-200/80 shadow-sm bg-gradient-to-br from-white via-white to-indigo-50/30",
                headerBorderCls: "border-indigo-900/10",
                iconCls: "text-indigo-600",
              },
            ]
          : []),
      ].map((panel) => (
        <Card key={panel.id} className={panel.cardCls}>
          <div className={`flex flex-wrap items-center justify-between gap-3 border-b ${panel.headerBorderCls} pb-4`}>
            <div>
              <h3 className="text-base font-bold text-blue-950 flex items-center gap-2">
                <Scale size={18} className={panel.iconCls} />
                {panel.title}
              </h3>
              <p className="mt-1 text-xs text-blue-900/60">{panel.desc}</p>
            </div>
            <Pill tone="good">{panel.pill}</Pill>
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {panel.slots.map((j, i) => (
              <Field key={j.id} label={`${panel.slotPrefix} ${i + 1} Appointment`}>
                <select
                  className={inputCls}
                  value={j.code || ""}
                  onChange={(e) => setJudge(j.id, e.target.value)}
                >
                  <option value="">Select Registered HOD</option>
                  {hodsList.map((h) => (
                    <option key={h.code} value={h.code}>
                      {`${h.name} — ${h.code} (${unitById(h.unitId)?.name || h.unitId})`}
                    </option>
                  ))}
                </select>
              </Field>
            ))}
          </div>
        </Card>
      ))}

      {/* 5. Live Standings & Results Preview */}
      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-bold tracking-tight text-blue-950 flex items-center gap-2">
            <Trophy size={18} className="text-amber-500" />
            {cycle.stage === "announced" ? "Official Announced Winners" : "Live Candidate Standings"}
          </h3>
          {cycle.stage === "announced" && (
            <button
              onClick={() => handleRevertDeclaredResultClick("judging")}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100 transition shadow-xs active:scale-95"
              title="Revert declared results and return cycle back to normal evaluation stage"
            >
              <RotateCcw size={13} className="text-rose-600" />
              Revert Declared Result
            </button>
          )}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {res.map((r) => (
            <Card key={r.category.id + (r.slotLabel || "")} className="p-5 border border-blue-900/10 bg-white">
              <div className="flex items-center justify-between border-b border-blue-900/10 pb-3">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-extrabold text-blue-950">{r.category.name}</h4>
                  {r.slotLabel && <Pill>{r.slotLabel}</Pill>}
                </div>
                <span className="text-[10px] font-bold uppercase text-slate-400">
                  {r.ranked.length} Candidate(s)
                </span>
              </div>
              {r.ranked.length === 0 ? (
                <p className="mt-4 text-xs text-blue-900/50 italic py-4 text-center">
                  No endorsed nominees in this category yet.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {r.ranked.map((x, i) => {
                    const catWinners = r.winners || getTopWinners(r.ranked);
                    const isWinner = catWinners.some((cw) => cw.nom.id === x.nom.id);
                    const isTie = isWinner && catWinners.length > 1;
                    const rankNumber =
                      x.avg === null
                        ? i + 1
                        : r.ranked.filter(
                            (other) =>
                              other.avg !== null &&
                              (other.avg ?? -1) > (x.avg ?? -1) &&
                              !isScoreTie(other.avg, x.avg)
                          ).length + 1;

                    return (
                      <li
                        key={x.nom.id}
                        className={`flex items-center justify-between gap-3 p-2.5 rounded-xl border transition ${
                          isWinner && cycle.stage === "announced"
                            ? "border-amber-300 bg-amber-50/50 hover:bg-amber-50"
                            : "border-slate-100 bg-slate-50/50 hover:bg-slate-50"
                        }`}
                      >
            <div className="flex items-center gap-2.5">
                            <span
                              className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                                isWinner && cycle.stage === "announced"
                                  ? "bg-amber-400 text-amber-950 font-extrabold"
                                  : "bg-blue-900/10 text-blue-950"
                              }`}
                            >
                              #{rankNumber}
                            </span>
                            <div>
                              <strong className="block text-xs font-bold text-blue-950">
                                {x.projectName ? x.projectName : x.nom.name}
                              </strong>
                              <span className="text-[10px] text-slate-500 font-mono">
                                {x.projectName && x.teamMembers
                                  ? (() => {
                                      const uniq = x.cftUniqueMembers || getCftUniqueParticipants(x.teamMembers);
                                      return `CFT Team (${uniq.length}): ${uniq.map((m) => `${m.name} (${m.code || "Non-DB"})`).join(", ")}`;
                                    })()
                                  : `${unitById(x.nom.unit)?.name} (${x.nom.code})`}
                              </span>
                            </div>
                          </div>
                        <div className="flex items-center gap-2">
                          {isWinner && cycle.stage === "announced" && (
                            <Pill tone="gold">{isTie ? "Winner (Tie)" : "Winner"}</Pill>
                          )}
                          <span className="font-mono text-xs font-extrabold text-blue-950">
                            {x.avg === null ? "—" : x.avg.toFixed(2)} Pts
                          </span>
                          <span className="font-mono text-[10px] text-slate-400">
                            ({x.count}/{panelSize})
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          ))}
        </div>
      </div>

      {/* 6. Annual R&R Ledger & Year-End LSIP Weightage Tracker */}
      <Card className="p-6 border border-blue-900/10 shadow-sm bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-blue-900/10 pb-4">
          <div>
            <h3 className="text-base font-bold tracking-tight text-blue-950 flex items-center gap-2">
              <Trophy className="text-amber-500" size={18} /> Annual R&amp;R Ledger &amp; Year-End LSIP Weightage Tracker
            </h3>
            <p className="text-xs text-blue-900/70 mt-1">
              Employee panel scores (0–10) are recorded in this HR annual ledger every month for year-end LSIP recognition awards.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onNavigateToHistory && (
              <button
                onClick={onNavigateToHistory}
                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-900/20 bg-blue-50 px-3.5 py-2 text-xs font-bold text-blue-950 hover:bg-blue-100 transition shadow-xs active:scale-95 cursor-pointer"
                title="Open dedicated Points History page with Year/Month and Date Range filtering"
              >
                <History size={13} className="text-blue-700" />
                <span>Date-Filtered History</span>
              </button>
            )}
            {!isAnnual && cycle.stage === "announced" && (
              <button
                onClick={syncLedgerFromCurrentCycle}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-100 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-200 transition shadow-xs active:scale-95"
                title="Sync scores from current announced cycle into Annual LSIP Ledger"
              >
                <RotateCcw size={13} /> Sync Scores to LSIP
              </button>
            )}
            <button
              onClick={exportAnnualLedgerCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-blue-900/20 bg-blue-900/5 px-3.5 py-2 text-xs font-bold text-blue-950 hover:bg-blue-800 hover:text-white transition shadow-xs active:scale-95"
              title="Export complete year-end LSIP ledger to CSV"
            >
              <Download size={13} /> Export LSIP Ledger (CSV)
            </button>
          </div>
        </div>

        {/* Annual Points & LSIP Weightage Table */}
        <div className="mt-5 overflow-x-auto rounded-xl border border-blue-900/10 bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-blue-900/10 bg-blue-900/5 text-[11px] font-bold uppercase tracking-wider text-blue-900/70">
              <tr>
                <th className="px-4 py-3">Employee Code &amp; Name</th>
                <th className="px-4 py-3">Department / Unit</th>
                <th className="px-4 py-3 text-center">Evaluations</th>
                <th className="px-4 py-3 text-center">Cumulative LSIP Score</th>
                <th className="px-4 py-3">Monthly Scores &amp; Categories</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-900/10">
              {Object.keys(points).length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-blue-900/50 italic">
                    No scores recorded in HR annual LSIP ledger yet. Scores accumulate as monthly evaluations are completed.
                  </td>
                </tr>
              ) : (
                Object.entries(points).map(([code, p]) => {
                  const winsCount = p.wins?.length || 0;
                  const totalPts = p.points || 0;
                  return (
                    <tr key={code} className="hover:bg-blue-50/40 transition">
                      <td className="px-4 py-3 font-medium text-blue-950">
                        <div className="font-bold">{p.name}</div>
                        <div className="font-mono text-[10px] text-blue-900/50">{code}</div>
                      </td>
                      <td className="px-4 py-3 text-blue-900/80">
                        {unitById(p.unit)?.name || p.unit}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-900">
                          {winsCount} {winsCount === 1 ? "Entry" : "Entries"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center font-mono font-bold text-amber-700">
                        {totalPts.toFixed(1)} Pts
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {p.wins && p.wins.length > 0 ? (
                            p.wins.map((w, idx) => (
                              <span
                                key={idx}
                                className={`rounded px-2 py-0.5 text-[10px] font-semibold border ${
                                  w.isWinner
                                    ? "bg-amber-100 text-amber-900 border-amber-300"
                                    : "bg-blue-900/5 text-blue-900/80 border-blue-900/10"
                                }`}
                              >
                                {w.month}: {catById(w.category)?.name || w.category} {w.score !== undefined ? `(${w.score.toFixed(1)} Pts)` : ""}{w.isWinner ? " 🏆" : ""}
                              </span>
                            ))
                          ) : (
                            <span className="text-blue-900/40 italic">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>


      {/* Modals Section */}
      {/* 1. Stage Action Password Auth Modal */}
      {stageAuthAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-2xl border border-blue-900/10 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-blue-900/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                    stageAuthAction.title.includes("Revert")
                      ? "bg-rose-100 text-rose-600"
                      : "bg-amber-500/10 text-amber-600"
                  }`}
                >
                  {stageAuthAction.title.includes("Revert") ? (
                    <RotateCcw size={18} />
                  ) : (
                    <Key size={18} />
                  )}
                </div>
                <h3 className="text-sm font-bold text-blue-950">{stageAuthAction.title}</h3>
              </div>
              <button onClick={() => setStageAuthAction(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X size={18} />
              </button>
            </div>

            {stageAuthAction.warning && (
              <div
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs font-medium leading-relaxed ${
                  stageAuthAction.title.includes("Revert")
                    ? "border-rose-200 bg-rose-50 text-rose-950"
                    : "border-amber-300 bg-amber-50 text-amber-950"
                }`}
              >
                <AlertTriangle
                  size={17}
                  className={`shrink-0 mt-0.5 ${
                    stageAuthAction.title.includes("Revert") ? "text-rose-600" : "text-amber-600"
                  }`}
                />
                <span>{stageAuthAction.warning}</span>
              </div>
            )}

            {stageAuthAction.type === "change_stage" && cycle.stage === "announced" && (
              <div>
                <Label>Revert To Stage</Label>
                <select
                  value={stageAuthAction.targetStage}
                  onChange={(e) =>
                    setStageAuthAction({
                      ...stageAuthAction,
                      targetStage: e.target.value,
                    })
                  }
                  className={inputCls}
                >
                  <option value="judging">Panel Evaluation / Scoring (Normal Pre-Announcement Stage)</option>
                  <option value="validation">HOD Validation &amp; Endorsements</option>
                  <option value="nomination">Employee Self-Nominations Window</option>
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  Select the stage the cycle should return to once results are unpublished.
                </p>
              </div>
            )}

            <p className="text-xs text-blue-900/70 leading-relaxed">
              This action alters live cycle stage visibility. Enter your <strong>Admin Password</strong> to authorize:
            </p>

            {stageAuthError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{stageAuthError}</span>
              </div>
            )}

            <form onSubmit={executeStageAuthAction} className="space-y-4">
              <div>
                <Label>Admin Password</Label>
                <input
                  type="password"
                  required
                  placeholder="Enter Admin Password..."
                  value={stageAuthPassword}
                  onChange={(e) => setStageAuthPassword(e.target.value)}
                  className={inputCls}
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setStageAuthAction(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={stageAuthSubmitting}
                  className={`rounded-xl px-4 py-2 text-xs font-bold text-white shadow-md transition ${
                    stageAuthAction.title.includes("Revert")
                      ? "bg-rose-600 hover:bg-rose-700"
                      : "bg-[#0A2540] hover:bg-blue-900"
                  }`}
                >
                  {stageAuthSubmitting
                    ? "Authorizing..."
                    : stageAuthAction.title.includes("Revert")
                    ? "Confirm & Revert Result"
                    : stageAuthAction.type === "announce_winner"
                    ? "Confirm & Declare Winners"
                    : "Confirm & Authorize"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick HOD Assignment Modal */}
      {assignHodUnitId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-blue-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-blue-900/20 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-blue-900/10 pb-4">
              <div>
                <h3 className="text-lg font-extrabold text-blue-950">
                  Assign Head of Department — {unitById(assignHodUnitId)?.name || assignHodUnitId}
                </h3>
              </div>
              <button
                onClick={() => setAssignHodUnitId(null)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition"
              >
                <X size={18} />
              </button>
            </div>

            {assignHodError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <AlertTriangle size={15} className="shrink-0" />
                <span>{assignHodError}</span>
              </div>
            )}

            {assignHodSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                <CheckCircle2 size={15} className="shrink-0" />
                <span>{assignHodSuccess}</span>
              </div>
            )}

            <form onSubmit={handleAssignHodSubmit} className="space-y-4">
              <div>
                <Label>Select Employee to Assign as HOD</Label>
                <div className="space-y-2">
                  <div className="relative">
                    <Search size={14} className="absolute left-3 top-3 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search employee by name or code..."
                      value={assignHodSearch}
                      onChange={(e) => setAssignHodSearch(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-xs text-blue-950 focus:bg-white focus:border-blue-700 outline-none"
                    />
                  </div>

                  <select
                    required
                    value={assignHodEmpCode}
                    onChange={(e) => setAssignHodEmpCode(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">-- Choose Employee --</option>
                    {allEmployees
                      .filter(
                        (emp) =>
                          !assignHodSearch.trim() ||
                          emp.name.toLowerCase().includes(assignHodSearch.toLowerCase()) ||
                          emp.code.toLowerCase().includes(assignHodSearch.toLowerCase())
                      )
                      .map((emp) => {
                        const isCurrentHodOfThisDept =
                          emp.unitId === assignHodUnitId && (emp.isHOD || emp.role === "hod");
                        const deptName = unitById(emp.unitId)?.name || emp.unitId;
                        return (
                          <option key={emp.code} value={emp.code}>
                            {emp.name} ({emp.code}) — {deptName} {isCurrentHodOfThisDept ? "★ Current HOD" : ""}
                          </option>
                        );
                      })}
                  </select>
                </div>
              </div>

              {/* Warning Notice if replacing an existing HOD */}
              {(() => {
                const currentDeptHod = allEmployees.find(
                  (e) => e.unitId === assignHodUnitId && (e.isHOD || e.role === "hod")
                );
                const selectedEmp = allEmployees.find((e) => e.code === assignHodEmpCode);

                if (currentDeptHod && selectedEmp && selectedEmp.code !== currentDeptHod.code) {
                  return (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-amber-950">
                        <AlertTriangle size={15} className="text-amber-600 shrink-0" />
                        <span>HOD Replacement Notice</span>
                      </div>
                      <p className="text-[11px] leading-relaxed">
                        Assigning <strong>{selectedEmp.name}</strong> will make them HOD of{" "}
                        <strong>{unitById(assignHodUnitId)?.name}</strong>. The current HOD{" "}
                        <strong>{currentDeptHod.name} ({currentDeptHod.code})</strong> will be demoted back to Employee.
                      </p>
                    </div>
                  );
                }

                if (selectedEmp && selectedEmp.unitId !== assignHodUnitId) {
                  return (
                    <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
                      <p className="text-[11px]">
                        <strong>{selectedEmp.name}</strong> is currently assigned to department{" "}
                        <strong>{unitById(selectedEmp.unitId)?.name || selectedEmp.unitId}</strong>. Their department will be updated to{" "}
                        <strong>{unitById(assignHodUnitId)?.name}</strong>.
                      </p>
                    </div>
                  );
                }

                return null;
              })()}

              <div>
                <Label>Admin Confirmation Password</Label>
                <div className="relative">
                  <Key size={14} className="absolute left-3 top-3 text-slate-400" />
                  <input
                    type="password"
                    required
                    placeholder="Enter your Admin password to confirm"
                    value={assignHodPassword}
                    onChange={(e) => setAssignHodPassword(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3.5 py-2.5 text-xs text-blue-950 focus:border-blue-700 outline-none shadow-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAssignHodUnitId(null)}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={assignHodSaving || !assignHodEmpCode}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 px-5 py-2 text-xs font-bold text-white hover:bg-blue-800 transition disabled:opacity-50 shadow-sm"
                >
                  {assignHodSaving ? "Assigning HOD…" : "Confirm HOD Assignment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}


    </div>
  );
};

export default HrView;
