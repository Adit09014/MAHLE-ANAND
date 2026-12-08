"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X, Image as ImageIcon, FileText, AlertCircle, ExternalLink } from "lucide-react";
import { loadAnnualAttachment } from "../lib/storage";
import { ProofAttachmentRef } from "../lib/types";

const attachmentCache = new Map<string, { fileName: string; mimeType: string; imageData: string }>();

function dataUrlToBlobUrl(dataUrl: string, mimeType: string): string | null {
  try {
    const parts = dataUrl.split(",");
    if (parts.length < 2) return null;
    const byteString = atob(parts[1]);
    const bytes = new Uint8Array(byteString.length);
    for (let i = 0; i < byteString.length; i++) {
      bytes[i] = byteString.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mimeType || "application/pdf" });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export interface ProofPreviewModalProps {
  attachments?: ProofAttachmentRef[];
  attachmentId?: string | null;
  fallbackFileName?: string;
  candidateName?: string;
  onClose: () => void;
}

export const ProofPreviewModal: React.FC<ProofPreviewModalProps> = ({
  attachments,
  attachmentId,
  fallbackFileName,
  candidateName,
  onClose,
}) => {
  const list: ProofAttachmentRef[] = useMemo(() => {
    if (attachments && attachments.length > 0) return attachments;
    if (attachmentId) {
      return [{ attachmentId, fileName: fallbackFileName || "Mail / Screenshot Proof" }];
    }
    return [];
  }, [attachments, attachmentId, fallbackFileName]);

  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = activeIndex < list.length ? activeIndex : 0;
  const activeRef = list[safeIndex] || null;
  const activeId = activeRef?.attachmentId || null;

  const [fetched, setFetched] = useState<{
    id: string;
    fileName: string;
    mimeType: string;
    imageData: string | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!activeId || attachmentCache.has(activeId)) return;
    let cancelled = false;

    loadAnnualAttachment(activeId)
      .then((res) => {
        if (cancelled) return;
        if (res.found && res.imageData) {
          const name = res.fileName || activeRef?.fileName || "Attachment";
          const mime =
            res.mimeType ||
            (res.imageData.startsWith("data:application/pdf") ? "application/pdf" : "image/jpeg");
          attachmentCache.set(activeId, { fileName: name, mimeType: mime, imageData: res.imageData });
          setFetched({ id: activeId, fileName: name, mimeType: mime, imageData: res.imageData, error: null });
        } else {
          setFetched({
            id: activeId,
            fileName: activeRef?.fileName || "Attachment",
            mimeType: activeRef?.mimeType || "image/jpeg",
            imageData: null,
            error: "Attachment could not be found in the database.",
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFetched({
            id: activeId,
            fileName: activeRef?.fileName || "Attachment",
            mimeType: activeRef?.mimeType || "image/jpeg",
            imageData: null,
            error: "Failed to load attachment from server.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeId, activeRef]);

  const cached = activeId ? attachmentCache.get(activeId) : undefined;
  const current = cached
    ? { fileName: cached.fileName, mimeType: cached.mimeType, imageData: cached.imageData, error: null }
    : fetched && fetched.id === activeId
    ? fetched
    : null;

  const dataUrl = current?.imageData || null;
  const mimeType =
    current?.mimeType ||
    (dataUrl?.startsWith("data:application/pdf") ? "application/pdf" : activeRef?.mimeType || "image/jpeg");
  const isPdf = mimeType.toLowerCase() === "application/pdf" || Boolean(dataUrl?.startsWith("data:application/pdf"));

  const pdfBlobUrl = useMemo(() => {
    if (!isPdf || !dataUrl) return null;
    return dataUrlToBlobUrl(dataUrl, "application/pdf");
  }, [isPdf, dataUrl]);

  useEffect(() => {
    return () => {
      if (pdfBlobUrl) URL.revokeObjectURL(pdfBlobUrl);
    };
  }, [pdfBlobUrl]);

  if (list.length === 0) return null;

  const loading = !current;
  const fileName = current?.fileName || activeRef?.fileName || "Attachment";
  const error = current?.error || null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${isPdf ? "max-w-2xl" : "max-w-lg"} rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden text-blue-950`}
      >
        {/* Small Pop-Up Header with Cut (X) Button */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/80 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${isPdf ? "bg-rose-100 text-rose-700" : "bg-sky-100 text-sky-800"}`}>
              {isPdf ? <FileText size={16} /> : <ImageIcon size={16} />}
            </div>
            <div className="min-w-0">
              <h4 className="text-xs font-extrabold text-blue-950 truncate">
                {candidateName ? `${candidateName} — Proof` : "Supporting Proof"}
                {list.length > 1 ? ` (${safeIndex + 1} of ${list.length})` : ""}
              </h4>
              <p className="text-[11px] text-slate-500 truncate">{fileName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close proof popup"
            title="Cut / Close"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Multi-Attachment Switcher (up to 4 images) */}
        {list.length > 1 && (
          <div className="flex items-center gap-1.5 border-b border-slate-100 bg-white px-4 py-2 overflow-x-auto">
            {list.map((att, idx) => (
              <button
                key={att.attachmentId}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition cursor-pointer shrink-0 ${
                  idx === safeIndex
                    ? "bg-blue-900 text-white shadow-2xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <ImageIcon size={11} />
                <span className="max-w-[110px] truncate">{att.fileName || `Image ${idx + 1}`}</span>
              </button>
            ))}
          </div>
        )}

        {/* Preview Body */}
        <div className="p-4 bg-slate-900/5 flex flex-col items-center justify-center min-h-[240px] max-h-[72vh] overflow-auto">
          {loading ? (
            <div className="flex flex-col items-center gap-2 py-8 text-slate-500">
              <div className="h-7 w-7 rounded-full border-3 border-slate-200 border-t-blue-700 animate-spin" />
              <span className="text-xs font-medium">Loading uploaded attachment…</span>
            </div>
          ) : error ? (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
              <AlertCircle size={16} className="shrink-0" />
              <span>{error}</span>
            </div>
          ) : isPdf && pdfBlobUrl ? (
            <div className="w-full space-y-2.5">
              <iframe
                src={pdfBlobUrl}
                title={fileName}
                className="w-full h-[56vh] rounded-xl border border-slate-200 bg-white"
              />
              <div className="flex justify-end">
                <a
                  href={pdfBlobUrl}
                  download={fileName}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-bold text-blue-900 hover:bg-blue-50"
                >
                  <ExternalLink size={12} /> Open / Download PDF
                </a>
              </div>
            </div>
          ) : dataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={dataUrl}
              alt={fileName}
              className="max-w-full max-h-[62vh] rounded-xl border border-slate-200 bg-white object-contain shadow-xs"
            />
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default ProofPreviewModal;
