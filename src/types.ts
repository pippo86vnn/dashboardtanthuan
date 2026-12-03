export type ContentType = 'PCGD' | 'TNBQ';

export interface DashboardConfig {
  deadline: string; // yyyy-mm-dd
  redBelow: number; // default 50
  yellowBelow: number; // default 80
  unitName?: string;
}

export interface KpItem {
  kpId: string; // KP01..KP51
  name: string; // Khu phố 1..51
  dtv: string; // Chỉ tên
  dataEntry: string; // Chỉ tên
}

export interface TargetItem {
  kpId: string;
  content: ContentType;
  thuongTru: number;
  tamTru: number;
  total: number;
}

export interface CountSplit {
  tt: number;
  tm: number;
  total: number;
}

export interface HistoryItem {
  date: string; // yyyy-mm-dd
  kpId: string;
  content: ContentType;
  thu: CountSplit;
  nhap: CountSplit;
}

export interface DashboardPayload {
  updatedAt: string;
  config: DashboardConfig;
  kps: KpItem[];
  targets: TargetItem[];
  history: HistoryItem[];
}

export type ProgressStatus = 'green' | 'yellow' | 'red' | 'no_target';

export type MissingStaffType = 'none' | 'dtv' | 'dataEntry' | 'both';

export interface KpComputedRow {
  kpId: string;
  kpNumber: number;
  name: string;
  dtv: string;
  dataEntry: string;
  missingStaffType: MissingStaffType;
  isMissingStaff: boolean;

  hasTarget: boolean;
  hasData: boolean; // true if at least one LichSu row exists for this KP & content
  latestDate: string | null;

  giao: CountSplit;
  thu: CountSplit;
  nhap: CountSplit;

  tyLeThu: number | null; // % (0..100+)
  tyLeNhapTrenThu: number | null; // % or null when thu === 0
  tienDo: number | null; // % = nhap / giao * 100

  prevTienDo: number | null;
  chenhLech: number | null; // percentage points (tienDo - prevTienDo)

  thuDelta: number; // raw phiếu change vs yesterday
  nhapDelta: number; // raw phiếu change vs yesterday

  status: ProgressStatus;
}

export interface WardContentSummary {
  content: ContentType;
  referenceDate: string | null; // yyyy-mm-dd
  totalKps: number;
  kpsWithTarget: number;
  kpsWithData: number;
  missingStaffCount: number;
  missingDtvCount: number;
  missingDataEntryCount: number;

  giao: CountSplit;
  thu: CountSplit;
  nhap: CountSplit;

  tyLeThu: number | null;
  tyLeNhapTrenThu: number | null;
  tienDo: number | null;

  prevTienDo: number | null;
  chenhLech: number | null; // percentage points
  prevTyLeThu: number | null;
  thuRateDelta: number | null; // percentage points

  thuCountDelta: number;
  nhapCountDelta: number;

  status: ProgressStatus;
  rows: KpComputedRow[];
}

export interface TrendPoint {
  date: string; // yyyy-mm-dd
  label: string; // dd/mm
  nhapPercent: number;
  thuPercent: number;
  nhapTotal: number;
  thuTotal: number;
  giaoTotal: number;
}

export interface DeadlineInfo {
  deadlineDate: string; // yyyy-mm-dd
  deadlineDisplay: string; // dd/mm/yyyy
  daysRemaining: number; // negative means overdue
  isOverdue: boolean;
  isToday: boolean;
  label: string;
}

export interface ApiActionResult {
  ok: boolean;
  code?: string;
  error?: string;
  message?: string;
  updatedAt?: string;
}

export interface SaveProgressPayload {
  date: string;
  kpId: string;
  content: ContentType;
  thu: CountSplit;
  nhap: CountSplit;
  force?: boolean;
}

export interface SaveTargetPayload {
  kpId: string;
  content: ContentType;
  tt: number | null;
  tm: number | null;
  total: number | null;
}

export interface SaveStaffPayload {
  kpId: string;
  dtv: string;
  dataEntry: string;
}
