export interface ImagePairDraft {
  id: string;
  kpId: string;
  frontFile: File | null;
  backFile: File | null;
  frontPreviewUrl: string;
  backPreviewUrl: string;
}

/**
 * Tự ghép cặp Mặt 1 – Mặt 2 theo tên file (_1/_2, a/b, front/back, mat1/mat2) hoặc 2 ảnh liên tiếp (Mục 5.1).
 */
export function autoPairFiles(files: File[], defaultKpId: string): ImagePairDraft[] {
  const sorted = [...files].sort((a, b) =>
    a.name.localeCompare(b.name, 'vi', { numeric: true, sensitivity: 'base' })
  );

  // Thử tách nhóm theo hậu tố mặt 1 / mặt 2
  const grouped = new Map<string, { front?: File; back?: File }>();
  const unpaired: File[] = [];

  for (const file of sorted) {
    const baseName = file.name.replace(/\.[^.]+$/, '');
    const m1 = baseName.match(/^(.+?)(?:[_\-\s]?(?:1|a|front|mat1|m1))$/i);
    const m2 = baseName.match(/^(.+?)(?:[_\-\s]?(?:2|b|back|mat2|m2))$/i);

    if (m1) {
      const stem = m1[1].toLowerCase();
      const entry = grouped.get(stem) || {};
      if (!entry.front) {
        entry.front = file;
        grouped.set(stem, entry);
      } else {
        unpaired.push(file);
      }
    } else if (m2) {
      const stem = m2[1].toLowerCase();
      const entry = grouped.get(stem) || {};
      if (!entry.back) {
        entry.back = file;
        grouped.set(stem, entry);
      } else {
        unpaired.push(file);
      }
    } else {
      unpaired.push(file);
    }
  }

  const pairs: ImagePairDraft[] = [];
  let seq = 1;

  // Chỉ giữ các nhóm ghép thực sự có cả 2 mặt; các file lẻ đẩy về unpaired để ghép liên tiếp
  for (const entry of grouped.values()) {
    if (entry.front && entry.back) {
      pairs.push({
        id: `pair-${Date.now()}-${seq++}`,
        kpId: defaultKpId,
        frontFile: entry.front,
        backFile: entry.back,
        frontPreviewUrl: URL.createObjectURL(entry.front),
        backPreviewUrl: URL.createObjectURL(entry.back),
      });
    } else {
      if (entry.front) unpaired.push(entry.front);
      if (entry.back) unpaired.push(entry.back);
    }
  }

  unpaired.sort((a, b) =>
    a.name.localeCompare(b.name, 'vi', { numeric: true, sensitivity: 'base' })
  );

  for (let i = 0; i < unpaired.length; i += 2) {
    const front = unpaired[i] || null;
    const back = unpaired[i + 1] || null;
    pairs.push({
      id: `pair-${Date.now()}-${seq++}`,
      kpId: defaultKpId,
      frontFile: front,
      backFile: back,
      frontPreviewUrl: front ? URL.createObjectURL(front) : '',
      backPreviewUrl: back ? URL.createObjectURL(back) : '',
    });
  }

  return pairs;
}

/**
 * Nén ảnh phía trình duyệt trước khi tải lên (Mục 5.1):
 * - Tự xoay đúng chiều EXIF (nhờ createImageBitmap({ imageOrientation: 'from-image' }) trên trình duyệt hiện đại)
 * - Cạnh dài tối đa 1800px, JPEG chất lượng ~0.8
 * - Hỗ trợ tùy chọn keepOriginal = true để giữ nguyên ảnh gốc
 */
