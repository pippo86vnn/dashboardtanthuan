/**
 * =============================================================================
 * BACKEND GOOGLE APPS SCRIPT
 * DASHBOARD THEO DÕI PCGD-XMC & THU NHẬP BÌNH QUÂN – PHƯỜNG TÂN THUẬN (TP.HCM)
 * Đơn vị quản lý: Phòng Văn hóa - Xã hội, UBND Phường Tân Thuận
 * =============================================================================
 *
 * HƯỚNG DẪN CÀI ĐẶT NHANH:
 * 1. Tạo Google Sheet mới → Tiện ích mở rộng → Apps Script.
 * 2. Dán toàn bộ nội dung file này vào Code.gs và lưu lại.
 * 3. Chọn hàm `setupSheets` trên thanh công cụ và bấm Chạy (Run) để khởi tạo 5 sheet + dữ liệu mẫu thật 51 KP.
 * 4. Vào Project Settings (biểu tượng bánh răng) → Script Properties → Add script property:
 *      Property: ADMIN_PIN
 *      Value:    <mã PIN bí mật của cán bộ Phòng, ví dụ 6 chữ số>
 * 5. Bấm Deploy (Triển khai) → New deployment → Web app:
 *      - Execute as: Me (Tôi)
 *      - Who has access: Anyone (Bất kỳ ai)
 * 6. Sao chép Web App URL dán vào file `.env` (biến VITE_API_URL).
 *
 * LƯU Ý BẢO MẬT:
 * - KHÔNG lưu, KHÔNG trả về SĐT, STK, ngân hàng, CCCD của ĐTV.
 * - KHÔNG ghi mã PIN vào Google Sheet hay mã nguồn frontend.
 */

var TZ = 'Asia/Ho_Chi_Minh';
var HISTORY_DAYS_LIMIT = 30;
var MAX_PIN_FAILURES = 5;
var PIN_LOCK_SECONDS = 15 * 60; // 15 phút

var SHEETS = {
  DANH_MUC_KP: 'DanhMucKP',
  CHI_TIEU: 'ChiTieu',
  LICH_SU: 'LichSu',
  CAU_HINH: 'CauHinh',
  NHAT_KY: 'NhatKy',
};

/**
 * Dữ liệu khởi tạo 51 khu phố từ khu_pho_seed.csv
 * Cột: [kp_id, ten_kp, dtv, nhap_lieu, pcgd_giao_thuong_tru, pcgd_giao_tam_tru]
 * Lưu ý: Chỉ lưu tên ĐTV và người nhập liệu; ô trống biểu thị chưa có nhân sự / chưa có chỉ tiêu.
 */
