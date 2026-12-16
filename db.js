'use strict';
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = process.env.DATA_DIR || (process.env.VERCEL ? '/tmp/jenan-data' : path.join(__dirname, 'data'));
fs.mkdirSync(DATA_DIR, { recursive: true });
const DB_PATH = path.join(DATA_DIR, 'jenan.db');
let db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'employee',
  phone TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  approval_status TEXT NOT NULL DEFAULT 'approved', -- pending | approved | rejected
  onboarded INTEGER NOT NULL DEFAULT 0,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_login_at TEXT
);
CREATE TABLE IF NOT EXISTS password_reset_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note TEXT,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | resolved | dismissed
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  resolved_at TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS attendance (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  check_in_at TEXT, check_in_lat REAL, check_in_lng REAL, check_in_accuracy REAL, check_in_distance REAL, check_in_office TEXT,
  check_out_at TEXT, check_out_lat REAL, check_out_lng REAL, check_out_accuracy REAL, check_out_distance REAL, check_out_office TEXT,
  UNIQUE(user_id, date)
);
CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_id INTEGER NOT NULL REFERENCES users(id),
  type TEXT NOT NULL,              -- client | broker | company | other
  name TEXT NOT NULL,
  phone TEXT,
  company TEXT,
  city TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  broker_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  notes TEXT,
  next_followup TEXT,              -- YYYY-MM-DD
  last_contact_at TEXT,
  archived INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_contacts_owner ON contacts(owner_id, type, archived);
CREATE TABLE IF NOT EXISTS interactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_id INTEGER NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  type TEXT NOT NULL,              -- call | whatsapp | meeting | offer | docs | other
  outcome TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_inter_user ON interactions(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_inter_contact ON interactions(contact_id, created_at);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  title TEXT NOT NULL,
  contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  done INTEGER NOT NULL DEFAULT 0,
  done_at TEXT,
  source TEXT DEFAULT 'manual',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_tasks_user ON tasks(user_id, date);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  done_text TEXT, plan_text TEXT, challenges TEXT,
  stats_json TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT,
  UNIQUE(user_id, date)
);
CREATE TABLE IF NOT EXISTS recommendations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  establishment TEXT,
  input_json TEXT NOT NULL,
  summary TEXT,
  eligible_count INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_activity ON activity(created_at);
