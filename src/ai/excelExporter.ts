import * as XLSX from 'xlsx';
import { rowTo51Cells } from './normalizer';
import { ColumnMappingEntry, ExportRowRecord } from './types';

/**
 * Sắp xếp để các nhân khẩu cùng hộ (cùng Số phiếu + Chủ hộ) luôn nằm liền kề nhau (Mục 5.4),
 * giữ nguyên thứ tự gốc của từng thành viên trong hộ.
 */
export function sortRowsContiguousByHousehold(records: ExportRowRecord[]): ExportRowRecord[] {
  const groups = new Map<string, ExportRowRecord[]>();
  const orderKeys: string[] = [];

  for (const rec of records) {
    const key = [
      rec.kpId || '',
      (rec.row.so_phieu || '').trim(),
      (rec.row.chu_ho_ho_dem || '').trim().toLowerCase(),
      (rec.row.chu_ho_ten || '').trim().toLowerCase(),
      rec.phieuId,
    ].join('|');
    if (!groups.has(key)) {
      groups.set(key, []);
      orderKeys.push(key);
    }
    groups.get(key)!.push(rec);
  }

  orderKeys.sort((a, b) => a.localeCompare(b, 'vi'));

  const result: ExportRowRecord[] = [];
  for (const key of orderKeys) {
    const members = groups.get(key)!;
    members.sort((a, b) => Number(a.row.tt || 0) - Number(b.row.tt || 0));
    result.push(...members);
  }
  return result;
}

/**
 * Tạo ma trận dữ liệu chính xác 51 cột theo mẫu `nhap_phieudieutra_-_tân_thuận.xls` (sheet `MauNhapLieu`):
 * - Giữ đúng 4 dòng tiêu đề đầu tiên.
 * - Dữ liệu bắt đầu ở dòng 5, cột TT đánh số tự động liên tục 1..N.
 * - Giữ nguyên thứ tự & tên 51 cột theo `columnMapping`; KHÔNG thêm cột.
 */
export function buildMauNhapLieuMatrix(params: {
  records: ExportRowRecord[];
  columnMapping: ColumnMappingEntry[];
  namDieuTra: number;
}): string[][] {
  const ordered = [...params.columnMapping].sort((a, b) => a.colIndex - b.colIndex);

  const row1 = ordered.map((c) => c.groupHeader);
  const row2 = ordered.map((c, idx) => (idx === 0 ? String(params.namDieuTra) : c.headerRow2));
  const row3 = ordered.map((c) => c.headerRow3);
  const row4 = ordered.map((c) => c.excelNumber);

  const sortedRecords = sortRowsContiguousByHousehold(params.records);
  const dataRows = sortedRecords.map((rec, idx) => {
    const cells = rowTo51Cells(rec.row, ordered, idx + 1);
    return cells;
  });

  return [row1, row2, row3, row4, ...dataRows];
}

/**
 * Tạo SheetJS Workbook với sheet tên chính xác `MauNhapLieu` và giữ vùng trộn tiêu đề 4 dòng đầu.
 */
export function buildMauNhapLieuWorkbook(params: {
  records: ExportRowRecord[];
  columnMapping: ColumnMappingEntry[];
  namDieuTra: number;
}): XLSX.WorkBook {
  const aoa = buildMauNhapLieuMatrix(params);
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Vùng merge 4 dòng tiêu đề khớp mẫu MauNhapLieu
  ws['!merges'] = [
    { s: { r: 0, c: 1 }, e: { r: 0, c: 10 } }, // Thông tin đối tượng
    { s: { r: 0, c: 11 }, e: { r: 0, c: 16 } }, // Thông tin nơi đang ở
    { s: { r: 0, c: 17 }, e: { r: 0, c: 31 } }, // Thông tin học tập
    { s: { r: 0, c: 32 }, e: { r: 0, c: 34 } }, // Xóa mù chữ
    { s: { r: 0, c: 35 }, e: { r: 0, c: 44 } }, // Khuyết tật
    { s: { r: 0, c: 45 }, e: { r: 0, c: 46 } }, // Hoàn cảnh
    { s: { r: 0, c: 47 }, e: { r: 0, c: 50 } }, // Thông tin liên lạc
    { s: { r: 1, c: 11 }, e: { r: 1, c: 12 } }, // Chủ hộ
    { s: { r: 1, c: 28 }, e: { r: 1, c: 29 } }, // Học xong
    { s: { r: 1, c: 30 }, e: { r: 1, c: 31 } }, // Bỏ học
  ];

  ws['!cols'] = params.columnMapping.map((_, idx) => {
    if (idx === 0) return { wch: 14 };
    if (idx === 1) return { wch: 5 };
    if (idx === 2 || idx === 11 || idx === 13 || idx === 48) return { wch: 22 };
    if (idx === 3 || idx === 12) return { wch: 12 };
    return { wch: 11 };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'MauNhapLieu');
  return wb;
}

export function exportWorkbookToBytes(
  wb: XLSX.WorkBook,
  format: 'xls' | 'xlsx'
): Uint8Array {
  const bookType = format === 'xls' ? 'biff8' : 'xlsx';
  const out = XLSX.write(wb, { bookType, type: 'array' });
  return new Uint8Array(out as ArrayBuffer);
}

export function exportMatrixToCsv(aoa: string[][]): string {
  const esc = (cell: string) => {
    const s = String(cell ?? '');
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + aoa.map((row) => row.map(esc).join(',')).join('\r\n');
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
