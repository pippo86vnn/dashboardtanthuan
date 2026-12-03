/**
 * =============================================================================
 * MODULE NHẬP LIỆU PHIẾU PCGD-XMC BẰNG AI (CHỈ ADMIN)
 * Đặt cùng dự án Apps Script với Code.gs (tạo tệp mới tên `AiModule.gs`)
 * =============================================================================
 *
 * HƯỚNG DẪN CÀI ĐẶT NHANH:
 * 1. Tạo tệp script mới tên `AiModule` trong cùng dự án Apps Script chứa `Code.gs`.
 * 2. Dán toàn bộ mã nguồn file này vào và lưu lại.
 * 3. Chọn hàm `setupAiSheets` trên thanh công cụ và bấm Chạy (Run) để khởi tạo 6 sheet `AI_*`
 *    và thư mục Google Drive riêng (không chia sẻ công khai).
 * 4. Vào Project Settings → Script Properties → thêm các khóa API (tuyệt đối KHÔNG lưu vào Sheet):
 *      - GEMINI_FREE_1  (Key miễn phí tài khoản Google #1)
 *      - GEMINI_FREE_2  (Key miễn phí tài khoản Google #2)
 *      - GEMINI_FREE_3  (Key miễn phí tài khoản Google #3)
 *      - GEMINI_PAID_1  (Key trả phí cho dữ liệu thật)
 * 5. Triển khai lại phiên bản mới (Deploy → Manage deployments → New version → Deploy).
 */

var AI_SHEETS = {
  PHIEU: 'AI_Phieu',
  KET_QUA: 'AI_KetQua',
  DONG: 'AI_Dong',
  TRUONG: 'AI_Truong',
  CONFIG: 'AI_Config',
  LOG: 'AI_Log',
};

var AI_KEY_SLOTS = [
  { slot: 'free1', mode: 'free', prop: 'GEMINI_FREE_1' },
  { slot: 'free2', mode: 'free', prop: 'GEMINI_FREE_2' },
  { slot: 'free3', mode: 'free', prop: 'GEMINI_FREE_3' },
  { slot: 'paid1', mode: 'paid', prop: 'GEMINI_PAID_1' },
];

var AI_GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
var AI_DRIVE_FOLDER_PROP = 'AI_DRIVE_FOLDER_ID';
var AI_LOG_RETENTION_DAYS = 30;

// =============================================================================
// KHỞI TẠO 6 SHEET `AI_*` & THƯ MỤC DRIVE RIÊNG
// =============================================================================

function setupAiSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var nowIso = formatIsoNow_();

  // 1. AI_Phieu
  var phieuSheet = getOrCreateSheet_(ss, AI_SHEETS.PHIEU, [
    'phieu_id',
    'kp_id',
    'che_do_du_lieu',
    'mat1_file_id',
    'mat2_file_id',
    'trang_thai',
    'tao_luc',
    'xac_nhan_luc',
    'so_phieu',
    'chu_ho',
    'dien_cu_tru',
    'last_model',
    'last_run_id',
    'last_error',
    'review_json',
  ]);
  phieuSheet.getRange('A:A').setNumberFormat('@');
  phieuSheet.getRange('I:I').setNumberFormat('@');

  // 2. AI_KetQua (tuyệt đối không lưu key)
  getOrCreateSheet_(ss, AI_SHEETS.KET_QUA, [
    'run_id',
    'phieu_id',
    'model',
    'che_do',
    'key_slot',
    'json_tho',
    'token_vao',
    'token_ra',
    'token_suy_luan',
    'do_tre_ms',
    'chi_phi_usd',
    'trang_thai',
    'loi',
    'tao_luc',
  ]);

  // 3. AI_Dong: 51 cột mẫu + phieu_id + nguon_run_id (+ kp_id, xac_nhan_luc để lọc nhanh)
  var dongHeaders = ['phieu_id', 'nguon_run_id', 'kp_id', 'xac_nhan_luc'];
  for (var c = 0; c < 51; c++) {
    dongHeaders.push('col_' + c);
  }
  var dongSheet = getOrCreateSheet_(ss, AI_SHEETS.DONG, dongHeaders);
  dongSheet.getRange('E:BC').setNumberFormat('@');

  // 4. AI_Truong
  var truongSheet = getOrCreateSheet_(ss, AI_SHEETS.TRUONG, [
    'ma_truong',
    'ten_truong',
    'cap_hoc',
    'quan_huyen',
  ]);
  truongSheet.getRange('A:A').setNumberFormat('@');

  // 5. AI_Config
  var cfgSheet = getOrCreateSheet_(ss, AI_SHEETS.CONFIG, ['key', 'value']);
  if (cfgSheet.getLastRow() <= 1) {
    var defaultCfg = getDefaultAiConfig_();
    var rows = [
      ['nam_dieu_tra', String(defaultCfg.namDieuTra)],
      ['push_to_dashboard', 'false'],
      ['config_json', JSON.stringify(defaultCfg)],
      ['cap_nhat_luc', nowIso],
    ];
    cfgSheet.getRange(2, 1, rows.length, 2).setNumberFormat('@').setValues(rows);
  }

  // 6. AI_Log (giữ 30 ngày gần nhất)
  getOrCreateSheet_(ss, AI_SHEETS.LOG, [
    'thoi_gian',
    'phieu_id',
    'model',
    'key_slot',
    'ma_loi',
    'do_tre_ms',
    'ghi_chu',
  ]);

  // Tạo thư mục Drive riêng (không chia sẻ công khai)
  var folder = getOrCreatePrivateDriveFolder_();
  Logger.log('Đã khởi tạo 6 sheet AI_* hoàn tất.');
  Logger.log('Thư mục Drive riêng (chỉ tài khoản sở hữu truy cập): ' + folder.getName() + ' (ID: ' + folder.getId() + ')');
  Logger.log('Bước tiếp theo: Vào Project Settings → Script Properties thêm GEMINI_FREE_1, GEMINI_FREE_2, GEMINI_FREE_3, GEMINI_PAID_1.');
}

function getOrCreatePrivateDriveFolder_() {
  var props = PropertiesService.getScriptProperties();
  var folderId = props.getProperty(AI_DRIVE_FOLDER_PROP);
  if (folderId) {
    try {
      return DriveApp.getFolderById(folderId);
    } catch (e) {
      // Thư mục đã bị xóa -> tạo lại bên dưới
    }
  }
  var folder = DriveApp.createFolder('AI_PCGD_TanThuan_Private');
  try {
    folder.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  } catch (e) {
    // Mặc định Drive đã là riêng tư
  }
  props.setProperty(AI_DRIVE_FOLDER_PROP, folder.getId());
  return folder;
}

// =============================================================================
// BỘ ĐIỀU PHỐI API POST CHO MODULE AI (ĐÃ XÁC THỰC ADMIN_PIN TỪ Code.gs)
// =============================================================================

function handleAiPostAction_(action, body) {
  switch (action) {
    case 'aiGetConfig':
      return handleAiGetConfig_();
    case 'aiSaveConfig':
      return handleAiSaveConfig_(body);
    case 'aiCheckKeys':
      return handleAiCheckKeys_();
    case 'aiResetKeyCooldown':
      return handleAiResetKeyCooldown_(body);
    case 'aiListModels':
      return handleAiListModels_();
    case 'aiUploadPhieu':
      return handleAiUploadPhieu_(body);
    case 'aiListPhieu':
      return handleAiListPhieu_(body);
    case 'aiGetPhieu':
      return handleAiGetPhieu_(body);
    case 'aiExtract':
      return handleAiExtract_(body);
    case 'aiSaveReview':
      return handleAiSaveReview_(body);
    case 'aiConfirm':
      return handleAiConfirm_(body);
    case 'aiBenchmarkStart':
      return handleAiBenchmarkStart_(body);
    case 'aiBenchmarkStatus':
      return handleAiBenchmarkStatus_(body);
    case 'aiBenchmarkResult':
      return handleAiBenchmarkResult_(body);
    case 'aiExportRows':
      return handleAiExportRows_(body);
    case 'aiImportSchools':
      return handleAiImportSchools_(body);
    default:
      return { ok: false, error: 'Hành động AI không được hỗ trợ: ' + action };
  }
}

