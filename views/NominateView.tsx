"use client";

import React, { useState, useMemo } from "react";
import { Lock, Clock, Calendar, CheckCircle2, ShieldAlert, FileText, Check, Edit3, X, MessageSquare, Upload, Image as ImageIcon, Eye, Users, Sparkles, UserPlus, Trophy, Trash2, AlertTriangle } from "lucide-react";
import { UNITS, CATEGORIES, ANNUAL_CATEGORIES, TORCH_BEARER_VALUES, MAX_ANNUAL_CFT_PARTICIPANTS, catById, unitById } from "../lib/constants";
import { AuthUser, Cycle, CycleType, Nomination, CftTeamMember, ProofAttachmentRef } from "../lib/types";
import { getCycleTimeline, getEffectiveEndDate, formatDatePretty, isNominationOpen, formatCycleLabel, isAnnualCycle, getCftUniqueParticipants, getNominationAttachments } from "../lib/helpers";
import { uploadAnnualAttachment, deleteAnnualAttachment } from "../lib/storage";
import Card from "../components/Card";
import Label from "../components/Label";
import Button from "../components/Button";
import Empty from "../components/Empty";
import Pill from "../components/Pill";
import ProofPreviewModal from "../components/ProofPreviewModal";

const inputCls =
  "w-full rounded-xl border border-blue-900/15 bg-white px-3.5 py-2.5 text-xs text-blue-950 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/20 shadow-xs transition";

const readOnlyCls =
  "w-full rounded-xl border border-blue-900/15 bg-blue-900/5 px-3.5 py-2.5 text-xs font-semibold text-blue-950 outline-none cursor-not-allowed";

const Field: React.FC<{ label: string; children: React.ReactNode; helpText?: string }> = ({
  label,
  children,
  helpText,
}) => (
  <label className="block space-y-1">
    <div className="flex items-center justify-between">
      <Label>{label}</Label>
      {helpText && <span className="text-[10px] text-slate-400 font-mono">{helpText}</span>}
    </div>
    {children}
  </label>
);

const MAFS_VALUES = [
  "1 Safety First",
  "2 Integrity",
  "3 Intrapreneurship",
  "4 Excellence Orientation",
  "5 Courtesy and Self Control",
];

const getWordCount = (str: string) => str.trim().split(/\s+/).filter(Boolean).length;

const ADD_NEW_PROJECT_SENTINEL = "__ADD_NEW__";
const MAX_PROOF_IMAGES = 4;
const MAX_PDF_BYTES = 1.5 * 1024 * 1024; // 1.5 MB max PDF to keep DB lightweight
const MAX_IMAGE_DATA_URL_LEN = 900 * 1024; // ~675 KB max Base64 string per image

interface DraftProofAttachment extends ProofAttachmentRef {
  previewDataUrl?: string;
  pendingDataUrl?: string;
  isExisting?: boolean;
}

async function compressImageToDataUrl(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Invalid image file."));
      img.onload = () => {
        const maxDim = 1200;
        const scale = Math.max(img.width, img.height) > maxDim ? maxDim / Math.max(img.width, img.height) : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ dataUrl: String(reader.result), mimeType: file.type || "image/jpeg" });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        // Re-encode to compact JPEG to avoid multi-MB PNG screenshots bloating SQL Server
        let dataUrl = canvas.toDataURL("image/jpeg", 0.75);
        if (dataUrl.length > 550 * 1024) {
          dataUrl = canvas.toDataURL("image/jpeg", 0.58);
        }
        resolve({ dataUrl, mimeType: "image/jpeg" });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

export interface NominateViewProps {
  cycle: Cycle;
  commit: (next: Cycle) => void;
  currentUser?: AuthUser | null;
  locked: boolean;
  month: string;
  setMonth: (m: string) => void;
  monthOptions: { value: string; label: string }[];
  cycleMode?: CycleType;
}

