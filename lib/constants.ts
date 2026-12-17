import { Unit, Category, Stage, CycleType } from "./types";

export const UNITS: Unit[] = [
  // Plants
  { id: "PUNE", name: "PUNE", kind: "Plant" },
  { id: "CHENNAI", name: "CHENNAI", kind: "Plant" },
  { id: "KHANDSA", name: "KHANDSA", kind: "Plant" },
  { id: "PARWANOO", name: "PARWANOO", kind: "Plant" },
  
  // Functions (HO)
  { id: "HR", name: "HR", kind: "Function" },
  { id: "Finance & IT", name: "Finance & IT", kind: "Function" },
  { id: "SCM", name: "SCM", kind: "Function" },
  { id: "Central Quality", name: "Central Quality", kind: "Function" },
  { id: "General Management & Operations", name: "General Management & Operations", kind: "Function" },
  { id: "Sales & Applications", name: "Sales & Applications", kind: "Function" },
  { id: "R&D", name: "R&D", kind: "Function" },
  { id: "Central Purchase", name: "Central Purchase", kind: "Function" },
  { id: "After Market", name: "After Market", kind: "Function" },
  { id: "Central Process", name: "Central Process", kind: "Function" },
  { id: "Problem Solving", name: "Problem Solving", kind: "Function" },
  { id: "Project Management", name: "Project Management", kind: "Function" }
];

export const CATEGORIES: Category[] = [
  {
    id: "customer",
    name: "Customer Service",
    blurb:
      "Exceptional customer outcomes — timely resolution and positive feedback, internal or external.",
  },
  {
    id: "eagle",
    name: "Eagle Eye",
    blurb:
      "Spotted a critical process gap through sharp observation and provided an effective solution.",
  },
  {
    id: "eom",
    name: "Employee of the Month",
    blurb:
      "Consistent outstanding performance, measurable results, and MAHLE values in action. Male and female winners are declared separately.",
    splitByGender: true,
  },
  {
    id: "newcomer",
    name: "Best New Comer",
    blurb:
      "A recent joiner with rapid, meaningful contribution and strong learning agility.",
  },
];

export const STAGES: Stage[] = [
  { id: "nomination", label: "Nominations", window: "1st – 7th" },
  { id: "validation", label: "HOD validation", window: "8th – 9th" },
  { id: "judging", label: "Panel scoring", window: "10th – 12th" },
  { id: "announced", label: "Winners declared", window: "15th" },
];

export const MAX_CATEGORIES_PER_FUNCTION = 2;
export const MAX_CATEGORIES_PER_PLANT = 4;
export const MAX_CATEGORIES_PER_UNIT = 2;
export const MAX_NOMINATIONS_PER_EMPLOYEE = 2;
export const MAX_ANNUAL_CFT_PARTICIPANTS = 10;
export const MAX_ANNUAL_NOMINATIONS_PER_EMPLOYEE = 10;
export const PANEL_SIZE = 3;
export const ANNUAL_PANEL_SIZE = 6;
export const getPanelSizeForCycle = (isAnnual?: boolean): number =>
  isAnnual ? ANNUAL_PANEL_SIZE : PANEL_SIZE;
export const POINTS = 10;

export const TORCH_BEARER_VALUES = [
  "Safety",
  "Integrity",
  "Intrapreneurship",
  "Excellence Orientation",
  "Courtesy and self-control",
] as const;

export const ANNUAL_CATEGORIES: Category[] = [
  {
    id: "best_newcomer",
    name: "Best Newcomer – Staff",
    blurb: "Individual · Rs 15,000 — Targets achieved in 3–9 months with key deliverables & impact.",
    prize: "Rs 15,000",
    citationWatermark: "Targets achieved in 3–9 months  |  Key deliverables & projects undertaken",
    impactWatermark: "Key deliverables & measurable business impact (3–9 months)",
  },
  {
    id: "individual_excellence",
    name: "Employee of the Year – Staff",
    blurb: "Individual · Rs 30,000 — Key deliverables & business impact.",
    prize: "Rs 30,000",
    citationWatermark: "Key deliverables & projects undertaken across the year",
    impactWatermark: "Key deliverables & measurable business impact",
  },
  {
    id: "woman_achiever",
    name: "Woman Achiever of the Year – Staff",
    blurb: "Individual · Rs 30,000 — Key deliverables & business impact | Initiatives led.",
    prize: "Rs 30,000",
    citationWatermark: "Initiatives led & key deliverables undertaken",
    impactWatermark: "Key deliverables & measurable business impact from initiatives led",
  },
  {
    id: "customer_annual",
    name: "Customer Service Award",
    blurb: "Individual · Rs 25,000 — Customer appreciation mails | Timely resolution & positive feedback.",
    prize: "Rs 25,000",
    citationWatermark: "Customer appreciation mails  |  Timely resolution examples",
    impactWatermark: "Timely resolution & positive customer feedback / service impact",
  },
  {
    id: "torchbearer",
    name: "Torch Bearer Awards – MAHLE VALUES",
    blurb: "Individual · Rs 15,000 per value — Specific key incidences demonstrating MAHLE Values.",
    prize: "Rs 15,000",
    subValues: [...TORCH_BEARER_VALUES],
    citationWatermark: "Specific key incidences demonstrating the selected MAHLE Value",
    impactWatermark: "Team, safety, or business impact from these key incidences",
  },
  {
    id: "best_oe_to_staff",
    name: "Best OE to Staff (01 Jan 26 onwards)",
    blurb: "Individual · Rs 15,000 — Goals achieved in new role | Key Deliverables & Business Impact.",
    prize: "Rs 15,000",
    citationWatermark: "Goals achieved in new role  |  Key deliverables & projects undertaken",
    impactWatermark: "Key Deliverables & measurable Business Impact in new role",
  },
  {
    id: "best_project_cft",
    name: "Best Project – CFT",
    blurb: "Cross Functional Team · Rs 5,000 per person — Maximum 10 endorsed participants in 1 project; evaluated together as one team.",
    prize: "Rs 5,000 / Person",
    teamAward: true,
    citationWatermark: "Project completed on time  |  Cross-functional execution & milestones",
    impactWatermark: "Cost savings / revenue generated & measurable project ROI",
  },
];

export const getCategoriesForCycle = (cycleType?: CycleType): Category[] =>
  cycleType === "annual" ? ANNUAL_CATEGORIES : CATEGORIES;

export const catById = (id: string): Category | undefined =>
  CATEGORIES.find((c) => c.id === id) || ANNUAL_CATEGORIES.find((c) => c.id === id);

export const unitById = (id: string): Unit => {
  if (!id) return { id: "", name: "N/A", kind: "Department" };
  const found = UNITS.find((u) => u.id.toLowerCase() === id.toLowerCase());
  if (found) return found;
  return {
    id: id,
    name: id, // Exact text from Database
    kind: "Department",
  };
};

export function getDynamicUnits(allEmployees: { unitId?: string }[] = []): Unit[] {
  // Enforce strictly the official main departments list (Plants + Functions)
  return UNITS;
}

export function getMaxCategoriesForUnit(unitId?: string): number {
  if (!unitId) return 2;
  const unit = unitById(unitId);
  return unit.kind === "Plant" ? 4 : 2;
}