// =============================================================================
// CẤU HÌNH, TRẠNG THÁI KEY, KIỂM TRA KEY & MODEL
// =============================================================================

function getDefaultAiConfig_() {
  return {
    namDieuTra: 2026,
    models: [
      {
        id: 'gemini-2.5-flash-lite',
        label: 'Gemini 2.5 Flash-Lite',
        needsVerification: false,
        inputPricePer1M: null,
        outputPricePer1M: null,
        thinkingParam: 'thinkingBudget',
        thinkingValue: '',
      },
      {
        id: 'gemini-3.1-flash-lite',
        label: 'Gemini 3.1 Flash-Lite',
        needsVerification: false,
        inputPricePer1M: 0.25,
        outputPricePer1M: 1.5,
        thinkingParam: 'thinkingLevel',
        thinkingValue: '',
      },
      {
        id: 'gemini-3.5-flash-lite',
        label: 'Gemini 3.5 Flash-Lite',
        needsVerification: true,
        inputPricePer1M: null,
        outputPricePer1M: null,
        thinkingParam: 'thinkingLevel',
        thinkingValue: '',
      },
      {
        id: 'gemini-3.8-flash',
        label: 'Gemini 3.8 Flash',
        needsVerification: true,
        inputPricePer1M: 0.75,
        outputPricePer1M: 3.75,
        thinkingParam: 'thinkingLevel',
        thinkingValue: '',
      },
    ],
    usdToVnd: 25500,
    batchDiscountPct: 0,
    freeMinIntervalSec: 6,
    freeCooldownMinuteSec: 60,
    freeDailySoftLimit: 200,
    autoFallbackToPaid: false,
    paidConcurrency: 2,
    pushToDashboard: false,
    systemPrompt:
      'Bạn đọc ảnh "Phiếu điều tra Phổ cập giáo dục – Xóa mù chữ" viết tay (2 mặt) và trả về JSON đúng schema. Quy tắc:\n' +
      '1. Mỗi người chiếm một khối 5 dòng, khối nào không có họ tên thì bỏ qua hoàn toàn. Đọc cả mặt 1 và mặt 2, giữ đúng thứ tự TT.\n' +
      '2. Không đoán. Chữ không đọc được thì để chuỗi rỗng và ghi tên trường vào uncertain. Chữ đọc được nhưng chưa chắc thì điền giá trị bạn thấy và cũng ghi vào uncertain.\n' +
      '3. Giữ nguyên chính tả, dấu tiếng Việt như viết trên phiếu. Không tự sửa tên, không tự thêm họ.\n' +
      '4. ngay_sinh giữ nguyên dạng viết (ví dụ 1/11/1978, 5.2000 hoặc 2000).\n' +
      '5. nu = true nếu ô "Nữ" có dấu x/tích/đánh dấu; ô trống = false. cu_tru lấy theo ô được đánh dấu ở "Diện cư trú".\n' +
      '6. Cột "Tên lớp đang học" và "Tên trường – huyện đang học" gồm nhiều dòng theo từng năm học; mỗi dòng có dữ liệu thì thêm một phần tử vào hoc. Dòng chỉ có mẫu in sẵn "20 - 20" thì bỏ qua.\n' +
      '7. Các cột Tốt nghiệp, Học xong, Bỏ học, Mù chữ, Khuyết tật, Chuyển đến/đi/chết, Ghi chú đọc theo đúng cột trên phiếu, không suy luận từ cột khác.\n' +
      '8. Chỉ trả JSON, không giải thích.',
    promptVersions: [],
    columnMapping: [],
  };
}

function readAiConfig_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(AI_SHEETS.CONFIG);
  var fallback = getDefaultAiConfig_();
  if (!sheet || sheet.getLastRow() <= 1) return fallback;

  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).getValues();
  var map = {};
  for (var i = 0; i < rows.length; i++) {
    var k = String(rows[i][0] || '').trim();
    if (k) map[k] = String(rows[i][1] || '');
  }
  if (map.config_json) {
    try {
      var parsed = JSON.parse(map.config_json);
      return parsed;
    } catch (e) {
      // Fallback
    }
  }
  return fallback;
}

function writeAiConfig_(configObj) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(AI_SHEETS.CONFIG);
  if (!sheet) {
    setupAiSheets();
    sheet = ss.getSheetByName(AI_SHEETS.CONFIG);
  }
  var nowIso = formatIsoNow_();
  var pairs = [
    ['nam_dieu_tra', String(configObj.namDieuTra || 2026)],
    ['push_to_dashboard', configObj.pushToDashboard ? 'true' : 'false'],
    ['config_json', JSON.stringify(configObj)],
    ['cap_nhat_luc', nowIso],
  ];
  if (sheet.getLastRow() > 1) {
    sheet.getRange(2, 1, sheet.getLastRow() - 1, 2).clearContent();
  }
  sheet.getRange(2, 1, pairs.length, 2).setNumberFormat('@').setValues(pairs);
}

function getPacificDateKey_() {
  return Utilities.formatDate(new Date(), 'America/Los_Angeles', 'yyyy-MM-dd');
}

function getNextPacificMidnightMs_() {
  // Tìm thời điểm 00:00 ngày kế tiếp theo giờ America/Los_Angeles
  var now = new Date();
  var laDate = getPacificDateKey_();
  var probe = new Date(now.getTime() + 60 * 60 * 1000);
  for (var h = 0; h < 26; h++) {
    var candidate = new Date(now.getTime() + h * 3600 * 1000);
    if (Utilities.formatDate(candidate, 'America/Los_Angeles', 'yyyy-MM-dd') !== laDate) {
      // Làm tròn về đầu giờ đó
      candidate.setUTCMinutes(0, 0, 0);
      return candidate.getTime();
    }
  }
  return probe.getTime() + 24 * 3600 * 1000;
}

function getKeyStateStore_() {
  var cache = CacheService.getScriptCache();
  var props = PropertiesService.getScriptProperties();
  var raw = cache.get('AI_KEY_STATE_V1') || props.getProperty('AI_KEY_STATE_V1');
  var todayPT = getPacificDateKey_();
  var state = { datePT: todayPT, rrIndex: 0, slots: {} };
  if (raw) {
    try {
      var parsed = JSON.parse(raw);
      if (parsed && parsed.slots) state = parsed;
    } catch (e) {}
  }
  // Reset bộ đếm ngày và cooldown ngày khi sang ngày mới giờ Thái Bình Dương
  if (state.datePT !== todayPT) {
    state.datePT = todayPT;
    for (var s in state.slots) {
      if (state.slots.hasOwnProperty(s)) {
        state.slots[s].usedToday = 0;
        if (state.slots[s].cooldownReason === 'daily') {
          state.slots[s].cooldownUntil = null;
          state.slots[s].cooldownReason = null;
        }
      }
    }
  }
  return state;
}

function saveKeyStateStore_(state) {
  var serialized = JSON.stringify(state);
  CacheService.getScriptCache().put('AI_KEY_STATE_V1', serialized, 21600);
  PropertiesService.getScriptProperties().setProperty('AI_KEY_STATE_V1', serialized);
}

/**
 * Trả về trạng thái 3+1 key (tuyệt đối KHÔNG trả giá trị key, chỉ 4 ký tự cuối).
 */