var SEED_KHU_PHO = [
  ['KP01', 'Khu phố 1', 'Dương Văn Tùng', '', '', ''],
  ['KP02', 'Khu phố 2', 'Nguyễn Thị Tuyết Phương', '', 631, 757],
  ['KP03', 'Khu phố 3', 'Nguyễn Thị Ngọc Loan', 'Huỳnh Thị Xuyên', 500, 300],
  ['KP04', 'Khu phố 4', 'Nguyễn Kim Bình', '', '', ''],
  ['KP05', 'Khu phố 5', 'Nguyễn Thị Bạch Mai', 'Lê Nguyễn Như Ý', 260, 760],
  ['KP06', 'Khu phố 6', 'Nguyễn Thị Hà', '', '', ''],
  ['KP07', 'Khu phố 7', 'Nguyễn Hữu Nam', '', '', ''],
  ['KP08', 'Khu phố 8', 'Nguyễn Văn Minh', 'Nguyễn Văn Minh', 222, 487],
  ['KP09', 'Khu phố 9', 'Đoàn Dũng', '', '', ''],
  ['KP10', 'Khu phố 10', 'Nguyễn Thị Diệu Hương', '', '', ''],
  ['KP11', 'Khu phố 11', 'Trần Minh Phước Long', '', '', ''],
  ['KP12', 'Khu phố 12', 'Nguyễn Thị Thúy Phượng', '', '', ''],
  ['KP13', 'Khu phố 13', 'Trần Văn Định', '', '', ''],
  ['KP14', 'Khu phố 14', 'Phạm Quốc Hưng', 'Phạm Thị Thanh Toan', 374, 940],
  ['KP15', 'Khu phố 15', 'Nguyễn Đăng Phượng', '', '', ''],
  ['KP16', 'Khu phố 16', 'Nguyễn Chí Tâm', '', '', ''],
  ['KP17', 'Khu phố 17', 'Nguyễn Văn Trưởng', '', 378, 323],
  ['KP18', 'Khu phố 18', 'Nguyễn Đăng Tuấn', '', '', ''],
  ['KP19', 'Khu phố 19', 'Lê Thị Tư', '', '', ''],
  ['KP20', 'Khu phố 20', 'Lê Thị Kim Anh', '', '', ''],
  ['KP21', 'Khu phố 21', 'Trần Thị Hiên', '', 158, 542],
  ['KP22', 'Khu phố 22', 'Đỗ Trần Hồng Lộc Nhung', 'Đặng Thị Thanh Lam', 232, 660],
  ['KP23', 'Khu phố 23', 'Lê Huỳnh Minh Trí', '', '', ''],
  ['KP24', 'Khu phố 24', 'Nguyễn Minh Đức', '', '', ''],
  ['KP25', 'Khu phố 25', 'Phan Xuân Đào', '', '', ''],
  ['KP26', 'Khu phố 26', 'Ngô Thị Hồng', '', '', ''],
  ['KP27', 'Khu phố 27', 'Nguyễn Thị Thu Hằng', '', 325, 1131],
  ['KP28', 'Khu phố 28', 'Đặng Ngọc Tuấn', '', '', ''],
  ['KP29', 'Khu phố 29', 'Phạm Đức Trung', '', '', ''],
  ['KP30', 'Khu phố 30', 'Hồ Ngọc Bích', '', 164, 1947],
  ['KP31', 'Khu phố 31', 'Nguyễn Thị Thu Hương', '', '', ''],
  ['KP32', 'Khu phố 32', 'Phạm Thanh Hùng', 'Huỳnh Duy Hoàn', '', ''],
  ['KP33', 'Khu phố 33', 'Nguyễn Thị Hồng Quãng', 'Nguyễn Văn Hoàng', 206, 628],
  ['KP34', 'Khu phố 34', 'Phạm Thị Một', 'Nguyễn Công Thành', 184, 1292],
  ['KP35', 'Khu phố 35', 'Huỳnh Thị Ngọc Phượng', '', '', ''],
  ['KP36', 'Khu phố 36', 'Phạm Thị Yến', '', '', ''],
  ['KP37', 'Khu phố 37', 'Nguyễn Trung Hậu', '', '', ''],
  ['KP38', 'Khu phố 38', 'Võ Quốc Tuấn', '', 1051, 937],
  ['KP39', 'Khu phố 39', 'Đặng Thị Quyên', 'Nguyễn Thanh Hoàng Lam', '', ''],
  ['KP40', 'Khu phố 40', 'Nguyễn Tấn Gòn', '', '', ''],
  ['KP41', 'Khu phố 41', 'Bùi Thị Yến', '', '', ''],
  ['KP42', 'Khu phố 42', 'Lê Thị Thu Hà', '', '', ''],
  ['KP43', 'Khu phố 43', 'Phan Thị Xuân Hường', '', '', ''],
  ['KP44', 'Khu phố 44', 'Vương Văn Tuấn', '', 468, 800],
  ['KP45', 'Khu phố 45', 'Bùi Thị Duân', '', '', ''],
  ['KP46', 'Khu phố 46', 'Võ Thị Thanh Lương', 'Nguyễn Phạm Thanh Thảo', 403, 836],
  ['KP47', 'Khu phố 47', 'Lê Thị Thanh Ngân', '', '', ''],
  ['KP48', 'Khu phố 48', 'Nguyễn Hữu Mạnh', '', '', ''],
  ['KP49', 'Khu phố 49', 'Nguyễn Thanh Hùng', '', '', ''],
  ['KP50', 'Khu phố 50', 'Phạm Quang Thảo', '', '', ''],
  ['KP51', 'Khu phố 51', 'Nguyễn Quốc Việt', 'Bùi Thị Ngọc Mây', 450, 250],
];

// =============================================================================
// KHỞI TẠO 5 SHEET VÀ NẠP DỮ LIỆU SEED
// =============================================================================

