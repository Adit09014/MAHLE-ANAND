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
  { id: "Problem Solving", name: "Problem Solving", kind: "Function" }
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
    name: "Best New Comer - Staff",
    blurb: "Individual · Rs 25,000 — Targets achieved in 3 - 9 months with measurable key deliverables and business impact.",
    prize: "Rs 25,000",
    citationWatermark: "Targets achieved in 3 - 9 months  |  Key Deliverables & Business Impact",
  },
  {
    id: "individual_excellence",
    name: "Individual Excellence Award (Employee of the Year - Staff)",
    blurb: "Individual · Rs 50,000 — Consistent monthly R&R wins, outstanding key deliverables, and strong business impact.",
    prize: "Rs 50,000",
    citationWatermark: "Monthly R&R wins  |  Key Deliverables & Business Impact",
  },
  {
    id: "woman_achiever",
    name: "Woman Achiever of the Year - Staff",
    blurb: "Individual · Rs 25,000 — Key deliverables, measurable business impact, and initiatives led.",
    prize: "Rs 25,000",
    citationWatermark: "Key Deliverables & Business Impact  |  Initiatives led",
  },
  {
    id: "customer_annual",
    name: "Customer Service Award",
    blurb: "Individual · Rs 25,000 — Delivered exceptional customer outcomes through timely resolution and positive customer feedback.",
    prize: "Rs 25,000",
    citationWatermark:
      "Customer appreciation mails  |  Delivered exceptional customer outcomes through timely resolution and positive customer feedback",
  },
  {
    id: "torchbearer",
    name: "Torch Bearer Awards – MAHLE VALUES",
    blurb: "Individual · Rs 15,000 per value — Living MAHLE Values across Safety, Integrity, Intrapreneurship, Excellence Orientation, and Courtesy & self-control.",
    prize: "Rs 15,000",
    subValues: [...TORCH_BEARER_VALUES],
    citationWatermark: "Specific Key Incidences",
  },
  {
    id: "best_project_cft",
    name: "Best Project – CFT",
    blurb: "Cross Functional Team · Rs 5,000 per person — Maximum 10 endorsed participants in 1 project; evaluated together as one team.",
    prize: "Rs 5,000 / Person",
    teamAward: true,
    citationWatermark: "savings / revenue  |  Project completed on time",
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