function buildKeyStatuses_(config) {
  var props = PropertiesService.getScriptProperties();
  var state = getKeyStateStore_();
  var softLimit = Number(config.freeDailySoftLimit || 200);
  var nowMs = Date.now();

  return AI_KEY_SLOTS.map(function (def) {
    var val = String(props.getProperty(def.prop) || '').trim();
    var slotState = state.slots[def.slot] || {};
    var cdUntil = slotState.cooldownUntil || null;
    var cdReason = slotState.cooldownReason || null;
    if (cdUntil && Date.parse(cdUntil) <= nowMs && cdReason !== 'auth_error') {
      cdUntil = null;
      cdReason = null;
    }

    return {
      slot: def.slot,
      mode: def.mode,
      propertyName: def.prop,
      configured: Boolean(val),
      last4: val.length >= 4 ? val.slice(-4) : val ? '****' : '',
      usedToday: Number(slotState.usedToday || 0),
      dailySoftLimit: def.mode === 'free' ? softLimit : 0,
      cooldownUntil: cdUntil,
      cooldownReason: cdReason,
      lastCheckedAt: slotState.lastCheckedAt || null,
      checkOk: slotState.checkOk !== undefined ? slotState.checkOk : null,
      checkMessage: slotState.checkMessage || null,
    };
  });
}

function readSchools_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(AI_SHEETS.TRUONG);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var ma = String(rows[i][0] || '').trim();
    var ten = String(rows[i][1] || '').trim();
    if (!ma && !ten) continue;
    out.push({
      maTruong: ma,
      tenTruong: ten,
      capHoc: String(rows[i][2] || '').trim(),
      quanHuyen: String(rows[i][3] || '').trim(),
    });
  }
  return out;
}

function handleAiGetConfig_() {
  var cfg = readAiConfig_();
  return {
    ok: true,
    config: cfg,
    keys: buildKeyStatuses_(cfg),
    schools: readSchools_(),
  };
}

function handleAiSaveConfig_(body) {
  if (!body.config || typeof body.config !== 'object') {
    return { ok: false, error: 'Thiếu đối tượng cấu hình config.' };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    writeAiConfig_(body.config);
    return {
      ok: true,
      message: 'Đã lưu cấu hình AI thành công.',
      config: body.config,
      keys: buildKeyStatuses_(body.config),
    };
  } finally {
    lock.releaseLock();
  }
}

function handleAiResetKeyCooldown_(body) {
  var slot = String(body.slot || '');
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var state = getKeyStateStore_();
    if (slot === 'all') {
      state.slots = {};
    } else if (state.slots[slot]) {
      state.slots[slot].cooldownUntil = null;
      state.slots[slot].cooldownReason = null;
    }
    saveKeyStateStore_(state);
    var cfg = readAiConfig_();
    return { ok: true, message: 'Đã mở lại trạng thái key.', keys: buildKeyStatuses_(cfg) };
  } finally {
    lock.releaseLock();
  }
}

function handleAiCheckKeys_() {
  var props = PropertiesService.getScriptProperties();
  var cfg = readAiConfig_();
  var state = getKeyStateStore_();
  var nowIso = formatIsoNow_();

  AI_KEY_SLOTS.forEach(function (def) {
    var apiKey = String(props.getProperty(def.prop) || '').trim();
    if (!state.slots[def.slot]) state.slots[def.slot] = { usedToday: 0 };

    if (!apiKey) {
      state.slots[def.slot].checkOk = false;
      state.slots[def.slot].checkMessage = 'Chưa cấu hình trong Script Properties';
      state.slots[def.slot].lastCheckedAt = nowIso;
      return;
    }

    try {
      var resp = UrlFetchApp.fetch(AI_GEMINI_BASE + '/models?pageSize=5', {
        method: 'get',
        headers: { 'x-goog-api-key': apiKey },
        muteHttpExceptions: true,
      });
      var code = resp.getResponseCode();
      state.slots[def.slot].lastCheckedAt = nowIso;
      if (code === 200) {
        state.slots[def.slot].checkOk = true;
        state.slots[def.slot].checkMessage = 'Key hoạt động tốt (HTTP 200)';
        if (state.slots[def.slot].cooldownReason === 'auth_error') {
          state.slots[def.slot].cooldownUntil = null;
          state.slots[def.slot].cooldownReason = null;
        }
      } else if (code === 401 || code === 403) {
        state.slots[def.slot].checkOk = false;
        state.slots[def.slot].checkMessage = 'Key không hợp lệ hoặc bị từ chối (HTTP ' + code + ')';
        state.slots[def.slot].cooldownReason = 'auth_error';
      } else {
        state.slots[def.slot].checkOk = false;
        state.slots[def.slot].checkMessage = 'Phản hồi HTTP ' + code;
      }
    } catch (err) {
      state.slots[def.slot].checkOk = false;
      state.slots[def.slot].checkMessage = 'Lỗi kết nối: ' + err.message;
      state.slots[def.slot].lastCheckedAt = nowIso;
    }
  });

  saveKeyStateStore_(state);
  return { ok: true, keys: buildKeyStatuses_(cfg) };
}

function fetchModelsForKey_(apiKey) {
  if (!apiKey) return { ok: false, models: [], error: 'Chưa cấu hình key' };
  try {
    var resp = UrlFetchApp.fetch(AI_GEMINI_BASE + '/models?pageSize=200', {
      method: 'get',
      headers: { 'x-goog-api-key': apiKey },
      muteHttpExceptions: true,
    });
    if (resp.getResponseCode() !== 200) {
      return { ok: false, models: [], error: 'HTTP ' + resp.getResponseCode() };
    }
    var parsed = JSON.parse(resp.getContentText());
    return { ok: true, models: parsed.models || [] };
  } catch (err) {
    return { ok: false, models: [], error: err.message };
  }
}

/**
 * Nút "Kiểm tra model" (Mục 3): gọi models.list bằng từng nhóm key (free & paid),
 * kiểm tra tồn tại, hỗ trợ generateContent, và gợi ý ID gần giống nếu không tìm thấy.
 */