/**
 * Tạo đủ 5 sheet chuẩn (DanhMucKP, ChiTieu, LichSu, CauHinh, NhatKy) và nạp dữ liệu khởi tạo.
 * An toàn khi chạy lại: chỉ nạp seed cho sheet đang trống, không ghi đè dữ liệu đã nhập.
 */
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var nowIso = formatIsoNow_();

  // 1. Sheet DanhMucKP
  var kpSheet = getOrCreateSheet_(ss, SHEETS.DANH_MUC_KP, ['kp_id', 'ten_kp', 'dtv', 'nhap_lieu']);
  if (kpSheet.getLastRow() <= 1) {
    var kpRows = SEED_KHU_PHO.map(function (r) {
      return [r[0], r[1], r[2], r[3]];
    });
    kpSheet.getRange(2, 1, kpRows.length, 4).setValues(kpRows);
  }

  // 2. Sheet ChiTieu
  var ctSheet = getOrCreateSheet_(ss, SHEETS.CHI_TIEU, [
    'kp_id',
    'noi_dung',
    'giao_thuong_tru',
    'giao_tam_tru',
    'giao_tong',
  ]);
  if (ctSheet.getLastRow() <= 1) {
    var ctRows = [];
    // Nạp chỉ tiêu PCGD từ seed (ô trống giữ nguyên trống, KHÔNG điền 0)
    SEED_KHU_PHO.forEach(function (r) {
      var hasTT = r[4] !== '' && r[4] !== null && r[4] !== undefined;
      var hasTM = r[5] !== '' && r[5] !== null && r[5] !== undefined;
      if (hasTT || hasTM) {
        var tt = hasTT ? Number(r[4]) : 0;
        var tm = hasTM ? Number(r[5]) : 0;
        ctRows.push([r[0], 'PCGD', tt, tm, tt + tm]);
      } else {
        ctRows.push([r[0], 'PCGD', '', '', '']);
      }
    });
    // Khởi tạo 51 dòng TNBQ để trống (chưa có chỉ tiêu cho đến khi admin nhập)
    SEED_KHU_PHO.forEach(function (r) {
      ctRows.push([r[0], 'TNBQ', '', '', '']);
    });
    ctSheet.getRange(2, 1, ctRows.length, 5).setValues(ctRows);
  }

  // 3. Sheet LichSu
  var lsSheet = getOrCreateSheet_(ss, SHEETS.LICH_SU, [
    'ngay',
    'kp_id',
    'noi_dung',
    'thu_thuong_tru',
    'thu_tam_tru',
    'thu_tong',
    'nhap_thuong_tru',
    'nhap_tam_tru',
    'nhap_tong',
    'cap_nhat_luc',
  ]);
  // Định dạng cột ngày thành chuỗi thuần tránh tự chuyển kiểu Date
  lsSheet.getRange('A:A').setNumberFormat('@');

  // 4. Sheet CauHinh
  var chSheet = getOrCreateSheet_(ss, SHEETS.CAU_HINH, ['key', 'value']);
  if (chSheet.getLastRow() <= 1) {
    var chRows = [
      ['han_chot', '2027-01-13'],
      ['nguong_do', '50'],
      ['nguong_vang', '80'],
      ['ten_don_vi', 'Phòng Văn hóa - Xã hội, UBND Phường Tân Thuận'],
      ['cap_nhat_cuoi', nowIso],
    ];
    chSheet.getRange(2, 1, chRows.length, 2).setNumberFormat('@').setValues(chRows);
  }

  // 5. Sheet NhatKy (Audit log & ghi nhận các lần admin xác nhận vượt chỉ tiêu)
  var nkSheet = getOrCreateSheet_(ss, SHEETS.NHAT_KY, [
    'thoi_gian',
    'hanh_dong',
    'kp_id',
    'noi_dung',
    'ngay',
    'chi_tiet',
    'ghi_chu',
  ]);
  nkSheet.getRange('E:E').setNumberFormat('@');

  // Xóa Sheet1 mặc định nếu còn trống
  var defaultSheet = ss.getSheetByName('Sheet1') || ss.getSheetByName('Trang tính1');
  if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
    ss.deleteSheet(defaultSheet);
  }

  var existingPin = PropertiesService.getScriptProperties().getProperty('ADMIN_PIN');
  Logger.log('Khởi tạo 5 sheet hoàn tất: DanhMucKP, ChiTieu, LichSu, CauHinh, NhatKy.');
  if (!existingPin) {
    Logger.log(
      'QUAN TRỌNG: Bạn cần vào Project Settings -> Script Properties -> Thêm thuộc tính ADMIN_PIN trước khi sử dụng trang Quản trị!'
    );
  }
}

function getOrCreateSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet
      .getRange(1, 1, 1, headers.length)
      .setBackground('#0B2A5B')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold');
    sheet.setFrozenRows(1);
    sheet.autoResizeColumns(1, headers.length);
  }
  return sheet;
}

// =============================================================================
// HTTP ENTRYPOINTS (GET & POST)
// =============================================================================

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'dashboard';
    if (action === 'dashboard') {
      return jsonResponse_(buildDashboardPayload_());
    }
    return jsonResponse_({ ok: false, error: 'Hành động GET không được hỗ trợ: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: 'Lỗi máy chủ: ' + err.message });
  }
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ ok: false, error: 'Thiếu dữ liệu yêu cầu (body rỗng).' });
    }

    var body;
    try {
      body = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return jsonResponse_({ ok: false, error: 'Dữ liệu JSON không hợp lệ.' });
    }

    var action = String(body.action || '');
    var pinResult = verifyAdminPin_(body.pin);
    if (!pinResult.ok) {
      return jsonResponse_(pinResult);
    }

    if (action === 'verifyPin') {
      return jsonResponse_({ ok: true, message: 'Xác thực mã PIN thành công.' });
    }

    // Các API của module Nhập liệu AI (#/admin/nhap-lieu-ai) — tự quản lý LockService theo từng thao tác
    if (action.indexOf('ai') === 0 && typeof handleAiPostAction_ === 'function') {
      return jsonResponse_(handleAiPostAction_(action, body));
    }

    // Khóa đồng bộ khi ghi vào Sheet để tránh ghi đè đồng thời
    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      if (action === 'saveProgress') {
        return jsonResponse_(handleSaveProgress_(body));
      }
      if (action === 'saveTarget') {
        return jsonResponse_(handleSaveTarget_(body));
      }
      if (action === 'saveStaff') {
        return jsonResponse_(handleSaveStaff_(body));
      }
      return jsonResponse_({ ok: false, error: 'Hành động POST không được hỗ trợ: ' + action });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: 'Lỗi xử lý yêu cầu: ' + err.message });
  }
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

