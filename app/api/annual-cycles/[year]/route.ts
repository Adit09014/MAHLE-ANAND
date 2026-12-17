import { NextResponse } from "next/server";
import getPool, { sql } from "@/lib/mssql";
import { Cycle, Nomination } from "@/lib/types";
import { getDefaultTimeline, getCftUniqueParticipants, normalizeJudges } from "@/lib/helpers";
import { MAX_ANNUAL_CFT_PARTICIPANTS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ year: string }> }
) {
  try {
    const { year } = await params;
    const cycleKey = decodeURIComponent(year);
    const pool = await getPool();
    const req = pool.request();
    req.input("cycleKey", sql.NVarChar, cycleKey);

    const result = await req.query(`
      SELECT DataJSON FROM dbo.AnnualCycles WHERE CycleKey = @cycleKey
    `);

    if (!result.recordset.length) {
      return NextResponse.json({ found: false });
    }

    const cycleData: Cycle = JSON.parse(result.recordset[0].DataJSON);
    return NextResponse.json(
      {
        found: true,
        cycle: {
          ...cycleData,
          cycleType: "annual",
          judges: normalizeJudges(cycleData.judges, true),
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("[GET /api/annual-cycles/[year]]", error);
    return NextResponse.json(
      { error: "Failed to fetch annual cycle from SQL Server." },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ year: string }> }
) {
  try {
    const { year } = await params;
    const cycleKey = decodeURIComponent(year);
    const body: Cycle = await request.json();
    const pool = await getPool();

    // 1. Fetch existing annual cycle data to prevent overwriting concurrent updates
    const fetchReq = pool.request();
    fetchReq.input("cycleKey", sql.NVarChar, cycleKey);
    const existingRes = await fetchReq.query(`
      SELECT DataJSON FROM dbo.AnnualCycles WHERE CycleKey = @cycleKey
    `);

    let existing: Partial<Cycle> = {};
    if (existingRes.recordset.length) {
      try {
        existing = JSON.parse(existingRes.recordset[0].DataJSON);
      } catch {
        /* ignore parse error */
      }
    }

    // 2. Per-unit authoritative merge of endorsements
    const mergedEndorsed: Record<string, Record<string, string>> = {};
    Object.keys(existing.endorsed || {}).forEach((uId) => {
      mergedEndorsed[uId] = { ...((existing.endorsed as Record<string, Record<string, string>>)[uId] || {}) };
    });

    Object.keys(body.endorsed || {}).forEach((uId) => {
      const inPicks = { ...((body.endorsed as Record<string, Record<string, string>>)[uId] || {}) };
      Object.keys(inPicks).forEach((slotKey) => {
        if (!inPicks[slotKey]) delete inPicks[slotKey];
      });
      if (Object.keys(inPicks).length > 0) {
        mergedEndorsed[uId] = inPicks;
      } else {
        delete mergedEndorsed[uId];
      }
    });

    // 3. Merge nominations safely
    const nomMap = new Map<string, Nomination>();
    (body.nominations || []).forEach((n) => {
      if (!n._deleted) nomMap.set(n.id, { ...n, cycleType: "annual" });
    });
    (existing.nominations || []).forEach((n) => {
      const incomingNom = (body.nominations || []).find((inN) => inN.id === n.id);
      if (incomingNom) {
        if (incomingNom._deleted) {
          nomMap.delete(n.id);
        } else {
          nomMap.set(n.id, {
            ...n,
            ...incomingNom,
            cycleType: "annual",
            unit:
              incomingNom.unit && incomingNom.unit !== "hr"
                ? incomingNom.unit
                : n.unit || incomingNom.unit,
          });
        }
      } else {
        nomMap.set(n.id, { ...n, cycleType: "annual" });
      }
    });
    const mergedNominations = Array.from(nomMap.values());

    // 4. Validate CFT members (no HOD/Admin allowed) on newly added/modified CFT nominations,
    //    and enforce max 10 unique participants per endorsed CFT project
    const existingById = new Map<string, Nomination>();
    (existing.nominations || []).forEach((n) => existingById.set(n.id, n));

    const cftMemberCodes = new Set<string>();
    mergedNominations.forEach((n) => {
      if (n.category === "best_project_cft") {
        const prev = existingById.get(n.id);
        const prevSig = JSON.stringify(prev?.cftMembers || []);
        const nextSig = JSON.stringify(n.cftMembers || []);
        if (!prev || prevSig !== nextSig) {
          (n.cftMembers || []).forEach((m) => {
            if (m.code && m.code.trim()) {
              cftMemberCodes.add(m.code.trim().toUpperCase());
            }
          });
        }
      }
    });

    if (cftMemberCodes.size > 0) {
      const roleCheckReq = pool.request();
      const roleRes = await roleCheckReq.query(`
        SELECT Emp_No, ISNULL(Role, 'employee') AS Role, ISNULL(IsHOD, 0) AS IsHOD, ISNULL(IsAdmin, 0) AS IsAdmin
        FROM dbo.EmpRoles
        WHERE ISNULL(IsHOD, 0) = 1 OR ISNULL(IsAdmin, 0) = 1 OR Role IN ('hod', 'admin')
      `);
      const blockedCodes = new Set(
        roleRes.recordset.map((r: { Emp_No: string }) => String(r.Emp_No || "").trim().toUpperCase())
      );
      for (const code of cftMemberCodes) {
        if (blockedCodes.has(code)) {
          return NextResponse.json(
            { error: `Employee ${code} is an HOD or Admin and cannot be added as a CFT team member.` },
            { status: 400 }
          );
        }
      }
    }

    const endorsedIds = new Set<string>();
    Object.values(mergedEndorsed).forEach((bySlot) => {
      Object.values(bySlot || {}).forEach((id) => {
        if (id) endorsedIds.add(id);
      });
    });

    const endorsedByProject: Record<string, Nomination[]> = {};
    mergedNominations.forEach((n) => {
      if (n.category === "best_project_cft" && endorsedIds.has(n.id)) {
        const projKey = (n.projectName || "").trim().toLowerCase();
        if (projKey) {
          endorsedByProject[projKey] = endorsedByProject[projKey] || [];
          endorsedByProject[projKey].push(n);
        }
      }
    });
    for (const [projKey, noms] of Object.entries(endorsedByProject)) {
      const uniqueCount = getCftUniqueParticipants(noms).length;
      if (uniqueCount > MAX_ANNUAL_CFT_PARTICIPANTS) {
        return NextResponse.json(
          {
            error: `Best Project – CFT allows a maximum of ${MAX_ANNUAL_CFT_PARTICIPANTS} participants per project ("${projKey}" has ${uniqueCount}).`,
          },
          { status: 400 }
        );
      }
    }

    // 6. Merge scores (including team keys like cft::projectname)
    const mergedScores: Record<string, Record<string, number>> = {
      ...(existing.scores || {}),
    };
    if (body.scores) {
      Object.keys(body.scores).forEach((scoreTargetId) => {
        const incoming = body.scores[scoreTargetId] || {};
        const existPicks = mergedScores[scoreTargetId] || {};
        const combined = { ...existPicks, ...incoming };

        Object.keys(combined).forEach((jId) => {
          if (combined[jId] === -1) {
            delete combined[jId];
          }
        });

        if (Object.keys(combined).length > 0) {
          mergedScores[scoreTargetId] = combined;
        } else {
          delete mergedScores[scoreTargetId];
        }
      });
    }

    // 7. Timeline & Final Cycle
    const mergedTimeline = body.timeline || existing.timeline || getDefaultTimeline(cycleKey);

    const finalCycle: Cycle = {
      month: cycleKey,
      cycleType: "annual",
      stage: body.stage || existing.stage || "nomination",
      judges: normalizeJudges(body.judges || existing.judges, true),
      nominations: mergedNominations,
      endorsed: mergedEndorsed,
      scores: mergedScores,
      announcedAt: body.announcedAt !== undefined ? body.announcedAt : (existing.announcedAt ?? null),
      timeline: mergedTimeline,
    };

    const saveReq = pool.request();
    saveReq.input("cycleKey", sql.NVarChar, cycleKey);
    saveReq.input("dataJson", sql.NVarChar(sql.MAX), JSON.stringify(finalCycle));

    await saveReq.query(`
      MERGE dbo.AnnualCycles WITH (HOLDLOCK) AS target
      USING (VALUES (@cycleKey, @dataJson)) AS source (CycleKey, DataJSON)
      ON target.CycleKey = source.CycleKey
      WHEN MATCHED THEN
        UPDATE SET DataJSON = source.DataJSON, UpdatedAt = GETDATE()
      WHEN NOT MATCHED THEN
        INSERT (CycleKey, DataJSON) VALUES (source.CycleKey, source.DataJSON);
    `);

    return NextResponse.json({ ok: true, cycle: finalCycle });
  } catch (error) {
    console.error("[POST /api/annual-cycles/[year]]", error);
    return NextResponse.json(
      { error: "Failed to save annual cycle to SQL Server." },
      { status: 500 }
    );
  }
}