function handleAiListModels_() {
  var props = PropertiesService.getScriptProperties();
  var cfg = readAiConfig_();

  var freeKey =
    String(props.getProperty('GEMINI_FREE_1') || '').trim() ||
    String(props.getProperty('GEMINI_FREE_2') || '').trim() ||
    String(props.getProperty('GEMINI_FREE_3') || '').trim();
  var paidKey = String(props.getProperty('GEMINI_PAID_1') || '').trim();

  var freeRes = freeKey ? fetchModelsForKey_(freeKey) : null;
  var paidRes = paidKey ? fetchModelsForKey_(paidKey) : null;

  var freeMap = {};
  var paidMap = {};
  var allIds = {};

  if (freeRes && freeRes.ok) {
    freeRes.models.forEach(function (m) {
      var id = String(m.name || '').replace(/^models\//, '');
      var methods = m.supportedGenerationMethods || [];
      freeMap[id] = { supportsGen: methods.indexOf('generateContent') >= 0 };
      if (methods.indexOf('generateContent') >= 0) allIds[id] = true;
    });
  }
  if (paidRes && paidRes.ok) {
    paidRes.models.forEach(function (m) {
      var id = String(m.name || '').replace(/^models\//, '');
      var methods = m.supportedGenerationMethods || [];
      paidMap[id] = { supportsGen: methods.indexOf('generateContent') >= 0 };
      if (methods.indexOf('generateContent') >= 0) allIds[id] = true;
    });
  }

  var availableList = Object.keys(allIds).sort();

  var checks = (cfg.models || []).map(function (mCfg) {
    var id = String(mCfg.id || '').trim();
    var inFree = freeRes && freeRes.ok ? Boolean(freeMap[id] && freeMap[id].supportsGen) : null;
    var inPaid = paidRes && paidRes.ok ? Boolean(paidMap[id] && paidMap[id].supportsGen) : null;
    var exists = Boolean(inFree || inPaid);

    var suggestions = [];
    if (!exists && availableList.length > 0) {
      var lowerId = id.toLowerCase();
      var tokens = lowerId.split(/[-_.]/).filter(function (t) {
        return t && t !== 'gemini';
      });
      suggestions = availableList
        .filter(function (cand) {
          var lc = cand.toLowerCase();
          if (lc.indexOf('flash-lite') >= 0 || lc.indexOf('flash') >= 0) {
            for (var i = 0; i < tokens.length; i++) {
              if (lc.indexOf(tokens[i]) >= 0) return true;
            }
          }
          return false;
        })
        .slice(0, 6);
      if (suggestions.length === 0) {
        suggestions = availableList
          .filter(function (c) {
            return c.toLowerCase().indexOf('flash') >= 0;
          })
          .slice(0, 6);
      }
    }

    return {
      modelId: id,
      label: mCfg.label,
      exists: exists,
      supportsGenerateContent: exists,
      availableInFree: inFree,
      availableInPaid: inPaid,
      suggestions: suggestions,
    };
  });

  return {
    ok: true,
    checks: checks,
    availableModels: availableList,
    freeChecked: Boolean(freeRes && freeRes.ok),
    paidChecked: Boolean(paidRes && paidRes.ok),
  };
}

// =============================================================================
// TẢI PHIẾU, ĐỌC DANH SÁCH & CHI TIẾT PHIẾU (ẢNH TRẢ BASE64 QUA API CÓ PIN)
// =============================================================================

function saveBase64ToPrivateDrive_(folder, filename, dataUrl) {
  var pure = String(dataUrl || '').replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
  var bytes = Utilities.base64Decode(pure);
  var blob = Utilities.newBlob(bytes, 'image/jpeg', filename);
  var file = folder.createFile(blob);
  try {
    file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  } catch (e) {}
  return file.getId();
}

function readDriveImageAsBase64_(fileId) {
  if (!fileId) return '';
  try {
    var file = DriveApp.getFileById(fileId);
    var blob = file.getBlob();
    return 'data:' + (blob.getContentType() || 'image/jpeg') + ';base64,' + Utilities.base64Encode(blob.getBytes());
  } catch (e) {
    return '';
  }
}

function handleAiUploadPhieu_(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(AI_SHEETS.PHIEU);
  if (!sheet) {
    setupAiSheets();
    sheet = ss.getSheetByName(AI_SHEETS.PHIEU);
  }

  var kpId = String(body.kpId || '').trim().toUpperCase();
  var cheDoDuLieu = String(body.cheDoDuLieu || 'mau') === 'that' ? 'that' : 'mau';
  var mat1Base64 = String(body.mat1Base64 || '');
  var mat2Base64 = String(body.mat2Base64 || '');

  if (!kpId) return { ok: false, error: 'Thiếu mã khu phố (kpId).' };
  if (!mat1Base64) return { ok: false, error: 'Thiếu ảnh Mặt 1.' };

  var nowIso = formatIsoNow_();
  var phieuId = 'P_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd_HHmmss') + '_' + Math.floor(1000 + Math.random() * 9000);
  var folder = getOrCreatePrivateDriveFolder_();

  var mat1Id = saveBase64ToPrivateDrive_(folder, phieuId + '_mat1.jpg', mat1Base64);
  var mat2Id = mat2Base64 ? saveBase64ToPrivateDrive_(folder, phieuId + '_mat2.jpg', mat2Base64) : '';

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    sheet.appendRow([
      phieuId,
      kpId,
      cheDoDuLieu,
      mat1Id,
      mat2Id,
      'cho_xu_ly',
      nowIso,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ]);
  } finally {
    lock.releaseLock();
  }

  return {
    ok: true,
    phieu: {
      phieuId: phieuId,
      kpId: kpId,
      cheDoDuLieu: cheDoDuLieu,
      mat1FileId: mat1Id,
      mat2FileId: mat2Id,
      trangThai: 'cho_xu_ly',
      taoLuc: nowIso,
      xacNhanLuc: null,
    },
  };
}

function handleAiListPhieu_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(AI_SHEETS.PHIEU);
  if (!sheet || sheet.getLastRow() <= 1) return { ok: true, phieus: [] };

  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 15).getValues();
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!r[0]) continue;
    list.push({
      phieuId: String(r[0]),
      kpId: String(r[1] || ''),
      cheDoDuLieu: String(r[2] || 'mau'),
      mat1FileId: String(r[3] || ''),
      mat2FileId: String(r[4] || ''),
      trangThai: String(r[5] || 'cho_xu_ly'),
      taoLuc: String(r[6] || ''),
      xacNhanLuc: r[7] ? String(r[7]) : null,
      soPhieu: String(r[8] || ''),
      chuHo: String(r[9] || ''),
      dienCuTru: String(r[10] || ''),
      lastModel: String(r[11] || ''),
      lastRunId: String(r[12] || ''),
      lastError: String(r[13] || ''),
    });
  }
  list.reverse(); // Phiếu mới nhất lên đầu
  return { ok: true, phieus: list };
}

function findPhieuRow_(ss, phieuId) {
  var sheet = ss.getSheetByName(AI_SHEETS.PHIEU);
  if (!sheet || sheet.getLastRow() <= 1) return null;
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 15).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === phieuId) {
      return { sheet: sheet, rowIndex: i + 2, values: rows[i] };
    }
  }
  return null;
}

function readRunsForPhieu_(ss, phieuId) {
  var sheet = ss.getSheetByName(AI_SHEETS.KET_QUA);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 14).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (phieuId && String(r[1]) !== phieuId) continue;
    var parsedJson = null;
    if (r[5]) {
      try {
        parsedJson = JSON.parse(String(r[5]));
      } catch (e) {}
    }
    out.push({
      runId: String(r[0]),
      phieuId: String(r[1]),
      model: String(r[2]),
      cheDo: String(r[3]),
      keySlot: String(r[4]),
      jsonTho: parsedJson,
      tokenVao: Number(r[6] || 0),
      tokenRa: Number(r[7] || 0),
      tokenSuyLuan: Number(r[8] || 0),
      doTreMs: Number(r[9] || 0),
      chiPhiUsd: r[10] === '' || r[10] === null ? null : Number(r[10]),
      trangThai: String(r[11] || 'ok'),
      loi: String(r[12] || ''),
      taoLuc: String(r[13] || ''),
    });
  }
  return out;
}

function readConfirmedRowsForPhieu_(ss, phieuId) {
  var sheet = ss.getSheetByName(AI_SHEETS.DONG);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  var rows = sheet.getRange(2, 1, sheet.getLastRow() - 1, 55).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) === phieuId) {
      out.push(rows[i].slice(4, 55).map(function (c) { return String(c === null || c === undefined ? '' : c); }));
    }
  }
  return out;
}

function handleAiGetPhieu_(body) {
  var phieuId = String(body.phieuId || '').trim();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var found = findPhieuRow_(ss, phieuId);
  if (!found) return { ok: false, error: 'Không tìm thấy phiếu ' + phieuId };

  var r = found.values;
  var reviewRows = null;
  if (r[14]) {
    try {
      reviewRows = JSON.parse(String(r[14]));
    } catch (e) {}
  }

  return {
    ok: true,
    phieu: {
      phieuId: String(r[0]),
      kpId: String(r[1] || ''),
      cheDoDuLieu: String(r[2] || 'mau'),
      mat1FileId: String(r[3] || ''),
      mat2FileId: String(r[4] || ''),
      trangThai: String(r[5] || 'cho_xu_ly'),
      taoLuc: String(r[6] || ''),
      xacNhanLuc: r[7] ? String(r[7]) : null,
      soPhieu: String(r[8] || ''),
      chuHo: String(r[9] || ''),
      dienCuTru: String(r[10] || ''),
      lastModel: String(r[11] || ''),
      lastRunId: String(r[12] || ''),
      lastError: String(r[13] || ''),
    },
    mat1Base64: readDriveImageAsBase64_(String(r[3] || '')),
    mat2Base64: readDriveImageAsBase64_(String(r[4] || '')),
    runs: readRunsForPhieu_(ss, phieuId),
    reviewRows: reviewRows,
    confirmedCells51: readConfirmedRowsForPhieu_(ss, phieuId),
  };
}

// =============================================================================
// TRÍCH XUẤT GEMINI API (XOAY KEY + THINKING CONFIG + VALIDATION + LOG)
// =============================================================================