CREATE TABLE IF NOT EXISTS announcements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal', -- normal | urgent
  target_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE, -- NULL = للجميع
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS announcement_reads (
  announcement_id INTEGER NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  PRIMARY KEY (announcement_id, user_id)
);
CREATE TABLE IF NOT EXISTS deductions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount REAL NOT NULL,
  reason TEXT NOT NULL,
  month_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending', -- pending | settled | waived
  announcement_id INTEGER REFERENCES announcements(id) ON DELETE SET NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  settled_at TEXT,
  notes TEXT,
  source_key TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_deductions_user_month ON deductions(user_id, month_key, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_deductions_source_key ON deductions(source_key) WHERE source_key IS NOT NULL;
CREATE TABLE IF NOT EXISTS deals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  client_name TEXT,
  phone TEXT NOT NULL,
  company TEXT,
  city TEXT,
  financing_type TEXT,
  requested_amount REAL,
  admin_notes TEXT,
  employee_notes TEXT,
  details_json TEXT,
  status TEXT NOT NULL DEFAULT 'pending_accept', -- pending_accept | in_progress | completed | cancelled
  assigned_to INTEGER NOT NULL REFERENCES users(id),
  previous_owner_id INTEGER REFERENCES users(id),
  previous_owner_name TEXT,
  contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  assigned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  accepted_at TEXT,
  deadline_at TEXT,
  sla_days INTEGER NOT NULL DEFAULT 10,
  warning_sent INTEGER NOT NULL DEFAULT 0,
  reassigned_count INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT,
  created_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_deals_owner ON deals(assigned_to, status);
CREATE TABLE IF NOT EXISTS deal_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  uploaded_by INTEGER REFERENCES users(id),
  original_name TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  mime_type TEXT,
  size_bytes INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS deal_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id),
  action TEXT NOT NULL,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS financing_products (
  id TEXT PRIMARY KEY,
  entity TEXT NOT NULL,
  product TEXT NOT NULL,
  rate_text TEXT NOT NULL DEFAULT '',
  annual_rate REAL,
  monthly_rate REAL,
  admin_fee REAL NOT NULL DEFAULT 0,
  term_months INTEGER,
  max_amount REAL,
  age_text TEXT NOT NULL DEFAULT '',
  docs_json TEXT NOT NULL DEFAULT '[]',
  conditions_json TEXT NOT NULL DEFAULT '[]',
  rules_json TEXT NOT NULL DEFAULT '{}',
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE TABLE IF NOT EXISTS establishments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  owner_name TEXT,
  phone TEXT,
  city TEXT,
  source TEXT NOT NULL DEFAULT 'contact', -- contact | deal | recommend
  contact_id INTEGER REFERENCES contacts(id) ON DELETE SET NULL,
  deal_id INTEGER REFERENCES deals(id) ON DELETE SET NULL,
  registered_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_est_created ON establishments(created_at DESC);
`);

// ترقية آمنة لقاعدة البيانات الحالية إن وُجدت (تُستدعى عند التشغيل وبعد كل مزامنة سحابية)
function runSchemaMigrations(targetDb) {
  const alters = [
    "ALTER TABLE users ADD COLUMN approval_status TEXT NOT NULL DEFAULT 'approved'",
    'ALTER TABLE users ADD COLUMN permissions_json TEXT',
    'ALTER TABLE users ADD COLUMN social_json TEXT',
    'ALTER TABLE attendance ADD COLUMN late_minutes INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE attendance ADD COLUMN early_leave_minutes INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE contacts ADD COLUMN funded_at TEXT',
    'ALTER TABLE contacts ADD COLUMN funded_90_notified INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE contacts ADD COLUMN incomplete_reason TEXT',
    'ALTER TABLE contacts ADD COLUMN reengage_notified_at TEXT',
    'ALTER TABLE establishments ADD COLUMN incomplete_reason TEXT',
    'ALTER TABLE interactions ADD COLUMN proof_file TEXT',
    'ALTER TABLE contacts ADD COLUMN supplied_by_admin INTEGER NOT NULL DEFAULT 0',
    'ALTER TABLE contacts ADD COLUMN batch_id INTEGER',
    'ALTER TABLE deals ADD COLUMN details_json TEXT',
    'ALTER TABLE deductions ADD COLUMN source_key TEXT',
  ];
  for (const sql of alters) {
    try { targetDb.exec(sql); } catch { /* exists */ }
  }
  targetDb.exec(`
  CREATE TABLE IF NOT EXISTS lead_batches (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL DEFAULT 'client',
    title TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    target_mode TEXT NOT NULL DEFAULT 'single',
    target_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    total_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  CREATE TABLE IF NOT EXISTS letter_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'عرض تمويل',
    body TEXT NOT NULL,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  );
  `);
}
runSchemaMigrations(db);

if (!db.prepare('SELECT id FROM letter_templates LIMIT 1').get()) {
  const insT = db.prepare('INSERT INTO letter_templates(title, category, body) VALUES(?, ?, ?)');
  insT.run(
    'خطاب عرض تمويل رسمي للمنشأة',
    'عرض تمويل',
    'السادة / {{اسم_المنشأة}} المحترمين\nعناية الأستاذ / {{اسم_المالك}}\nالتاريخ: {{التاريخ}}\n\nالسلام عليكم ورحمة الله وبركاته،،\n\nبالإشارة إلى طلبكم الكريم لدراسة أهلية التمويل لمنشأتكم (سجل تجاري رقم: {{السجل_التجاري}})، يسرنا في شركة جنان برو للاستشارات التمويلية تقديم العرض المبدئي التالي:\n• الجهة التمويلية المرشحة: {{الجهة_التمويلية}}\n• مبلغ التمويل التقريبي: {{المبلغ}} ريال سعودي\n• مدة السداد: {{المدة}}\n• القسط الشهري التقريبي: {{القسط}} ريال\n\n{{ملاحظات}}\n\nنرجو تأكيد موافقتكم للبدء فوراً في رفع الطلب واستكمال الإجراءات.\nوتفضلوا بقبول فائق الاحترام والتقدير،،\n\nجنان برو للاستشارات التمويلية\nالمسؤول: {{اسم_الموظف}}'
  );
  insT.run(
    'خطاب طلب استكمال مستندات التمويل',
    'نواقص مستندات',
    'السادة / {{اسم_المنشأة}} المحترمين\nعناية الأستاذ / {{اسم_المالك}}\nالتاريخ: {{التاريخ}}\n\nالسلام عليكم ورحمة الله وبركاته،،\n\nنود إفادتكم بأن ملف التمويل الخاص بمنشأتكم لدى ({{الجهة_التمويلية}}) قيد التجهيز، ولإتمام رفع الطلب نأمل تزويدنا بالمستندات التالية:\n{{ملاحظات}}\n\nشاكرين ومقدرين تعاونكم الدائم،،\n\nجنان برو للاستشارات التمويلية\nالمسؤول: {{اسم_الموظف}}'
  );
  insT.run(
    'خطاب تقديم ملف تمويل لجهة تمويلية',
    'تقديم للجهة',
    'السادة / {{الجهة_التمويلية}} المحترمين\nالتاريخ: {{التاريخ}}\n\nالسلام عليكم ورحمة الله وبركاته،،\n\nنتقدم إليكم بملف طلب التمويل الخاص بمنشأة ({{اسم_المنشأة}}) — سجل تجاري رقم ({{السجل_التجاري}})، المملوكة للأستاذ / {{اسم_المالك}}، وذلك للحصول على تمويل بمبلغ ({{المبلغ}} ريال) لمدة ({{المدة}}).\n\nمرفق لكم كامل المستندات النظامية ونموذج الطلب الموقّع.\n{{ملاحظات}}\n\nوتفضلوا بقبول فائق التحية والتقدير،،\nجنان برو للاستشارات التمويلية — {{اسم_الموظف}}'
  );
}

const FORMAL_REQ_TITLE = 'خطاب طلب تمويل رسمي لجهة تمويلية (مع جدول الأغراض والبيانات المالية)';
if (!db.prepare('SELECT id FROM letter_templates WHERE title = ? LIMIT 1').get(FORMAL_REQ_TITLE)) {
  db.prepare('INSERT INTO letter_templates(title, category, body) VALUES(?, ?, ?)').run(
    FORMAL_REQ_TITLE,
    'طلب تمويل',
    'السادة / {{نوع_الجهة}} {{الجهة_التمويلية}} المحترمين\nالسلام عليكم ورحمة الله وبركاته،،\n\nنحن {{نوع_المنشأة}} {{اسم_المنشأة}}، الرقم الموحد ({{الرقم_الموحد}})، نرغب في الحصول على تمويل بمبلغ ({{المبلغ}}) ريال سعودي، وذلك لغرض {{الغرض_العام}}، وفق التفصيل الموضح أدناه:\n\n{{جدول_الأغراض}}\n\nعلماً بأن عدد الموظفين لدى المنشأة ({{عدد_الموظفين}}) موظف، وإجمالي رواتبهم الشهرية ({{إجمالي_الرواتب}}) ريال سعودي، كما يتقاضى المالك راتباً شهرياً بمبلغ ({{راتب_المالك}}) ريال سعودي.\nونفيدكم بأن نسبة الربح السنوي للمنشأة تقارب ({{نسبة_الربح_السنوي}}%)، ونسبة إجمالي عمليات نقاط البيع (POS) من إجمالي عمليات الحساب البنكي تقارب ({{نسبة_نقاط_البيع}}%).\n{{ملاحظات}}\n\nوتفضلوا بقبول فائق الاحترام والتقدير،،\n\nمقدمه / {{اسم_المالك}}\n{{نوع_المنشأة}} {{اسم_المنشأة}}\nالتاريخ: {{التاريخ}}'
  );
}
const QUOTE_TPL_TITLE = 'عرض سعر — خدمات الاستشارات والحلول التمويلية';
if (!db.prepare('SELECT id FROM letter_templates WHERE title = ? LIMIT 1').get(QUOTE_TPL_TITLE)) {
  db.prepare('INSERT INTO letter_templates(title, category, body) VALUES(?, ?, ?)').run(
    QUOTE_TPL_TITLE,
    'عرض سعر',
    'عرض سعر رسمي\nالتاريخ: {{التاريخ}}\n\nالسادة / {{نوع_المنشأة}} {{اسم_المنشأة}} المحترمين\nعناية الأستاذ / {{اسم_المالك}} — الرقم الموحد: ({{الرقم_الموحد}})\nالسلام عليكم ورحمة الله وبركاته،،\n\nيسرنا في شركة جنان برو للاستشارات التمويلية تقديم عرض السعر الخاص بخدمات دراسة وتجهيز ومتابعة ملف التمويل لمنشأتكم بمبلغ مستهدف ({{المبلغ}}) ريال سعودي، وذلك وفق التفاصيل التالية:\n\n{{جدول_الأغراض}}\n\n• مدة التنفيذ المتوقعة: {{المدة}}\n• ملاحظات إضافية: {{ملاحظات}}\n\nيسري هذا العرض لمدة (15) يوماً من تاريخه، ونسعد بتواصلكم للبدء الفوري.\nوتفضلوا بقبول فائق الاحترام والتقدير،،\n\nشركة جنان برو للاستشارات التمويلية\nالمسؤول: {{اسم_الموظف}}'
  );
}
const CONTRACT_TPL_TITLE = 'عقد تقديم خدمات استشارات وحلول تمويلية';
if (!db.prepare('SELECT id FROM letter_templates WHERE title = ? LIMIT 1').get(CONTRACT_TPL_TITLE)) {
  db.prepare('INSERT INTO letter_templates(title, category, body) VALUES(?, ?, ?)').run(
    CONTRACT_TPL_TITLE,
    'عقد',
    'عقد تقديم خدمات استشارات وحلول تمويلية\nالتاريخ: {{التاريخ}}\n\nبعون الله وتوفيقه تم الاتفاق بين كل من:\nالطرف الأول: شركة جنان برو (الرقم الوطني الموحد: 7055290048) — الرياض، طريق عمر بن الخطاب.\nالطرف الثاني: {{نوع_المنشأة}} {{اسم_المنشأة}} (الرقم الموحد: {{الرقم_الموحد}})، ويمثلها الأستاذ / {{اسم_المالك}}.\n\nتمهيد ونطاق العمل:\nيتولى الطرف الأول دراسة الوضع المالي والائتماني للطرف الثاني، وتجهيز ملف التمويل، وترشيح الجهات التمويلية المناسبة، ومتابعة الطلب حتى صدور القرار التمويلي لمبلغ مستهدف قدره ({{المبلغ}}) ريال سعودي لغرض {{الغرض_العام}}.\n\nالتزامات الطرفين والأتعاب:\n1. يلتزم الطرف الثاني بتقديم كافة المستندات الرسمية الصحيحة والمحدّثة فور طلبها.\n2. يلتزم الطرف الأول بالسرية التامة لجميع بيانات ومستندات الطرف الثاني.\n3. {{ملاحظات}}\n\nوبالله التوفيق،،\n\nتوقيع الطرف الأول (جنان برو): _____________________        توقيع الطرف الثاني ({{اسم_المالك}}): _____________________'
  );
}

/** node:sqlite لا يقبل undefined أو boolean */
function clean(v) {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v;
}
const stmts = new Map();
function prep(sql) { if (!stmts.has(sql)) stmts.set(sql, db.prepare(sql)); return stmts.get(sql); }
const q = {
  all: (sql, ...p) => prep(sql).all(...p.map(clean)),
  get: (sql, ...p) => prep(sql).get(...p.map(clean)),
  run: (sql, ...p) => prep(sql).run(...p.map(clean)),
};

// ---------- كلمات المرور ----------
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pw), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}
function verifyPassword(pw, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const test = crypto.scryptSync(String(pw), salt, 64);
  return crypto.timingSafeEqual(test, Buffer.from(hash, 'hex'));
}

// ---------- الإعدادات ----------
const DEFAULT_SETTINGS = {
  company_name: 'جنان برو',
  timezone: 'Asia/Riyadh',
  offices: [],                    // [{name, lat, lng, radius}]
  require_checkin: true,
  allow_local_wifi_checkin: true,
  broker_followup_days: 3,
  client_followup_days: 2,
  offer_followup_days: 2,
  partner_followup_days: 7,
  repeat_financing_days: 90,
  reengage_unfunded_days: 60,
  daily_call_target: 15,
  daily_new_contacts_target: 3,
  work_start: '08:30',
  work_end: '16:30',
  grace_minutes: 0,
  auto_approve_employees: false,
  require_contact_proof: true,
  doc_reference_templates: [],
};
function getSettings() {
  const rows = q.all('SELECT key, value FROM settings');
  const s = { ...DEFAULT_SETTINGS };
  for (const r of rows) { try { s[r.key] = JSON.parse(r.value); } catch { s[r.key] = r.value; } }
  return s;
}
function saveSettings(patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in DEFAULT_SETTINGS)) continue;
    q.run('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', k, JSON.stringify(v));
  }
  return getSettings();
}

// ---------- مدير النظام الافتراضي ----------
if (!q.get("SELECT id FROM users WHERE role = 'admin' LIMIT 1")) {
  const pw = process.env.ADMIN_PASSWORD || 'admin123';
  q.run("INSERT INTO users(username, password_hash, full_name, role, onboarded, must_change_password) VALUES(?, ?, ?, 'admin', 1, ?)",
    process.env.ADMIN_USERNAME || 'admin', hashPassword(pw), 'مدير النظام', process.env.ADMIN_PASSWORD ? 0 : 1);
  console.log(`\n✔ تم إنشاء حساب المدير: ${process.env.ADMIN_USERNAME || 'admin'} / ${pw}  (غيّر كلمة المرور فوراً)\n`);
}

function logActivity(userId, action, details) {
  q.run('INSERT INTO activity(user_id, action, details) VALUES(?, ?, ?)', userId, action, details || null);
}

// ---------- المزامنة السحابية الدائمة (Neon Postgres / Supabase على Vercel) ----------
const CLOUD_URL = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
let pgPool = null;
let cloudTableReady = false;
let lastCloudUpdatedAt = null;
let lastCloudCheckMs = 0;
let cloudSyncPromise = null;
const CLOUD_READ_TTL_MS = 3000;

function getPgPool() {
  if (!CLOUD_URL) return null;
  if (!pgPool) {
    const { Pool } = require('pg');
    pgPool = new Pool({ connectionString: CLOUD_URL, ssl: { rejectUnauthorized: false }, max: 3 });
  }
  return pgPool;
}

async function syncFromCloud(force = false) {
  if (!CLOUD_URL) return;
  if (!force && lastCloudUpdatedAt && (Date.now() - lastCloudCheckMs) < CLOUD_READ_TTL_MS) return;
  if (cloudSyncPromise) return cloudSyncPromise;
  cloudSyncPromise = (async () => {
    try {
      const pool = getPgPool();
      if (!cloudTableReady) {
        await pool.query('CREATE TABLE IF NOT EXISTS jenan_snapshots (id INT PRIMARY KEY, data BYTEA NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW())');
        cloudTableReady = true;
      }
      const meta = await pool.query('SELECT updated_at FROM jenan_snapshots WHERE id = 1');
      lastCloudCheckMs = Date.now();
      if (!meta.rows.length) {
        await syncToCloud();
        return;
      }
      const remoteTs = new Date(meta.rows[0].updated_at).toISOString();
      if (lastCloudUpdatedAt && lastCloudUpdatedAt === remoteTs) return;
      const r = await pool.query('SELECT data, updated_at FROM jenan_snapshots WHERE id = 1');
      if (r.rows.length && r.rows[0].data && r.rows[0].data.length > 0) {
        try { db.close(); } catch { /* ignore */ }
        stmts.clear();
        try { fs.unlinkSync(DB_PATH + '-wal'); } catch { /* ignore */ }
        try { fs.unlinkSync(DB_PATH + '-shm'); } catch { /* ignore */ }
        fs.writeFileSync(DB_PATH, r.rows[0].data);
        db = new DatabaseSync(DB_PATH);
        db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
        runSchemaMigrations(db);
        lastCloudUpdatedAt = new Date(r.rows[0].updated_at).toISOString();
        lastCloudCheckMs = Date.now();
      }
    } catch (e) {
      console.error('Cloud DB syncFromCloud error:', e.message);
    } finally {
      cloudSyncPromise = null;
    }
  })();
  return cloudSyncPromise;
}

async function syncToCloud() {
  if (!CLOUD_URL) return;
  try {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    const buf = fs.readFileSync(DB_PATH);
    const pool = getPgPool();
    if (!cloudTableReady) {
      await pool.query('CREATE TABLE IF NOT EXISTS jenan_snapshots (id INT PRIMARY KEY, data BYTEA NOT NULL, updated_at TIMESTAMPTZ DEFAULT NOW())');
      cloudTableReady = true;
    }
    const r = await pool.query(
      'INSERT INTO jenan_snapshots (id, data, updated_at) VALUES (1, $1, NOW()) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW() RETURNING updated_at',
      [buf],
    );
    if (r.rows.length && r.rows[0].updated_at) {
      lastCloudUpdatedAt = new Date(r.rows[0].updated_at).toISOString();
    }
  } catch (e) {
    console.error('Cloud DB syncToCloud error:', e.message);
  }
}

module.exports = {
  db, q, hashPassword, verifyPassword, getSettings, saveSettings, logActivity, DEFAULT_SETTINGS,
  syncFromCloud, syncToCloud, isCloudDbEnabled: !!CLOUD_URL,
};
