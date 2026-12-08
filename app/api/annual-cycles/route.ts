import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import getPool, { sql } from "@/lib/mssql";
import { AuthUser, Cycle } from "@/lib/types";

export const dynamic = "force-dynamic";

const CONFIG_KEY = "ANNUAL_CONFIG";
const DEFAULT_ANNUAL_YEAR = "2026";

export async function GET() {
  try {
    const pool = await getPool();
    const req = pool.request();

    const result = await req.query(`
      SELECT CycleKey, DataJSON FROM dbo.AnnualCycles
    `);

    let activeYear = DEFAULT_ANNUAL_YEAR;
    const cycles: Record<
      string,
      { stage: string; announcedAt: string | null; judges: Array<{ id: string; name: string; code?: string }> }
    > = {};

    for (const row of result.recordset) {
      const key = String(row.CycleKey).trim();
      if (key === CONFIG_KEY) {
        try {
          const cfg = JSON.parse(row.DataJSON) as { activeYear?: string };
          if (cfg?.activeYear && /^\d{4}$/.test(cfg.activeYear)) {
            activeYear = cfg.activeYear;
          }
        } catch {
          /* ignore config parse error */
        }
        continue;
      }

      try {
        const cycleData: Cycle = JSON.parse(row.DataJSON);
        cycles[key] = {
          stage: cycleData.stage || "nomination",
          announcedAt: cycleData.announcedAt || null,
          judges: cycleData.judges || [],
        };
      } catch {
        /* ignore JSON parse errors */
      }
    }

    return NextResponse.json({ ok: true, activeYear, cycles });
  } catch (error) {
    console.error("[GET /api/annual-cycles]", error);
    return NextResponse.json(
      { error: "Failed to fetch annual cycles from SQL Server. Ensure scripts/annual_migration.sql has been executed." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("rr_session");
    if (!sessionCookie?.value) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let user: AuthUser | null = null;
    try {
      user = JSON.parse(sessionCookie.value);
    } catch {
      return NextResponse.json({ error: "Invalid session" }, { status: 401 });
    }

    const canManage =
      user?.role === "hr" || user?.role === "admin" || Boolean(user?.isAdmin);
    if (!canManage) {
      return NextResponse.json(
        { error: "Only HR or Admin can change the active Annual Awards year." },
        { status: 403 }
      );
    }

    const body = (await request.json()) as { activeYear?: string };
    const nextYear = String(body.activeYear || "").trim();
    if (!/^\d{4}$/.test(nextYear)) {
      return NextResponse.json(
        { error: "Please provide a valid 4-digit year (e.g. 2026 or 2027)." },
        { status: 400 }
      );
    }

    const pool = await getPool();
    const req = pool.request();
    req.input("cycleKey", sql.NVarChar, CONFIG_KEY);
    req.input("dataJson", sql.NVarChar(sql.MAX), JSON.stringify({ activeYear: nextYear }));

    await req.query(`
      MERGE dbo.AnnualCycles WITH (HOLDLOCK) AS target
      USING (VALUES (@cycleKey, @dataJson)) AS source (CycleKey, DataJSON)
      ON target.CycleKey = source.CycleKey
      WHEN MATCHED THEN
        UPDATE SET DataJSON = source.DataJSON, UpdatedAt = GETDATE()
      WHEN NOT MATCHED THEN
        INSERT (CycleKey, DataJSON) VALUES (source.CycleKey, source.DataJSON);
    `);

    return NextResponse.json({ ok: true, activeYear: nextYear });
  } catch (error) {
    console.error("[POST /api/annual-cycles]", error);
    return NextResponse.json(
      { error: "Failed to update active Annual year in SQL Server." },
      { status: 500 }
    );
  }
}