// =============================================================================
// XÁC THỰC PIN + GIỚI HẠN SAI QUÁ 5 LẦN / 15 PHÚT
// =============================================================================

function verifyAdminPin_(inputPin) {
  var cache = CacheService.getScriptCache();
  var lockUntilStr = cache.get('PIN_LOCK_UNTIL');
  var nowMs = Date.now();

  if (lockUntilStr) {
    var lockUntilMs = Number(lockUntilStr);
    if (lockUntilMs > nowMs) {
      var minsLeft = Math.ceil((lockUntilMs - nowMs) / 60000);
      return {
        ok: false,
        code: 'PIN_LOCKED',
        error:
          'Bạn đã nhập sai mã PIN quá 5 lần. Hệ thống tạm khóa trong ' +
          minsLeft +
          ' phút. Vui lòng thử lại sau.',
      };
    }
  }

  var storedPin = PropertiesService.getScriptProperties().getProperty('ADMIN_PIN');
  if (!storedPin) {
    return {
      ok: false,
      code: 'PIN_NOT_CONFIGURED',
      error:
        'Hệ thống chưa cấu hình ADMIN_PIN trong Script Properties. Vui lòng liên hệ quản trị viên kỹ thuật.',
    };
  }

  var candidate = inputPin === null || inputPin === undefined ? '' : String(inputPin).trim();
  if (!candidate || candidate !== String(storedPin).trim()) {
    var currentFails = Number(cache.get('PIN_FAIL_COUNT') || '0') + 1;
    cache.put('PIN_FAIL_COUNT', String(currentFails), PIN_LOCK_SECONDS);

    if (currentFails >= MAX_PIN_FAILURES) {
      var until = nowMs + PIN_LOCK_SECONDS * 1000;
      cache.put('PIN_LOCK_UNTIL', String(until), PIN_LOCK_SECONDS);
      return {
        ok: false,
        code: 'PIN_LOCKED',
        error:
          'Mã PIN không chính xác. Đã vượt quá 5 lần thử sai, chức năng quản trị tạm khóa trong 15 phút.',
      };
    }

    var remaining = MAX_PIN_FAILURES - currentFails;
    return {
      ok: false,
      code: 'INVALID_PIN',
      error: 'Mã PIN không đúng. Còn ' + remaining + ' lần thử trước khi tạm khóa 15 phút.',
    };
  }

  // PIN đúng -> xóa bộ đếm sai
  cache.remove('PIN_FAIL_COUNT');
  cache.remove('PIN_LOCK_UNTIL');
  return { ok: true };
}

// =============================================================================
// ĐỌC DỮ LIỆU DASHBOARD (GET ?action=dashboard)
// =============================================================================

function buildDashboardPayload_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var configMap = readConfigMap_(ss);
  var kps = readKps_(ss);
  var targets = readTargets_(ss);
  var history = readRecentHistory_(ss, HISTORY_DAYS_LIMIT);

  return {
    updatedAt: configMap.cap_nhat_cuoi || formatIsoNow_(),
    config: {
      deadline: configMap.han_chot || '2027-01-13',
      redBelow: toNumberOrDefault_(configMap.nguong_do, 50),
      yellowBelow: toNumberOrDefault_(configMap.nguong_vang, 80),
      unitName: configMap.ten_don_vi || 'Phòng Văn hóa - Xã hội, UBND Phường Tân Thuận',
    },
    kps: kps,
    targets: targets,
    history: history,
  };
}

function readConfigMap_(ss) {
  var sheet = ss.getSheetByName(SHEETS.CAU_HINH);
  var result = {};
  if (!sheet || sheet.getLastRow() <= 1) return result;

  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  rows.forEach(function (r) {
    var k = String(r[0] || '').trim();
    if (!k) return;
    var v = r[1];
    if (v instanceof Date) {
      v = k === 'han_chot' ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : formatIsoDate_(v);
    } else {
      v = String(v === null || v === undefined ? '' : v).trim();
    }
    result[k] = v;
  });
  return result;
}

