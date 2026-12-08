import { NextResponse } from "next/server";
import getPool, { sql } from "@/lib/mssql";

const MAX_IMAGES_PER_NOM = 4;
const MAX_IMAGE_DATA_URL_LEN = 900 * 1024; // ~675 KB binary image after compression
const MAX_PDF_DATA_URL_LEN = 2100 * 1024;  // ~1.5 MB binary PDF

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      attachmentId,
      cycleKey,
      nominationId,
      fileName,
      mimeType,
      imageData,
    } = body as {
      attachmentId?: string;
      cycleKey?: string;
      nominationId?: string;
      fileName?: string;
      mimeType?: string;
      imageData?: string;
    };

    if (!attachmentId || !cycleKey || !nominationId || !imageData) {
      return NextResponse.json(
        { error: "Missing required attachment fields." },
        { status: 400 }
      );
    }

    const isImage =
      imageData.startsWith("data:image/png;base64,") ||
      imageData.startsWith("data:image/jpeg;base64,") ||
      imageData.startsWith("data:image/webp;base64,");
    const isPdf = imageData.startsWith("data:application/pdf;base64,");

    if (!isImage && !isPdf) {
      return NextResponse.json(
        { error: "Only compressed images (PNG, JPG, WEBP) or a single PDF are allowed." },
        { status: 400 }
      );
    }

    if (isImage && imageData.length > MAX_IMAGE_DATA_URL_LEN) {
      return NextResponse.json(
        { error: "Image exceeds lightweight database limit (~650 KB after compression). Please choose a smaller image." },
        { status: 400 }
      );
    }

    if (isPdf && imageData.length > MAX_PDF_DATA_URL_LEN) {
      return NextResponse.json(
        { error: "PDF exceeds the 1.5 MB lightweight database limit. Please compress the PDF and try again." },
        { status: 400 }
      );
    }

    const pool = await getPool();

    // Enforce max 4 images OR 1 single PDF per nomination in SQL Server
    const countReq = pool.request();
    countReq.input("nominationId", sql.NVarChar, nominationId);
    countReq.input("attachmentId", sql.NVarChar, attachmentId);
    const existingRes = await countReq.query(`
      SELECT AttachmentId, MimeType
      FROM dbo.AnnualAttachments
      WHERE NominationId = @nominationId AND AttachmentId <> @attachmentId
    `);
    const existingRows = existingRes.recordset as Array<{ AttachmentId: string; MimeType: string | null }>;
    const hasExistingPdf = existingRows.some((r) => (r.MimeType || "").toLowerCase() === "application/pdf");
    const existingImageCount = existingRows.filter((r) => (r.MimeType || "").toLowerCase() !== "application/pdf").length;

    if (isPdf && (hasExistingPdf || existingImageCount > 0)) {
      return NextResponse.json(
        { error: "Only 1 single PDF is allowed (and cannot be combined with image attachments)." },
        { status: 400 }
      );
    }
    if (isImage && hasExistingPdf) {
      return NextResponse.json(
        { error: "Cannot add images when a PDF is already attached. Remove the PDF first." },
        { status: 400 }
      );
    }
    if (isImage && existingImageCount >= MAX_IMAGES_PER_NOM) {
      return NextResponse.json(
        { error: `Maximum ${MAX_IMAGES_PER_NOM} image attachments allowed per nomination.` },
        { status: 400 }
      );
    }

    const req = pool.request();
    req.input("attachmentId", sql.NVarChar, attachmentId);
    req.input("cycleKey", sql.NVarChar, cycleKey);
    req.input("nominationId", sql.NVarChar, nominationId);
    req.input("fileName", sql.NVarChar, fileName || (isPdf ? "proof.pdf" : "proof.jpg"));
    req.input("mimeType", sql.NVarChar, isPdf ? "application/pdf" : (mimeType || "image/jpeg"));
    req.input("imageData", sql.NVarChar(sql.MAX), imageData);

    await req.query(`
      MERGE dbo.AnnualAttachments WITH (HOLDLOCK) AS target
      USING (VALUES (@attachmentId, @cycleKey, @nominationId, @fileName, @mimeType, @imageData))
        AS source (AttachmentId, CycleKey, NominationId, FileName, MimeType, ImageData)
      ON target.AttachmentId = source.AttachmentId
      WHEN MATCHED THEN
        UPDATE SET
          CycleKey = source.CycleKey,
          NominationId = source.NominationId,
          FileName = source.FileName,
          MimeType = source.MimeType,
          ImageData = source.ImageData,
          UploadedAt = GETDATE()
      WHEN NOT MATCHED THEN
        INSERT (AttachmentId, CycleKey, NominationId, FileName, MimeType, ImageData)
        VALUES (source.AttachmentId, source.CycleKey, source.NominationId, source.FileName, source.MimeType, source.ImageData);
    `);

    return NextResponse.json({ ok: true, attachmentId });
  } catch (error) {
    console.error("[POST /api/annual-attachments]", error);
    return NextResponse.json(
      { error: "Failed to save attachment to SQL Server." },
      { status: 500 }
    );
  }
}