function buildExtractionResponseSchema_() {
  return {
    type: 'OBJECT',
    properties: {
      dau_phieu: {
        type: 'OBJECT',
        properties: {
          phuong: { type: 'STRING' },
          kp: { type: 'STRING' },
          to: { type: 'STRING' },
          dia_chi: { type: 'STRING' },
          chu_ho: { type: 'STRING' },
          so_phieu: { type: 'STRING' },
          cu_tru: { type: 'STRING', nullable: true },
          sdt: { type: 'STRING' },
        },
      },
      nguoi: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            tt: { type: 'INTEGER' },
            ho_ten: { type: 'STRING' },
            qh: { type: 'STRING' },
            ngay_sinh: { type: 'STRING' },
            nu: { type: 'BOOLEAN' },
            dt: { type: 'STRING' },
            tg: { type: 'STRING' },
            cha_me: { type: 'STRING' },
            hoc: {
              type: 'ARRAY',
              items: {
                type: 'OBJECT',
                properties: {
                  nam: { type: 'STRING' },
                  lop: { type: 'STRING' },
                  truong: { type: 'STRING' },
                },
              },
            },
            tn: {
              type: 'OBJECT',
              properties: {
                cap: { type: 'STRING' },
                bo_tuc: { type: 'BOOLEAN' },
                nam: { type: 'STRING' },
              },
            },
            tn_nghe: {
              type: 'OBJECT',
              properties: {
                bac: { type: 'STRING' },
                nam: { type: 'STRING' },
              },
            },
            xong: {
              type: 'OBJECT',
              properties: {
                lop: { type: 'STRING' },
                nam: { type: 'STRING' },
              },
            },
            bo: {
              type: 'OBJECT',
              properties: {
                lop: { type: 'STRING' },
                nam: { type: 'STRING' },
              },
            },
            mu: {
              type: 'OBJECT',
              properties: {
                hoc_xmc: { type: 'BOOLEAN' },
                cn_bc: { type: 'BOOLEAN' },
                tai_mu: { type: 'BOOLEAN' },
              },
            },
            kt: { type: 'STRING' },
            chuyen: { type: 'STRING' },
            ghi_chu: { type: 'STRING' },
            uncertain: {
              type: 'ARRAY',
              items: { type: 'STRING' },
            },
          },
          required: ['tt', 'ho_ten'],
        },
      },
      ghi_chu_chung: { type: 'STRING' },
    },
    required: ['dau_phieu', 'nguoi'],
  };
}

function selectKeySlotForRun_(mode, config) {
  var props = PropertiesService.getScriptProperties();
  var state = getKeyStateStore_();
  var nowMs = Date.now();
  var minIntervalMs = Math.max(0, Number(config.freeMinIntervalSec || 6)) * 1000;

  if (mode === 'paid') {
    var paidVal = String(props.getProperty('GEMINI_PAID_1') || '').trim();
    if (!paidVal) return { slot: null, paused: true, waitMs: 0, error: 'Chưa cấu hình GEMINI_PAID_1.' };
    var ps = state.slots.paid1 || {};
    if (ps.cooldownReason === 'auth_error') {
      return { slot: null, paused: true, waitMs: 0, error: 'GEMINI_PAID_1 đang bị lỗi xác thực (401/403).' };
    }
    return { slot: 'paid1', apiKey: paidVal, effectiveMode: 'paid', state: state };
  }

  var freeDefs = [
    { slot: 'free1', prop: 'GEMINI_FREE_1' },
    { slot: 'free2', prop: 'GEMINI_FREE_2' },
    { slot: 'free3', prop: 'GEMINI_FREE_3' },
  ];

  var rr = Number(state.rrIndex || 0) % 3;
  var earliestWaitMs = -1;

  for (var offset = 0; offset < 3; offset++) {
    var idx = (rr + offset) % 3;
    var def = freeDefs[idx];
    var keyVal = String(props.getProperty(def.prop) || '').trim();
    if (!keyVal) continue;

    var slotSt = state.slots[def.slot] || {};
    if (slotSt.cooldownReason === 'auth_error') continue;

    if (slotSt.cooldownUntil && Date.parse(slotSt.cooldownUntil) > nowMs) {
      if (slotSt.cooldownReason === 'minute') {
        var rem = Date.parse(slotSt.cooldownUntil) - nowMs;
        if (earliestWaitMs < 0 || rem < earliestWaitMs) earliestWaitMs = rem;
      }
      continue;
    }

    var lastUsedMs = Number(slotSt.lastUsedMs || 0);
    if (nowMs - lastUsedMs < minIntervalMs) {
      var gap = minIntervalMs - (nowMs - lastUsedMs);
      if (earliestWaitMs < 0 || gap < earliestWaitMs) earliestWaitMs = gap;
      continue;
    }

    state.rrIndex = (idx + 1) % 3;
    return { slot: def.slot, apiKey: keyVal, effectiveMode: 'free', state: state };
  }

  if (earliestWaitMs > 0) {
    return {
      slot: null,
      paused: false,
      waitMs: earliestWaitMs,
      error: 'Đang chờ hết giãn cách / cooldown (' + Math.ceil(earliestWaitMs / 1000) + 's).',
    };
  }

  // Cả 3 key free hết hạn mức -> chỉ sang trả phí nếu bật autoFallbackToPaid
  if (config.autoFallbackToPaid) {
    var fbKey = String(props.getProperty('GEMINI_PAID_1') || '').trim();
    if (fbKey && !(state.slots.paid1 && state.slots.paid1.cooldownReason === 'auth_error')) {
      return { slot: 'paid1', apiKey: fbKey, effectiveMode: 'paid', state: state };
    }
  }

  return {
    slot: null,
    paused: true,
    waitMs: 0,
    error: 'Cả 3 key miễn phí đã hết hạn mức. Hàng đợi đã tạm dừng.',
  };
}

