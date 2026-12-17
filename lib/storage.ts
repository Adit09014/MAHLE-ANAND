import { Cycle, Branding, PointsState } from "./types";
import { emptyCycle, emptyAnnualCycle, isAnnualCycleKey, normalizeJudges } from "./helpers";

/**
 * 100% SQL SERVER (SSMS) STORAGE LAYER
 * ALL application state (cycles, nominations, points, branding) is strictly stored
 * in SQL Server (Rewards database: dbo.Cycles, dbo.Points, dbo.Branding).
 * Zero localStorage is used.
 */

export async function loadAllCycleStatuses(): Promise<Record<string, { stage: string; announcedAt: string | null; judges?: Array<{ id: string; name: string; code?: string }> }>> {
  try {
    const res = await fetch("/api/cycles", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data.ok && data.cycles) {
        return data.cycles;
      }
    }
  } catch (e) {
    console.error("[loadAllCycleStatuses] Error fetching cycles from SSMS:", e);
  }
  return {};
}

export async function loadCycle(month: string): Promise<Cycle> {
  if (isAnnualCycleKey(month)) {
    return loadAnnualCycle(month);
  }
  try {
    const res = await fetch(`/api/cycles/${month}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data.found && data.cycle) {
        return { ...emptyCycle(month), ...data.cycle };
      }
    }
  } catch (e) {
    console.error("[loadCycle] Error fetching cycle from SSMS:", e);
  }

  // Always return a clean empty cycle when SSMS has no data
  return emptyCycle(month);
}

export async function saveCycle(cycle: Cycle): Promise<Cycle> {
  if (cycle.cycleType === "annual" || isAnnualCycleKey(cycle.month)) {
    return saveAnnualCycle(cycle);
  }
  try {
    const res = await fetch(`/api/cycles/${cycle.month}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cycle),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.ok && data.cycle) {
        return data.cycle;
      }
    }
  } catch (e) {
    console.error("[saveCycle] Error saving cycle to SSMS:", e);
  }
  return cycle;
}

export async function loadAllAnnualCycleStatuses(): Promise<{
  activeYear: string;
  cycles: Record<string, { stage: string; announcedAt: string | null; judges?: Array<{ id: string; name: string; code?: string }> }>;
}> {
  try {
    const res = await fetch("/api/annual-cycles", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data.ok && data.cycles) {
        return {
          activeYear: data.activeYear || "2026",
          cycles: data.cycles,
        };
      }
    }
  } catch (e) {
    console.error("[loadAllAnnualCycleStatuses] Error fetching annual cycles:", e);
  }
  return { activeYear: "2026", cycles: {} };
}

export async function saveActiveAnnualYear(activeYear: string): Promise<{ ok: boolean; activeYear?: string; error?: string }> {
  const res = await fetch("/api/annual-cycles", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ activeYear }),
  });
  return res.json();
}

export async function loadAnnualCycle(cycleKey: string): Promise<Cycle> {
  try {
    const res = await fetch(`/api/annual-cycles/${encodeURIComponent(cycleKey)}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data.found && data.cycle) {
        return {
          ...emptyAnnualCycle(cycleKey),
          ...data.cycle,
          cycleType: "annual",
          judges: normalizeJudges(data.cycle.judges, true),
        };
      }
    }
  } catch (e) {
    console.error("[loadAnnualCycle] Error fetching annual cycle:", e);
  }
  return emptyAnnualCycle(cycleKey);
}

export async function saveAnnualCycle(cycle: Cycle): Promise<Cycle> {
  try {
    const res = await fetch(`/api/annual-cycles/${encodeURIComponent(cycle.month)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...cycle, cycleType: "annual" }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.ok && data.cycle) {
        return data.cycle;
      }
    } else {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Failed to save annual cycle.");
    }
  } catch (e) {
    console.error("[saveAnnualCycle] Error saving annual cycle:", e);
    throw e;
  }
  return cycle;
}

export async function uploadAnnualAttachment(payload: {
  attachmentId: string;
  cycleKey: string;
  nominationId: string;
  fileName: string;
  mimeType: string;
  imageData: string;
}): Promise<{ ok: boolean; attachmentId?: string; error?: string }> {
  const res = await fetch("/api/annual-attachments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return res.json();
}

export async function loadAnnualAttachment(attachmentId: string): Promise<{
  found: boolean;
  attachmentId?: string;
  fileName?: string;
  mimeType?: string;
  imageData?: string;
}> {
  const res = await fetch(`/api/annual-attachments/${encodeURIComponent(attachmentId)}`, { cache: "no-store" });
  if (!res.ok) return { found: false };
  return res.json();
}

export async function deleteAnnualAttachment(attachmentId: string): Promise<void> {
  try {
    await fetch(`/api/annual-attachments/${encodeURIComponent(attachmentId)}`, {
      method: "DELETE",
    });
  } catch (e) {
    console.error("[deleteAnnualAttachment] Error deleting attachment:", e);
  }
}

export async function loadBranding(): Promise<Branding> {
  try {
    const res = await fetch("/api/branding", { cache: "no-store" });
    if (res.ok) {
      return await res.json();
    }
  } catch (e) {
    console.error("[loadBranding] Error fetching branding from SSMS:", e);
  }

  return { logoUrl: "" };
}

export async function saveBranding(branding: Branding): Promise<void> {
  try {
    await fetch("/api/branding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(branding),
    });
  } catch (e) {
    console.error("[saveBranding] Error saving branding to SSMS:", e);
  }
}

export async function loadPoints(): Promise<PointsState> {
  try {
    const res = await fetch("/api/points", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      return data.points || {};
    }
  } catch (e) {
    console.error("[loadPoints] Error fetching points from SSMS:", e);
  }

  return {};
}

export async function savePoints(points: PointsState): Promise<void> {
  try {
    await fetch("/api/points", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(points),
    });
  } catch (e) {
    console.error("[savePoints] Error saving points to SSMS:", e);
  }
}