/**
 * CHỈ đọc đúng 4 cột: kp_id, ten_kp, dtv, nhap_lieu.
 * Tuyệt đối không đọc hay trả về bất kỳ cột thông tin nhạy cảm nào khác.
 */
function readKps_(ss) {
  var sheet = ss.getSheetByName(SHEETS.DANH_MUC_KP);
  if (!sheet || sheet.getLastRow() <= 1) return [];

  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues();
  var kps = [];
  rows.forEach(function (r) {
    var kpId = String(r[0] || '').trim();
    if (!kpId) return;
    kps.push({
      kpId: kpId,
      name: String(r[1] || '').trim(),
      dtv: String(r[2] || '').trim(),
      dataEntry: String(r[3] || '').trim(),
    });
  });
  return kps;
}

function readTargets_(ss) {
  var sheet = ss.getSheetByName(SHEETS.CHI_TIEU);
  if (!sheet || sheet.getLastRow() <= 1) return [];

  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 5).getValues();
  var targets = [];

  rows.forEach(function (r) {
    var kpId = String(r[0] || '').trim();
    var content = String(r[1] || '').trim().toUpperCase();
    if (!kpId || (content !== 'PCGD' && content !== 'TNBQ')) return;

    var rawTT = r[2];
    var rawTM = r[3];
    var rawTotal = r[4];

    if (content === 'PCGD') {
      var hasTT = !isBlank_(rawTT);
      var hasTM = !isBlank_(rawTM);
      var hasTotal = !isBlank_(rawTotal);
      if (!hasTT && !hasTM && !hasTotal) {
        return; // Chưa cập nhật chỉ tiêu
      }
      var tt = hasTT ? Number(rawTT) : 0;
      var tm = hasTM ? Number(rawTM) : 0;
      var total = hasTT || hasTM ? tt + tm : Number(rawTotal);
      targets.push({
        kpId: kpId,
        content: 'PCGD',
        thuongTru: tt,
        tamTru: tm,
        total: total,
      });
    } else {
      if (isBlank_(rawTotal)) {
        return; // Chưa cập nhật chỉ tiêu
      }
      targets.push({
        kpId: kpId,
        content: 'TNBQ',
        thuongTru: 0,
        tamTru: 0,
        total: Number(rawTotal),
      });
    }
  });

  return targets;
}

function readRecentHistory_(ss, daysLimit) {
  var sheet = ss.getSheetByName(SHEETS.LICH_SU);
  if (!sheet || sheet.getLastRow() <= 1) return [];

  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 10).getValues();
  var cutoffDate = getOffsetDateString_(-daysLimit);
  var history = [];

  rows.forEach(function (r) {
    var dateStr = normalizeDateCell_(r[0]);
    var kpId = String(r[1] || '').trim();
    var content = String(r[2] || '').trim().toUpperCase();
    if (!dateStr || !kpId || (content !== 'PCGD' && content !== 'TNBQ')) return;
    if (dateStr < cutoffDate) return;

    var thuTT = toNonNegIntOrZero_(r[3]);
    var thuTM = toNonNegIntOrZero_(r[4]);
    var thuTotal = content === 'PCGD' ? thuTT + thuTM : toNonNegIntOrZero_(r[5]);

    var nhapTT = toNonNegIntOrZero_(r[6]);
    var nhapTM = toNonNegIntOrZero_(r[7]);
    var nhapTotal = content === 'PCGD' ? nhapTT + nhapTM : toNonNegIntOrZero_(r[8]);

    history.push({
      date: dateStr,
      kpId: kpId,
      content: content,
      thu: { tt: thuTT, tm: thuTM, total: thuTotal },
      nhap: { tt: nhapTT, tm: nhapTM, total: nhapTotal },
    });
  });

  history.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    if (a.kpId !== b.kpId) return a.kpId < b.kpId ? -1 : 1;
    return a.content < b.content ? -1 : 1;
  });

  return history;
}

// =============================================================================
// XỬ LÝ CÁC API GHI (POST)
// =============================================================================