export const NominateView: React.FC<NominateViewProps> = ({
  cycle,
  commit,
  currentUser,
  locked,
  month,
  setMonth,
  monthOptions,
  cycleMode,
}) => {
  const isAnnual = cycleMode === "annual" || isAnnualCycle(cycle);
  const isHOD = Boolean(currentUser?.isHOD) || currentUser?.role === "hod";

  const availableCategories = useMemo(() => {
    return isAnnual ? ANNUAL_CATEGORIES : CATEGORIES;
  }, [isAnnual]);

  const [f, setF] = useState({
    name: currentUser?.name || "",
    code: currentUser?.code || "",
    unit: currentUser?.unitId || UNITS[0].id,
    location: "",
    targetHod: "",
    category: availableCategories[0]?.id || CATEGORIES[0].id,
    torchBearerValue: TORCH_BEARER_VALUES[0] as string,
    projectChoice: "",
    customProjectName: "",
    cftMembers: [] as CftTeamMember[],
    cftMemberQuery: "",
    gender: currentUser?.gender || "",
    citation: "",
    businessImpact: "",
    mafsValue: "1 Safety First",
    proofAttachments: [] as DraftProofAttachment[],
    removedAttachmentIds: [] as string[],
  });

  const [editingNomId, setEditingNomId] = useState<string | null>(null);
  const [deleteTargetNom, setDeleteTargetNom] = useState<Nomination | null>(null);
  const [isDeletingNom, setIsDeletingNom] = useState(false);
  const [msg, setMsg] = useState<{ bad: boolean; text: string } | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [viewProofNom, setViewProofNom] = useState<Nomination | null>(null);

  const [allEmployees, setAllEmployees] = useState<Array<{ code: string; name: string; unitId: string; role: string; isHOD: boolean; isAdmin?: boolean }>>([]);

  React.useEffect(() => {
    async function fetchEmps() {
      try {
        const res = await fetch("/api/employees");
        if (res.ok) {
          const data = await res.json();
          setAllEmployees(data.employees || []);
        }
      } catch {
        /* ignore */
      }
    }
    fetchEmps();
  }, []);

  // Ensure selected month exists in available pending monthOptions (monthly only)
  React.useEffect(() => {
    if (!isAnnual && monthOptions && monthOptions.length > 0 && !monthOptions.some((o) => o.value === month) && !editingNomId) {
      setMonth(monthOptions[0].value);
    }
  }, [isAnnual, month, monthOptions, editingNomId, setMonth]);

  const activeCategory =
    !editingNomId && availableCategories.length > 0 && !availableCategories.some((c) => c.id === f.category)
      ? availableCategories[0].id
      : f.category;

  const hodList = useMemo(() => allEmployees.filter(e => e.isHOD || e.role === "hod"), [allEmployees]);

  // Existing Annual CFT projects from current cycle nominations (for dropdown selection)
  const existingCftProjects = useMemo(() => {
    if (!isAnnual || !cycle.nominations) return [];
    const endorsedIds = new Set<string>();
    Object.values(cycle.endorsed || {}).forEach((bySlot) => {
      Object.values(bySlot || {}).forEach((id) => {
        if (id) endorsedIds.add(id);
      });
    });

    const projMap = new Map<string, { name: string; allNoms: Nomination[]; endorsedNoms: Nomination[] }>();
    cycle.nominations.forEach((n) => {
      if (n.category !== "best_project_cft") return;
      const raw = (n.projectName || "").trim();
      if (!raw) return;
      const key = raw.toLowerCase();
      if (!projMap.has(key)) {
        projMap.set(key, { name: raw, allNoms: [], endorsedNoms: [] });
      }
      const entry = projMap.get(key)!;
      entry.allNoms.push(n);
      if (endorsedIds.has(n.id)) entry.endorsedNoms.push(n);
    });
    return Array.from(projMap.values())
      .map((entry) => ({
        name: entry.name,
        totalApplied: getCftUniqueParticipants(entry.allNoms).length,
        totalEndorsed: getCftUniqueParticipants(entry.endorsedNoms).length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [isAnnual, cycle]);

  const timeline = getCycleTimeline(cycle);
  const nomPhase = timeline.nomination;
  const effectiveEnd = getEffectiveEndDate(nomPhase);
  const today = new Date().toISOString().slice(0, 10);
  const open = !locked && isNominationOpen(cycle);
  const cat = catById(activeCategory);
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));

  const closedReason = useMemo(() => {
    if (open) return null;
    if (nomPhase.isClosed) {
      return "The self-nomination window has been closed manually by Admin.";
    }
    if (cycle.stage === "validation") {
      return "The cycle has advanced to HOD Review & Endorsement stage. Self-nominations are now closed.";
    }
    if (cycle.stage === "judging") {
      return "The cycle has advanced to Panel Judging stage. Self-nominations are now closed.";
    }
    if (cycle.stage === "announced" || locked) {
      return "This cycle has been finalized and winners have been declared.";
    }
    if (today < nomPhase.startDate) {
      return `Self-nomination will open on ${formatDatePretty(nomPhase.startDate)}.`;
    }
    return `The self-nomination deadline (${formatDatePretty(effectiveEnd)}) has passed for this cycle.`;
  }, [open, nomPhase.isClosed, cycle.stage, locked, today, nomPhase.startDate, effectiveEnd]);

  const userCode = (currentUser?.code || "").toUpperCase();
  const userName = (currentUser?.name || "").toLowerCase().trim();

  // Filter nominations strictly filed by the logged-in user
  const userNominations = useMemo(() => {
    if (!cycle.nominations) return [];
    return cycle.nominations.filter(
      (n) =>
        !n._deleted &&
        ((userCode && n.code.toUpperCase() === userCode) ||
          (userName && n.name.toLowerCase().trim() === userName))
    );
  }, [cycle, userCode, userName]);

  // Annual-only: CFT nominations filed by someone else where current user was added as a team member (Read-Only)
  const addedCftNominations = useMemo(() => {
    if (!isAnnual || !cycle.nominations) return [];
    return cycle.nominations.filter((n) => {
      if (n._deleted) return false;
      if (n.category !== "best_project_cft") return false;
      const isOwn =
        (userCode && n.code.toUpperCase() === userCode) ||
        (userName && n.name.toLowerCase().trim() === userName);
      if (isOwn) return false;
      return (n.cftMembers || []).some(
        (m) =>
          (userCode && m.code && m.code.toUpperCase() === userCode) ||
          (userName && !m.code && m.name.toLowerCase().trim() === userName)
      );
    });
  }, [isAnnual, cycle, userCode, userName]);

  // Eligible CFT employees from DB (strictly employees — NO HODs and NO Admins)
  const eligibleCftEmployees = useMemo(() => {
    return allEmployees.filter(
      (e) =>
        !e.isHOD &&
        e.role !== "hod" &&
        !e.isAdmin &&
        e.role !== "admin" &&
        (!userCode || e.code.toUpperCase() !== userCode)
    );
  }, [allEmployees, userCode]);

  const cftSuggestions = useMemo(() => {
    const q = f.cftMemberQuery.trim().toLowerCase();
    if (!q) return [];
    const alreadyCodes = new Set(
      f.cftMembers.map((m) => (m.code || "").toUpperCase()).filter(Boolean)
    );
    return eligibleCftEmployees
      .filter(
        (e) =>
          !alreadyCodes.has(e.code.toUpperCase()) &&
          (e.name.toLowerCase().includes(q) || e.code.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [f.cftMemberQuery, f.cftMembers, eligibleCftEmployees]);

  const blockedHodOrAdminMatch = useMemo(() => {
    const q = f.cftMemberQuery.trim().toLowerCase();
    if (!q) return null;
    return (
      allEmployees.find(
        (e) =>
          (e.isHOD || e.role === "hod" || e.isAdmin || e.role === "admin") &&
          (e.name.toLowerCase() === q || e.code.toLowerCase() === q)
      ) || null
    );
  }, [f.cftMemberQuery, allEmployees]);

  if (isHOD) {
    return (
      <Card className="p-8 text-center space-y-4 max-w-xl mx-auto my-12 bg-white border border-amber-200 shadow-sm rounded-2xl">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600">
          <ShieldAlert size={28} />
        </div>
        <h3 className="text-lg font-bold text-blue-950">Self-Nomination Restricted for HODs</h3>
        <p className="text-xs text-slate-600 leading-relaxed">
          As a Head of Department (HOD), your role is to evaluate and endorse nominees submitted by your department members. HODs cannot file self-nominations.
        </p>
      </Card>
    );
  }

  const profileName = currentUser?.name || f.name;
  const profileCode = currentUser?.code || f.code;
  const profileUnit = currentUser?.unitId || f.unit;
  const profileGender = f.gender || currentUser?.gender || "";

  const handleAddDbCftMember = (emp: { code: string; name: string; unitId: string }) => {
    if (1 + f.cftMembers.length >= MAX_ANNUAL_CFT_PARTICIPANTS) {
      setMsg({ bad: true, text: `Maximum ${MAX_ANNUAL_CFT_PARTICIPANTS} participants allowed per CFT project (including you).` });
      return;
    }
    if (f.cftMembers.some((m) => m.code?.toUpperCase() === emp.code.toUpperCase())) return;
    setF((prev) => ({
      ...prev,
      cftMembers: [
        ...prev.cftMembers,
        { name: emp.name, code: emp.code, unit: emp.unitId, isExternal: false },
      ],
      cftMemberQuery: "",
    }));
  };

  const handleAddCustomCftMember = () => {
    const rawName = f.cftMemberQuery.trim();
    if (!rawName) return;
    if (blockedHodOrAdminMatch) {
      setMsg({ bad: true, text: `${blockedHodOrAdminMatch.name} is an HOD or Admin and cannot be added to a CFT team.` });
      return;
    }
    if (1 + f.cftMembers.length >= MAX_ANNUAL_CFT_PARTICIPANTS) {
      setMsg({ bad: true, text: `Maximum ${MAX_ANNUAL_CFT_PARTICIPANTS} participants allowed per CFT project (including you).` });
      return;
    }
    if (
      (userName && rawName.toLowerCase() === userName) ||
      f.cftMembers.some((m) => m.name.trim().toLowerCase() === rawName.toLowerCase())
    ) {
      setMsg({ bad: true, text: `"${rawName}" is already in this CFT team list.` });
      return;
    }
    setF((prev) => ({
      ...prev,
      cftMembers: [...prev.cftMembers, { name: rawName, isExternal: true }],
      cftMemberQuery: "",
    }));
  };

  const handleRemoveCftMember = (idx: number) => {
    setF((prev) => ({
      ...prev,
      cftMembers: prev.cftMembers.filter((_, i) => i !== idx),
    }));
  };

  const citationWords = getWordCount(f.citation);
  const impactWords = getWordCount(f.businessImpact);

  const handleCitationChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const words = getWordCount(val);
    if (words <= 500 || val.length < f.citation.length) {
      set("citation", val);
    }
  };

  const handleImpactChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const words = getWordCount(val);
    if (words <= 250 || val.length < f.businessImpact.length) {
      set("businessImpact", val);
    }
  };

  const handleStartEdit = (nom: Nomination) => {
    setEditingNomId(nom.id);
    const existingProj = (nom.projectName || "").trim();
    const matchesExisting = existingCftProjects.some(
      (p) => p.name.toLowerCase() === existingProj.toLowerCase()
    );
    setF((prev) => ({
      ...prev,
      category: nom.category,
      torchBearerValue: nom.torchBearerValue || TORCH_BEARER_VALUES[0],
      projectChoice: existingProj ? (matchesExisting ? existingProj : ADD_NEW_PROJECT_SENTINEL) : "",
      customProjectName: existingProj && !matchesExisting ? existingProj : "",
      cftMembers: nom.cftMembers ? [...nom.cftMembers] : [],
      cftMemberQuery: "",
      gender: nom.gender || "",
      citation: nom.citation || "",
      businessImpact: nom.businessImpact || "",
      location: nom.location || "",
      targetHod: nom.targetHod || "",
      mafsValue: nom.mafsValue || "1 Safety First",
      proofAttachments: getNominationAttachments(nom).map((att) => ({ ...att, isExisting: true })),
      removedAttachmentIds: [],
    }));
    setMsg(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCancelEdit = () => {
    setEditingNomId(null);
    setF((prev) => ({
      ...prev,
      citation: "",
      businessImpact: "",
      location: "",
      targetHod: "",
      projectChoice: "",
      customProjectName: "",
      cftMembers: [],
      cftMemberQuery: "",
      proofAttachments: [],
      removedAttachmentIds: [],
    }));
    setMsg(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetNom || isDeletingNom) return;
    if (!open) {
      setDeleteTargetNom(null);
      setMsg({ bad: true, text: "Nominations can only be deleted while the nomination window is open." });
      return;
    }

    setIsDeletingNom(true);
    try {
      // Remove any Annual proof attachments linked to this nomination
      if (isAnnual) {
        const atts = getNominationAttachments(deleteTargetNom);
        for (const att of atts) {
          if (att.attachmentId) {
            try {
              await deleteAnnualAttachment(att.attachmentId);
            } catch {
              /* ignore attachment cleanup errors so nomination deletion still completes */
            }
          }
        }
      }

      if (editingNomId === deleteTargetNom.id) {
        handleCancelEdit();
      }

      const nextNoms = [
        ...cycle.nominations.filter((n) => n.id !== deleteTargetNom.id),
        { ...deleteTargetNom, _deleted: true },
      ];

      // Clear any endorsement reference to this nomination if present
      let nextEndorsed = cycle.endorsed;
      if (cycle.endorsed) {
        let touched = false;
        const cleanedEndorsed: Record<string, Record<string, string>> = { ...cycle.endorsed };
        Object.keys(cleanedEndorsed).forEach((uId) => {
          const picks = cleanedEndorsed[uId];
          if (!picks) return;
          const updatedPicks = { ...picks };
          let unitTouched = false;
          Object.keys(updatedPicks).forEach((slotKey) => {
            if (updatedPicks[slotKey] === deleteTargetNom.id) {
              updatedPicks[slotKey] = "";
              unitTouched = true;
              touched = true;
            }
          });
          if (unitTouched) {
            cleanedEndorsed[uId] = updatedPicks;
          }
        });
        if (touched) nextEndorsed = cleanedEndorsed;
      }

      await Promise.resolve(commit({ ...cycle, nominations: nextNoms, endorsed: nextEndorsed }));
      const catName = catById(deleteTargetNom.category)?.name || deleteTargetNom.category;
      setMsg({
        bad: false,
        text: `Self-nomination under ${catName} has been deleted.`,
      });
      setDeleteTargetNom(null);
    } catch {
      setMsg({
        bad: true,
        text: "Failed to delete nomination. Please try again.",
      });
    } finally {
      setIsDeletingNom(false);
    }
  };

  const handleProofFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;

    const current = f.proofAttachments;
    const hasPdf = current.some((a) => (a.mimeType || "").toLowerCase() === "application/pdf");

    setUploadingProof(true);
    setMsg(null);

    try {
      const nextAdditions: DraftProofAttachment[] = [];
      const baseCode = (profileCode || "EMP").trim().toUpperCase();

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
        const isImage = file.type.startsWith("image/");

        if (!isPdf && !isImage) {
          setMsg({ bad: true, text: "Only images (PNG, JPG, WEBP) or a single PDF are allowed." });
          break;
        }

        if (isPdf) {
          if (current.length > 0 || nextAdditions.length > 0 || files.length > 1) {
            setMsg({
              bad: true,
              text: "You can attach either 1 single PDF OR up to 4 images (not both). Remove existing files to attach a PDF.",
            });
            break;
          }
          if (file.size > MAX_PDF_BYTES) {
            setMsg({
              bad: true,
              text: `PDF "${file.name}" is too large (${(file.size / (1024 * 1024)).toFixed(2)} MB). Keep PDFs under 1.5 MB so the database stays fast.`,
            });
            break;
          }
          const dataUrl = await readFileAsDataUrl(file);
          const attachmentId = `${baseCode}-${Date.now()}-${i}`;
          nextAdditions.push({
            attachmentId,
            fileName: file.name,
            mimeType: "application/pdf",
            pendingDataUrl: dataUrl,
          });
          break;
        }

        // Image path
        if (hasPdf) {
          setMsg({ bad: true, text: "A PDF is already attached. Remove the PDF first if you want to upload images." });
          break;
        }
        if (current.length + nextAdditions.length >= MAX_PROOF_IMAGES) {
          setMsg({ bad: true, text: `Maximum ${MAX_PROOF_IMAGES} images allowed per nomination.` });
          break;
        }

        const { dataUrl, mimeType } = await compressImageToDataUrl(file);
        if (dataUrl.length > MAX_IMAGE_DATA_URL_LEN) {
          setMsg({ bad: true, text: `Image "${file.name}" is still too large after compression. Please use a smaller image.` });
          continue;
        }
        const attachmentId = `${baseCode}-${Date.now()}-${i}`;
        nextAdditions.push({
          attachmentId,
          fileName: file.name,
          mimeType,
          previewDataUrl: dataUrl,
          pendingDataUrl: dataUrl,
        });
      }

      if (nextAdditions.length > 0) {
        setF((prev) => ({
          ...prev,
          proofAttachments: [...prev.proofAttachments, ...nextAdditions],
        }));
      }
    } catch {
      setMsg({ bad: true, text: "Could not process the selected file. Please try again." });
    } finally {
      setUploadingProof(false);
    }
  };

  const handleRemoveProof = (attachmentId: string) => {
    setF((prev) => {
      const target = prev.proofAttachments.find((a) => a.attachmentId === attachmentId);
      return {
        ...prev,
        proofAttachments: prev.proofAttachments.filter((a) => a.attachmentId !== attachmentId),
        removedAttachmentIds: target?.isExisting
          ? [...prev.removedAttachmentIds, attachmentId]
          : prev.removedAttachmentIds,
      };
    });
  };

  const submit = async () => {
    if (!open) {
      return setMsg({
        bad: true,
        text: closedReason || "Self-nomination is currently closed for this cycle.",
      });
    }

    const code = (profileCode || "").trim().toUpperCase();
    const name = (profileName || "").trim();
    const unit = (profileUnit || "").trim();

    if (!name || !code)
      return setMsg({ bad: true, text: "Your employee profile details could not be found." });

    if (!f.citation.trim())
      return setMsg({
        bad: true,
        text: "Please write details for 'Projects Undertaken / Key Contribution'.",
      });

    if (citationWords > 500)
      return setMsg({
        bad: true,
        text: "Projects Undertaken / Key Contribution exceeds the 500-word limit.",
      });

    if (!f.businessImpact.trim())
      return setMsg({
        bad: true,
        text: "Please write details for 'Business Impact'.",
      });

    if (impactWords > 250)
      return setMsg({
        bad: true,
        text: "Business Impact exceeds the 250-word limit.",
      });

    if (!f.location)
      return setMsg({
        bad: true,
        text: "Please select a Location.",
      });

    if (f.location === "Head Office(H.O)" && !f.targetHod)
      return setMsg({
        bad: true,
        text: "Please select a Target HOD for Approval since you selected Head Office.",
      });

    if (cat?.splitByGender && !profileGender)
      return setMsg({
        bad: true,
        text: "Employee of the Month is declared for a male and female winner — please select gender.",
      });

    if (isAnnual && activeCategory === "torchbearer" && !f.torchBearerValue) {
      return setMsg({
        bad: true,
        text: "Please select a Torch Bearer Value (Safety, Integrity, Intrapreneurship, Excellence Orientation, or Courtesy and self-control).",
      });
    }

    let resolvedProjectName = "";
    if (isAnnual && activeCategory === "best_project_cft") {
      resolvedProjectName =
        f.projectChoice === ADD_NEW_PROJECT_SENTINEL
          ? f.customProjectName.trim()
          : f.projectChoice.trim();
      if (!resolvedProjectName) {
        return setMsg({
          bad: true,
          text: "Please select an existing CFT Project or add a new project name.",
        });
      }
      const existingProj = existingCftProjects.find(
        (p) => p.name.toLowerCase() === resolvedProjectName.toLowerCase()
      );
      if (existingProj) {
        resolvedProjectName = existingProj.name; // Reuse canonical casing
        if (!editingNomId && existingProj.totalEndorsed >= MAX_ANNUAL_CFT_PARTICIPANTS) {
          return setMsg({
            bad: true,
            text: `Project "${existingProj.name}" already has the maximum ${MAX_ANNUAL_CFT_PARTICIPANTS} endorsed participants.`,
          });
        }
      }
    }

    let targetUnit = unit;
    if (f.location === "Head Office(H.O)") {
      const hodEmp = hodList.find((h) => h.code === f.targetHod);
      if (hodEmp && hodEmp.unitId) {
        targetUnit = hodEmp.unitId;
      }
    } else if (f.location) {
      targetUnit = f.location;
    }

    const isSameAnnualSlot = (a: Nomination) => {
      if (a.category !== activeCategory) return false;
      if (activeCategory === "torchbearer") return a.torchBearerValue === f.torchBearerValue;
      if (activeCategory === "best_project_cft") {
        return (a.projectName || "").trim().toLowerCase() === resolvedProjectName.toLowerCase();
      }
      return true;
    };

    if (!editingNomId) {
      if (isAnnual) {
        if (userNominations.some(isSameAnnualSlot)) {
          return setMsg({
            bad: true,
            text:
              activeCategory === "torchbearer"
                ? `You have already filed a Torch Bearer nomination under '${f.torchBearerValue}'.`
                : activeCategory === "best_project_cft"
                  ? `You have already filed a nomination for CFT Project '${resolvedProjectName}'.`
                  : `You have already filed a nomination under '${cat?.name}' for ${formatCycleLabel(cycle.month)}.`,
          });
        }
      } else {
        // Monthly rules (unchanged)
        if (userNominations.some((n) => n.category === activeCategory))
          return setMsg({
            bad: true,
            text: `You have already filed a nomination under '${cat?.name}' for this month. You may edit your existing entry or nominate yourself in other categories.`,
          });
        if (userNominations.length >= 2)
          return setMsg({
            bad: true,
            text: `You can nominate a maximum of two categories per month. Please edit an existing nomination to change categories.`,
          });
      }
    } else {
      if (isAnnual) {
        if (userNominations.some((n) => n.id !== editingNomId && isSameAnnualSlot(n))) {
          return setMsg({
            bad: true,
            text: `You already have another nomination under '${cat?.name}' for the same selection.`,
          });
        }
      } else if (userNominations.some((n) => n.id !== editingNomId && n.category === activeCategory)) {
        return setMsg({
          bad: true,
          text: `You have already filed another nomination under '${cat?.name}' for this month.`,
        });
      }
    }

    const nomIdToSave = editingNomId || `${code}-${activeCategory}-${Date.now()}`;

    // Upload any new Annual proof attachments to dbo.AnnualAttachments first
    const cleanAttachments: ProofAttachmentRef[] = [];
    if (isAnnual && f.proofAttachments.length > 0) {
      setUploadingProof(true);
      try {
        for (const att of f.proofAttachments) {
          if (att.pendingDataUrl) {
            const uploadRes = await uploadAnnualAttachment({
              attachmentId: att.attachmentId,
              cycleKey: cycle.month,
              nominationId: nomIdToSave,
              fileName: att.fileName,
              mimeType: att.mimeType || "image/jpeg",
              imageData: att.pendingDataUrl,
            });
            if (!uploadRes.ok) {
              setUploadingProof(false);
              return setMsg({
                bad: true,
                text: uploadRes.error || `Failed to save "${att.fileName}" to the database.`,
              });
            }
          }
          cleanAttachments.push({
            attachmentId: att.attachmentId,
            fileName: att.fileName,
            mimeType: att.mimeType,
          });
        }
      } catch {
        setUploadingProof(false);
        return setMsg({
          bad: true,
          text: "Network error while uploading attachment(s).",
        });
      }
      setUploadingProof(false);
    }

    // Delete any removed existing attachments so dbo.AnnualAttachments stays lightweight
    if (isAnnual && f.removedAttachmentIds.length > 0) {
      for (const removedId of f.removedAttachmentIds) {
        await deleteAnnualAttachment(removedId);
      }
    }

    if (editingNomId) {
      // Update existing nomination
      const nextNoms = cycle.nominations.map((n) => {
        if (n.id === editingNomId) {
          return {
            ...n,
            unit: targetUnit,
            category: activeCategory,
            cycleType: isAnnual ? ("annual" as const) : n.cycleType,
            torchBearerValue: isAnnual && activeCategory === "torchbearer" ? f.torchBearerValue : undefined,
            projectName: isAnnual && activeCategory === "best_project_cft" ? resolvedProjectName : undefined,
            cftMembers: isAnnual && activeCategory === "best_project_cft" ? f.cftMembers : undefined,
            proofAttachments: isAnnual && cleanAttachments.length > 0 ? cleanAttachments : undefined,
            proofAttachmentId: isAnnual ? (cleanAttachments[0]?.attachmentId || undefined) : undefined,
            proofFileName: isAnnual ? (cleanAttachments[0]?.fileName || undefined) : undefined,
            gender: cat?.splitByGender ? profileGender : (isAnnual ? (currentUser?.gender || n.gender) : ""),
            citation: f.citation.trim(),
            businessImpact: f.businessImpact.trim(),
            location: f.location,
            targetHod: f.location === "Head Office(H.O)" ? f.targetHod : "",
            mafsValue: f.mafsValue,
            submittedAt: new Date().toISOString(),
          };
        }
        return n;
      });

      commit({ ...cycle, nominations: nextNoms });
      setEditingNomId(null);
      setF((prev) => ({
        ...prev,
        citation: "",
        businessImpact: "",
        location: "",
        targetHod: "",
        projectChoice: "",
        customProjectName: "",
        cftMembers: [],
        cftMemberQuery: "",
        proofAttachments: [],
        removedAttachmentIds: [],
      }));
      setMsg({ bad: false, text: `Self-nomination under ${cat?.name} updated successfully!` });
    } else {
      // Create new nomination
      const nom: Nomination = {
        id: nomIdToSave,
        name,
        code,
        unit: targetUnit,
        category: activeCategory,
        cycleType: isAnnual ? "annual" : "monthly",
        torchBearerValue: isAnnual && activeCategory === "torchbearer" ? f.torchBearerValue : undefined,
        projectName: isAnnual && activeCategory === "best_project_cft" ? resolvedProjectName : undefined,
        cftMembers: isAnnual && activeCategory === "best_project_cft" ? f.cftMembers : undefined,
        proofAttachments: isAnnual && cleanAttachments.length > 0 ? cleanAttachments : undefined,
        proofAttachmentId: isAnnual && cleanAttachments[0] ? cleanAttachments[0].attachmentId : undefined,
        proofFileName: isAnnual && cleanAttachments[0] ? cleanAttachments[0].fileName : undefined,
        gender: cat?.splitByGender ? profileGender : (isAnnual ? (currentUser?.gender || "") : ""),
        citation: f.citation.trim(),
        businessImpact: f.businessImpact.trim(),
        location: f.location,
        targetHod: f.location === "Head Office(H.O)" ? f.targetHod : "",
        mafsValue: f.mafsValue,
        evidence: "",
        submittedAt: new Date().toISOString(),
        validated: null,
        hrNote: "",
      };

      commit({ ...cycle, nominations: [...cycle.nominations, nom] });
      setF((prev) => ({
        ...prev,
        citation: "",
        businessImpact: "",
        location: "",
        targetHod: "",
        projectChoice: "",
        customProjectName: "",
        cftMembers: [],
        cftMemberQuery: "",
        proofAttachments: [],
        removedAttachmentIds: [],
      }));
      setMsg({ bad: false, text: `Self-nomination successfully filed under ${cat?.name}.` });
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* 1. Self-Nomination Form Card */}
      <Card className="p-6 border border-blue-900/10 shadow-xs bg-white">
        <div className="flex items-center justify-between gap-3 border-b border-blue-900/10 pb-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-bold tracking-tight text-blue-950 flex items-center gap-2 flex-wrap">
              {editingNomId ? "Edit Self-Nomination" : "Self-Nomination Form"}
              {editingNomId && (
                <span className="rounded-md bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                  Editing Existing Entry
                </span>
              )}
            </h2>
            <p className="mt-0.5 text-xs text-blue-900/60">
              {editingNomId
                ? "Modify your nomination details (Location, Target HOD, Category, MAFS values, Citation, Impact) below."
                : "Auto-filled profile details. You can nominate yourself across multiple categories."}
            </p>
          </div>
          <div className="flex items-center justify-end gap-2 shrink-0">
            {isAnnual && cat?.prize && (
              <div
                className="prize-glow-badge inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-gradient-to-r from-amber-100 via-yellow-50 to-amber-100 px-3 py-1 text-xs font-extrabold tracking-tight text-amber-950 whitespace-nowrap"
                title="Award Prize Money"
              >
                <Trophy size={13} className="text-amber-700 shrink-0" />
                <span>{cat.prize}</span>
              </div>
            )}
            {nomPhase.isExtended && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-300 px-3 py-1 text-xs font-bold text-amber-900 whitespace-nowrap">
                <Clock size={12} /> Extended to {formatDatePretty(effectiveEnd)}
              </span>
            )}
          </div>
        </div>

        {/* Editing active notification banner */}
        {editingNomId && (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950 font-medium">
            <div className="flex items-center gap-2">
              <Edit3 size={15} className="text-amber-700 shrink-0" />
              <span>You are currently editing your nomination for <strong>{cat?.name}</strong>.</span>
            </div>
            <button
              type="button"
              onClick={handleCancelEdit}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-200/60 hover:bg-amber-200 px-2.5 py-1 text-[11px] font-bold text-amber-900"
            >
              <X size={13} /> Cancel Edit
            </button>
          </div>
        )}

        {/* Timeline Information Banner */}
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-blue-900/5 border border-blue-900/10 px-3.5 py-2.5 text-xs text-blue-950 font-medium">
          <Calendar size={15} className="text-blue-700 shrink-0" />
          <span>
            Submission Window: <strong>{formatDatePretty(nomPhase.startDate)}</strong> – <strong>{formatDatePretty(effectiveEnd)}</strong>
            {nomPhase.isExtended ? " (Admin Extended)" : ""}
          </span>
        </div>

        {!open && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900">
            <Lock size={14} className="shrink-0 text-rose-700" />
            <span>{closedReason || "The nomination window is currently closed for this cycle."}</span>
          </div>
        )}

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {isAnnual ? (
            <Field label="Annual Award Cycle">
              <div className={`${readOnlyCls} flex items-center gap-2`}>
                <Sparkles size={13} className="text-amber-600 shrink-0" />
                <span>{formatCycleLabel(cycle.month)} (Once a Year)</span>
              </div>
            </Field>
          ) : (
            <Field label="Nomination Month">
              <select
                className={inputCls}
                value={month}
                disabled={Boolean(editingNomId)}
                onChange={(e) => setMonth(e.target.value)}
              >
                {monthOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {/* Profile Auto-filled locked fields - strictly static */}
          <Field label="Employee Name (Auto-Filled - Static)">
            <input
              className={readOnlyCls}
              value={profileName}
              readOnly
              disabled
              title="Locked to your registered profile (Static)"
            />
          </Field>
          <Field label="Employee Code (Auto-Filled - Static)">
            <input
              className={`${readOnlyCls} font-mono uppercase`}
              value={profileCode}
              readOnly
              disabled
              title="Locked to your registered profile (Static)"
            />
          </Field>
          <Field label="Location">
            <select
              className={inputCls}
              value={f.location}
              disabled={!open}
              onChange={(e) => set("location", e.target.value)}
            >
              <option value="">Select Location</option>
              <option value="Head Office(H.O)">Head Office(H.O)</option>
              <option value="PUNE">PUNE</option>
              <option value="CHENNAI">CHENNAI</option>
              <option value="KHANDSA">KHANDSA</option>
              <option value="PARWANOO">PARWANOO</option>
            </select>
          </Field>
          {f.location === "Head Office(H.O)" && (
            <Field label="Target HOD for Approval">
              <select
                className={inputCls}
                value={f.targetHod}
                disabled={!open}
                onChange={(e) => set("targetHod", e.target.value)}
              >
                <option value="">Select HOD</option>
                {hodList.map((h) => (
                  <option key={h.code} value={h.code}>
                    {h.name} ({unitById(h.unitId)?.name || h.unitId})
                  </option>
                ))}
              </select>
            </Field>
          )}

          <Field label="Award Category">
            <select
              className={inputCls}
              value={activeCategory}
              disabled={!open}
              onChange={(e) => {
                const nextCat = e.target.value;
                setF((prev) => ({
                  ...prev,
                  category: nextCat,
                  projectChoice: nextCat === "best_project_cft" ? prev.projectChoice : "",
                  customProjectName: nextCat === "best_project_cft" ? prev.customProjectName : "",
                }));
              }}
            >
              {availableCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>

          {isAnnual && activeCategory === "torchbearer" && (
            <Field label="Select Torch Bearer Value">
              <select
                className={inputCls}
                value={f.torchBearerValue}
                disabled={!open}
                onChange={(e) => set("torchBearerValue", e.target.value)}
              >
                {TORCH_BEARER_VALUES.map((val) => (
                  <option key={val} value={val}>
                    MAHLE Value – {val}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {isAnnual && activeCategory === "best_project_cft" && (
            <div className="sm:col-span-2 grid gap-3 sm:grid-cols-2 rounded-xl border border-sky-200/80 bg-sky-50/40 p-3.5">
              <Field label="Select CFT Project (or Add New)">
                <select
                  className={inputCls}
                  value={f.projectChoice}
                  disabled={!open}
                  onChange={(e) => set("projectChoice", e.target.value)}
                >
                  <option value="">-- Choose Existing Project or Add New --</option>
                  {existingCftProjects.map((p) => (
                    <option
                      key={p.name}
                      value={p.name}
                      disabled={p.totalEndorsed >= MAX_ANNUAL_CFT_PARTICIPANTS}
                    >
                      {p.name} ({p.totalApplied} applied · {p.totalEndorsed}/{MAX_ANNUAL_CFT_PARTICIPANTS} endorsed)
                    </option>
                  ))}
                  <option value={ADD_NEW_PROJECT_SENTINEL}>+ Project not listed? Add New Project</option>
                </select>
              </Field>

              {f.projectChoice === ADD_NEW_PROJECT_SENTINEL && (
                <Field label="New CFT Project Name">
                  <input
                    type="text"
                    className={inputCls}
                    placeholder="Enter your CFT project title..."
                    value={f.customProjectName}
                    disabled={!open}
                    onChange={(e) => set("customProjectName", e.target.value)}
                  />
                </Field>
              )}

              <div className="sm:col-span-2 flex items-center gap-2 text-[11px] text-sky-900 font-medium">
                <Users size={13} className="text-sky-700 shrink-0" />
                <span>
                  Cross Functional Team: All members selecting the same project are evaluated together as <strong>one team</strong> (max {MAX_ANNUAL_CFT_PARTICIPANTS} participants per project).
                </span>
              </div>

              {/* Add CFT Team Members (Employees Only — No HOD/Admin; DB Suggest or Custom Name) */}
              <div className="sm:col-span-2 space-y-2.5 pt-2 border-t border-sky-200/70">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <Label>
                    Add Project Team Members ({1 + f.cftMembers.length} / {MAX_ANNUAL_CFT_PARTICIPANTS} Participants)
                  </Label>
                  <span className="text-[10px] text-slate-500">
                    Employees only (HODs &amp; Admins excluded)
                  </span>
                </div>

                {/* Current Member Chips (Applicant #1 locked + added members) */}
                <div className="flex flex-wrap gap-1.5">
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-blue-900 text-white px-2.5 py-1 text-[11px] font-bold">
                    <span>You: {profileName || "Applicant"}</span>
                    {profileCode && <span className="font-mono text-[10px] opacity-80">({profileCode})</span>}
                  </span>
                  {f.cftMembers.map((m, idx) => (
                    <span
                      key={`${m.code || m.name}-${idx}`}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${m.isExternal
                        ? "border-amber-300 bg-amber-50 text-amber-950"
                        : "border-sky-300 bg-white text-blue-950"
                        }`}
                    >
                      <span>{m.name}</span>
                      <span className="text-[10px] font-mono text-slate-500">
                        {m.code ? `(${m.code})` : "(Non-DB)"}
                      </span>
                      {open && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCftMember(idx)}
                          title="Remove member"
                          className="ml-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </span>
                  ))}
                </div>

                {/* Typeahead Search / Add Input */}
                {open && 1 + f.cftMembers.length < MAX_ANNUAL_CFT_PARTICIPANTS && (
                  <div className="space-y-1.5">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        className={inputCls}
                        placeholder="Type employee name or code to suggest from database, or type a new name..."
                        value={f.cftMemberQuery}
                        onChange={(e) => set("cftMemberQuery", e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            if (cftSuggestions.length === 1) {
                              handleAddDbCftMember(cftSuggestions[0]);
                            } else if (f.cftMemberQuery.trim()) {
                              handleAddCustomCftMember();
                            }
                          }
                        }}
                      />
                    </div>

                    {f.cftMemberQuery.trim() && (
                      <div className="rounded-xl border border-slate-200 bg-white shadow-md divide-y divide-slate-100 max-h-48 overflow-y-auto">
                        {blockedHodOrAdminMatch && (
                          <div className="px-3 py-2 text-[11px] font-semibold text-rose-700 bg-rose-50">
                            {blockedHodOrAdminMatch.name} ({blockedHodOrAdminMatch.code}) is an HOD/Admin and cannot be added to CFT teams.
                          </div>
                        )}
                        {cftSuggestions.map((emp) => (
                          <button
                            key={emp.code}
                            type="button"
                            onClick={() => handleAddDbCftMember(emp)}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-sky-50 cursor-pointer transition"
                          >
                            <div>
                              <strong className="text-blue-950">{emp.name}</strong>
                              <span className="ml-2 font-mono text-[10px] text-slate-500">{emp.code}</span>
                            </div>
                            <span className="text-[10px] font-semibold text-sky-800 bg-sky-100 px-2 py-0.5 rounded">
                              {unitById(emp.unitId)?.name || emp.unitId}
                            </span>
                          </button>
                        ))}
                        {!blockedHodOrAdminMatch &&
                          !cftSuggestions.some(
                            (e) => e.name.toLowerCase() === f.cftMemberQuery.trim().toLowerCase()
                          ) && (
                            <button
                              type="button"
                              onClick={handleAddCustomCftMember}
                              className="w-full flex items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-amber-900 bg-amber-50/50 hover:bg-amber-100/70 cursor-pointer transition"
                            >
                              <UserPlus size={13} className="text-amber-700 shrink-0" />
                              <span>
                                Add &ldquo;{f.cftMemberQuery.trim()}&rdquo; (Not in Employee DB — saved on this project only)
                              </span>
                            </button>
                          )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
          {cat?.splitByGender && (
            <Field label="Declared Under">
              <select
                className={inputCls}
                value={profileGender}
                disabled={!open}
                onChange={(e) => set("gender", e.target.value)}
              >
                <option value="">Select Gender</option>
                <option>Male</option>
                <option>Female</option>
              </select>
            </Field>
          )}

          {/* MAFS Values Demonstrated Single Tick Option */}
          <div className="sm:col-span-2 space-y-2 pt-1 border-t border-slate-100">
            <Label>MAFS Values Demonstrated (Select One Option)</Label>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {MAFS_VALUES.map((valStr) => {
                const isSelected = f.mafsValue === valStr;
                return (
                  <label
                    key={valStr}
                    onClick={() => open && set("mafsValue", valStr)}
                    className={`flex items-center gap-2.5 rounded-xl border p-3 cursor-pointer transition text-xs font-semibold ${isSelected
                      ? "border-sky-500 bg-sky-50 text-blue-950 shadow-2xs ring-1 ring-sky-400"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      } ${!open ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    <div
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${isSelected
                        ? "border-sky-600 bg-sky-600 text-white"
                        : "border-slate-300 bg-white"
                        }`}
                    >
                      {isSelected && <Check size={10} className="stroke-[3]" />}
                    </div>
                    <span>{valStr}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Projects Undertaken / Key Contribution (Max 500 Words) */}
          <div className="sm:col-span-2 pt-1">
            <Field
              label="Projects Undertaken / Key Contribution"
              helpText={`${citationWords} / 500 words`}
            >
              <div className="relative">
                {isAnnual && cat?.citationWatermark && !f.citation && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-0 z-10 px-3.5 py-2.5 text-xs text-slate-400/90 italic whitespace-pre-wrap leading-relaxed"
                  >
                    {activeCategory === "torchbearer"
                      ? `${cat.citationWatermark} (${f.torchBearerValue})`
                      : cat.citationWatermark}
                  </div>
                )}
                <textarea
                  rows={5}
                  className={inputCls}
                  placeholder={
                    isAnnual && cat?.citationWatermark
                      ? ""
                      : "Preferably format your key contributions and projects undertaken in bullet points."
                  }
                  value={f.citation}
                  disabled={!open}
                  onChange={handleCitationChange}
                />
              </div>
            </Field>
          </div>

          {/* Business Impact (Max 250 Words) */}
          <div className="sm:col-span-2">
            <Field
              label="Business Impact"
              helpText={`${impactWords} / 250 words`}
            >
              <div className="relative">
                {isAnnual && cat?.impactWatermark && !f.businessImpact && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none select-none absolute inset-0 z-10 px-3.5 py-2.5 text-xs text-slate-400/90 italic whitespace-pre-wrap leading-relaxed"
                  >
                    {activeCategory === "torchbearer"
                      ? `${cat.impactWatermark} (${f.torchBearerValue})`
                      : cat.impactWatermark}
                  </div>
                )}
                <textarea
                  rows={4}
                  className={inputCls}
                  placeholder={
                    isAnnual && cat?.impactWatermark
                      ? ""
                      : "Preferably detail measurable business impact and ROI in bullet points."
                  }
                  value={f.businessImpact}
                  disabled={!open}
                  onChange={handleImpactChange}
                />
              </div>
            </Field>
          </div>

          {/* Annual-Only Optional Proof Upload (Up to 4 compressed images OR 1 single PDF) */}
          {isAnnual && (
            <div className="sm:col-span-2 space-y-2.5 pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <Label>Appreciation Mail / Proof Attachments (Optional — Annual Only)</Label>
                <span className="text-[10px] text-slate-400 font-mono">
                  Up to 4 Images (auto-compressed) OR 1 PDF (max 1.5 MB)
                </span>
              </div>

              {(() => {
                const hasPdf = f.proofAttachments.some(
                  (a) => (a.mimeType || "").toLowerCase() === "application/pdf"
                );
                const canAddMore = !hasPdf && f.proofAttachments.length < MAX_PROOF_IMAGES;
                return canAddMore ? (
                  <label
                    className={`flex items-center justify-center gap-2.5 rounded-xl border border-dashed border-blue-900/25 bg-slate-50/70 px-4 py-3.5 text-xs font-semibold text-blue-950 transition ${open && !uploadingProof
                      ? "cursor-pointer hover:border-blue-600 hover:bg-sky-50/40"
                      : "opacity-60 cursor-not-allowed"
                      }`}
                  >
                    <Upload size={16} className="text-blue-700 shrink-0" />
                    <span>
                      {uploadingProof
                        ? "Optimizing attachment…"
                        : f.proofAttachments.length > 0
                          ? `Add more images (${f.proofAttachments.length}/${MAX_PROOF_IMAGES} attached)`
                          : "Upload up to 4 screenshots/photos OR 1 single PDF"}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept={
                        f.proofAttachments.length > 0
                          ? "image/png,image/jpeg,image/webp"
                          : "image/png,image/jpeg,image/webp,application/pdf"
                      }
                      disabled={!open || uploadingProof}
                      onChange={handleProofFileChange}
                      className="hidden"
                    />
                  </label>
                ) : null;
              })()}

              {f.proofAttachments.length > 0 && (
                <div className="grid gap-2 sm:grid-cols-2">
                  {f.proofAttachments.map((att) => {
                    const isPdfAtt = (att.mimeType || "").toLowerCase() === "application/pdf";
                    return (
                      <div
                        key={att.attachmentId}
                        className="flex items-center justify-between gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {att.previewDataUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={att.previewDataUrl}
                              alt={att.fileName}
                              className="h-9 w-9 rounded-lg border border-emerald-200 object-cover bg-white shrink-0"
                            />
                          ) : (
                            <div
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${isPdfAtt
                                ? "bg-rose-100 text-rose-700"
                                : "bg-emerald-100 text-emerald-700"
                                }`}
                            >
                              {isPdfAtt ? <FileText size={16} /> : <ImageIcon size={16} />}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-emerald-950 truncate">{att.fileName}</p>
                            <p className="text-[10px] text-emerald-700">
                              {isPdfAtt ? "PDF Attached" : "Compressed Image"}
                            </p>
                          </div>
                        </div>
                        {open && (
                          <button
                            type="button"
                            onClick={() => handleRemoveProof(att.attachmentId)}
                            title="Remove attachment"
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 cursor-pointer"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {!isAnnual && cat && (
          <p className="mt-4 rounded-xl bg-blue-900/5 p-3.5 text-xs leading-relaxed text-blue-900/70 border border-blue-900/10">
            <strong className="font-bold text-blue-950">{cat.name}:</strong> {cat.blurb}
          </p>
        )}

        {msg && (
          <div
            className={`mt-4 flex items-center gap-2 rounded-xl p-3 text-xs font-medium ${msg.bad
              ? "border border-red-200 bg-red-50 text-red-800"
              : "border border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
          >
            {msg.bad ? <ShieldAlert size={16} /> : <CheckCircle2 size={16} />}
            <span>{msg.text}</span>
          </div>
        )}

        <div className="mt-5 flex items-center gap-3">
          <Button onClick={submit} disabled={!open || uploadingProof}>
            {uploadingProof
              ? "Saving Attachment…"
              : editingNomId
                ? "Save & Update Nomination"
                : "Submit Self-Nomination"}
          </Button>
          {editingNomId && (
            <button
              type="button"
              onClick={handleCancelEdit}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel Edit
            </button>
          )}
        </div>
      </Card>

      {/* 2. My Applied Nominations History List (User Specific Only) */}
      <Card className="p-6 border border-blue-900/10 shadow-xs bg-white space-y-4">
        <div className="flex items-center justify-between border-b border-blue-900/10 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-900/10 text-blue-900">
              <FileText size={18} />
            </div>
            <div>
              <h3 className="text-base font-bold text-blue-950">
                My Applied Self-Nominations
              </h3>
              <p className="text-xs text-blue-900/60">
                Nominations submitted strictly by you in the current active cycle.
              </p>
            </div>
          </div>
          <span className="rounded-full bg-blue-900/10 px-3 py-1 text-xs font-bold text-blue-950">
            {userNominations.length + addedCftNominations.length}{" "}
            {userNominations.length + addedCftNominations.length === 1 ? "Entry" : "Entries"}
          </span>
        </div>

        <div className="space-y-3">
          {userNominations.length === 0 && addedCftNominations.length === 0 ? (
            <Empty
              title="No self-nominations submitted yet"
              hint="Nominations you submit will show up here for tracking."
            />
          ) : (
            [
              ...userNominations.map((n) => ({ nom: n, isOwner: true })),
              ...addedCftNominations.map((n) => ({ nom: n, isOwner: false })),
            ]
              .reverse()
              .map(({ nom: n, isOwner }) => {
                const isEndorsed = Object.values(cycle.endorsed || {}).some((bySlot) =>
                  Object.values(bySlot || {}).includes(n.id)
                );
                const isBeingEdited = isOwner && editingNomId === n.id;
                return (
                  <div
                    key={n.id}
                    className={`rounded-2xl border p-4 space-y-3 transition ${isBeingEdited
                      ? "border-amber-300 bg-amber-50/50 shadow-xs"
                      : !isOwner
                        ? "border-indigo-200 bg-indigo-50/30"
                        : "border-slate-200/80 bg-slate-50/50 hover:border-slate-300"
                      }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/60 pb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="rounded bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-900 uppercase">
                          {catById(n.category)?.name || n.category}
                        </span>
                        {n.torchBearerValue && (
                          <span className="rounded bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            {n.torchBearerValue}
                          </span>
                        )}
                        {n.projectName && (
                          <span className="rounded bg-indigo-100 border border-indigo-200 px-2 py-0.5 text-[10px] font-bold text-indigo-900">
                            Project: {n.projectName}
                          </span>
                        )}
                        <h4 className="text-xs font-bold text-blue-950">
                          {n.name}
                        </h4>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        {!isOwner && (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[10px] font-bold text-indigo-900">
                            <Lock size={11} /> Added by {n.name} · Read-Only
                          </span>
                        )}
                        {getNominationAttachments(n).length > 0 && (
                          <button
                            type="button"
                            onClick={() => setViewProofNom(n)}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-100 cursor-pointer"
                            title="View uploaded proof attachment(s)"
                          >
                            <Eye size={12} className="text-sky-700" />
                            <span>
                              View Proof{getNominationAttachments(n).length > 1 ? ` (${getNominationAttachments(n).length})` : ""}
                            </span>
                          </button>
                        )}
                        {isOwner && open && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleStartEdit(n)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 hover:border-blue-900/20 cursor-pointer"
                              title="Edit nomination details"
                            >
                              <Edit3 size={12} className="text-blue-700" />
                              <span>Edit Nomination</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTargetNom(n)}
                              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 shadow-2xs hover:bg-rose-100 hover:border-rose-300 cursor-pointer"
                              title="Delete nomination"
                            >
                              <Trash2 size={12} className="text-rose-600" />
                              <span>Delete</span>
                            </button>
                          </>
                        )}
                        {isEndorsed ? (
                          <Pill tone="good">
                            <CheckCircle2 size={11} className="inline mr-1" /> HOD Endorsed
                          </Pill>
                        ) : (
                          <Pill tone="muted">Submitted</Pill>
                        )}
                      </div>
                    </div>

                    {n.cftMembers && n.cftMembers.length > 0 && (
                      <div className="rounded-xl border border-indigo-200/70 bg-white p-2.5 space-y-1.5">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-indigo-900">
                          CFT Team Members ({1 + n.cftMembers.length}):
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          <span className="rounded bg-blue-900/10 px-2 py-0.5 text-[10px] font-bold text-blue-950">
                            {n.name} ({n.code}) — Applicant
                          </span>
                          {n.cftMembers.map((m, idx) => (
                            <span
                              key={`${m.code || m.name}-${idx}`}
                              className="rounded bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700"
                            >
                              {m.name} {m.code ? `(${m.code})` : "(Non-DB)"}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {n.mafsValue && (
                      <span className="inline-block rounded-md bg-sky-50 border border-sky-200/60 px-2 py-0.5 text-[10px] font-bold text-sky-900">
                        MAFS: {n.mafsValue}
                      </span>
                    )}

                    <div className="space-y-1.5 text-xs text-blue-900/80">
                      <div>
                        <strong className="block text-[11px] font-bold text-slate-500 uppercase">Projects / Contribution:</strong>
                        <p className="line-clamp-3 italic bg-white p-2.5 rounded-lg border border-slate-200/60 text-[11px] whitespace-pre-wrap">
                          {n.citation}
                        </p>
                      </div>

                      {n.businessImpact && (
                        <div>
                          <strong className="block text-[11px] font-bold text-slate-500 uppercase">Business Impact:</strong>
                          <p className="line-clamp-2 italic bg-white p-2.5 rounded-lg border border-slate-200/60 text-[11px] whitespace-pre-wrap">
                            {n.businessImpact}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* HOD Feedback & Remarks if present */}
                    {n.hodComment && (
                      <div className="rounded-xl bg-gradient-to-r from-sky-50 via-blue-50/60 to-sky-50 border border-sky-200/80 p-3 space-y-1 shadow-2xs">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-sky-950 uppercase tracking-wider">
                          <MessageSquare size={13} className="text-sky-700 shrink-0" />
                          <span>HOD Feedback &amp; Remarks</span>
                        </div>
                        <p className="text-xs text-blue-950 leading-relaxed font-medium bg-white/95 p-2.5 rounded-lg border border-sky-100 shadow-2xs">
                          {n.hodComment}
                        </p>
                      </div>
                    )}

                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1">
                      <span>Unit: {unitById(n.unit)?.name || n.unit}</span>
                      <span>{new Date(n.submittedAt).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" })}</span>
                    </div>
                  </div>
                );
              })
          )}
        </div>
      </Card>

      <ProofPreviewModal
        attachments={viewProofNom ? getNominationAttachments(viewProofNom) : undefined}
        candidateName={viewProofNom?.name}
        onClose={() => setViewProofNom(null)}
      />

      {deleteTargetNom && open && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl text-blue-950 space-y-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <AlertTriangle size={20} />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-blue-950">
                  Confirm Nomination Deletion
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Are you sure you want to delete your nomination under{" "}
                  <strong className="text-blue-950">
                    {catById(deleteTargetNom.category)?.name || deleteTargetNom.category}
                  </strong>
                  {deleteTargetNom.torchBearerValue ? ` (${deleteTargetNom.torchBearerValue})` : ""}
                  {deleteTargetNom.projectName ? ` — Project: ${deleteTargetNom.projectName}` : ""}
                  ?
                </p>
                <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200/70 rounded-lg px-2.5 py-1.5 mt-2">
                  This action cannot be undone. You can still submit a new nomination while the window remains open.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isDeletingNom}
                onClick={() => setDeleteTargetNom(null)}
                className="rounded-xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200 disabled:opacity-50 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingNom}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50 transition cursor-pointer"
              >
                <Trash2 size={13} />
                <span>{isDeletingNom ? "Deleting..." : "Yes, Delete Nomination"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NominateView;
