import { DashboardPayload, HistoryItem, TargetItem } from '../types';
import { getTodayVN, shiftDate } from '../utils/format';
import { SEED_KPS, SEED_PCGD_TARGETS } from './seedData';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Sinh dữ liệu mẫu (14 ngày lịch sử) cho chế độ demo (#/?demo=1).
 * Giữ nguyên danh sách 51 KP thật (trong đó 40/51 KP chưa có người nhập liệu)
 * và giữ một phần KP chưa có chỉ tiêu để thể hiện đầy đủ mọi trạng thái giao diện.
 */
export function generateDemoPayload(): DashboardPayload {
  const rand = mulberry32(20261203);
  const today = getTodayVN();
  const kps = SEED_KPS.map((k) => ({ ...k }));

  const pcgdTargetMap = new Map<string, TargetItem>();
  for (const t of SEED_PCGD_TARGETS) {
    pcgdTargetMap.set(t.kpId, { ...t });
  }

  // Bổ sung chỉ tiêu mẫu cho thêm ~22 KP PCGD (vẫn giữ ~13 KP chưa có chỉ tiêu)
  const extraPcgdNoTarget = new Set([
    'KP04',
    'KP07',
    'KP11',
    'KP15',
    'KP19',
    'KP23',
    'KP28',
    'KP31',
    'KP36',
    'KP41',
    'KP45',
    'KP48',
    'KP50',
  ]);

  const targets: TargetItem[] = [];

  for (const kp of kps) {
    // 1. PCGD targets
    const realTarget = pcgdTargetMap.get(kp.kpId);
    if (realTarget) {
      targets.push(realTarget);
    } else if (!extraPcgdNoTarget.has(kp.kpId)) {
      const tt = 180 + Math.floor(rand() * 420);
      const tm = 250 + Math.floor(rand() * 750);
      targets.push({
        kpId: kp.kpId,
        content: 'PCGD',
        thuongTru: tt,
        tamTru: tm,
        total: tt + tm,
      });
    }

    // 2. TNBQ targets (chế độ demo có 36 KP có chỉ tiêu, 15 KP chưa có chỉ tiêu)
    if (!extraPcgdNoTarget.has(kp.kpId) && kp.kpId !== 'KP01' && kp.kpId !== 'KP09') {
      const total = 150 + Math.floor(rand() * 350);
      targets.push({
        kpId: kp.kpId,
        content: 'TNBQ',
        thuongTru: 0,
        tamTru: 0,
        total,
      });
    }
  }

  const history: HistoryItem[] = [];
  const days = 14;

  // Sinh chuỗi cộng dồn 14 ngày cho từng target
  for (const target of targets) {
    const kp = kps.find((k) => k.kpId === target.kpId)!;
    const hasEntryStaff = Boolean(kp.dataEntry.trim());

    // Phân bổ tự nhiên vào cả 3 nhóm: xanh (>=80%), vàng (50-79%), đỏ (<50%)
    const baseFinalRate =
      target.content === 'PCGD'
        ? hasEntryStaff
          ? 0.72 + rand() * 0.25 // KP đủ nhân sự thường tiến độ cao hơn
          : 0.24 + rand() * 0.64
        : hasEntryStaff
          ? 0.62 + rand() * 0.32
          : 0.18 + rand() * 0.62;

    const finalNhapRate = Math.min(0.98, baseFinalRate);
    const startNhapRate = Math.max(0.05, finalNhapRate * (0.28 + rand() * 0.22));

    let prevThuTT = 0;
    let prevThuTM = 0;
    let prevThuTotal = 0;
    let prevNhapTT = 0;
    let prevNhapTM = 0;
    let prevNhapTotal = 0;

    // Tạo một vài KP tăng mạnh ngày cuối để bảng "Khu phố tiến nhiều nhất" rõ nét
    const boostToday = rand() < 0.22 ? 0.045 + rand() * 0.055 : 0.004 + rand() * 0.022;

    for (let d = 0; d < days; d++) {
      const dateStr = shiftDate(today, -(days - 1 - d));
      const progressFrac = days > 1 ? d / (days - 1) : 1;
      const eased = Math.pow(progressFrac, 0.88);

      let targetNhapRate = startNhapRate + (finalNhapRate - startNhapRate) * eased;
      if (d === days - 1) {
        targetNhapRate = Math.min(0.99, targetNhapRate + boostToday);
      }

      const thuLead = 0.04 + rand() * 0.08;
      const targetThuRate = Math.min(1, targetNhapRate + thuLead);

      if (target.content === 'PCGD') {
        const thuTT = Math.min(
          target.thuongTru,
          Math.max(prevThuTT, Math.round(target.thuongTru * targetThuRate))
        );
        const thuTM = Math.min(
          target.tamTru,
          Math.max(prevThuTM, Math.round(target.tamTru * targetThuRate))
        );

        const nhapTT = Math.min(
          thuTT,
          Math.max(prevNhapTT, Math.round(target.thuongTru * targetNhapRate))
        );
        const nhapTM = Math.min(
          thuTM,
          Math.max(prevNhapTM, Math.round(target.tamTru * targetNhapRate))
        );

        prevThuTT = thuTT;
        prevThuTM = thuTM;
        prevNhapTT = nhapTT;
        prevNhapTM = nhapTM;

        history.push({
          date: dateStr,
          kpId: target.kpId,
          content: 'PCGD',
          thu: { tt: thuTT, tm: thuTM, total: thuTT + thuTM },
          nhap: { tt: nhapTT, tm: nhapTM, total: nhapTT + nhapTM },
        });
      } else {
        const thuTotal = Math.min(
          target.total,
          Math.max(prevThuTotal, Math.round(target.total * targetThuRate))
        );
        const nhapTotal = Math.min(
          thuTotal,
          Math.max(prevNhapTotal, Math.round(target.total * targetNhapRate))
        );

        prevThuTotal = thuTotal;
        prevNhapTotal = nhapTotal;

        history.push({
          date: dateStr,
          kpId: target.kpId,
          content: 'TNBQ',
          thu: { tt: 0, tm: 0, total: thuTotal },
          nhap: { tt: 0, tm: 0, total: nhapTotal },
        });
      }
    }
  }

  return {
    updatedAt: `${today}T10:15:00+07:00`,
    config: {
      deadline: '2027-01-13',
      redBelow: 50,
      yellowBelow: 80,
      unitName: 'Phòng Văn hóa - Xã hội, UBND Phường Tân Thuận',
    },
    kps,
    targets,
    history,
  };
}
