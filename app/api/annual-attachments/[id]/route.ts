import { NextResponse } from "next/server";
import getPool, { sql } from "@/lib/mssql";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const attachmentId = decodeURIComponent(id);
    const pool = await getPool();
    const req = pool.request();
    req.input("attachmentId", sql.NVarChar, attachmentId);

    const result = await req.query(`
      SELECT AttachmentId, FileName, MimeType, ImageData, UploadedAt
      FROM dbo.AnnualAttachments
      WHERE AttachmentId = @attachmentId
    `);

    if (!result.recordset.length) {
      return NextResponse.json({ found: false }, { status: 404 });
    }

    const row = result.recordset[0];
    return NextResponse.json({
      found: true,
      attachmentId: row.AttachmentId,
      fileName: row.FileName,
      mimeType: row.MimeType,
      imageData: row.ImageData,
      uploadedAt: row.UploadedAt,
    });
  } catch (error) {
    console.error("[GET /api/annual-attachments/[id]]", error);
    return NextResponse.json(
      { error: "Failed to fetch attachment from SQL Server." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const attachmentId = decodeURIComponent(id);
    const pool = await getPool();
    const req = pool.request();
    req.input("attachmentId", sql.NVarChar, attachmentId);

    await req.query(`
      DELETE FROM dbo.AnnualAttachments WHERE AttachmentId = @attachmentId
    `);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[DELETE /api/annual-attachments/[id]]", error);
    return NextResponse.json(
      { error: "Failed to delete attachment from SQL Server." },
      { status: 500 }
    );
  }
}
