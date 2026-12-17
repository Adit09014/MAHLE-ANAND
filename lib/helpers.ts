import { Cycle, Nomination, PanelScoreResult, RankedNominee, CategoryResult, CycleTimeline, PhaseTimeline, CftTeamMember, ProofAttachmentRef, Judge } from "./types";
import { CATEGORIES, ANNUAL_CATEGORIES, TORCH_BEARER_VALUES, PANEL_SIZE, ANNUAL_PANEL_SIZE } from "./constants";

export function isAnnualCycleKey(key?: string | null): boolean {
  return Boolean(key && key.toUpperCase().startsWith("ANNUAL-"));
}

export function isAnnualCycle(cycle?: Partial<Cycle> | null): boolean {
  return cycle?.cycleType === "annual" || isAnnualCycleKey(cycle?.month);
}

export function formatCycleLabel(cycleKey: string): string {
  if (isAnnualCycleKey(cycleKey)) {
    const year = cycleKey.split("-")[1] || new Date().getFullYear();
    return `Annual ${year}`;
  }
  const d = new Date(`${cycleKey}-01T00:00:00`);
  if (isNaN(d.getTime())) return cycleKey;
  return d.toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

export function getCftScoreKey(projectName: string): string {
  return `cft::${(projectName || "unnamed").trim().toLowerCase()}`;
}

export function getNominationAttachments(nom?: Partial<Nomination> | null): ProofAttachmentRef[] {
  if (!nom) return [];
  if (nom.proofAttachments && nom.proofAttachments.length > 0) {
    return nom.proofAttachments;
  }
  if (nom.proofAttachmentId) {
    return [
      {
        attachmentId: nom.proofAttachmentId,
        fileName: nom.proofFileName || "Proof Image",
        mimeType: "image/jpeg",
      },
    ];
  }
  return [];
}

export function getCftUniqueParticipants(nominations: Nomination[]): CftTeamMember[] {
  const seen = new Set<string>();
  const out: CftTeamMember[] = [];

  const addMember = (m: CftTeamMember) => {
    const cleanName = (m.name || "").trim();
    const cleanCode = (m.code || "").trim().toUpperCase();
    if (!cleanName && !cleanCode) return;
    const key = cleanCode ? `code:${cleanCode}` : `name:${cleanName.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      name: cleanName || cleanCode,
      code: cleanCode || undefined,
      unit: m.unit,
      isExternal: Boolean(m.isExternal || !cleanCode),
    });
  };

  nominations.forEach((n) => {
    addMember({ name: n.name, code: n.code, unit: n.unit, isExternal: false });
    (n.cftMembers || []).forEach(addMember);
  });

  return out;
}

export function getNominationEndorseKey(nom: Nomination, annual: boolean): string {
  if (!annual) return nom.category;
  // In Annual mode, every nomination gets a unique key so HODs can endorse unlimited candidates across any category
  return `${nom.category}::${nom.id}`;
}

export function getDefaultTimeline(month: string): CycleTimeline {
  if (isAnnualCycleKey(month)) {
    const y = Number(month.split("-")[1]) || new Date().getFullYear();
    return {
      nomination: {
        startDate: `${y}-12-01`,
        endDate: `${y}-12-10`,
        isExtended: false,
      },
      hodEndorsement: {
        startDate: `${y}-12-11`,
        endDate: `${y}-12-15`,
        isExtended: false,
      },
      panelScoring: {
        startDate: `${y}-12-16`,
        endDate: `${y}-12-20`,
        isExtended: false,
      },
    };
  }

  const [year, mStr] = month.split("-");
  let y = Number(year) || 2026;
  let m = Number(mStr) || 8;
  
  // Shift to the next month
  m += 1;
  if (m > 12) {
    m = 1;
    y += 1;
  }
  
  const pad = (n: number) => String(n).padStart(2, "0");

  return {
    nomination: {
      startDate: `${y}-${pad(m)}-01`,
      endDate: `${y}-${pad(m)}-10`,
      isExtended: false,
    },
    hodEndorsement: {
      startDate: `${y}-${pad(m)}-10`,
      endDate: `${y}-${pad(m)}-15`,
      isExtended: false,
    },
    panelScoring: {
      startDate: `${y}-${pad(m)}-15`,
      endDate: `${y}-${pad(m)}-18`,
      isExtended: false,
    },
  };
}

export function getCycleTimeline(cycle: Cycle): CycleTimeline {
  const def = getDefaultTimeline(cycle.month);
  if (!cycle.timeline) return def;
  return {
    nomination: { ...def.nomination, ...(cycle.timeline.nomination || {}) },
    hodEndorsement: { ...def.hodEndorsement, ...(cycle.timeline.hodEndorsement || {}) },
    panelScoring: { ...def.panelScoring, ...(cycle.timeline.panelScoring || {}) },
  };
}

export function getEffectiveEndDate(phase: PhaseTimeline): string {
  if (phase.isExtended && phase.extendedUntil) {
    return phase.extendedUntil;
  }
  return phase.endDate;
}

export function isNominationOpen(cycle: Cycle): boolean {
  if (cycle.stage !== "nomination") return false;
  const timeline = getCycleTimeline(cycle);
  const nomPhase = timeline.nomination;
  if (nomPhase.isClosed) return false;
  const effectiveEnd = getEffectiveEndDate(nomPhase);
  const today = new Date().toISOString().slice(0, 10);
  return today >= nomPhase.startDate && today <= effectiveEnd;
}

export function isHodEndorsementOpen(cycle: Cycle): boolean {
  if (cycle.stage !== "validation") return false;
  const timeline = getCycleTimeline(cycle);
  const hodPhase = timeline.hodEndorsement;
  if (hodPhase.isClosed) return false;
  // When the admin explicitly extends the deadline, check only the extended date.
  // When the phase is NOT extended, apply the default date-based auto-close.
  // This allows reopening after the default end date by extending the deadline.
  const effectiveEnd = getEffectiveEndDate(hodPhase);
  const today = new Date().toISOString().slice(0, 10);
  if (today <= effectiveEnd) return true;
  // If today is past the effective end but the phase was explicitly extended,
  // it means the extension also expired — keep closed.
  // If the phase was never extended and today > default endDate, auto-close.
  return false;
}

export function isPanelScoringOpen(cycle: Cycle): boolean {
  if (cycle.stage !== "judging") return false;
  const timeline = getCycleTimeline(cycle);
  const judgePhase = timeline.panelScoring;
  if (judgePhase.isClosed) return false;
  const effectiveEnd = getEffectiveEndDate(judgePhase);
  const today = new Date().toISOString().slice(0, 10);
  return today <= effectiveEnd;
}

/**
 * Determines the correct cycle stage based on today's date and timeline phases.
 * Returns null if the stage should not be auto-changed (e.g., already "announced").
 */
export function getAutoStageFromTimeline(cycle: Cycle): string | null {
  // Never auto-change away from "announced" — that's a deliberate admin action
  if (cycle.stage === "announced") return null;
  const timeline = getCycleTimeline(cycle);
  const today = new Date().toISOString().slice(0, 10);

  const nomEnd = getEffectiveEndDate(timeline.nomination);
  const hodEnd = getEffectiveEndDate(timeline.hodEndorsement);
  const panelEnd = getEffectiveEndDate(timeline.panelScoring);

  // If any phase is manually closed, respect it and skip to the next stage
  // Phase order: nomination → validation (HOD) → judging (panel)
  if (today <= nomEnd && !timeline.nomination.isClosed) {
    return "nomination";
  }
  if (today <= hodEnd && !timeline.hodEndorsement.isClosed) {
    return "validation";
  }
  if (today <= panelEnd && !timeline.panelScoring.isClosed) {
    return "judging";
  }
  // All phases have ended — stay at "judging" until admin declares winners
  return "judging";
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (isNaN(d.getTime())) return dateStr;
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatDatePretty(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (isNaN(d.getTime())) return dateStr;
  const day = d.getDate();
  const month = d.toLocaleDateString("en-IN", { month: "short" });
  const suffix =
    day === 1 || day === 21 || day === 31
      ? "st"
      : day === 2 || day === 22
      ? "nd"
      : day === 3 || day === 23
      ? "rd"
      : "th";
  return `${day}${suffix} ${month}`;
}

export function normalizeJudges(judges?: Judge[] | null, isAnnual = false): Judge[] {
  const count = isAnnual ? ANNUAL_PANEL_SIZE : PANEL_SIZE;
  const existing = Array.isArray(judges) ? judges : [];
  return Array.from({ length: count }, (_, idx) => {
    const id = `j${idx + 1}`;
    const match = existing.find((j) => j.id === id);
    return match ? { ...match, id } : { id, name: "" };
  });
}

export function emptyCycle(month: string): Cycle {
  const annual = isAnnualCycleKey(month);
  return {
    month,
    cycleType: annual ? "annual" : "monthly",
    stage: "nomination",
    judges: normalizeJudges([], annual),
    nominations: [],
    endorsed: {},
    scores: {},
    announcedAt: null,
    timeline: getDefaultTimeline(month),
  };
}

export function emptyAnnualCycle(cycleKey: string): Cycle {
  return {
    month: cycleKey,
    cycleType: "annual",
    stage: "nomination",
    judges: normalizeJudges([], true),
    nominations: [],
    endorsed: {},
    scores: {},
    announcedAt: null,
    timeline: getDefaultTimeline(cycleKey),
  };
}

export function panelScore(cycle: Cycle, nomId: string): PanelScoreResult {
  const s = cycle.scores[nomId] || {};
  const vals = Object.values(s).filter((v): v is number => typeof v === "number" && v >= 0);
  if (!vals.length) return { avg: null, count: 0, vals };
  return {
    avg: vals.reduce((a, b) => a + b, 0) / vals.length,
    count: vals.length,
    vals,
  };
}

export function endorsedList(cycle: Cycle): Nomination[] {
  const ids: string[] = [];
  if (cycle?.endorsed) {
    Object.values(cycle.endorsed).forEach((byCat) =>
      Object.values(byCat || {}).forEach((id) => id && ids.push(id))
    );
  }
  return (cycle?.nominations || []).filter((n) => ids.includes(n.id));
}

export function isScoreTie(scoreA: number | null | undefined, scoreB: number | null | undefined): boolean {
  if (scoreA === null || scoreA === undefined || scoreB === null || scoreB === undefined) {
    return false;
  }
  return Math.abs(scoreA - scoreB) < 0.001;
}

export function getTopWinners(ranked: RankedNominee[]): RankedNominee[] {
  if (!ranked || ranked.length === 0) return [];
  const top = ranked[0];
  if (top.avg === null || top.avg === undefined) return [];
  return ranked.filter((x) => x.avg !== null && x.avg !== undefined && isScoreTie(x.avg, top.avg));
}

export function results(cycle: Cycle): CategoryResult[] {
  const out: CategoryResult[] = [];
  if (isAnnualCycle(cycle)) {
    const endorsedPool = endorsedList(cycle);
    ANNUAL_CATEGORIES.forEach((cat) => {
      const pool = endorsedPool.filter((n) => n.category === cat.id);

      if (cat.id === "torchbearer") {
        TORCH_BEARER_VALUES.forEach((val) => {
          const ranked = pool
            .filter((n) => n.torchBearerValue === val)
            .map((n) => ({ nom: n, ...panelScore(cycle, n.id) }))
            .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
          const winners = getTopWinners(ranked);
          out.push({ category: cat, slotLabel: val, ranked, winners });
        });
        return;
      }

      if (cat.teamAward) {
        // Group Best Project - CFT endorsed participants by project name (1 team = 1 entry)
        const groups = new Map<string, { displayName: string; members: Nomination[] }>();
        pool.forEach((n) => {
          const rawName = (n.projectName || "Unnamed Project").trim();
          const normKey = rawName.toLowerCase();
          if (!groups.has(normKey)) {
            groups.set(normKey, { displayName: rawName, members: [] });
          }
          groups.get(normKey)!.members.push(n);
        });

        const ranked: RankedNominee[] = Array.from(groups.values())
          .map(({ displayName, members }) => {
            const scoreKey = getCftScoreKey(displayName);
            const scoreRes =
              cycle.scores?.[scoreKey] !== undefined
                ? panelScore(cycle, scoreKey)
                : panelScore(cycle, members[0].id);
            return {
              nom: members[0],
              projectName: displayName,
              teamMembers: members,
              cftUniqueMembers: getCftUniqueParticipants(members),
              ...scoreRes,
            };
          })
          .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
        const winners = getTopWinners(ranked);
        out.push({ category: cat, slotLabel: "Team Project", ranked, winners });
        return;
      }

      const ranked = pool
        .map((n) => ({ nom: n, ...panelScore(cycle, n.id) }))
        .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
      const winners = getTopWinners(ranked);
      out.push({ category: cat, slotLabel: null, ranked, winners });
    });
    return out;
  }

  CATEGORIES.forEach((cat) => {
    const pool = endorsedList(cycle).filter((n) => n.category === cat.id);
    const slots: Array<{ label: string | null; filter: (n: Nomination) => boolean }> = cat.splitByGender
      ? [
          { label: "Male", filter: (n: Nomination) => n.gender === "Male" },
          { label: "Female", filter: (n: Nomination) => n.gender === "Female" },
        ]
      : [{ label: null, filter: () => true }];

    slots.forEach((slot) => {
      const ranked = pool
        .filter(slot.filter)
        .map((n) => ({ nom: n, ...panelScore(cycle, n.id) }))
        .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
      const winners = getTopWinners(ranked);
      out.push({ category: cat, slotLabel: slot.label, ranked, winners });
    });
  });
  return out;
}