function handleSaveProgress_(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var kpId = String(body.kpId || '').trim().toUpperCase();
  var content = String(body.content || '').trim().toUpperCase();
  var dateStr = String(body.date || '').trim();
  var force = Boolean(body.force);

  if (!isValidKpId_(ss, kpId)) {
    return { ok: false, error: 'Mã khu phố không hợp lệ: ' + kpId };
  }
  if (content !== 'PCGD' && content !== 'TNBQ') {
    return { ok: false, error: 'Nội dung phải là PCGD hoặc TNBQ.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { ok: false, error: 'Định dạng ngày không hợp lệ (cần yyyy-mm-dd).' };
  }

  var thuObj = body.thu || {};
  var nhapObj = body.nhap || {};

  var thuTT = 0;
  var thuTM = 0;
  var thuTotal = 0;
  var nhapTT = 0;
  var nhapTM = 0;
  var nhapTotal = 0;

  if (content === 'PCGD') {
    thuTT = parseStrictNonNegInt_(thuObj.tt);
    thuTM = parseStrictNonNegInt_(thuObj.tm);
    nhapTT = parseStrictNonNegInt_(nhapObj.tt);
    nhapTM = parseStrictNonNegInt_(nhapObj.tm);

    if (thuTT === null || thuTM === null || nhapTT === null || nhapTM === null) {
      return { ok: false, error: 'Các số liệu thường trú và tạm trú phải là số nguyên không âm (≥ 0).' };
    }
    thuTotal = thuTT + thuTM;
    nhapTotal = nhapTT + nhapTM;

    if (nhapTT > thuTT) {
      return {
        ok: false,
        error:
          'Số phiếu đã nhập liệu thường trú (' +
          nhapTT +
          ') không được lớn hơn số phiếu thu vào thường trú (' +
          thuTT +
          ').',
      };
    }
    if (nhapTM > thuTM) {
      return {
        ok: false,
        error:
          'Số phiếu đã nhập liệu tạm trú (' +
          nhapTM +
          ') không được lớn hơn số phiếu thu vào tạm trú (' +
          thuTM +
          ').',
      };
    }
  } else {
    thuTotal = parseStrictNonNegInt_(thuObj.total);
    nhapTotal = parseStrictNonNegInt_(nhapObj.total);
    if (thuTotal === null || nhapTotal === null) {
      return { ok: false, error: 'Số phiếu thu vào và đã nhập liệu phải là số nguyên không âm (≥ 0).' };
    }
    if (nhapTotal > thuTotal) {
      return {
        ok: false,
        error:
          'Số phiếu đã nhập liệu (' +
          nhapTotal +
          ') không được lớn hơn số phiếu thu vào (' +
          thuTotal +
          ').',
      };
    }
  }

  // Kiểm tra so với chỉ tiêu (nếu KP đã có chỉ tiêu)
  var target = findTarget_(ss, kpId, content);
  var exceedReasons = [];
  if (target && target.total > 0) {
    if (content === 'PCGD') {
      if (thuTT > target.thuongTru) {
        exceedReasons.push('thu thường trú (' + thuTT + ') > giao (' + target.thuongTru + ')');
      }
      if (thuTM > target.tamTru) {
        exceedReasons.push('thu tạm trú (' + thuTM + ') > giao (' + target.tamTru + ')');
      }
      if (thuTotal > target.total && exceedReasons.length === 0) {
        exceedReasons.push('tổng thu (' + thuTotal + ') > giao (' + target.total + ')');
      }
    } else if (thuTotal > target.total) {
      exceedReasons.push('phiếu thu vào (' + thuTotal + ') > chỉ tiêu giao (' + target.total + ')');
    }
  }

  if (exceedReasons.length > 0 && !force) {
    return {
      ok: false,
      code: 'EXCEEDS_TARGET',
      error:
        'Số liệu vượt chỉ tiêu giao: ' +
        exceedReasons.join('; ') +
        '. Nếu số liệu thực tế phát sinh cao hơn chỉ tiêu, bấm "Vẫn lưu" để xác nhận.',
    };
  }

  var nowIso = formatIsoNow_();
  var lsSheet = ss.getSheetByName(SHEETS.LICH_SU);
  var rowValues = [
    dateStr,
    kpId,
    content,
    content === 'PCGD' ? thuTT : 0,
    content === 'PCGD' ? thuTM : 0,
    thuTotal,
    content === 'PCGD' ? nhapTT : 0,
    content === 'PCGD' ? nhapTM : 0,
    nhapTotal,
    nowIso,
  ];

  // Tìm dòng cùng (ngay, kp_id, noi_dung) để ghi đè
  var lastRow = lsSheet.getLastRow();
  var existingRowIdx = -1;
  if (lastRow > 1) {
    var existing = lsSheet.getRange(2, 1, lastRow - 1, 3).getValues();
    for (var i = 0; i < existing.length; i++) {
      if (
        normalizeDateCell_(existing[i][0]) === dateStr &&
        String(existing[i][1] || '').trim().toUpperCase() === kpId &&
        String(existing[i][2] || '').trim().toUpperCase() === content
      ) {
        existingRowIdx = i + 2;
        break;
      }
    }
  }

  if (existingRowIdx > 0) {
    lsSheet.getRange(existingRowIdx, 1).setNumberFormat('@');
    lsSheet.getRange(existingRowIdx, 1, 1, 10).setValues([rowValues]);
  } else {
    var nextRow = lastRow + 1;
    lsSheet.getRange(nextRow, 1).setNumberFormat('@');
    lsSheet.getRange(nextRow, 1, 1, 10).setValues([rowValues]);
  }

  updateLastModified_(ss, nowIso);
  appendAuditLog_(
    ss,
    nowIso,
    'saveProgress',
    kpId,
    content,
    dateStr,
    'Thu=' + thuTotal + ' (TT:' + thuTT + ',TM:' + thuTM + '); Nhap=' + nhapTotal + ' (TT:' + nhapTT + ',TM:' + nhapTM + ')',
    exceedReasons.length > 0 ? 'VƯỢT CHỈ TIÊU (force=true): ' + exceedReasons.join('; ') : ''
  );

  return {
    ok: true,
    updatedAt: nowIso,
    message: 'Đã lưu tiến độ ' + kpId + ' (' + content + ') ngày ' + dateStr + '.',
  };
}

function handleSaveTarget_(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var kpId = String(body.kpId || '').trim().toUpperCase();
  var content = String(body.content || '').trim().toUpperCase();

  if (!isValidKpId_(ss, kpId)) {
    return { ok: false, error: 'Mã khu phố không hợp lệ: ' + kpId };
  }
  if (content !== 'PCGD' && content !== 'TNBQ') {
    return { ok: false, error: 'Nội dung phải là PCGD hoặc TNBQ.' };
  }

  var ttCell = '';
  var tmCell = '';
  var totalCell = '';

  if (content === 'PCGD') {
    var blankTT = isBlank_(body.tt);
    var blankTM = isBlank_(body.tm);
    if (!blankTT || !blankTM) {
      var ttVal = blankTT ? 0 : parseStrictNonNegInt_(body.tt);
      var tmVal = blankTM ? 0 : parseStrictNonNegInt_(body.tm);
      if (ttVal === null || tmVal === null) {
        return { ok: false, error: 'Số phiếu giao thường trú và tạm trú phải là số nguyên ≥ 0.' };
      }
      ttCell = ttVal;
      tmCell = tmVal;
      totalCell = ttVal + tmVal;
    }
  } else {
    if (!isBlank_(body.total)) {
      var totalVal = parseStrictNonNegInt_(body.total);
      if (totalVal === null) {
        return { ok: false, error: 'Số phiếu giao TNBQ phải là số nguyên ≥ 0.' };
      }
      totalCell = totalVal;
    }
  }

  var ctSheet = ss.getSheetByName(SHEETS.CHI_TIEU);
  var lastRow = ctSheet.getLastRow();
  var existingRowIdx = -1;
  if (lastRow > 1) {
    var rows = ctSheet.getRange(2, 1, lastRow - 1, 2).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (
        String(rows[i][0] || '').trim().toUpperCase() === kpId &&
        String(rows[i][1] || '').trim().toUpperCase() === content
      ) {
        existingRowIdx = i + 2;
        break;
      }
    }
  }

  var rowValues = [kpId, content, ttCell, tmCell, totalCell];
  if (existingRowIdx > 0) {
    ctSheet.getRange(existingRowIdx, 1, 1, 5).setValues([rowValues]);
  } else {
    ctSheet.appendRow(rowValues);
  }

  var nowIso = formatIsoNow_();
  updateLastModified_(ss, nowIso);
  appendAuditLog_(
    ss,
    nowIso,
    'saveTarget',
    kpId,
    content,
    '',
    'TT=' + ttCell + '; TM=' + tmCell + '; Tong=' + totalCell,
    ''
  );

  return {
    ok: true,
    updatedAt: nowIso,
    message: 'Đã cập nhật chỉ tiêu ' + kpId + ' (' + content + ').',
  };
}

