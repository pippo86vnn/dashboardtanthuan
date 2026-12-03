import { KpItem, TargetItem } from '../types';

interface SeedRow {
  kpId: string;
  name: string;
  dtv: string;
  dataEntry: string;
  pcgdTT: number | null;
  pcgdTM: number | null;
}

/**
 * Dữ liệu khởi tạo 51 khu phố từ khu_pho_seed.csv
 * Chỉ gồm tên ĐTV và người nhập liệu (tuyệt đối không chứa SĐT/STK/ngân hàng/CCCD).
 */
export const SEED_ROWS: SeedRow[] = [
  { kpId: 'KP01', name: 'Khu phố 1', dtv: 'Dương Văn Tùng', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP02', name: 'Khu phố 2', dtv: 'Nguyễn Thị Tuyết Phương', dataEntry: '', pcgdTT: 631, pcgdTM: 757 },
  { kpId: 'KP03', name: 'Khu phố 3', dtv: 'Nguyễn Thị Ngọc Loan', dataEntry: 'Huỳnh Thị Xuyên', pcgdTT: 500, pcgdTM: 300 },
  { kpId: 'KP04', name: 'Khu phố 4', dtv: 'Nguyễn Kim Bình', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP05', name: 'Khu phố 5', dtv: 'Nguyễn Thị Bạch Mai', dataEntry: 'Lê Nguyễn Như Ý', pcgdTT: 260, pcgdTM: 760 },
  { kpId: 'KP06', name: 'Khu phố 6', dtv: 'Nguyễn Thị Hà', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP07', name: 'Khu phố 7', dtv: 'Nguyễn Hữu Nam', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP08', name: 'Khu phố 8', dtv: 'Nguyễn Văn Minh', dataEntry: 'Nguyễn Văn Minh', pcgdTT: 222, pcgdTM: 487 },
  { kpId: 'KP09', name: 'Khu phố 9', dtv: 'Đoàn Dũng', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP10', name: 'Khu phố 10', dtv: 'Nguyễn Thị Diệu Hương', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP11', name: 'Khu phố 11', dtv: 'Trần Minh Phước Long', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP12', name: 'Khu phố 12', dtv: 'Nguyễn Thị Thúy Phượng', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP13', name: 'Khu phố 13', dtv: 'Trần Văn Định', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP14', name: 'Khu phố 14', dtv: 'Phạm Quốc Hưng', dataEntry: 'Phạm Thị Thanh Toan', pcgdTT: 374, pcgdTM: 940 },
  { kpId: 'KP15', name: 'Khu phố 15', dtv: 'Nguyễn Đăng Phượng', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP16', name: 'Khu phố 16', dtv: 'Nguyễn Chí Tâm', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP17', name: 'Khu phố 17', dtv: 'Nguyễn Văn Trưởng', dataEntry: '', pcgdTT: 378, pcgdTM: 323 },
  { kpId: 'KP18', name: 'Khu phố 18', dtv: 'Nguyễn Đăng Tuấn', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP19', name: 'Khu phố 19', dtv: 'Lê Thị Tư', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP20', name: 'Khu phố 20', dtv: 'Lê Thị Kim Anh', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP21', name: 'Khu phố 21', dtv: 'Trần Thị Hiên', dataEntry: '', pcgdTT: 158, pcgdTM: 542 },
  { kpId: 'KP22', name: 'Khu phố 22', dtv: 'Đỗ Trần Hồng Lộc Nhung', dataEntry: 'Đặng Thị Thanh Lam', pcgdTT: 232, pcgdTM: 660 },
  { kpId: 'KP23', name: 'Khu phố 23', dtv: 'Lê Huỳnh Minh Trí', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP24', name: 'Khu phố 24', dtv: 'Nguyễn Minh Đức', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP25', name: 'Khu phố 25', dtv: 'Phan Xuân Đào', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP26', name: 'Khu phố 26', dtv: 'Ngô Thị Hồng', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP27', name: 'Khu phố 27', dtv: 'Nguyễn Thị Thu Hằng', dataEntry: '', pcgdTT: 325, pcgdTM: 1131 },
  { kpId: 'KP28', name: 'Khu phố 28', dtv: 'Đặng Ngọc Tuấn', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP29', name: 'Khu phố 29', dtv: 'Phạm Đức Trung', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP30', name: 'Khu phố 30', dtv: 'Hồ Ngọc Bích', dataEntry: '', pcgdTT: 164, pcgdTM: 1947 },
  { kpId: 'KP31', name: 'Khu phố 31', dtv: 'Nguyễn Thị Thu Hương', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP32', name: 'Khu phố 32', dtv: 'Phạm Thanh Hùng', dataEntry: 'Huỳnh Duy Hoàn', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP33', name: 'Khu phố 33', dtv: 'Nguyễn Thị Hồng Quãng', dataEntry: 'Nguyễn Văn Hoàng', pcgdTT: 206, pcgdTM: 628 },
  { kpId: 'KP34', name: 'Khu phố 34', dtv: 'Phạm Thị Một', dataEntry: 'Nguyễn Công Thành', pcgdTT: 184, pcgdTM: 1292 },
  { kpId: 'KP35', name: 'Khu phố 35', dtv: 'Huỳnh Thị Ngọc Phượng', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP36', name: 'Khu phố 36', dtv: 'Phạm Thị Yến', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP37', name: 'Khu phố 37', dtv: 'Nguyễn Trung Hậu', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP38', name: 'Khu phố 38', dtv: 'Võ Quốc Tuấn', dataEntry: '', pcgdTT: 1051, pcgdTM: 937 },
  { kpId: 'KP39', name: 'Khu phố 39', dtv: 'Đặng Thị Quyên', dataEntry: 'Nguyễn Thanh Hoàng Lam', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP40', name: 'Khu phố 40', dtv: 'Nguyễn Tấn Gòn', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP41', name: 'Khu phố 41', dtv: 'Bùi Thị Yến', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP42', name: 'Khu phố 42', dtv: 'Lê Thị Thu Hà', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP43', name: 'Khu phố 43', dtv: 'Phan Thị Xuân Hường', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP44', name: 'Khu phố 44', dtv: 'Vương Văn Tuấn', dataEntry: '', pcgdTT: 468, pcgdTM: 800 },
  { kpId: 'KP45', name: 'Khu phố 45', dtv: 'Bùi Thị Duân', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP46', name: 'Khu phố 46', dtv: 'Võ Thị Thanh Lương', dataEntry: 'Nguyễn Phạm Thanh Thảo', pcgdTT: 403, pcgdTM: 836 },
  { kpId: 'KP47', name: 'Khu phố 47', dtv: 'Lê Thị Thanh Ngân', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP48', name: 'Khu phố 48', dtv: 'Nguyễn Hữu Mạnh', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP49', name: 'Khu phố 49', dtv: 'Nguyễn Thanh Hùng', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP50', name: 'Khu phố 50', dtv: 'Phạm Quang Thảo', dataEntry: '', pcgdTT: null, pcgdTM: null },
  { kpId: 'KP51', name: 'Khu phố 51', dtv: 'Nguyễn Quốc Việt', dataEntry: 'Bùi Thị Ngọc Mây', pcgdTT: 450, pcgdTM: 250 },
];

export const SEED_KPS: KpItem[] = SEED_ROWS.map((r) => ({
  kpId: r.kpId,
  name: r.name,
  dtv: r.dtv,
  dataEntry: r.dataEntry,
}));

export const SEED_PCGD_TARGETS: TargetItem[] = SEED_ROWS.filter(
  (r) => r.pcgdTT !== null || r.pcgdTM !== null
).map((r) => {
  const tt = r.pcgdTT ?? 0;
  const tm = r.pcgdTM ?? 0;
  return {
    kpId: r.kpId,
    content: 'PCGD',
    thuongTru: tt,
    tamTru: tm,
    total: tt + tm,
  };
});