function handleAiExtract_(body) {
  var phieuId = String(body.phieuId || '').trim();
  var modelId = String(body.model || '').trim();
  var mode = String(body.mode || 'free') === 'paid' ? 'paid' : 'free';
  var isBenchmark = Boolean(body.isBenchmark);

  if (!phieuId || !modelId) {
    return { ok: false, error: 'Thiếu phieuId hoặc model.' };
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var cfg = readAiConfig_();
  var found = findPhieuRow_(ss, phieuId);
  if (!found) return { ok: false, error: 'Không tìm thấy phiếu ' + phieuId };

  // Đọc ảnh từ Drive riêng
  var mat1DataUrl = readDriveImageAsBase64_(String(found.values[3] || ''));
  var mat2DataUrl = readDriveImageAsBase64_(String(found.values[4] || ''));
  if (!mat1DataUrl) return { ok: false, error: 'Không đọc được ảnh Mặt 1 từ Drive.' };

  var mat1Pure = mat1DataUrl.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
  var mat2Pure = mat2DataUrl ? mat2DataUrl.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '') : '';

  // Tìm cấu hình model để áp dụng đúng thinkingConfig & bảng giá
  var modelCfg = null;
  (cfg.models || []).forEach(function (m) {
    if (m.id === modelId) modelCfg = m;
  });

  var genConfig = {
    temperature: 0,
    responseMimeType: 'application/json',
    responseSchema: buildExtractionResponseSchema_(),
  };

  // Chỉ gửi thinkingConfig nếu admin chọn khác "mặc định" và đúng tên tham số theo đời model
  if (modelCfg && modelCfg.thinkingValue !== '' && modelCfg.thinkingValue !== null && modelCfg.thinkingValue !== undefined) {
    if (modelCfg.thinkingParam === 'thinkingBudget') {
      var budgetNum = Number(modelCfg.thinkingValue);
      if (isFinite(budgetNum)) {
        genConfig.thinkingConfig = { thinkingBudget: budgetNum };
      }
    } else if (modelCfg.thinkingParam === 'thinkingLevel') {
      genConfig.thinkingConfig = { thinkingLevel: String(modelCfg.thinkingValue) };
    }
  }

  var userParts = [{ inlineData: { mimeType: 'image/jpeg', data: mat1Pure } }];
  if (mat2Pure) {
    userParts.push({ inlineData: { mimeType: 'image/jpeg', data: mat2Pure } });
  }
  userParts.push({
    text: 'Đọc toàn bộ thông tin đầu phiếu và danh sách nhân khẩu trên cả 2 mặt phiếu PCGD-XMC, trả về JSON đúng schema.',
  });

  var payload = {
    systemInstruction: { parts: [{ text: cfg.systemPrompt || getDefaultAiConfig_().systemPrompt }] },
    contents: [{ role: 'user', parts: userParts }],
    generationConfig: genConfig,
  };

  // Cho phép xoay vòng nội bộ qua tối đa 3 key nếu gặp 429 ngay lập tức
  var maxKeyTries = mode === 'free' ? 4 : 1;
  var lastErr = null;

  for (var kTry = 0; kTry < maxKeyTries; kTry++) {
    var pick;
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      pick = selectKeySlotForRun_(mode, cfg);
      if (pick.slot) {
        if (!pick.state.slots[pick.slot]) pick.state.slots[pick.slot] = { usedToday: 0 };
        pick.state.slots[pick.slot].lastUsedMs = Date.now();
        saveKeyStateStore_(pick.state);
      }
    } finally {
      lock.releaseLock();
    }

    if (!pick.slot) {
      return {
        ok: false,
        code: pick.paused ? 'ALL_KEYS_EXHAUSTED' : 'KEY_COOLDOWN_WAIT',
        waitMs: pick.waitMs || 0,
        error: pick.error,
        keys: buildKeyStatuses_(cfg),
      };
    }

    // Thực hiện gọi Gemini (thử lại 5xx tối đa 2 lần; JSON parse lỗi thử lại 1 lần)
    var callResult = callGeminiWithRetry_(modelId, pick.apiKey, payload);
    var nowIso = formatIsoNow_();

    // Cập nhật bộ đếm và cooldown dưới LockService
    var stateLock = LockService.getScriptLock();
    stateLock.waitLock(10000);
    try {
      var st = getKeyStateStore_();
      if (!st.slots[pick.slot]) st.slots[pick.slot] = { usedToday: 0 };
      st.slots[pick.slot].usedToday = Number(st.slots[pick.slot].usedToday || 0) + 1;
      st.slots[pick.slot].lastUsedMs = Date.now();

      if (callResult.category === 'rate_limit_minute') {
        var cdSec = Number(cfg.freeCooldownMinuteSec || 60);
        st.slots[pick.slot].cooldownUntil = new Date(Date.now() + cdSec * 1000).toISOString();
        st.slots[pick.slot].cooldownReason = 'minute';
      } else if (callResult.category === 'rate_limit_daily') {
        st.slots[pick.slot].cooldownUntil = new Date(getNextPacificMidnightMs_()).toISOString();
        st.slots[pick.slot].cooldownReason = 'daily';
      } else if (callResult.category === 'auth_error') {
        st.slots[pick.slot].cooldownReason = 'auth_error';
        st.slots[pick.slot].cooldownUntil = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
      }
      saveKeyStateStore_(st);
    } finally {
      stateLock.releaseLock();
    }

    appendAiLog_(ss, nowIso, phieuId, modelId, pick.slot, String(callResult.httpStatus || callResult.category), callResult.latencyMs, callResult.error || 'OK');

    // Nếu gặp 429 hoặc 401/403 ở chế độ free -> tiếp tục vòng lặp để xoay sang key tiếp theo
    if (
      mode === 'free' &&
      (callResult.category === 'rate_limit_minute' ||
        callResult.category === 'rate_limit_daily' ||
        callResult.category === 'auth_error')
    ) {
      lastErr = callResult;
      continue;
    }

    // 404 model không tồn tại: KHÔNG xoay key, trả về ngay
    if (callResult.category === 'model_not_found') {
      return {
        ok: false,
        code: 'MODEL_NOT_FOUND',
        httpStatus: 404,
        error: 'Model "' + modelId + '" không khả dụng ở chế độ này (HTTP 404). Kiểm tra lại trong tab Cấu hình.',
        keys: buildKeyStatuses_(cfg),
      };
    }

    // Ghi kết quả vào AI_KetQua & cập nhật trạng thái AI_Phieu
    var runId = 'R_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd_HHmmss') + '_' + Math.floor(100 + Math.random() * 900);
    var costUsd = computeCostUsdServer_(modelCfg, callResult.tokensIn, callResult.tokensOut, callResult.tokensThinking);
    var runStatus = callResult.ok ? 'ok' : callResult.category === 'safety_blocked' ? 'safety_blocked' : 'loi';

    var writeLock = LockService.getScriptLock();
    writeLock.waitLock(15000);
    try {
      var kqSheet = ss.getSheetByName(AI_SHEETS.KET_QUA);
      kqSheet.appendRow([
        runId,
        phieuId,
        modelId,
        pick.effectiveMode,
        pick.slot,
        callResult.parsedJson ? JSON.stringify(callResult.parsedJson) : '',
        callResult.tokensIn,
        callResult.tokensOut,
        callResult.tokensThinking,
        callResult.latencyMs,
        costUsd === null ? '' : costUsd,
        runStatus,
        callResult.error || '',
        nowIso,
      ]);

      if (!isBenchmark) {
        var phieuStatus = callResult.ok
          ? 'can_kiem_tra'
          : callResult.category === 'safety_blocked'
            ? 'nhap_tay'
            : 'loi';
        var dau = (callResult.parsedJson && callResult.parsedJson.dau_phieu) || {};
        found.sheet.getRange(found.rowIndex, 6).setValue(phieuStatus);
        if (dau.so_phieu) found.sheet.getRange(found.rowIndex, 9).setValue(String(dau.so_phieu));
        if (dau.chu_ho) found.sheet.getRange(found.rowIndex, 10).setValue(String(dau.chu_ho));
        if (dau.cu_tru) found.sheet.getRange(found.rowIndex, 11).setValue(String(dau.cu_tru));
        found.sheet.getRange(found.rowIndex, 12).setValue(modelId);
        found.sheet.getRange(found.rowIndex, 13).setValue(runId);
        found.sheet.getRange(found.rowIndex, 14).setValue(callResult.error || '');
      }
    } finally {
      writeLock.releaseLock();
    }

    return {
      ok: callResult.ok,
      code: callResult.ok ? 'OK' : callResult.category.toUpperCase(),
      error: callResult.error || '',
      run: {
        runId: runId,
        phieuId: phieuId,
        model: modelId,
        cheDo: pick.effectiveMode,
        keySlot: pick.slot,
        jsonTho: callResult.parsedJson,
        tokenVao: callResult.tokensIn,
        tokenRa: callResult.tokensOut,
        tokenSuyLuan: callResult.tokensThinking,
        doTreMs: callResult.latencyMs,
        chiPhiUsd: costUsd,
        trangThai: runStatus,
        loi: callResult.error || '',
        taoLuc: nowIso,
      },
      keys: buildKeyStatuses_(cfg),
    };
  }

  return {
    ok: false,
    code: 'ALL_KEYS_EXHAUSTED',
    error: (lastErr && lastErr.error) || 'Tất cả key đều đang gặp giới hạn hạn mức.',
    keys: buildKeyStatuses_(cfg),
  };
}