function handleSaveStaff_(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var kpId = String(body.kpId || '').trim().toUpperCase();
  var dtv = String(body.dtv === null || body.dtv === undefined ? '' : body.dtv).trim();
  var dataEntry = String(body.dataEntry === null || body.dataEntry === undefined ? '' : body.dataEntry).trim();

  if (!isValidKpId_(ss, kpId)) {
    return { ok: false, error: 'Mã khu phố không hợp lệ: ' + kpId };
  }
  if (dtv.length > 120 || dataEntry.length > 120) {
    return { ok: false, error: 'Họ tên không được vượt quá 120 ký tự.' };
  }
  // Bảo vệ quyền riêng tư: chặn nhập nhầm SĐT, số tài khoản hoặc CCCD (chuỗi >= 8 chữ số)
  var sensitiveDigitsRegex = /\d[\d\s.\-]{7,}\d/;
  if (sensitiveDigitsRegex.test(dtv) || sensitiveDigitsRegex.test(dataEntry)) {
    return {
      ok: false,
      error: 'Chỉ lưu họ tên nhân sự. Tuyệt đối không nhập SĐT, số tài khoản ngân hàng hoặc CCCD.',
    };
  }

  var kpSheet = ss.getSheetByName(SHEETS.DANH_MUC_KP);
  var lastRow = kpSheet.getLastRow();
  var foundIdx = -1;
  if (lastRow > 1) {
    var ids = kpSheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0] || '').trim().toUpperCase() === kpId) {
        foundIdx = i + 2;
        break;
      }
    }
  }

  if (foundIdx < 0) {
    return { ok: false, error: 'Không tìm thấy khu phố ' + kpId + ' trong DanhMucKP.' };
  }

  kpSheet.getRange(foundIdx, 3, 1, 2).setValues([[dtv, dataEntry]]);

  var nowIso = formatIsoNow_();
  updateLastModified_(ss, nowIso);
  appendAuditLog_(
    ss,
    nowIso,
    'saveStaff',
    kpId,
    '',
    '',
    'DTV=' + (dtv || '(trống)') + '; NhapLieu=' + (dataEntry || '(trống)'),
    ''
  );

  return {
    ok: true,
    updatedAt: nowIso,
    message: 'Đã cập nhật nhân sự ' + kpId + '.',
  };
}