export async function prepareImageBase64(
  file: File,
  options: { keepOriginal?: boolean; maxEdge?: number; quality?: number } = {}
): Promise<string> {
  if (options.keepOriginal) {
    return fileToDataUrl(file);
  }

  const maxEdge = options.maxEdge ?? 1800;
  const quality = options.quality ?? 0.8;

  try {
    const bitmap = await createImageBitmap(file, {
      imageOrientation: 'from-image',
    });
    const { width, height } = bitmap;
    const scale = Math.min(1, maxEdge / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap.close();
      return fileToDataUrl(file);
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close();

    return canvas.toDataURL('image/jpeg', quality);
  } catch {
    // Fallback bằng <img> nếu createImageBitmap không hỗ trợ định dạng
    return fileToDataUrl(file);
  }
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Tạo ảnh phiếu mẫu mô phỏng (mặt 1 / mặt 2) phục vụ chế độ demo kiểm thử màn hình Đối chiếu.
 */
export function generateSamplePhieuCanvasImage(side: 1 | 2): string {
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 850;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, canvas.width - 48, canvas.height - 48);

  ctx.fillStyle = '#0B2A5B';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(
    side === 1
      ? 'PHIẾU ĐIỀU TRA PHỔ CẬP GIÁO DỤC - XÓA MÙ CHỮ (MẶT 1 - MẪU THỬ)'
      : 'PHIẾU ĐIỀU TRA PHỔ CẬP GIÁO DỤC - XÓA MÙ CHỮ (MẶT 2 - MẪU THỬ)',
    48,
    68
  );

  ctx.fillStyle = '#1E293B';
  ctx.font = '18px sans-serif';
  if (side === 1) {
    ctx.fillText('Phường: TÂN THUẬN     KP: 06     Số phiếu: 01     Diện cư trú: [x] Thường trú', 48, 112);
    ctx.fillText('Địa chỉ: 98/15 Bùi Văn Ba     Chủ hộ: NGUYỄN VĂN A     SĐT: 0901234567', 48, 144);

    const rows = [
      '1. NGUYỄN VĂN A | QH: CHỦ HỘ | NS: 1/11/1978 | Nam | DT: Kinh | TG: Không | TN: THPT (1996)',
      '2. NGUYỄN THỊ B | QH: VỢ | NS: 12/3/1979 | [x] Nữ | DT: Kinh | TG: Không | TN: THCS (1994)',
      '3. NGUYỄN VĂN TÚ | QH: CON | NS: 11/9/2020 | Nam | Lớp: 1 (2026-2027) | Trường: ĐẶNG THÙY TRÂM',
      '4. NGUYỄN THỊ CÚC | QH: CON | NS: 8/9/2011 | [x] Nữ | TN: THCS (2025) | Bỏ học: Lớp 9 (2026)',
    ];

    rows.forEach((line, idx) => {
      const y = 210 + idx * 130;
      ctx.strokeStyle = '#94A3B8';
      ctx.strokeRect(48, y - 34, canvas.width - 96, 106);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 19px sans-serif';
      ctx.fillText(line, 64, y + 10);
      ctx.fillStyle = '#475569';
      ctx.font = '15px sans-serif';
      ctx.fillText('Khối 5 dòng trên phiếu gốc (Dữ liệu mẫu từ phieudieutra_2_mat.xls)', 64, y + 44);
    });
  } else {
    ctx.fillText('Các dòng 5–12: (Để trống)', 48, 130);
    ctx.strokeStyle = '#CBD5E1';
    for (let i = 0; i < 4; i++) {
      ctx.strokeRect(48, 165 + i * 95, canvas.width - 96, 78);
      ctx.fillStyle = '#94A3B8';
      ctx.fillText(`Dòng ${5 + i}: ___________________________________________________________`, 66, 210 + i * 95);
    }
    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText('Cán bộ điều tra 1: LÊ PHONG', 48, 630);
    ctx.fillText('Chủ hộ gia đình: Nguyễn Văn A', 48, 670);
    ctx.fillText('XÁC NHẬN CỦA UBND PHƯỜNG TÂN THUẬN', 680, 630);
  }

  return canvas.toDataURL('image/jpeg', 0.85);
}