function callGeminiWithRetry_(modelId, apiKey, payload) {
  var url = AI_GEMINI_BASE + '/models/' + encodeURIComponent(modelId) + ':generateContent';
  var payloadStr = JSON.stringify(payload);
  var jsonRetryDone = false;

  for (var attempt = 0; attempt <= 2; attempt++) {
    var started = Date.now();
    var resp;
    try {
      resp = UrlFetchApp.fetch(url, {
        method: 'post',
        contentType: 'application/json',
        headers: { 'x-goog-api-key': apiKey },
        payload: payloadStr,
        muteHttpExceptions: true,
      });
    } catch (netErr) {
      var netLatency = Date.now() - started;
      if (attempt < 2) {
        Utilities.sleep(1500 * (attempt + 1));
        continue;
      }
      return {
        ok: false,
        category: 'transient_server',
        httpStatus: 0,
        latencyMs: netLatency,
        tokensIn: 0,
        tokensOut: 0,
        tokensThinking: 0,
        parsedJson: null,
        error: 'Lỗi mạng / quá thời gian gọi Gemini: ' + netErr.message,
      };
    }

    var latencyMs = Date.now() - started;
    var code = resp.getResponseCode();
    var rawText = resp.getContentText() || '';
    var lower = rawText.toLowerCase();

    if (code === 429 || lower.indexOf('resource_exhausted') >= 0) {
      var isDaily = lower.indexOf('perday') >= 0 || lower.indexOf('per_day') >= 0 || lower.indexOf('daily') >= 0;
      return {
        ok: false,
        category: isDaily ? 'rate_limit_daily' : 'rate_limit_minute',
        httpStatus: code,
        latencyMs: latencyMs,
        tokensIn: 0,
        tokensOut: 0,
        tokensThinking: 0,
        parsedJson: null,
        error: isDaily ? 'Hết hạn mức lượt/ngày (429).' : 'Chạm giới hạn theo phút (429).',
      };
    }

    if (code === 404) {
      return {
        ok: false,
        category: 'model_not_found',
        httpStatus: 404,
        latencyMs: latencyMs,
        tokensIn: 0,
        tokensOut: 0,
        tokensThinking: 0,
        parsedJson: null,
        error: 'Model không tồn tại hoặc không khả dụng ở gói này (404).',
      };
    }

    if (code === 401 || code === 403) {
      return {
        ok: false,
        category: 'auth_error',
        httpStatus: code,
        latencyMs: latencyMs,
        tokensIn: 0,
        tokensOut: 0,
        tokensThinking: 0,
        parsedJson: null,
        error: 'Key không hợp lệ hoặc bị từ chối quyền (HTTP ' + code + ').',
      };
    }

    if (code === 400) {
      return {
        ok: false,
        category: 'bad_request',
        httpStatus: 400,
        latencyMs: latencyMs,
        tokensIn: 0,
        tokensOut: 0,
        tokensThinking: 0,
        parsedJson: null,
        error: 'Lỗi dữ liệu/schema gửi lên Gemini (HTTP 400): ' + rawText.slice(0, 260),
      };
    }

    if (code >= 500) {
      if (attempt < 2) {
        Utilities.sleep(1500 * (attempt + 1));
        continue;
      }
      return {
        ok: false,
        category: 'transient_server',
        httpStatus: code,
        latencyMs: latencyMs,
        tokensIn: 0,
        tokensOut: 0,
        tokensThinking: 0,
        parsedJson: null,
        error: 'Máy chủ Gemini tạm lỗi (HTTP ' + code + ') sau 2 lần thử lại.',
      };
    }

    // HTTP 200 -> kiểm tra safety & parse JSON schema
    var bodyObj;
    try {
      bodyObj = JSON.parse(rawText);
    } catch (e) {
      return {
        ok: false,
        category: 'invalid_json',
        httpStatus: code,
        latencyMs: latencyMs,
        tokensIn: 0,
        tokensOut: 0,
        tokensThinking: 0,
        parsedJson: null,
        error: 'Không phân tích được phản hồi JSON từ Gemini.',
      };
    }

    var usage = bodyObj.usageMetadata || {};
    var tokensIn = Number(usage.promptTokenCount || 0);
    var tokensOut = Number(usage.candidatesTokenCount || 0);
    var tokensThinking = Number(usage.thoughtsTokenCount || 0);

    var blockReason = bodyObj.promptFeedback && bodyObj.promptFeedback.blockReason;
    var cand = bodyObj.candidates && bodyObj.candidates[0];
    var finishReason = cand && cand.finishReason;

    if (blockReason || finishReason === 'SAFETY' || finishReason === 'PROHIBITED_CONTENT' || finishReason === 'RECITATION') {
      return {
        ok: false,
        category: 'safety_blocked',
        httpStatus: code,
        latencyMs: latencyMs,
        tokensIn: tokensIn,
        tokensOut: tokensOut,
        tokensThinking: tokensThinking,
        parsedJson: null,
        error: 'Bị chặn bởi bộ lọc an toàn (' + (blockReason || finishReason) + ').',
      };
    }

    var textOut = '';
    if (cand && cand.content && cand.content.parts) {
      for (var p = 0; p < cand.content.parts.length; p++) {
        if (!cand.content.parts[p].thought && cand.content.parts[p].text) {
          textOut += cand.content.parts[p].text;
        }
      }
    }

    try {
      var extracted = JSON.parse(textOut);
      if (!extracted || typeof extracted !== 'object' || !Array.isArray(extracted.nguoi)) {
        throw new Error('Thiếu mảng nguoi trong JSON.');
      }
      return {
        ok: true,
        category: 'ok',
        httpStatus: 200,
        latencyMs: latencyMs,
        tokensIn: tokensIn,
        tokensOut: tokensOut,
        tokensThinking: tokensThinking,
        parsedJson: extracted,
        error: '',
      };
    } catch (parseErr) {
      if (!jsonRetryDone) {
        jsonRetryDone = true;
        continue; // Thử lại 1 lần nếu JSON sai schema (Mục 6)
      }
      return {
        ok: false,
        category: 'invalid_json',
        httpStatus: 200,
        latencyMs: latencyMs,
        tokensIn: tokensIn,
        tokensOut: tokensOut,
        tokensThinking: tokensThinking,
        parsedJson: null,
        error: 'JSON trích xuất không đúng schema sau 1 lần thử lại: ' + parseErr.message,
      };
    }
  }

  return {
    ok: false,
    category: 'unknown',
    httpStatus: 0,
    latencyMs: 0,
    tokensIn: 0,
    tokensOut: 0,
    tokensThinking: 0,
    parsedJson: null,
    error: 'Không thể hoàn tất trích xuất.',
  };
}

function computeCostUsdServer_(modelCfg, tokensIn, tokensOut, tokensThinking) {
  if (!modelCfg || modelCfg.inputPricePer1M === null || modelCfg.inputPricePer1M === undefined || modelCfg.outputPricePer1M === null || modelCfg.outputPricePer1M === undefined) {
    return null;
  }
  return (tokensIn / 1000000) * Number(modelCfg.inputPricePer1M) + ((tokensOut + tokensThinking) / 1000000) * Number(modelCfg.outputPricePer1M);
}

// =============================================================================
// LƯU ĐỐI CHIẾU, XÁC NHẬN VÀO AI_Dong, BENCHMARK, XUẤT FILE, NHẬP TRƯỜNG
// =============================================================================

function handleAiSaveReview_(body) {
  var phieuId = String(body.phieuId || '').trim();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var found = findPhieuRow_(ss, phieuId);
  if (!found) return { ok: false, error: 'Không tìm thấy phiếu ' + phieuId };

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (body.trangThai) {
      found.sheet.getRange(found.rowIndex, 6).setValue(String(body.trangThai));
    }
    if (body.soPhieu !== undefined) {
      found.sheet.getRange(found.rowIndex, 9).setValue(String(body.soPhieu));
    }
    if (body.chuHo !== undefined) {
      found.sheet.getRange(found.rowIndex, 10).setValue(String(body.chuHo));
    }
    if (body.dienCuTru !== undefined) {
      found.sheet.getRange(found.rowIndex, 11).setValue(String(body.dienCuTru));
    }
    if (Array.isArray(body.rows)) {
      found.sheet.getRange(found.rowIndex, 15).setValue(JSON.stringify(body.rows));
    }
    return { ok: true, message: 'Đã lưu tạm kết quả đối chiếu.' };
  } finally {
    lock.releaseLock();
  }
}

