import {
  ContentType,
  CountSplit,
  DashboardConfig,
  DashboardPayload,
  DeadlineInfo,
  HistoryItem,
  KpComputedRow,
  MissingStaffType,
  ProgressStatus,
  TargetItem,
  TrendPoint,
  WardContentSummary,
} from '../types';
import {
  diffDaysYmd,
  extractKpNumber,
  formatDateVN,
  formatShortDateVN,
  getTodayVN,
  shiftDate,
} from './format';

const ZERO_SPLIT: CountSplit = { tt: 0, tm: 0, total: 0 };

export function getProgressStatus(
  tienDo: number | null,
  config: DashboardConfig
): ProgressStatus {
  if (tienDo === null || !Number.isFinite(tienDo)) return 'no_target';
  if (tienDo < config.redBelow) return 'red';
  if (tienDo < config.yellowBelow) return 'yellow';
  return 'green';
}

export function getMissingStaffType(dtv: string, dataEntry: string): MissingStaffType {
  const missDtv = !dtv.trim();
  const missEntry = !dataEntry.trim();
  if (missDtv && missEntry) return 'both';
  if (missDtv) return 'dtv';
  if (missEntry) return 'dataEntry';
  return 'none';
}

export function getMissingStaffLabel(type: MissingStaffType): string {
  switch (type) {
    case 'dtv':
      return 'Thiếu nhân sự: ĐTV';
    case 'dataEntry':
      return 'Thiếu nhân sự: nhập liệu';
    case 'both':
      return 'Thiếu nhân sự';
    default:
      return '';
  }
}

export function getDeadlineInfo(deadlineYmd: string, todayYmd = getTodayVN()): DeadlineInfo {
  const daysRemaining = diffDaysYmd(todayYmd, deadlineYmd);
  const deadlineDisplay = formatDateVN(deadlineYmd);
  const isOverdue = daysRemaining < 0;
  const isToday = daysRemaining === 0;

  let label: string;
  if (isOverdue) {
    label = `Quá hạn ${Math.abs(daysRemaining)} ngày`;
  } else if (isToday) {
    label = `Hôm nay là hạn chót (${deadlineDisplay})`;
  } else {
    label = `Còn ${daysRemaining} ngày đến hạn ${deadlineDisplay}`;
  }

  return {
    deadlineDate: deadlineYmd,
    deadlineDisplay,
    daysRemaining,
    isOverdue,
    isToday,
    label,
  };
}

/**
 * Gợi ý: "Cần thêm ~X phiếu/ngày" = (G tổng - N tổng) / số ngày còn lại (tối thiểu 1)
 */
export function computeDailyNeeded(
  giaoTotal: number,
  nhapTotal: number,
  daysRemaining: number
): number | null {
  if (giaoTotal <= 0) return null;
  const remaining = Math.max(0, giaoTotal - nhapTotal);
  if (remaining === 0) return 0;
  const divisor = Math.max(1, daysRemaining);
  return Math.ceil(remaining / divisor);
}

/**
 * Tính toán toàn bộ chỉ số của 1 nội dung (PCGD hoặc TNBQ) theo đúng công thức mục 4.
 */