// =============================================================================
// HÀM PHỤ TRỢ
// =============================================================================

function isValidKpId_(ss, kpId) {
  if (!kpId) return false;
  var kpSheet = ss.getSheetByName(SHEETS.DANH_MUC_KP);
  if (!kpSheet || kpSheet.getLastRow() <= 1) return false;
  var ids = kpSheet.getRange(2, 1, kpSheet.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || '').trim().toUpperCase() === kpId) return true;
  }
  return false;
}

function findTarget_(ss, kpId, content) {
  var ctSheet = ss.getSheetByName(SHEETS.CHI_TIEU);
  if (!ctSheet || ctSheet.getLastRow() <= 1) return null;
  var rows = ctSheet.getRange(2, 1, ctSheet.getLastRow() - 1, 5).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (
      String(rows[i][0] || '').trim().toUpperCase() === kpId &&
      String(rows[i][1] || '').trim().toUpperCase() === content
    ) {
      if (content === 'PCGD') {
        if (isBlank_(rows[i][2]) && isBlank_(rows[i][3]) && isBlank_(rows[i][4])) return null;
        var tt = isBlank_(rows[i][2]) ? 0 : Number(rows[i][2]);
        var tm = isBlank_(rows[i][3]) ? 0 : Number(rows[i][3]);
        return { thuongTru: tt, tamTru: tm, total: tt + tm };
      }
      if (isBlank_(rows[i][4])) return null;
      return { thuongTru: 0, tamTru: 0, total: Number(rows[i][4]) };
    }
  }
  return null;
}

function updateLastModified_(ss, isoTimestamp) {
  var sheet = ss.getSheetByName(SHEETS.CAU_HINH);
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var keys = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < keys.length; i++) {
      if (String(keys[i][0] || '').trim() === 'cap_nhat_cuoi') {
        sheet.getRange(i + 2, 2).setNumberFormat('@').setValue(isoTimestamp);
        return;
      }
    }
  }
  sheet.appendRow(['cap_nhat_cuoi', isoTimestamp]);
}

function appendAuditLog_(ss, timestamp, action, kpId, content, dateStr, detail, note) {
  var sheet = ss.getSheetByName(SHEETS.NHAT_KY);
  if (!sheet) return;
  var nextRow = sheet.getLastRow() + 1;
  sheet.getRange(nextRow, 5).setNumberFormat('@');
  sheet.getRange(nextRow, 1, 1, 7).setValues([[timestamp, action, kpId, content, dateStr, detail, note]]);
}

function isBlank_(val) {
  return val === '' || val === null || val === undefined;
}

function parseStrictNonNegInt_(val) {
  if (isBlank_(val)) return null;
  var n = Number(val);
  if (!isFinite(n) || Math.floor(n) !== n || n < 0) return null;
  return n;
}

function toNonNegIntOrZero_(val) {
  if (isBlank_(val)) return 0;
  var n = Number(val);
  if (!isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

function toNumberOrDefault_(val, fallback) {
  if (isBlank_(val)) return fallback;
  var n = Number(val);
  return isFinite(n) ? n : fallback;
}

function normalizeDateCell_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, TZ, 'yyyy-MM-dd');
  }
  var s = String(val || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return '';
}

function formatIsoNow_() {
  return formatIsoDate_(new Date());
}

function formatIsoDate_(d) {
  return Utilities.formatDate(d, TZ, "yyyy-MM-dd'T'HH:mm:ss'+07:00'");
}

function getOffsetDateString_(daysDelta) {
  var d = new Date();
  d.setDate(d.getDate() + daysDelta);
  return Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
}