function handleAiConfirm_(body) {
  var phieuId = String(body.phieuId || '').trim();
  var nguonRunId = String(body.nguonRunId || '').trim();
  var cells51List = body.cells51List; // Mảng các dòng, mỗi dòng đúng 51 ô
  var rowsObj = body.rows; // Bản JSON lưu để đối chiếu lại nhanh

  if (!phieuId || !Array.isArray(cells51List) || cells51List.length === 0) {
    return { ok: false, error: 'Thiếu dữ liệu nhân khẩu (cells51List) để xác nhận phiếu.' };
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var found = findPhieuRow_(ss, phieuId);
  if (!found) return { ok: false, error: 'Không tìm thấy phiếu ' + phieuId };

  var kpId = String(body.kpId || found.values[1] || '').trim();
  var nowIso = formatIsoNow_();

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var dongSheet = ss.getSheetByName(AI_SHEETS.DONG);
    // Xóa các dòng cũ của cùng phieu_id (nếu xác nhận lại) để tránh trùng lặp
    var lastRow = dongSheet.getLastRow();
    if (lastRow > 1) {
      var existing = dongSheet.getRange(2, 1, lastRow - 1, 55).getValues();
      var kept = existing.filter(function (r) {
        return String(r[0]) !== phieuId;
      });
      if (kept.length !== existing.length) {
        dongSheet.getRange(2, 1, lastRow - 1, 55).clearContent();
        if (kept.length > 0) {
          dongSheet.getRange(2, 1, kept.length, 55).setNumberFormat('@').setValues(kept);
        }
      }
    }

    var newRows = cells51List.map(function (cells) {
      var padded = [];
      for (var i = 0; i < 51; i++) {
        padded.push(String(cells[i] === null || cells[i] === undefined ? '' : cells[i]));
      }
      return [phieuId, nguonRunId, kpId, nowIso].concat(padded);
    });

    var startRow = dongSheet.getLastRow() + 1;
    dongSheet.getRange(startRow, 1, newRows.length, 55).setNumberFormat('@').setValues(newRows);

    // Cập nhật AI_Phieu
    found.sheet.getRange(found.rowIndex, 2).setValue(kpId);
    found.sheet.getRange(found.rowIndex, 6).setValue('da_xac_nhan');
    found.sheet.getRange(found.rowIndex, 8).setValue(nowIso);
    if (body.soPhieu !== undefined) found.sheet.getRange(found.rowIndex, 9).setValue(String(body.soPhieu));
    if (body.chuHo !== undefined) found.sheet.getRange(found.rowIndex, 10).setValue(String(body.chuHo));
    if (body.dienCuTru !== undefined) found.sheet.getRange(found.rowIndex, 11).setValue(String(body.dienCuTru));
    if (Array.isArray(rowsObj)) found.sheet.getRange(found.rowIndex, 15).setValue(JSON.stringify(rowsObj));

    return { ok: true, xacNhanLuc: nowIso, message: 'Đã xác nhận phiếu và lưu vào AI_Dong.' };
  } finally {
    lock.releaseLock();
  }
}

function handleAiBenchmarkStart_(body) {
  var jobId = 'BM_' + Utilities.formatDate(new Date(), TZ, 'yyyyMMdd_HHmmss');
  var job = {
    jobId: jobId,
    phieuIds: body.phieuIds || [],
    models: body.models || [],
    mode: body.mode || 'free',
    startedAt: formatIsoNow_(),
    status: 'running',
  };
  CacheService.getScriptCache().put('AI_BM_' + jobId, JSON.stringify(job), 21600);
  return { ok: true, job: job };
}

function handleAiBenchmarkStatus_(body) {
  var jobId = String(body.jobId || '');
  var raw = CacheService.getScriptCache().get('AI_BM_' + jobId);
  if (!raw) return { ok: false, error: 'Không tìm thấy phiên so sánh ' + jobId };
  return { ok: true, job: JSON.parse(raw) };
}

function handleAiBenchmarkResult_(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var phieuFilter = Array.isArray(body.phieuIds) && body.phieuIds.length > 0 ? body.phieuIds : null;
  var allRuns = readRunsForPhieu_(ss, null);
  if (phieuFilter) {
    var set = {};
    phieuFilter.forEach(function (id) { set[id] = true; });
    allRuns = allRuns.filter(function (r) { return Boolean(set[r.phieuId]); });
  }

  // Lấy toàn bộ bản chuẩn từ AI_Dong
  var dongSheet = ss.getSheetByName(AI_SHEETS.DONG);
  var confirmedByPhieu = {};
  if (dongSheet && dongSheet.getLastRow() > 1) {
    var dRows = dongSheet.getRange(2, 1, dongSheet.getLastRow() - 1, 55).getValues();
    for (var i = 0; i < dRows.length; i++) {
      var pid = String(dRows[i][0] || '');
      if (!pid) continue;
      if (phieuFilter && phieuFilter.indexOf(pid) < 0) continue;
      if (!confirmedByPhieu[pid]) confirmedByPhieu[pid] = [];
      confirmedByPhieu[pid].push(
        dRows[i].slice(4, 55).map(function (c) { return String(c === null || c === undefined ? '' : c); })
      );
    }
  }

  return { ok: true, runs: allRuns, confirmedByPhieu: confirmedByPhieu };
}

function handleAiExportRows_(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var dongSheet = ss.getSheetByName(AI_SHEETS.DONG);
  if (!dongSheet || dongSheet.getLastRow() <= 1) return { ok: true, records: [] };

  var kpFilter = String(body.kpId || '').trim().toUpperCase();
  var dateFrom = String(body.dateFrom || '').trim();
  var dateTo = String(body.dateTo || '').trim();

  var rows = dongSheet.getRange(2, 1, dongSheet.getLastRow() - 1, 55).getValues();
  var records = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!r[0]) continue;
    var kp = String(r[2] || '').toUpperCase();
    var confirmedIso = String(r[3] || '');
    var confirmedDate = confirmedIso.slice(0, 10);
    if (kpFilter && kpFilter !== 'ALL' && kp !== kpFilter) continue;
    if (dateFrom && confirmedDate && confirmedDate < dateFrom) continue;
    if (dateTo && confirmedDate && confirmedDate > dateTo) continue;

    records.push({
      phieuId: String(r[0]),
      nguonRunId: String(r[1] || ''),
      kpId: kp,
      confirmedAt: confirmedIso,
      cells51: r.slice(4, 55).map(function (c) { return String(c === null || c === undefined ? '' : c); }),
    });
  }
  return { ok: true, records: records };
}

function handleAiImportSchools_(body) {
  var schools = body.schools;
  if (!Array.isArray(schools)) {
    return { ok: false, error: 'Danh sách trường không hợp lệ.' };
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(AI_SHEETS.TRUONG);
  if (!sheet) {
    setupAiSheets();
    sheet = ss.getSheetByName(AI_SHEETS.TRUONG);
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (sheet.getLastRow() > 1) {
      sheet.getRange(2, 1, sheet.getLastRow() - 1, 4).clearContent();
    }
    if (schools.length > 0) {
      var rows = schools.map(function (s) {
        return [
          String(s.maTruong || '').trim(),
          String(s.tenTruong || '').trim(),
          String(s.capHoc || '').trim(),
          String(s.quanHuyen || '').trim(),
        ];
      });
      sheet.getRange(2, 1, rows.length, 4).setNumberFormat('@').setValues(rows);
    }
    return { ok: true, count: schools.length, message: 'Đã nhập ' + schools.length + ' trường vào AI_Truong.' };
  } finally {
    lock.releaseLock();
  }
}

function appendAiLog_(ss, nowIso, phieuId, model, keySlot, errCode, latencyMs, note) {
  var sheet = ss.getSheetByName(AI_SHEETS.LOG);
  if (!sheet) return;
  try {
    sheet.appendRow([nowIso, phieuId, model, keySlot, errCode, latencyMs, String(note || '').slice(0, 300)]);
    // Dọn log cũ hơn 30 ngày nếu sheet vượt 600 dòng
    var lastRow = sheet.getLastRow();
    if (lastRow > 600) {
      var cutoff = getOffsetDateString_(-AI_LOG_RETENTION_DAYS);
      var rows = sheet.getRange(2, 1, lastRow - 1, 7).getValues();
      var kept = rows.filter(function (r) {
        return String(r[0] || '').slice(0, 10) >= cutoff;
      });
      sheet.getRange(2, 1, lastRow - 1, 7).clearContent();
      if (kept.length > 0) {
        sheet.getRange(2, 1, kept.length, 7).setValues(kept);
      }
    }
  } catch (e) {}
}