export function computeContentSummary(
  payload: DashboardPayload,
  content: ContentType,
  todayYmd = getTodayVN()
): WardContentSummary {
  const { kps, targets, history, config } = payload;

  // Map targets theo kpId cho nội dung hiện tại
  const targetMap = new Map<string, TargetItem>();
  for (const t of targets) {
    if (t.content === content) {
      targetMap.set(t.kpId, t);
    }
  }

  // Nhóm lịch sử theo kpId và sắp xếp tăng dần theo ngày
  const historyByKp = new Map<string, HistoryItem[]>();
  let maxHistoryDate: string | null = null;
  for (const h of history) {
    if (h.content !== content) continue;
    if (!maxHistoryDate || h.date > maxHistoryDate) {
      maxHistoryDate = h.date;
    }
    const list = historyByKp.get(h.kpId);
    if (list) {
      list.push(h);
    } else {
      historyByKp.set(h.kpId, [h]);
    }
  }
  for (const list of historyByKp.values()) {
    list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  // Ngày tham chiếu so sánh "hôm qua":
  // Nếu hôm nay đã có dữ liệu → dùng hôm nay; nếu chưa có dữ liệu hôm nay → dùng ngày có dữ liệu mới nhất.
  const comparisonDate =
    maxHistoryDate && maxHistoryDate < todayYmd ? maxHistoryDate : todayYmd;

  // Sắp xếp danh sách KP từ KP01 → KP51
  const sortedKps = [...kps].sort(
    (a, b) => extractKpNumber(a.kpId) - extractKpNumber(b.kpId)
  );

  let kpsWithTarget = 0;
  let kpsWithData = 0;
  let missingStaffCount = 0;
  let missingDtvCount = 0;
  let missingDataEntryCount = 0;

  // Tổng toàn phường CHỈ cộng các KP đã có chỉ tiêu (G > 0)
  const wardGiao: CountSplit = { tt: 0, tm: 0, total: 0 };
  const wardThu: CountSplit = { tt: 0, tm: 0, total: 0 };
  const wardNhap: CountSplit = { tt: 0, tm: 0, total: 0 };

  let wardPrevThuTotal = 0;
  let wardPrevNhapTotal = 0;
  let hasAnyPrevRecord = false;

  const rows: KpComputedRow[] = sortedKps.map((kp) => {
    const missingStaffType = getMissingStaffType(kp.dtv, kp.dataEntry);
    const isMissingStaff = missingStaffType !== 'none';
    if (isMissingStaff) missingStaffCount += 1;
    if (missingStaffType === 'dtv' || missingStaffType === 'both') missingDtvCount += 1;
    if (missingStaffType === 'dataEntry' || missingStaffType === 'both') {
      missingDataEntryCount += 1;
    }

    const target = targetMap.get(kp.kpId);
    const giao: CountSplit = target
      ? {
          tt: content === 'PCGD' ? target.thuongTru : 0,
          tm: content === 'PCGD' ? target.tamTru : 0,
          total: target.total,
        }
      : { ...ZERO_SPLIT };
    const hasTarget = giao.total > 0;
    if (hasTarget) kpsWithTarget += 1;

    const kpHistory = historyByKp.get(kp.kpId) || [];
    const hasData = kpHistory.length > 0;
    if (hasData) kpsWithData += 1;

    // Dòng hiện tại = dòng có ngày mới nhất
    const latestRec = kpHistory.length > 0 ? kpHistory[kpHistory.length - 1] : null;
    // Dòng hôm qua = dòng mới nhất có ngày < comparisonDate
    let prevRec: HistoryItem | null = null;
    for (let i = kpHistory.length - 1; i >= 0; i--) {
      if (kpHistory[i].date < comparisonDate) {
        prevRec = kpHistory[i];
        break;
      }
    }
    if (prevRec) hasAnyPrevRecord = true;

    const thu: CountSplit = latestRec ? { ...latestRec.thu } : { ...ZERO_SPLIT };
    const nhap: CountSplit = latestRec ? { ...latestRec.nhap } : { ...ZERO_SPLIT };

    const prevThuTotal = prevRec ? prevRec.thu.total : 0;
    const prevNhapTotal = prevRec ? prevRec.nhap.total : 0;

    const tyLeThu = hasTarget ? (thu.total / giao.total) * 100 : null;
    const tyLeNhapTrenThu = thu.total > 0 ? (nhap.total / thu.total) * 100 : null;
    const tienDo = hasTarget ? (nhap.total / giao.total) * 100 : null;
    const prevTienDo = hasTarget ? (prevNhapTotal / giao.total) * 100 : null;

    // Nếu KP có lịch sử trước hôm nay hoặc có lịch sử hôm nay (so với 0 hôm qua)
    const chenhLech =
      hasTarget && tienDo !== null && prevTienDo !== null && (hasData || prevRec !== null)
        ? tienDo - prevTienDo
        : null;

    const thuDelta = hasData ? thu.total - prevThuTotal : 0;
    const nhapDelta = hasData ? nhap.total - prevNhapTotal : 0;

    if (hasTarget) {
      wardGiao.tt += giao.tt;
      wardGiao.tm += giao.tm;
      wardGiao.total += giao.total;

      wardThu.tt += thu.tt;
      wardThu.tm += thu.tm;
      wardThu.total += thu.total;

      wardNhap.tt += nhap.tt;
      wardNhap.tm += nhap.tm;
      wardNhap.total += nhap.total;

      wardPrevThuTotal += prevThuTotal;
      wardPrevNhapTotal += prevNhapTotal;
    }

    return {
      kpId: kp.kpId,
      kpNumber: extractKpNumber(kp.kpId),
      name: kp.name,
      dtv: kp.dtv,
      dataEntry: kp.dataEntry,
      missingStaffType,
      isMissingStaff,
      hasTarget,
      hasData,
      latestDate: latestRec ? latestRec.date : null,
      giao,
      thu,
      nhap,
      tyLeThu,
      tyLeNhapTrenThu,
      tienDo,
      prevTienDo,
      chenhLech,
      thuDelta,
      nhapDelta,
      status: getProgressStatus(tienDo, config),
    };
  });

  const hasWardTarget = wardGiao.total > 0;
  const wardTyLeThu = hasWardTarget ? (wardThu.total / wardGiao.total) * 100 : null;
  const wardTyLeNhapTrenThu =
    wardThu.total > 0 ? (wardNhap.total / wardThu.total) * 100 : null;
  const wardTienDo = hasWardTarget ? (wardNhap.total / wardGiao.total) * 100 : null;

  const wardPrevTienDo = hasWardTarget ? (wardPrevNhapTotal / wardGiao.total) * 100 : null;
  const wardPrevTyLeThu = hasWardTarget ? (wardPrevThuTotal / wardGiao.total) * 100 : null;

  const showDelta = hasWardTarget && (kpsWithData > 0 || hasAnyPrevRecord);
  const wardChenhLech =
    showDelta && wardTienDo !== null && wardPrevTienDo !== null
      ? wardTienDo - wardPrevTienDo
      : null;
  const wardThuRateDelta =
    showDelta && wardTyLeThu !== null && wardPrevTyLeThu !== null
      ? wardTyLeThu - wardPrevTyLeThu
      : null;

  return {
    content,
    referenceDate: maxHistoryDate,
    totalKps: sortedKps.length,
    kpsWithTarget,
    kpsWithData,
    missingStaffCount,
    missingDtvCount,
    missingDataEntryCount,
    giao: wardGiao,
    thu: wardThu,
    nhap: wardNhap,
    tyLeThu: wardTyLeThu,
    tyLeNhapTrenThu: wardTyLeNhapTrenThu,
    tienDo: wardTienDo,
    prevTienDo: wardPrevTienDo,
    chenhLech: wardChenhLech,
    prevTyLeThu: wardPrevTyLeThu,
    thuRateDelta: wardThuRateDelta,
    thuCountDelta: showDelta ? wardThu.total - wardPrevThuTotal : 0,
    nhapCountDelta: showDelta ? wardNhap.total - wardPrevNhapTotal : 0,
    status: getProgressStatus(wardTienDo, config),
    rows,
  };
}

/**
 * Xây dựng chuỗi xu hướng 14 ngày gần nhất cho biểu đồ đường.
 * Số liệu cộng dồn mỗi ngày mang theo snapshot mới nhất <= ngày đó của từng KP có chỉ tiêu.
 */
export function computeTrendSeries(
  payload: DashboardPayload,
  content: ContentType,
  todayYmd = getTodayVN()
): TrendPoint[] {
  const targetMap = new Map<string, number>();
  let wardGiaoTotal = 0;

  for (const t of payload.targets) {
    if (t.content === content && t.total > 0) {
      targetMap.set(t.kpId, t.total);
      wardGiaoTotal += t.total;
    }
  }

  if (wardGiaoTotal <= 0) return [];

  const relevantHistory = payload.history.filter(
    (h) => h.content === content && targetMap.has(h.kpId)
  );
  if (relevantHistory.length === 0) return [];

  const distinctDates = Array.from(new Set(relevantHistory.map((h) => h.date))).sort();
  if (distinctDates.length < 2) return [];

  const endDate =
    distinctDates[distinctDates.length - 1] > todayYmd
      ? distinctDates[distinctDates.length - 1]
      : todayYmd;
  const windowStart = shiftDate(endDate, -13); // 14 ngày bao gồm endDate
  const earliestDataDate = distinctDates[0];
  const actualStart = earliestDataDate > windowStart ? earliestDataDate : windowStart;

  // Nhóm lịch sử theo KP (đã sắp tăng dần theo ngày)
  const historyByKp = new Map<string, HistoryItem[]>();
  for (const h of relevantHistory) {
    const arr = historyByKp.get(h.kpId);
    if (arr) arr.push(h);
    else historyByKp.set(h.kpId, [h]);
  }
  for (const arr of historyByKp.values()) {
    arr.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }

  const totalDays = diffDaysYmd(actualStart, endDate) + 1;
  const points: TrendPoint[] = [];

  for (let i = 0; i < totalDays; i++) {
    const dayStr = shiftDate(actualStart, i);
    let nhapSum = 0;
    let thuSum = 0;

    for (const kpId of targetMap.keys()) {
      const kpList = historyByKp.get(kpId);
      if (!kpList) continue;
      // Tìm snapshot mới nhất có date <= dayStr
      let latest: HistoryItem | null = null;
      for (let j = kpList.length - 1; j >= 0; j--) {
        if (kpList[j].date <= dayStr) {
          latest = kpList[j];
          break;
        }
      }
      if (latest) {
        nhapSum += latest.nhap.total;
        thuSum += latest.thu.total;
      }
    }

    points.push({
      date: dayStr,
      label: formatShortDateVN(dayStr),
      nhapPercent: Math.round((nhapSum / wardGiaoTotal) * 10000) / 100,
      thuPercent: Math.round((thuSum / wardGiaoTotal) * 10000) / 100,
      nhapTotal: nhapSum,
      thuTotal: thuSum,
      giaoTotal: wardGiaoTotal,
    });
  }

  return points;
}

/**
 * "Khu phố cần quan tâm":
 * 5 KP có tiến độ thấp nhất (loại KP chưa có chỉ tiêu), ưu tiên đưa lên đầu các KP thiếu nhân sự.
 */
export function getAttentionKps(rows: KpComputedRow[], limit = 5): KpComputedRow[] {
  const eligible = rows.filter((r) => r.hasTarget && r.tienDo !== null);
  // Lấy 5 KP có tiến độ thấp nhất (ưu tiên KP thiếu nhân sự khi bằng nhau)
  const lowest = [...eligible]
    .sort((a, b) => {
      const diff = (a.tienDo ?? 0) - (b.tienDo ?? 0);
      if (Math.abs(diff) > 0.0001) return diff;
      if (a.isMissingStaff !== b.isMissingStaff) return a.isMissingStaff ? -1 : 1;
      return a.kpNumber - b.kpNumber;
    })
    .slice(0, limit);

  // Trong 5 KP tiến độ thấp nhất, ưu tiên đưa KP thiếu nhân sự lên đầu
  return lowest.sort((a, b) => {
    if (a.isMissingStaff !== b.isMissingStaff) return a.isMissingStaff ? -1 : 1;
    const diff = (a.tienDo ?? 0) - (b.tienDo ?? 0);
    if (Math.abs(diff) > 0.0001) return diff;
    return a.kpNumber - b.kpNumber;
  });
}

/**
 * "Khu phố tiến nhiều nhất":
 * 5 KP có chênh lệch dương lớn nhất so với hôm qua.
 */
export function getMostImprovedKps(rows: KpComputedRow[], limit = 5): KpComputedRow[] {
  return rows
    .filter((r) => r.hasTarget && r.chenhLech !== null && r.chenhLech > 0.0001)
    .sort((a, b) => {
      const diff = (b.chenhLech ?? 0) - (a.chenhLech ?? 0);
      if (Math.abs(diff) > 0.0001) return diff;
      return (b.tienDo ?? 0) - (a.tienDo ?? 0);
    })
    .slice(0, limit);
}
