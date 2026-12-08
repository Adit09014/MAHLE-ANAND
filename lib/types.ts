export type UnitKind = "Function" | "Plant" | "Department";

export type CycleType = "monthly" | "annual";

export interface Unit {
  id: string;
  name: string;
  kind: UnitKind;
}

export interface Category {
  id: string;
  name: string;
  blurb: string;
  splitByGender?: boolean;
  citationWatermark?: string;
  impactWatermark?: string;
  prize?: string;
  teamAward?: boolean;
  femaleOnly?: boolean;
  subValues?: string[];
}

export interface Stage {
  id: string;
  label: string;
  window: string;
}

export interface Judge {
  id: string;
  name: string;
  code?: string;
  isPanelJudge?: boolean;
}

export interface CftTeamMember {
  name: string;
  code?: string;
  unit?: string;
  isExternal?: boolean;
}

export interface ProofAttachmentRef {
  attachmentId: string;
  fileName: string;
  mimeType?: string;
}

export interface Nomination {
  id: string;
  name: string;
  code: string;
  unit: string;
  category: string;
  gender: string;
  citation: string;
  businessImpact?: string;
  location?: string;
  targetHod?: string;
  mafsValue?: string;
  evidence?: string;
  cycleType?: CycleType;
  torchBearerValue?: string;
  projectName?: string;
  cftMembers?: CftTeamMember[];
  proofAttachmentId?: string;
  proofFileName?: string;
  proofAttachments?: ProofAttachmentRef[];
  submittedAt: string;
  validated: boolean | null;
  hrNote?: string;
  hodComment?: string;
  _deleted?: boolean;
}

export interface PhaseTimeline {
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  isExtended?: boolean;
  extendedUntil?: string; // YYYY-MM-DD
  extendedDays?: number;
  isClosed?: boolean; // Manual closure override by Admin
}

export interface CycleTimeline {
  nomination: PhaseTimeline;
  hodEndorsement: PhaseTimeline;
  panelScoring: PhaseTimeline;
}

export interface Cycle {
  month: string;
  cycleType?: CycleType;
  stage: string;
  judges: Judge[];
  nominations: Nomination[];
  endorsed: Record<string, Record<string, string>>;
  scores: Record<string, Record<string, number>>;
  announcedAt: string | null;
  timeline?: CycleTimeline;
}

export interface Win {
  month: string;
  category: string;
  score?: number;
  isWinner?: boolean;
}

export interface PointRecord {
  name: string;
  unit: string;
  points: number;
  wins: Win[];
}

export type PointsState = Record<string, PointRecord>;

export interface Branding {
  logoUrl: string;
}

export type Role = "employee" | "hod" | "judge" | "hr" | "admin";

export interface AuthUser {
  role: Role;
  name: string;
  code?: string;
  email?: string;
  unitId?: string;
  designation?: string;
  judgeId?: string;
  isHOD?: boolean;
  isPanelJudge?: boolean;
  isAdmin?: boolean;
  gender?: string;
  location?: string;
}

export interface AuthSession {
  authenticated: boolean;
  user?: AuthUser;
}

export interface PanelScoreResult {
  avg: number | null;
  count: number;
  vals: number[];
}

export interface RankedNominee extends PanelScoreResult {
  nom: Nomination;
  projectName?: string;
  teamMembers?: Nomination[];
  cftUniqueMembers?: CftTeamMember[];
}

export interface CategoryResult {
  category: Category;
  slotLabel: string | null;
  ranked: RankedNominee[];
  winners?: RankedNominee[];
}

export interface EmployeeRecord {
  code: string;
  name: string;
  unitId: string;
  designation?: string;
  location?: string;
  role?: string;
  isHOD?: boolean;
  isPanelJudge?: boolean;
  isAdmin?: boolean;
  gender?: string;
  email?: string;
}

