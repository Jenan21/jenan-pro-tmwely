'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
const express = require('express');
const { q, hashPassword, verifyPassword, getSettings, saveSettings, logActivity, syncFromCloud, syncToCloud, isCloudDbEnabled } = require('./db');
const F = require('./financing');
const A = require('./assistant');
const Deals = require('./deals');

const BASE_DATA_DIR = process.env.DATA_DIR || (process.env.VERCEL ? '/tmp/jenan-data' : path.join(__dirname, 'data'));
const UPLOAD_DIR = path.join(BASE_DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '200kb' }));
// حماية الخصوصية: التطبيق خاص بفريق جنان برو فقط ولا يُفهرس في محركات البحث
app.use((req, res, next) => { res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive'); next(); });
// المزامنة السحابية الدائمة (Neon Postgres / Supabase) — مع كاش قراءة ذكي 3 ثوانٍ وتحديث فوري قبل كل كتابة
app.use('/api', async (req, res, next) => {
  if (!isCloudDbEnabled || req.path === '/health' || req.path === '/stream') return next();
  const isWrite = ['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method);
  try { await syncFromCloud(isWrite); } catch { /* ignore */ }
  if (isWrite) {
    const origJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 400) return origJson(body);
      syncToCloud().finally(() => origJson(body));
      return res;
    };
  }
  next();
});

// ---------- أدوات ----------
const nowIso = () => new Date().toISOString();
const today = () => A.tzDate(new Date(), getSettings().timezone);
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const COOKIE = 'jsid';
const SESSION_DAYS = 60;

function parseCookies(req) {
  return Object.fromEntries((req.headers.cookie || '').split(';').map((p) => p.trim().split('=').map(decodeURIComponent)).filter((x) => x[0]));
}
function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000, toR = (d) => (d * Math.PI) / 180;
  const dLat = toR(lat2 - lat1), dLng = toR(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
const wrap = (fn) => (req, res, next) => { try { const r = fn(req, res, next); if (r && r.catch) r.catch(next); } catch (e) { next(e); } };
const bad = (res, msg, code = 400) => res.status(code).json({ error: msg });
const DEFAULT_PERMS = {
  manage_deals: false,
  manage_establishments: false,
  manage_products: false,
  send_announcements: false,
  view_attendance: false,
  manage_users: false,
  use_letters: true,
  use_recommend: true,
  add_deals: true,
};
function parsePerms(u) {
  if (!u) return { ...DEFAULT_PERMS };
  if (u.role === 'admin') {
    const all = {};
    for (const k of Object.keys(DEFAULT_PERMS)) all[k] = true;
    return all;
  }
  let raw = {};
  try { raw = u.permissions_json ? JSON.parse(u.permissions_json) : {}; } catch { raw = {}; }
  const out = { ...DEFAULT_PERMS };
  for (const k of Object.keys(DEFAULT_PERMS)) {
    if (k in raw) out[k] = !!raw[k];
  }
  return out;
}
function sanitizePerms(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const out = { ...DEFAULT_PERMS };
  for (const k of Object.keys(DEFAULT_PERMS)) {
    if (k in raw) out[k] = !!raw[k];
  }
  return JSON.stringify(out);
}
function parseSocial(u) {
  const empty = { x: '', facebook: '', instagram: '', linkedin: '', tiktok: '', snapchat: '' };
  if (!u || !u.social_json) return empty;
  try {
    const raw = JSON.parse(u.social_json);
    const out = { ...empty };
    for (const k of Object.keys(empty)) if (raw[k]) out[k] = String(raw[k]).trim().slice(0, 180);
    return out;
  } catch { return empty; }
}
const publicUser = (u) => u && ({ id: u.id, username: u.username, full_name: u.full_name, role: u.role, phone: u.phone, active: !!u.active, approval_status: u.approval_status || 'approved', onboarded: !!u.onboarded, must_change_password: !!u.must_change_password, permissions: parsePerms(u), social: parseSocial(u), created_at: u.created_at, last_login_at: u.last_login_at });

const SESSION_SECRET = process.env.SESSION_SECRET || process.env.ADMIN_PASSWORD || 'jenan-pro-secret-key-2026';
function signSession(userId, expMs) {
  const payload = `${userId}.${expMs}`;
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex').slice(0, 32);
  return `${payload}.${sig}`;
}
function verifySignedSession(val) {
  const parts = String(val || '').split('.');
  if (parts.length !== 3) return null;
  const [uid, exp, sig] = parts;
  if (Number(exp) < Date.now()) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(`${uid}.${exp}`).digest('hex').slice(0, 32);
  if (sig !== expected) return null;
  return Number(uid) || null;
}

// ---------- المصادقة ----------
const lastPresenceTouch = new Map();
app.use((req, res, next) => {
  const cookies = parseCookies(req);
  const token = cookies[COOKIE];
  if (token) {
    const row = q.get('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.active = 1', sha(token), nowIso());
    if (row) req.user = row;
  }
  if (!req.user && cookies.jsig) {
    const uid = verifySignedSession(cookies.jsig);
    if (uid) {
      const row = q.get('SELECT * FROM users WHERE id = ? AND active = 1', uid);
      if (row) req.user = row;
    }
  }
  if (req.user && req.path.startsWith('/api/')) {
    const nowMs = Date.now();
    const prevTouch = lastPresenceTouch.get(req.user.id) || (req.user.last_login_at ? new Date(req.user.last_login_at).getTime() : 0);
    if (nowMs - prevTouch > 10 * 60 * 1000) {
      lastPresenceTouch.set(req.user.id, nowMs);
      const iso = nowIso();
      try { q.run('UPDATE users SET last_login_at = ? WHERE id = ?', iso, req.user.id); } catch { /* ignore */ }
      req.user.last_login_at = iso;
    }
  }
  next();
});
const auth = (req, res, next) => (req.user ? next() : bad(res, 'يرجى تسجيل الدخول', 401));
const admin = (req, res, next) => (!req.user ? bad(res, 'يرجى تسجيل الدخول', 401) : req.user.role === 'admin' ? next() : bad(res, 'هذه الصفحة للمدير فقط', 403));
const requirePerm = (perm) => (req, res, next) => {
  if (!req.user) return bad(res, 'يرجى تسجيل الدخول', 401);
  if (req.user.role === 'admin' || parsePerms(req.user)[perm]) return next();
  return bad(res, 'ليس لديك صلاحية لهذا الإجراء — راجع المدير', 403);
};

const loginAttempts = new Map();
app.post('/api/login', wrap((req, res) => {
  const { username, password, remember = true } = req.body || {};
  const key = `${req.ip}|${String(username).toLowerCase()}`;
  const att = loginAttempts.get(key) || { n: 0, t: Date.now() };
  if (att.n >= 8 && Date.now() - att.t < 10 * 60 * 1000) return bad(res, 'محاولات كثيرة، حاول بعد 10 دقائق', 429);
  const u = q.get('SELECT * FROM users WHERE username = ?', String(username || '').trim());
  if (!u || !verifyPassword(password || '', u.password_hash)) {
    loginAttempts.set(key, { n: att.n + 1, t: att.n ? att.t : Date.now() });
    return bad(res, 'اسم المستخدم أو كلمة المرور غير صحيحة', 401);
  }
  if (u.approval_status === 'pending') return bad(res, 'حسابك بانتظار موافقة المدير. ستتمكن من الدخول فور اعتماده.', 403);
  if (u.approval_status === 'rejected') return bad(res, 'تم رفض طلب التسجيل. يرجى التواصل مع المدير.', 403);
  if (!u.active) return bad(res, 'تم إيقاف هذا الحساب. تواصل مع المدير.', 403);
  loginAttempts.delete(key);
  const token = crypto.randomBytes(32).toString('hex');
  const days = remember ? SESSION_DAYS : 1;
  const expMs = Date.now() + days * 86400000;
  const exp = new Date(expMs).toISOString();
  q.run('INSERT INTO sessions(token_hash, user_id, expires_at) VALUES(?, ?, ?)', sha(token), u.id, exp);
  q.run('UPDATE users SET last_login_at = ? WHERE id = ?', nowIso(), u.id);
  const maxAge = remember ? `; Max-Age=${SESSION_DAYS * 86400}` : '';
  const sec = req.secure ? '; Secure' : '';
  res.setHeader('Set-Cookie', [
    `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax${maxAge}${sec}`,
    `jsig=${signSession(u.id, expMs)}; Path=/; HttpOnly; SameSite=Lax${maxAge}${sec}`,
  ]);
  res.json({ user: publicUser(u) });
}));
app.post('/api/register', wrap((req, res) => {
  const b = req.body || {};
  const username = String(b.username || '').trim();
  const fullName = String(b.full_name || '').trim();
  const phone = String(b.phone || '').trim() || null;
  if (!fullName) return bad(res, 'الاسم الكامل مطلوب');
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) return bad(res, 'اسم المستخدم: 3 أحرف إنجليزية/أرقام على الأقل بدون مسافات');
  if (!b.password || String(b.password).length < 6) return bad(res, 'كلمة المرور يجب ألا تقل عن 6 أحرف');
  if (q.get('SELECT id FROM users WHERE username = ?', username)) return bad(res, 'اسم المستخدم مسجل مسبقاً، اختر اسماً آخر');
  const s = getSettings();
  const autoApprove = !!s.auto_approve_employees;
  const r = q.run(
    "INSERT INTO users(username, password_hash, full_name, role, phone, active, approval_status, onboarded) VALUES(?, ?, ?, 'employee', ?, ?, ?, 0)",
    username, hashPassword(b.password), fullName, phone, autoApprove ? 1 : 0, autoApprove ? 'approved' : 'pending',
  );
  logActivity(r.lastInsertRowid, autoApprove ? 'user_approve' : 'register_request', autoApprove ? `قبول تلقائي عبر المرشد الذكي: ${fullName}` : `طلب تسجيل موظف جديد: ${fullName}`);
  res.json({
    ok: true,
    autoApproved: autoApprove,
    message: autoApprove
      ? 'تم قبول حسابك فوراً عبر المرشد الذكي! يمكنك تسجيل الدخول الآن.'
      : 'تم إرسال طلب التسجيل للمدير بنجاح. ستتمكن من الدخول فور موافقة المدير على حسابك.',
  });
}));
app.post('/api/forgot-password', wrap((req, res) => {
  const b = req.body || {};
  const idf = String(b.identifier || '').trim();
  if (!idf) return bad(res, 'أدخل اسم المستخدم أو رقم الجوال');
  const u = q.get('SELECT * FROM users WHERE username = ? OR (phone IS NOT NULL AND phone = ?)', idf, idf);
  if (u && u.role !== 'admin') {
    const exists = q.get("SELECT id FROM password_reset_requests WHERE user_id = ? AND status = 'pending'", u.id);
    if (!exists) {
      q.run("INSERT INTO password_reset_requests(user_id, note, status) VALUES(?, ?, 'pending')", u.id, String(b.note || '').trim() || null);
      logActivity(u.id, 'password_reset_request', `طلب إعادة تعيين كلمة المرور: ${u.full_name}`);
    }
  }
  res.json({ ok: true, message: 'تم إرسال طلب استعادة كلمة المرور للمدير. سيزودك بكلمة مرور جديدة قريباً.' });
}));
app.post('/api/logout', (req, res) => {
  const token = parseCookies(req)[COOKIE];
  if (token) q.run('DELETE FROM sessions WHERE token_hash = ?', sha(token));
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; Max-Age=0`);
  res.json({ ok: true });
});

app.get('/api/me', auth, wrap((req, res) => {
  const s = getSettings();
  const att = q.get('SELECT * FROM attendance WHERE user_id = ? AND date = ?', req.user.id, today());
  res.json({
    user: publicUser(req.user), attendance: att || null, today: today(),
    settings: { company_name: s.company_name, require_checkin: s.require_checkin, allow_local_wifi_checkin: s.allow_local_wifi_checkin !== false, require_contact_proof: !!s.require_contact_proof, offices_configured: (s.offices || []).length > 0, work_start: s.work_start, work_end: s.work_end, grace_minutes: Number(s.grace_minutes) || 0, daily_call_target: s.daily_call_target, realtime_sse: !process.env.VERCEL },
  });
}));
app.post('/api/me/onboarded', auth, (req, res) => { q.run('UPDATE users SET onboarded = 1 WHERE id = ?', req.user.id); res.json({ ok: true }); });
app.put('/api/me/social', auth, wrap((req, res) => {
  const b = req.body || {};
  const clean = {};
  for (const k of ['x', 'facebook', 'instagram', 'linkedin', 'tiktok', 'snapchat']) {
    clean[k] = String(b[k] || '').trim().slice(0, 180);
  }
  q.run('UPDATE users SET social_json = ? WHERE id = ?', JSON.stringify(clean), req.user.id);
  res.json({ social: clean });
}));
app.post('/api/marketing/publish-log', auth, wrap((req, res) => {
  const platform = String(req.body?.platform || 'منصة تواصل').trim().slice(0, 40);
  const title = String(req.body?.title || 'إعلان تمويلي').trim().slice(0, 120);
  logActivity(req.user.id, 'ad_post', `نشر إعلان على (${platform}): ${title}`);
  res.json({ ok: true });
}));

// ---------- مؤلّف ومصمّم الإعلانات الذكي (بدون ذكر أي جهة تمويلية) ----------
app.post('/api/marketing/generate-ad', auth, wrap(async (req, res) => {
  const b = req.body || {};
  const category = String(b.category || 'general');
  const platform = String(b.platform || 'whatsapp');
  const tone = String(b.tone || 'catchy');
  const highlight = String(b.highlight || '').trim().slice(0, 140);
  const empName = req.user.full_name || 'مستشار التمويل';
  const empPhone = req.user.phone || '';

  const CATS = {
    pos: {
      name: 'تمويل نقاط البيع (POS)',
      headline: 'حوّل مبيعات نقاط البيع إلى سيولة فورية لمنشأتك',
      badge: 'تمويل مرن بدون قوائم مالية · إجراءات سريعة',
      bullets: ['متاح للمؤسسات والشركات المالكة لأجهزة نقاط البيع', 'سداد مرن وميسّر يصل حتى 36 شهراً', 'دراسة أهلية مجانية وسريعة لملف منشأتك'],
      tags: '#تمويل_منشآت #نقاط_البيع #ريادة_الأعمال #السعودية #جنان_برو',
    },
    tax: {
      name: 'تمويل الإقرارات الضريبية',
      headline: 'تمويل تجاري ذكي بناءً على إقراراتك الضريبية',
      badge: 'حلول تمويلية معتمدة · سداد حتى 36 شهراً',
      bullets: ['مناسب للمنشآت القائمة بدون اشتراط أجهزة نقاط بيع', 'تقييم سريع بناءً على الإقرارات الضريبية للنشاط', 'متابعة كاملة لملفك حتى صدور الموافقة'],
      tags: '#تمويل_تجاري #إقرارات_ضريبية #تمويل_شركات #السعودية #جنان_برو',
    },
    sme: {
      name: 'تمويل المؤسسات والشركات',
      headline: 'وسّع نشاطك اليوم بسيولة تمويلية تصل لمليون ريال وأكثر',
      badge: 'تمويل منشآت · نسب منافسة · مرونة عالية',
      bullets: ['يدعم شراء البضائع وتوسعة الفروع ورأس المال العامل', 'خيارات متعددة تناسب حجم إيرادات منشأتك', 'استشارة ودراسة أهلية مجانية خلال دقائق'],
      tags: '#تمويل_مؤسسات #تمويل_شركات #تطوير_الأعمال #السعودية #جنان_برو',
    },
    contracting: {
      name: 'تمويل المقاولات والمستخلصات',
      headline: 'لا توقف مشاريعك — موّل مستخلصاتك وفواتيرك الآجلة الآن',
      badge: 'حلول تمويلية لقطاع المقاولات والمشاريع',
      bullets: ['سيولة سريعة لتغطية تكاليف المشاريع والمستخلصات', 'إجراءات واضحة ودعم كامل لتجهيز الملف', 'مخصص للمنشآت والمقاولين أصحاب العقود القائمة'],
      tags: '#تمويل_مقاولات #مستخلصات #مشاريع_السعودية #تمويل_منشآت #جنان_برو',
    },
    mortgage: {
      name: 'التمويل بالرهن العقاري',
      headline: 'استثمر قيمة عقارك واحصل على سيولة تمويلية عالية',
      badge: 'مبالغ تمويلية مرتفعة · حلول مرنة للملاك والمنشآت',
      bullets: ['متاح للمنشآت القائمة أو العقارات المؤجرة بعوائد سنوية', 'سقف تمويلي أعلى وفترات سداد مريحة', 'سرية تامة ودراسة أولية مجانية لطلبك'],
      tags: '#تمويل_عقاري #رهن_عقاري #سيولة_تجارية #السعودية #جنان_برو',
    },
    general: {
      name: 'الحلول التمويلية الشاملة للمنشآت',
      headline: 'حلول تمويلية متكاملة تدعم نمو منشأتك بثقة',
      badge: 'جنان برو للاستشارات التمويلية · دراسة أهلية مجانية',
      bullets: ['نقاط بيع · إقرارات ضريبية · تمويل مؤسسات ومقاولات', 'نرشّح لك الخيار الأنسب بأقل تكلفة وأطول مدة سداد', 'فريق متخصص يجهّز ملفك ويتابعه خطوة بخطوة'],
      tags: '#تمويل_منشآت #حلول_تمويلية #الأعمال_السعودية #جنان_برو',
    },
  };
  const cfg = CATS[category] || CATS.general;
  const contactLine = empPhone ? `📞 للتواصل والاستشارة المجانية (اتصال / واتساب): ${empPhone}\n👤 مستشار التمويل: ${empName} — جنان برو` : `👤 تواصل معنا الآن عبر جنان برو للاستشارات التمويلية (${empName})`;

  const apiKey = process.env.GEMINI_API_KEY || '';
  if (apiKey) {
    try {
      const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      const prompt = `أنت خبير تسويق وإعلانات سعودي لشركة "جنان برو للاستشارات التمويلية".
اكتب إعلاناً تسويقياً احترافياً بالعربية السعودية الجذابة لمنصة (${platform}) بأسلوب (${tone === 'pro' ? 'رسمي احترافي' : tone === 'urgent' ? 'عرض سريع محفّز' : 'جذاب ومباشر'}) حول: ${cfg.name}.
${highlight ? `ميزة إضافية يريد الموظف إبرازها: ${highlight}` : ''}
قواعد صارمة جداً:
1. ممنوع منعاً باتاً ذكر اسم أي بنك أو شركة تمويلية (لا تذكر الراجحي أو إمكان أو تأجير أو التنمية أو الأولى أو أي جهة تمويلية نهائياً).
2. اجعل الإعلان منظماً بأسطر واضحة ونقاط سريعة ومناسباً لطول منصة (${platform}).
3. اختمه ببيانات التواصل التالية كما هي:
${contactLine}`;
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }] }),
      });
      const data = await r.json();
      const aiText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (aiText) {
        return res.json({
          ad_text: aiText.trim(),
          poster: {
            headline: cfg.headline,
            badge: highlight || cfg.badge,
            bullets: cfg.bullets,
            cta: empPhone ? `تواصل الآن: ${empPhone}` : 'دراسة أهليتك مجاناً الآن',
          },
          aiPowered: true,
        });
      }
    } catch { /* fallback to local Saudi copywriter */ }
  }

  const opener = tone === 'pro'
    ? `✨ ${cfg.headline}\nفي جنان برو للاستشارات التمويلية نساعدك في الحصول على التمويل الأنسب لمنشأتك بخطوات واضحة وموثوقة:`
    : tone === 'urgent'
      ? `🚀 فرصة لرفع سيولة منشأتك الآن!\n${cfg.headline}:`
      : `💼 صاحب منشأة أو مؤسسة وتبحث عن سيولة تدعم توسّعك؟\n${cfg.headline}!`;

  const bulletLines = cfg.bullets.map((x) => `✅ ${x}`);
  if (highlight) bulletLines.push(`⭐ ${highlight}`);

  const adParts = [
    opener,
    '',
    ...bulletLines,
    '',
    '📋 أرسل لنا تفاصيل منشأتك الآن لدراسة أهليتك مجاناً وتجهيز ملفك بالكامل.',
    contactLine,
    platform !== 'whatsapp' ? `\n${cfg.tags}` : '',
  ].filter((x) => x !== undefined);

  res.json({
    ad_text: adParts.join('\n').trim(),
    poster: {
      headline: cfg.headline,
      badge: highlight || cfg.badge,
      bullets: highlight ? [...cfg.bullets.slice(0, 2), highlight] : cfg.bullets,
      cta: empPhone ? `اتصال / واتساب: ${empPhone}` : 'دراسة الأهلية مجاناً — جنان برو',
    },
    aiPowered: false,
  });
}));
app.post('/api/me/password', auth, wrap((req, res) => {
  const { current, next } = req.body || {};
  if (!verifyPassword(current || '', req.user.password_hash)) return bad(res, 'كلمة المرور الحالية غير صحيحة');
  if (!next || String(next).length < 6) return bad(res, 'كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف');
  q.run('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', hashPassword(next), req.user.id);
  logActivity(req.user.id, 'password', 'تغيير كلمة المرور');
  res.json({ ok: true });
}));

function getLanUrls(port) {
  const urls = [];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const ni of list || []) {
      if (ni.family === 'IPv4' && !ni.internal) urls.push(`http://${ni.address}:${port}`);
    }
  }
  return urls;
}
function isPrivateIp(req) {
  const raw = String(req.ip || req.socket?.remoteAddress || '').replace(/^::ffff:/, '');
  return raw === '127.0.0.1' || raw === '::1' || raw === 'localhost'
    || /^10\./.test(raw) || /^192\.168\./.test(raw) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(raw);
}
app.get('/api/server-info', auth, (req, res) => {
  const port = Number(process.env.PORT) || 3000;
  res.json({ port, localUrl: `http://localhost:${port}`, lanUrls: getLanUrls(port) });
});

// ---------- الحضور والانصراف ----------
function parseHHMM(str, fallback = '08:30') {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(str || fallback).trim());
  if (!m) return parseHHMM(fallback, '08:30');
  return (Number(m[1]) * 60) + Number(m[2]);
}
function nowMinsInTz(tz = 'Asia/Riyadh') {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === 'hour')?.value || 0) % 24;
  const m = Number(parts.find((p) => p.type === 'minute')?.value || 0);
  return h * 60 + m;
}
function formatDurationAr(mins) {
  const total = Math.max(0, Math.round(Number(mins) || 0));
  const h = Math.floor(total / 60), m = total % 60;
  const hTxt = h === 0 ? '' : h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h <= 10 ? `${h} ساعات` : `${h} ساعة`;
  const mTxt = m === 0 ? '' : m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتين' : m <= 10 ? `${m} دقائق` : `${m} دقيقة`;
  if (hTxt && mTxt) return `${hTxt} و${mTxt}`;
  return hTxt || mTxt || 'أقل من دقيقة';
}
function fmtClockAr(hhmm) {
  const mins = parseHHMM(hhmm);
  const h24 = Math.floor(mins / 60), m = String(mins % 60).padStart(2, '0');
  const suffix = h24 >= 12 ? 'م' : 'ص';
  const h12 = h24 % 12 || 12;
  return `${h12}:${m} ${suffix}`;
}
function locate(lat, lng, accuracy) {
  const offices = getSettings().offices || [];
  if (!offices.length) return { ok: true, distance: null, office: null, unconfigured: true };
  let best = null;
  for (const o of offices) {
    const d = haversine(lat, lng, Number(o.lat), Number(o.lng));
    if (!best || d < best.d) best = { d, o };
  }
  const tolerance = Math.min(Number(accuracy) || 0, 75); // تسامح بسيط مع دقة GPS
  return { ok: best.d - tolerance <= Number(best.o.radius || 150), distance: Math.round(best.d), office: best.o.name, radius: Number(best.o.radius || 150) };
}
function readLoc(body) {
  const lat = Number(body?.lat), lng = Number(body?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;
  return { lat, lng, accuracy: Number(body.accuracy) || null };
}
function getAttendanceDeductionPolicy(s) {
  return {
    enabled: s.auto_attendance_deductions !== false,
    lateRatePerHour: s.late_rate_per_hour !== undefined ? Math.max(0, Number(s.late_rate_per_hour) || 0) : 50,
    earlyRatePerHour: s.early_leave_rate_per_hour !== undefined ? Math.max(0, Number(s.early_leave_rate_per_hour) || 0) : 50,
    absenceDayAmount: s.absence_day_deduction !== undefined ? Math.max(0, Number(s.absence_day_deduction) || 0) : 200,
    weekendDays: Array.isArray(s.weekend_days) && s.weekend_days.length ? s.weekend_days.map(Number) : [5, 6], // 5=الجمعة, 6=السبت
  };
}

function calcMinutesDeduction(minutes, ratePerHour) {
  if (!minutes || minutes <= 0 || !ratePerHour || ratePerHour <= 0) return 0;
  return Math.max(10, Math.round((minutes / 60) * ratePerHour));
}

function recordAutoAttendanceDeduction({ userId, date, kind, amount, reason, notify = true }) {
  if (!userId || !date || !amount || amount <= 0) return null;
  const sourceKey = `att:${kind}:${userId}:${date}`;
  const existing = q.get('SELECT * FROM deductions WHERE source_key = ?', sourceKey);
  if (existing) return null;
  const monthKey = String(date).slice(0, 7);
  let annId = null;
  if (notify) {
    const title = kind === 'absent'
      ? `خصم غياب تلقائي (${amount} ريال)`
      : kind === 'early'
        ? `خصم انصراف مبكر تلقائي (${amount} ريال)`
        : `خصم تأخير حضور تلقائي (${amount} ريال)`;
    const ar = q.run(
      "INSERT INTO announcements(title, body, priority, target_user_id, created_by) VALUES(?, ?, 'urgent', ?, NULL)",
      title,
      `${reason}\nمبلغ الخصم المسجّل لراتب شهر ${monthKey}: ${amount} ريال سعودي.`,
      userId,
    );
    annId = ar.lastInsertRowid;
    const ann = q.get('SELECT a.*, u.full_name AS author_name FROM announcements a LEFT JOIN users u ON u.id = a.created_by WHERE a.id = ?', annId);
    if (ann && typeof pushAnnouncement === 'function') {
      try { pushAnnouncement(ann); } catch { /* ignore */ }
    }
  }
  const r = q.run(
    "INSERT OR IGNORE INTO deductions(user_id, amount, reason, month_key, status, announcement_id, created_by, source_key) VALUES(?, ?, ?, ?, 'pending', ?, NULL, ?)",
    userId, amount, reason, monthKey, annId, sourceKey,
  );
  if (!r.changes) return null;
  logActivity(userId, 'auto_deduction', `${reason} (${amount} ر.س)`);
  return q.get('SELECT * FROM deductions WHERE id = ?', r.lastInsertRowid);
}

function syncAttendanceDeductions(monthKey) {
  const s = getSettings();
  const pol = getAttendanceDeductionPolicy(s);
  if (!pol.enabled) return { created: 0, late: 0, early: 0, absent: 0 };

  const todayStr = today();
  const endMins = parseHHMM(s.work_end, '16:30');
  const nowM = nowMinsInTz(s.timezone);
  const targetMonth = /^\d{4}-\d{2}$/.test(String(monthKey || '')) ? String(monthKey) : todayStr.slice(0, 7);
  const [yr, mo] = targetMonth.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();

  const emps = q.all("SELECT id, full_name, created_at FROM users WHERE role = 'employee' AND active = 1 AND approval_status = 'approved'");
  let lateCreated = 0, earlyCreated = 0, absentCreated = 0;

  // 1) Sync any late / early-leave attendance records in the target month
  const attRows = q.all('SELECT * FROM attendance WHERE substr(date, 1, 7) = ?', targetMonth);
  const attIndex = new Set(attRows.map((a) => `${a.user_id}|${a.date}`));
  for (const a of attRows) {
    if (a.late_minutes > 0 && pol.lateRatePerHour > 0) {
      const amt = calcMinutesDeduction(a.late_minutes, pol.lateRatePerHour);
      const created = recordAutoAttendanceDeduction({
        userId: a.user_id,
        date: a.date,
        kind: 'late',
        amount: amt,
        reason: `تأخير حضور تلقائي بتاريخ ${a.date} بمدة ${formatDurationAr(a.late_minutes)} عن موعد الدوام (${fmtClockAr(s.work_start)})`,
        notify: false,
      });
      if (created) lateCreated++;
    }
    if (a.early_leave_minutes > 0 && pol.earlyRatePerHour > 0) {
      const amt = calcMinutesDeduction(a.early_leave_minutes, pol.earlyRatePerHour);
      const created = recordAutoAttendanceDeduction({
        userId: a.user_id,
        date: a.date,
        kind: 'early',
        amount: amt,
        reason: `انصراف مبكر تلقائي بتاريخ ${a.date} قبل نهاية الدوام بمدة ${formatDurationAr(a.early_leave_minutes)}`,
        notify: false,
      });
      if (created) earlyCreated++;
    }
  }

  // 2) Detect full-day absences on completed working days (excluding weekends & days before employee joined)
  if (pol.absenceDayAmount > 0 && targetMonth <= todayStr.slice(0, 7)) {
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${targetMonth}-${String(day).padStart(2, '0')}`;
      if (dateStr > todayStr) break;
      if (dateStr === todayStr && nowM < endMins) continue; // الدوام لم ينتهِ بعد اليوم
      const dow = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
      if (pol.weekendDays.includes(dow)) continue;
      for (const emp of emps) {
        const joinedDate = String(emp.created_at || '').slice(0, 10);
        if (joinedDate && dateStr < joinedDate) continue;
        if (!attIndex.has(`${emp.id}|${dateStr}`)) {
          const created = recordAutoAttendanceDeduction({
            userId: emp.id,
            date: dateStr,
            kind: 'absent',
            amount: pol.absenceDayAmount,
            reason: `غياب تلقائي بدون تسجيل حضور يوم العمل ${dateStr}`,
            notify: true,
          });
          if (created) absentCreated++;
        }
      }
    }
  }

  return { created: lateCreated + earlyCreated + absentCreated, late: lateCreated, early: earlyCreated, absent: absentCreated };
}

app.post('/api/attendance/check-in', auth, wrap((req, res) => {
  const s = getSettings();
  const loc = readLoc(req.body);
  const wifiOk = !loc && req.body?.wifi_local && s.allow_local_wifi_checkin !== false && isPrivateIp(req);
  if (!loc && !wifiOk) return bad(res, 'يجب تفعيل الموقع (GPS) أو الاتصال بشبكة المكتب المحلية لتسجيل الحضور');
  const L = wifiOk
    ? { ok: true, distance: 0, office: 'شبكة المكتب المحلية (Wi-Fi)' }
    : locate(loc.lat, loc.lng, loc.accuracy);
  if (!L.ok) return bad(res, `أنت خارج نطاق ${L.office} (${L.distance} م، والمسموح ${L.radius} م). توجه للمكتب ثم أعد المحاولة.`);
  const d = today();
  const existing = q.get('SELECT * FROM attendance WHERE user_id = ? AND date = ?', req.user.id, d);
  if (existing?.check_in_at) return res.json({ attendance: existing, already: true, late_minutes: existing.late_minutes || 0 });

  const startMins = parseHHMM(s.work_start, '08:30');
  const grace = Math.max(0, Number(s.grace_minutes) || 0);
  const nowM = nowMinsInTz(s.timezone);
  const lateMinutes = nowM > (startMins + grace) ? (nowM - startMins) : 0;
  const lateText = lateMinutes > 0 ? formatDurationAr(lateMinutes) : null;

  q.run(`INSERT INTO attendance(user_id, date, check_in_at, check_in_lat, check_in_lng, check_in_accuracy, check_in_distance, check_in_office, late_minutes)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)`, req.user.id, d, nowIso(), loc?.lat ?? null, loc?.lng ?? null, loc?.accuracy ?? null, L.distance, L.office, lateMinutes);
  logActivity(req.user.id, 'check_in', `${L.office ? `حضور — ${L.office}${L.distance ? ` (${L.distance} م)` : ''}` : 'حضور'}${lateMinutes > 0 ? ` · متأخر ${lateText}` : ' · في الموعد'}`);

  let autoDeduction = null;
  const pol = getAttendanceDeductionPolicy(s);
  if (req.user.role === 'employee' && lateMinutes > 0 && pol.enabled && pol.lateRatePerHour > 0) {
    const amt = calcMinutesDeduction(lateMinutes, pol.lateRatePerHour);
    autoDeduction = recordAutoAttendanceDeduction({
      userId: req.user.id,
      date: d,
      kind: 'late',
      amount: amt,
      reason: `تأخير حضور تلقائي بتاريخ ${d} بمدة ${lateText} عن موعد الدوام (${fmtClockAr(s.work_start)})`,
      notify: true,
    });
  }

  res.json({
    attendance: q.get('SELECT * FROM attendance WHERE user_id = ? AND date = ?', req.user.id, d),
    late_minutes: lateMinutes,
    late_text: lateText,
    auto_deduction: autoDeduction,
    notice: lateMinutes > 0
      ? `لقد تأخرت مدة ${lateText} عن موعد بداية الدوام (${fmtClockAr(s.work_start)})${autoDeduction ? ` — وتم تسجيل خصم تلقائي بمبلغ ${autoDeduction.amount} ريال.` : '.'}`
      : null,
  });
}));
app.post('/api/attendance/check-out', auth, wrap((req, res) => {
  const s = getSettings();
  const loc = readLoc(req.body);
  const wifiOk = !loc && req.body?.wifi_local && s.allow_local_wifi_checkin !== false && isPrivateIp(req);
  if (!loc && !wifiOk) return bad(res, 'يجب تفعيل الموقع (GPS) أو الاتصال بشبكة المكتب المحلية لتسجيل الانصراف');
  const d = today();
  const att = q.get('SELECT * FROM attendance WHERE user_id = ? AND date = ?', req.user.id, d);
  if (!att?.check_in_at) return bad(res, 'لم تسجل حضورك اليوم');
  if (att.check_out_at) return res.json({ attendance: att, already: true, early_leave_minutes: att.early_leave_minutes || 0 });
  const L = wifiOk
    ? { ok: true, distance: 0, office: 'شبكة المكتب المحلية (Wi-Fi)' }
    : locate(loc.lat, loc.lng, loc.accuracy);
  if (!L.ok) return bad(res, `أنت خارج نطاق ${L.office} (${L.distance} م). يجب تسجيل الانصراف من موقع العمل.`);

  const endMins = parseHHMM(s.work_end, '16:30');
  const nowM = nowMinsInTz(s.timezone);
  const earlyMinutes = nowM < endMins ? (endMins - nowM) : 0;
  const earlyText = earlyMinutes > 0 ? formatDurationAr(earlyMinutes) : null;

  q.run('UPDATE attendance SET check_out_at = ?, check_out_lat = ?, check_out_lng = ?, check_out_accuracy = ?, check_out_distance = ?, check_out_office = ?, early_leave_minutes = ? WHERE id = ?',
    nowIso(), loc?.lat ?? null, loc?.lng ?? null, loc?.accuracy ?? null, L.distance, L.office, earlyMinutes, att.id);
  logActivity(req.user.id, 'check_out', earlyMinutes > 0 ? `انصراف مبكر — متبقي ${earlyText} على نهاية الدوام (خصم)` : 'انصراف');

  let autoDeduction = null;
  const pol = getAttendanceDeductionPolicy(s);
  if (req.user.role === 'employee' && earlyMinutes > 0 && pol.enabled && pol.earlyRatePerHour > 0) {
    const amt = calcMinutesDeduction(earlyMinutes, pol.earlyRatePerHour);
    autoDeduction = recordAutoAttendanceDeduction({
      userId: req.user.id,
      date: d,
      kind: 'early',
      amount: amt,
      reason: `انصراف مبكر تلقائي بتاريخ ${d} قبل نهاية الدوام بمدة ${earlyText}`,
      notify: true,
    });
  }

  res.json({
    attendance: q.get('SELECT * FROM attendance WHERE id = ?', att.id),
    early_leave_minutes: earlyMinutes,
    early_leave_text: earlyText,
    auto_deduction: autoDeduction,
    notice: earlyMinutes > 0
      ? `تم تسجيل انصرافك قبل انتهاء الدوام بمدة ${earlyText}${autoDeduction ? ` — وتم تسجيل خصم تلقائي بمبلغ ${autoDeduction.amount} ريال.` : ' — سيتم خصم الساعات التي لم تداومها.'}`
      : null,
  });
}));
app.get('/api/attendance/mine', auth, (req, res) => {
  res.json({ rows: q.all('SELECT * FROM attendance WHERE user_id = ? ORDER BY date DESC LIMIT 60', req.user.id) });
});

// ---------- جهات الاتصال ----------
const CONTACT_TYPES = ['client', 'broker', 'company', 'other'];
function canAccessContact(req, c) { return c && (req.user.role === 'admin' || c.owner_id === req.user.id); }
const CONTACT_SELECT = `
  SELECT c.*, u.full_name AS owner_name, b.name AS broker_name,
    (SELECT COUNT(*) FROM interactions i WHERE i.contact_id = c.id) AS interactions_count,
    (SELECT COUNT(*) FROM contacts x WHERE x.broker_id = c.id AND x.archived = 0) AS referred_count
  FROM contacts c JOIN users u ON u.id = c.owner_id LEFT JOIN contacts b ON b.id = c.broker_id`;

app.get('/api/contacts', auth, wrap((req, res) => {
  const where = ['c.archived = 0'], params = [];
  if (req.user.role !== 'admin') { where.push('c.owner_id = ?'); params.push(req.user.id); }
  else if (req.query.owner) { where.push('c.owner_id = ?'); params.push(Number(req.query.owner)); }
  if (CONTACT_TYPES.includes(req.query.type)) { where.push('c.type = ?'); params.push(req.query.type); }
  if (req.query.q) { where.push('(c.name LIKE ? OR c.phone LIKE ? OR c.company LIKE ?)'); const l = `%${req.query.q}%`; params.push(l, l, l); }
  const rows = q.all(`${CONTACT_SELECT} WHERE ${where.join(' AND ')} ORDER BY COALESCE(c.last_contact_at, c.created_at) ASC LIMIT 1000`, ...params);
  const s = getSettings();
  const tz = s.timezone;
  for (const r of rows) {
    r.days_since = A.daysBetween(r.last_contact_at || r.created_at, tz);
    if (r.type === 'broker') r.broker_eval = A.computeBrokerScore(r.id, s);
  }
  res.json({ rows });
}));
function contactPayload(b) {
  return {
    type: CONTACT_TYPES.includes(b.type) ? b.type : 'client',
    name: String(b.name || '').trim(), phone: String(b.phone || '').trim() || null,
    company: String(b.company || '').trim() || null, city: String(b.city || '').trim() || null,
    status: String(b.status || '').trim() || null, notes: String(b.notes || '').trim() || null,
    next_followup: /^\d{4}-\d{2}-\d{2}$/.test(b.next_followup || '') ? b.next_followup : null,
    broker_id: Number(b.broker_id) || null,
  };
}
// ---------- سجل المنشآت التلقائي للأدمن (الاسم والجوال وسبب عدم الإكمال) ----------
function recordEstablishment({ name, owner_name, phone, city, source = 'contact', contact_id = null, deal_id = null, registered_by = null, incomplete_reason = undefined }) {
  const cleanName = String(name || '').trim();
  const cleanPhone = String(phone || '').trim() || null;
  if (!cleanName && !cleanPhone) return null;
  const displayName = cleanName || cleanPhone;
  const cleanOwner = String(owner_name || '').trim() || null;
  const cleanCity = String(city || '').trim() || null;
  const hasReason = incomplete_reason !== undefined;
  const cleanReason = hasReason ? (String(incomplete_reason || '').trim() || null) : null;

  let existing = null;
  if (contact_id) existing = q.get('SELECT * FROM establishments WHERE contact_id = ?', contact_id);
  if (!existing && deal_id) existing = q.get('SELECT * FROM establishments WHERE deal_id = ?', deal_id);
  if (!existing && cleanPhone) existing = q.get('SELECT * FROM establishments WHERE phone = ? AND name = ?', cleanPhone, displayName);

  if (existing) {
    q.run(`UPDATE establishments SET
      name = COALESCE(NULLIF(?, ''), name),
      owner_name = COALESCE(?, owner_name),
      phone = COALESCE(?, phone),
      city = COALESCE(?, city),
      incomplete_reason = CASE WHEN ? = 1 THEN ? ELSE incomplete_reason END,
      contact_id = COALESCE(?, contact_id),
      deal_id = COALESCE(?, deal_id)
      WHERE id = ?`,
      displayName, cleanOwner, cleanPhone, cleanCity, hasReason ? 1 : 0, cleanReason, contact_id, deal_id, existing.id);
    return q.get('SELECT * FROM establishments WHERE id = ?', existing.id);
  }
  const r = q.run(
    'INSERT INTO establishments(name, owner_name, phone, city, source, contact_id, deal_id, registered_by, incomplete_reason) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)',
    displayName, cleanOwner, cleanPhone, cleanCity, source, contact_id, deal_id, registered_by, cleanReason,
  );
  return q.get('SELECT * FROM establishments WHERE id = ?', r.lastInsertRowid);
}
// مزامنة المنشآت السابقة إن وُجدت في جدول جهات الاتصال
try {
  const prev = q.all("SELECT * FROM contacts WHERE archived = 0 AND (type IN ('client','company') OR (company IS NOT NULL AND company != ''))");
  for (const c of prev) {
    recordEstablishment({
      name: c.company || c.name, owner_name: c.company ? c.name : null,
      phone: c.phone, city: c.city, source: 'contact', contact_id: c.id, registered_by: c.created_by || c.owner_id,
      incomplete_reason: c.incomplete_reason || null,
    });
  }
} catch { /* ignore */ }

app.post('/api/contacts', auth, wrap((req, res) => {
  const p = contactPayload(req.body || {});
  if (!p.name) return bad(res, 'الاسم مطلوب');
  const owner = req.user.role === 'admin' && req.body.owner_id ? Number(req.body.owner_id) : req.user.id;
  if (p.phone) {
    const dup = q.get('SELECT c.name, u.full_name FROM contacts c JOIN users u ON u.id = c.owner_id WHERE c.phone = ? AND c.archived = 0', p.phone);
    if (dup && !req.body.force) return res.status(409).json({ error: `هذا الرقم مسجل مسبقاً باسم "${dup.name}" لدى ${dup.full_name}`, duplicate: true });
  }
  const statusVal = p.status || (p.type === 'broker' ? 'active' : 'new');
  const rawFunded = String(req.body?.funded_at || '').trim();
  const fundedAt = statusVal === 'funded' ? (/^\d{4}-\d{2}-\d{2}/.test(rawFunded) ? rawFunded.slice(0, 10) : today()) : null;
  const incReason = String(req.body?.incomplete_reason || '').trim() || null;
  const r = q.run(`INSERT INTO contacts(owner_id, type, name, phone, company, city, status, broker_id, notes, next_followup, funded_at, funded_90_notified, incomplete_reason, created_by)
    VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`, owner, p.type, p.name, p.phone, p.company, p.city, statusVal, p.broker_id, p.notes, p.next_followup, fundedAt, incReason, req.user.id);
  const cid = r.lastInsertRowid;
  let createdDealId = null;
  if (p.type === 'client' || p.type === 'company' || p.company) {
    const ownerUser = q.get('SELECT id, full_name, role FROM users WHERE id = ?', owner);
    if (ownerUser && ownerUser.role === 'employee' && !['funded', 'rejected', 'lost', 'inactive'].includes(statusVal)) {
      const at = nowIso();
      const dl = Deals.plusDaysIso(10);
      const dr = q.run(
        `INSERT INTO deals(client_name, phone, company, city, admin_notes, status, assigned_to, contact_id, assigned_at, accepted_at, deadline_at, sla_days, created_by)
         VALUES(?, ?, ?, ?, ?, 'in_progress', ?, ?, ?, ?, ?, 10, ?)`,
        p.name, p.phone || '—', p.company || null, p.city || null, p.notes || null,
        owner, cid, at, at, dl, req.user.id,
      );
      createdDealId = dr.lastInsertRowid;
      q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
        createdDealId, req.user.id, 'created', `إضافة منشأة جديدة بواسطة ${ownerUser.full_name} — بدأ العد التنازلي (10 أيام)`);
    }
    recordEstablishment({
      name: p.company || p.name, owner_name: p.company ? p.name : null,
      phone: p.phone, city: p.city, source: 'contact', contact_id: cid, deal_id: createdDealId, registered_by: req.user.id,
      incomplete_reason: incReason,
    });
  }
  logActivity(req.user.id, 'contact_add', `إضافة ${({ client: 'عميل', broker: 'وسيط', company: 'جهة', other: 'جهة اتصال' })[p.type]}: ${p.company || p.name}${createdDealId ? ' (بدأت مهلة 10 أيام)' : ''}`);
  res.json({ contact: q.get(`${CONTACT_SELECT} WHERE c.id = ?`, cid), deal_id: createdDealId });
}));
app.get('/api/contacts/:id', auth, wrap((req, res) => {
  const c = q.get(`${CONTACT_SELECT} WHERE c.id = ?`, Number(req.params.id));
  if (!canAccessContact(req, c)) return bad(res, 'غير موجود', 404);
  c.days_since = A.daysBetween(c.last_contact_at || c.created_at, getSettings().timezone);
  if (c.status === 'funded' && c.funded_at) c.funded_days = A.daysBetween(c.funded_at, getSettings().timezone);
  const interactions = q.all('SELECT i.*, u.full_name AS user_name FROM interactions i JOIN users u ON u.id = i.user_id WHERE contact_id = ? ORDER BY created_at DESC LIMIT 200', c.id);
  const referred = q.all("SELECT id, name, status FROM contacts WHERE broker_id = ? AND archived = 0", c.id);
  const recs = q.all('SELECT id, summary, eligible_count, created_at FROM recommendations WHERE contact_id = ? ORDER BY created_at DESC LIMIT 20', c.id);
  const broker_eval = c.type === 'broker' ? A.computeBrokerScore(c.id, getSettings()) : null;
  res.json({ contact: c, interactions, referred, recommendations: recs, broker_eval });
}));
app.put('/api/contacts/:id', auth, wrap((req, res) => {
  const c = q.get('SELECT * FROM contacts WHERE id = ?', Number(req.params.id));
  if (!canAccessContact(req, c)) return bad(res, 'غير موجود', 404);
  const b = req.body || {};
  const p = contactPayload({ ...c, ...b });
  if (!p.name) return bad(res, 'الاسم مطلوب');
  const owner = req.user.role === 'admin' && b.owner_id ? Number(b.owner_id) : c.owner_id;
  const nextStatus = p.status || c.status;
  let fundedAt = c.funded_at;
  let notified = c.funded_90_notified || 0;
  if ('funded_at' in b) {
    const rawF = String(b.funded_at || '').trim();
    const newF = /^\d{4}-\d{2}-\d{2}/.test(rawF) ? rawF.slice(0, 10) : null;
    if (newF !== c.funded_at) notified = 0;
    fundedAt = newF;
  }
  if (nextStatus === 'funded' && !fundedAt) { fundedAt = today(); notified = 0; }
  if (nextStatus !== 'funded' && b.status) { notified = 0; }
  const incReason = 'incomplete_reason' in b ? (String(b.incomplete_reason || '').trim() || null) : c.incomplete_reason;
  q.run(`UPDATE contacts SET type=?, name=?, phone=?, company=?, city=?, status=?, broker_id=?, notes=?, next_followup=?, owner_id=?, funded_at=?, funded_90_notified=?, incomplete_reason=?, updated_at=? WHERE id=?`,
    p.type, p.name, p.phone, p.company, p.city, nextStatus, p.broker_id, p.notes, 'next_followup' in b ? p.next_followup : c.next_followup, owner, fundedAt, notified, incReason, nowIso(), c.id);
  if (p.type === 'client' || p.type === 'company' || p.company) {
    recordEstablishment({
      name: p.company || p.name, owner_name: p.company ? p.name : null,
      phone: p.phone, city: p.city, source: 'contact', contact_id: c.id, registered_by: req.user.id,
      incomplete_reason: incReason,
    });
  }
  if (b.status && b.status !== c.status) logActivity(req.user.id, 'status', `${c.name}: تغيير الحالة إلى ${b.status}`);
  res.json({ contact: q.get(`${CONTACT_SELECT} WHERE c.id = ?`, c.id) });
}));
app.delete('/api/contacts/:id', auth, wrap((req, res) => {
  const c = q.get('SELECT * FROM contacts WHERE id = ?', Number(req.params.id));
  if (!canAccessContact(req, c)) return bad(res, 'غير موجود', 404);
  q.run('UPDATE contacts SET archived = 1, updated_at = ? WHERE id = ?', nowIso(), c.id);
  logActivity(req.user.id, 'contact_archive', `أرشفة: ${c.name}`);
  res.json({ ok: true });
}));

const INTER_LABEL = { call: 'اتصال', whatsapp: 'واتساب', meeting: 'اجتماع/زيارة', offer: 'إرسال عرض', docs: 'استلام مستندات', other: 'تواصل' };
const OUTCOME_LABEL = { answered: 'تم الرد', no_answer: 'لم يرد', interested: 'مهتم', not_interested: 'غير مهتم', callback: 'طلب معاودة الاتصال', deal: 'إغلاق صفقة', referral: 'أحال عميلاً' };
app.post('/api/contacts/:id/interactions', auth, express.json({ limit: '8mb' }), wrap((req, res) => {
  const c = q.get('SELECT * FROM contacts WHERE id = ?', Number(req.params.id));
  if (!canAccessContact(req, c)) return bad(res, 'غير موجود', 404);
  const b = req.body || {};
  const s = getSettings();
  const type = INTER_LABEL[b.type] ? b.type : 'call';
  const outcome = OUTCOME_LABEL[b.outcome] ? b.outcome : null;
  let proofFile = null;
  if (b.proof_data) {
    const b64 = String(b.proof_data).includes(',') ? String(b.proof_data).split(',')[1] : String(b.proof_data);
    const buf = Buffer.from(b64, 'base64');
    if (buf.length > 6 * 1024 * 1024) return bad(res, 'حجم صورة الإثبات يجب ألا يتجاوز 6 ميجابايت');
    const ext = path.extname(String(b.proof_name || 'proof.png')).toLowerCase();
    const safeExt = ['.png', '.jpg', '.jpeg', '.webp'].includes(ext) ? ext : '.png';
    proofFile = `proof_${c.id}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${safeExt}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, proofFile), buf);
  } else if (s.require_contact_proof && req.user.role !== 'admin' && (type === 'call' || type === 'whatsapp')) {
    return bad(res, 'يرجى تصوير شاشة المكالمة أو محادثة الواتساب وإرفاقها هنا لإثبات التواصل');
  }
  const at = nowIso();
  q.run('INSERT INTO interactions(contact_id, user_id, type, outcome, notes, proof_file, created_at) VALUES(?, ?, ?, ?, ?, ?, ?)',
    c.id, req.user.id, type, outcome, String(b.notes || '').trim() || null, proofFile, at);
  // تحديث آخر تواصل + الحالة تلقائياً
  let status = b.status || c.status;
  if (!b.status && c.type === 'client') {
    if (type === 'offer') status = 'offer_sent';
    else if (outcome === 'interested' && ['new', 'contacted'].includes(c.status)) status = 'interested';
    else if (outcome === 'not_interested') status = 'lost';
    else if (outcome === 'deal') status = 'funded';
    else if (c.status === 'new' && outcome !== 'no_answer') status = 'contacted';
  }
  const nf = /^\d{4}-\d{2}-\d{2}$/.test(b.next_followup || '') ? b.next_followup : (c.next_followup && c.next_followup <= today() ? null : c.next_followup);
  let fundedAt = c.funded_at;
  let notified = c.funded_90_notified || 0;
  if (status === 'funded' && (c.status !== 'funded' || !fundedAt)) { fundedAt = today(); notified = 0; }
  const incReason = 'incomplete_reason' in b ? (String(b.incomplete_reason || '').trim() || null) : c.incomplete_reason;
  q.run('UPDATE contacts SET last_contact_at = ?, status = ?, next_followup = ?, funded_at = ?, funded_90_notified = ?, incomplete_reason = ?, reengage_notified_at = NULL, updated_at = ? WHERE id = ?', at, status, nf, fundedAt, notified, incReason, at, c.id);
  if (c.type === 'client' || c.type === 'company' || c.company) {
    recordEstablishment({
      name: c.company || c.name, owner_name: c.company ? c.name : null,
      phone: c.phone, city: c.city, source: 'contact', contact_id: c.id, registered_by: c.owner_id,
      incomplete_reason: incReason,
    });
  }
  // إنجاز مهام اليوم المرتبطة بجهة الاتصال
  q.run('UPDATE tasks SET done = 1, done_at = ? WHERE user_id = ? AND contact_id = ? AND date = ? AND done = 0', at, req.user.id, c.id, today());
  logActivity(req.user.id, 'interaction', `${INTER_LABEL[type]}${outcome ? ' (' + OUTCOME_LABEL[outcome] + ')' : ''}${proofFile ? ' [موثّق بصورة ✓]' : ''} — ${c.name}`);
  res.json({ ok: true, contact: q.get(`${CONTACT_SELECT} WHERE c.id = ?`, c.id) });
}));
app.get('/api/interactions/:id/proof', auth, wrap((req, res) => {
  const row = q.get('SELECT i.*, c.owner_id FROM interactions i JOIN contacts c ON c.id = i.contact_id WHERE i.id = ?', Number(req.params.id));
  if (!row || !row.proof_file) return bad(res, 'غير موجود', 404);
  if (req.user.role !== 'admin' && row.owner_id !== req.user.id) return bad(res, 'غير مصرح', 403);
  const full = path.join(UPLOAD_DIR, path.basename(row.proof_file));
  if (!fs.existsSync(full)) return bad(res, 'الصورة غير موجودة على القرص', 404);
  const ext = path.extname(full).toLowerCase();
  res.setHeader('Content-Type', ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png');
  fs.createReadStream(full).pipe(res);
}));

// ---------- استيراد العملاء والوسطاء من صورة (Gemini Vision) أو نص سريع ----------
app.post('/api/contacts/import-smart', auth, express.json({ limit: '10mb' }), wrap(async (req, res) => {
  const b = req.body || {};
  const type = ['client', 'broker', 'company'].includes(b.type) ? b.type : 'client';
  const ownerId = req.user.role === 'admin' && b.owner_id ? Number(b.owner_id) : req.user.id;
  let items = [];

  if (b.image_data) {
    const apiKey = process.env.GEMINI_API_KEY || '';
    if (!apiKey) {
      return res.json({ ok: false, needsManual: true, message: 'لاستخراج الأرقام تلقائياً من الصور أضف GEMINI_API_KEY في إعدادات Vercel — أو الصق الأسماء والأرقام بالأسفل وسيسجلها المرشد فوراً.' });
    }
    try {
      const m = /^data:([^;]+);base64,(.+)$/.exec(String(b.image_data));
      const mimeType = m ? m[1] : 'image/jpeg';
      const b64 = m ? m[2] : String(b.image_data);
      const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [
              { text: 'استخرج جميع الأسماء وأرقام الجوال وأسماء المنشآت/الشركات الظاهرة في هذه الصورة. أعد النتيجة كـ JSON Array فقط بدون أي شرح، بهذا الشكل: [{"name":"الاسم","phone":"05xxxxxxxx","company":"اسم المنشأة إن وجد"}]' },
              { inline_data: { mime_type: mimeType, data: b64 } },
            ],
          }],
        }),
      });
      const data = await r.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const jsonMatch = rawText.match(/\[[\s\S]*\]/);
      if (jsonMatch) items = JSON.parse(jsonMatch[0]);
    } catch (err) {
      console.error('Vision extract error:', err.message);
      return res.json({ ok: false, needsManual: true, message: 'تعذر قراءة الصورة تلقائياً — يمكنك لصق الأسماء والأرقام بالأسفل لتسجيلها فوراً.' });
    }
  } else if (b.text) {
    const lines = String(b.text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    for (const line of lines) {
      const phoneM = line.match(/(?:\+?966|00966|0)?5\d{8}/);
      const phone = phoneM ? phoneM[0].replace(/^(?:\+?966|00966)/, '0') : null;
      const name = line.replace(/(?:\+?966|00966|0)?5\d{8}/g, '').replace(/[-–—:,|]/g, ' ').trim() || phone;
      if (name || phone) items.push({ name, phone, company: type === 'company' ? name : null });
    }
  }

  if (!Array.isArray(items) || !items.length) {
    return res.json({ ok: false, needsManual: true, message: 'لم يتم العثور على أسماء أو أرقام واضحة — جرّب صورة أوضح أو الصق القائمة نصياً.' });
  }

  const added = [];
  const skipped = [];
  const statusVal = type === 'broker' ? 'active' : 'new';
  for (const it of items.slice(0, 60)) {
    const name = String(it.name || it.company || it.phone || '').trim();
    const phone = String(it.phone || '').replace(/[^\d+]/g, '').trim() || null;
    const company = String(it.company || '').trim() || null;
    if (!name && !phone) continue;
    if (phone && q.get('SELECT id FROM contacts WHERE phone = ? AND archived = 0', phone)) {
      skipped.push(name || phone);
      continue;
    }
    const r = q.run(
      'INSERT INTO contacts(owner_id, type, name, phone, company, status, created_by) VALUES(?, ?, ?, ?, ?, ?, ?)',
      ownerId, type, name || phone, phone, company, statusVal, req.user.id,
    );
    if (type === 'client' || type === 'company' || company) {
      recordEstablishment({ name: company || name, owner_name: company ? name : null, phone, source: 'contact', contact_id: r.lastInsertRowid, registered_by: ownerId });
    }
    added.push({ id: r.lastInsertRowid, name: name || phone, phone });
  }
  if (added.length) {
    logActivity(req.user.id, 'contact_import', `استيراد ذكي (${added.length}) ${type === 'broker' ? 'وسطاء' : type === 'company' ? 'منشآت' : 'عملاء'}`);
  }
  res.json({ ok: true, addedCount: added.length, skippedCount: skipped.length, added });
}));

// ---------- تزويد الموظفين بأرقام العملاء والوسطاء من الإدارة (صور / نصوص) ومتابعة التواصل ----------
function normalizeLeadPhone(raw) {
  const western = String(raw || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const digits = western.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (/^9665\d{8}$/.test(digits)) return '0' + digits.slice(3);
  if (/^009665\d{8}$/.test(digits)) return '0' + digits.slice(5);
  if (/^5\d{8}$/.test(digits)) return '0' + digits;
  return digits;
}

app.post('/api/admin/leads/extract', auth, requirePerm('manage_deals'), express.json({ limit: '12mb' }), wrap(async (req, res) => {
  const b = req.body || {};
  let items = [];
  if (b.image_data) {
    const apiKey = process.env.GEMINI_API_KEY || '';
    if (!apiKey) {
      return res.json({ ok: false, fallbackOcr: true, message: 'سيتم استخدام القارئ الضوئي المدمج في المتصفح…' });
    }
    try {
      const m = /^data:([^;]+);base64,(.+)$/.exec(String(b.image_data));
      const mimeType = m ? m[1] : 'image/jpeg';
      const b64 = m ? m[2] : String(b.image_data);
      const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [
              { text: 'استخرج جميع الأسماء وأرقام الجوال (السعودية أو الدولية) وأسماء المنشآت إن وجدت من هذه الصورة. أعد JSON Array فقط بدون أي شرح بهذا الشكل: [{"name":"الاسم","phone":"05xxxxxxxx","company":""}]' },
              { inline_data: { mime_type: mimeType, data: b64 } },
            ],
          }],
        }),
      });
      const data = await r.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const jsonMatch = rawText.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (Array.isArray(parsed)) {
          items = parsed.map((it) => ({
            name: String(it.name || it.company || '').trim(),
            phone: normalizeLeadPhone(it.phone || ''),
            company: String(it.company || '').trim(),
          })).filter((it) => it.name || it.phone);
        }
      }
      return res.json({ ok: true, engine: 'gemini', items });
    } catch (err) {
      console.error('Admin lead extract error:', err.message);
      return res.json({ ok: false, fallbackOcr: true, message: 'سيتم استخدام القارئ الضوئي المدمج…' });
    }
  }
  return res.json({ ok: false, fallbackOcr: true, items: [] });
}));

app.post('/api/admin/leads/send', auth, requirePerm('manage_deals'), express.json({ limit: '4mb' }), wrap((req, res) => {
  const b = req.body || {};
  const type = b.type === 'broker' ? 'broker' : 'client';
  const targetMode = b.target_mode === 'fair' ? 'fair' : 'single';
  const rawItems = Array.isArray(b.items) ? b.items : [];
  const cleanItems = rawItems.map((it) => ({
    name: String(it.name || '').trim(),
    phone: normalizeLeadPhone(it.phone || ''),
    company: String(it.company || '').trim() || null,
    notes: String(it.notes || '').trim() || null,
  })).filter((it) => it.phone || it.name);

  if (!cleanItems.length) return bad(res, 'أضف اسماً أو رقم جوال واحداً على الأقل قبل الإرسال');

  const activeEmps = q.all("SELECT id, full_name FROM users WHERE role = 'employee' AND active = 1 AND COALESCE(approval_status, 'approved') = 'approved' ORDER BY id");
  if (!activeEmps.length) return bad(res, 'لا يوجد موظفون نشطون حالياً لإرسال الأرقام إليهم');

  let targets = [];
  if (targetMode === 'single') {
    const emp = activeEmps.find((u) => u.id === Number(b.target_user_id));
    if (!emp) return bad(res, 'اختر الموظف المستلم أولاً');
    targets = [emp];
  } else {
    targets = activeEmps;
  }

  const labelAr = type === 'broker' ? 'وسطاء' : 'عملاء';
  const batchTitle = String(b.title || `تزويد ${labelAr} (${cleanItems.length})`).trim();
  const batchRes = q.run(
    'INSERT INTO lead_batches(type, title, created_by, target_mode, target_user_id, total_count) VALUES(?, ?, ?, ?, ?, ?)',
    type, batchTitle, req.user.id, targetMode, targetMode === 'single' ? targets[0].id : null, cleanItems.length,
  );
  const batchId = Number(batchRes.lastInsertRowid);

  const statusVal = type === 'broker' ? 'active' : 'new';
  const perEmp = new Map();
  let addedCount = 0;
  let skippedCount = 0;

  cleanItems.slice(0, 150).forEach((it, idx) => {
    const emp = targets[idx % targets.length];
    if (it.phone && q.get('SELECT id FROM contacts WHERE owner_id = ? AND phone = ? AND archived = 0', emp.id, it.phone)) {
      skippedCount++;
      return;
    }
    const name = it.name || it.phone || (type === 'broker' ? 'وسيط جديد' : 'عميل جديد');
    const noteTxt = [it.notes, `تم التزويد من الإدارة (${batchTitle})`].filter(Boolean).join(' — ');
    const r = q.run(
      'INSERT INTO contacts(owner_id, type, name, phone, company, status, notes, supplied_by_admin, batch_id, created_by) VALUES(?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
      emp.id, type, name, it.phone || null, it.company, statusVal, noteTxt, batchId, req.user.id,
    );
    if (type === 'client' && (it.company || it.phone)) {
      recordEstablishment({ name: it.company || name, owner_name: it.company ? name : null, phone: it.phone || null, source: 'contact', contact_id: r.lastInsertRowid, registered_by: emp.id });
    }
    addedCount++;
    const cur = perEmp.get(emp.id) || { id: emp.id, full_name: emp.full_name, count: 0, sample: [] };
    cur.count++;
    if (cur.sample.length < 3) cur.sample.push(`${name}${it.phone ? ` (${it.phone})` : ''}`);
    perEmp.set(emp.id, cur);
  });

  q.run('UPDATE lead_batches SET total_count = ? WHERE id = ?', addedCount, batchId);

  for (const [, info] of perEmp.entries()) {
    const title = `تزويد فوري بـ ${info.count} ${labelAr} جدد من الإدارة`;
    const body = `تمت إضافة ${info.count} ${labelAr} إلى قائمة «${type === 'broker' ? 'وسطائي' : 'عملائي'}» في حسابك فوراً:\n• ${info.sample.join('\n• ')}${info.count > info.sample.length ? `\n… وغيرهم (${info.count - info.sample.length} آخرين)` : ''}\n\nيرجى البدء بالتواصل معهم وتوثيق كل اتصال لتظهر حالتها للإدارة.`;
    const ar = q.run('INSERT INTO announcements(title, body, priority, target_user_id, created_by) VALUES(?, ?, ?, ?, ?)', title, body, 'urgent', info.id, req.user.id);
    const ann = q.get('SELECT a.*, u.full_name AS author_name FROM announcements a LEFT JOIN users u ON u.id = a.created_by WHERE a.id = ?', ar.lastInsertRowid);
    if (ann) broadcastAnnouncement(ann);
  }

  if (addedCount) {
    const empSummary = [...perEmp.values()].map((e) => `${e.full_name} (${e.count})`).join('، ');
    logActivity(req.user.id, 'lead_supply', `تزويد ${labelAr} (${addedCount}): ${empSummary}`);
  }
  res.json({ ok: true, batchId, addedCount, skippedCount, perEmployee: [...perEmp.values()] });
}));

app.get('/api/admin/leads', auth, requirePerm('manage_deals'), wrap((req, res) => {
  const rows = q.all(`
    SELECT c.id, c.owner_id, c.type, c.name, c.phone, c.company, c.status, c.notes, c.last_contact_at, c.created_at, c.batch_id,
      u.full_name AS owner_name,
      (SELECT COUNT(*) FROM interactions i WHERE i.contact_id = c.id) AS interaction_count,
      (SELECT i.type FROM interactions i WHERE i.contact_id = c.id ORDER BY i.created_at DESC LIMIT 1) AS last_interaction_type,
      (SELECT i.outcome FROM interactions i WHERE i.contact_id = c.id ORDER BY i.created_at DESC LIMIT 1) AS last_interaction_outcome,
      (SELECT i.notes FROM interactions i WHERE i.contact_id = c.id ORDER BY i.created_at DESC LIMIT 1) AS last_interaction_notes,
      (SELECT i.id FROM interactions i WHERE i.contact_id = c.id AND i.proof_file IS NOT NULL ORDER BY i.created_at DESC LIMIT 1) AS last_proof_id
    FROM contacts c
    LEFT JOIN users u ON u.id = c.owner_id
    WHERE c.supplied_by_admin = 1 AND c.archived = 0
    ORDER BY c.created_at DESC
    LIMIT 400
  `).map((r) => {
    const contacted = !!(r.last_contact_at || Number(r.interaction_count) > 0);
    const hoursWaiting = contacted ? 0 : Math.max(0, Math.round((Date.now() - new Date(r.created_at).getTime()) / 36e5));
    return { ...r, contacted, hours_waiting: hoursWaiting };
  });

  const emps = q.all("SELECT id, full_name FROM users WHERE role = 'employee' AND active = 1 AND COALESCE(approval_status, 'approved') = 'approved' ORDER BY full_name");
  const empMap = new Map(emps.map((e) => [e.id, { id: e.id, full_name: e.full_name, total: 0, clients: 0, brokers: 0, contacted: 0, notContacted: 0 }]));
  for (const r of rows) {
    if (!empMap.has(r.owner_id)) empMap.set(r.owner_id, { id: r.owner_id, full_name: r.owner_name || 'موظف', total: 0, clients: 0, brokers: 0, contacted: 0, notContacted: 0 });
    const e = empMap.get(r.owner_id);
    e.total++;
    if (r.type === 'broker') e.brokers++; else e.clients++;
    if (r.contacted) e.contacted++; else e.notContacted++;
  }
  const byEmployee = [...empMap.values()].map((e) => ({ ...e, rate: e.total ? Math.round((e.contacted / e.total) * 100) : 0 }));
  const total = rows.length;
  const contacted = rows.filter((r) => r.contacted).length;
  const summary = {
    total,
    clients: rows.filter((r) => r.type !== 'broker').length,
    brokers: rows.filter((r) => r.type === 'broker').length,
    contacted,
    notContacted: total - contacted,
    contactRate: total ? Math.round((contacted / total) * 100) : 0,
  };
  const batches = q.all(`
    SELECT b.*, u.full_name AS target_name
    FROM lead_batches b
    LEFT JOIN users u ON u.id = b.target_user_id
    ORDER BY b.created_at DESC LIMIT 20
  `);
  res.json({ summary, byEmployee, employees: emps, batches, rows });
}));

app.post('/api/admin/leads/:id/reassign', auth, requirePerm('manage_deals'), wrap((req, res) => {
  const id = Number(req.params.id);
  const newOwnerId = Number(req.body?.owner_id);
  const c = q.get('SELECT * FROM contacts WHERE id = ? AND supplied_by_admin = 1', id);
  if (!c) return res.status(404).json({ error: 'السجل غير موجود' });
  const emp = q.get("SELECT id, full_name FROM users WHERE id = ? AND role = 'employee' AND active = 1", newOwnerId);
  if (!emp) return bad(res, 'اختر موظفاً نشطاً');
  q.run("UPDATE contacts SET owner_id = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?", emp.id, id);
  const labelAr = c.type === 'broker' ? 'وسيط' : 'عميل';
  const ar = q.run('INSERT INTO announcements(title, body, priority, target_user_id, created_by) VALUES(?, ?, ?, ?, ?)',
    `تم تحويل ${labelAr} إليك: ${c.name}`,
    `حولت الإدارة إليك ${labelAr}: ${c.name}${c.phone ? ` (${c.phone})` : ''}. يرجى التواصل معه وتوثيق الاتصال.`,
    'urgent', emp.id, req.user.id,
  );
  const ann = q.get('SELECT a.*, u.full_name AS author_name FROM announcements a LEFT JOIN users u ON u.id = a.created_by WHERE a.id = ?', ar.lastInsertRowid);
  if (ann) broadcastAnnouncement(ann);
  logActivity(req.user.id, 'lead_reassign', `تحويل ${labelAr} (${c.name}) إلى ${emp.full_name}`);
  res.json({ ok: true });
}));

// ---------- المهام اليومية ----------
app.get('/api/tasks', auth, (req, res) => {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : today();
  const uid = req.user.role === 'admin' && req.query.user ? Number(req.query.user) : req.user.id;
  res.json({ date: d, rows: q.all('SELECT t.*, c.name AS contact_name, c.phone AS contact_phone FROM tasks t LEFT JOIN contacts c ON c.id = t.contact_id WHERE t.user_id = ? AND t.date = ? ORDER BY t.done, t.id', uid, d) });
});
app.post('/api/tasks', auth, wrap((req, res) => {
  const b = req.body || {};
  const title = String(b.title || '').trim();
  if (!title) return bad(res, 'اكتب المهمة');
  const d = /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : today();
  const contactId = Number(b.contact_id) || null;
  if (contactId && q.get('SELECT id FROM tasks WHERE user_id = ? AND date = ? AND contact_id = ? AND done = 0', req.user.id, d, contactId)) return bad(res, 'هذه المهمة موجودة في خطتك');
  const r = q.run('INSERT INTO tasks(user_id, date, title, contact_id, source) VALUES(?, ?, ?, ?, ?)', req.user.id, d, title, contactId, b.source || 'manual');
  res.json({ task: q.get('SELECT * FROM tasks WHERE id = ?', r.lastInsertRowid) });
}));
app.put('/api/tasks/:id', auth, wrap((req, res) => {
  const t = q.get('SELECT * FROM tasks WHERE id = ? AND user_id = ?', Number(req.params.id), req.user.id);
  if (!t) return bad(res, 'غير موجود', 404);
  const done = req.body.done !== undefined ? (req.body.done ? 1 : 0) : t.done;
  q.run('UPDATE tasks SET done = ?, done_at = ?, title = ? WHERE id = ?', done, done ? nowIso() : null, String(req.body.title || t.title), t.id);
  if (done && !t.done) logActivity(req.user.id, 'task_done', `إنجاز مهمة: ${t.title}`);
  res.json({ ok: true });
}));
app.delete('/api/tasks/:id', auth, (req, res) => { q.run('DELETE FROM tasks WHERE id = ? AND user_id = ?', Number(req.params.id), req.user.id); res.json({ ok: true }); });

// ---------- التقرير اليومي ----------
app.get('/api/reports/today', auth, (req, res) => {
  const d = today();
  const s = getSettings();
  const report = q.get('SELECT * FROM reports WHERE user_id = ? AND date = ?', req.user.id, d);
  const from = A.dayStartIso(d, s.timezone);
  const log = q.all(`SELECT i.type, i.outcome, i.notes, i.created_at, c.name, c.type AS ctype FROM interactions i JOIN contacts c ON c.id = i.contact_id
    WHERE i.user_id = ? AND i.created_at >= ? ORDER BY i.created_at`, req.user.id, from);
  res.json({ date: d, report, stats: A.dayStats(req.user.id, d, s), log });
});
app.post('/api/reports', auth, wrap((req, res) => {
  const b = req.body || {};
  const d = today();
  const s = getSettings();
  const stats = JSON.stringify(A.dayStats(req.user.id, d, s));
  q.run(`INSERT INTO reports(user_id, date, done_text, plan_text, challenges, stats_json) VALUES(?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, date) DO UPDATE SET done_text = excluded.done_text, plan_text = excluded.plan_text, challenges = excluded.challenges, stats_json = excluded.stats_json, updated_at = ?`,
    req.user.id, d, b.done_text || '', b.plan_text || '', b.challenges || '', stats, nowIso());
  // تحويل خطة الغد إلى مهام
  if (b.plan_to_tasks && b.plan_text) {
    const tomorrow = A.addDays(d, 1);
    for (const line of String(b.plan_text).split('\n').map((l) => l.replace(/^[\s\-•*\d.)]+/, '').trim()).filter(Boolean).slice(0, 15)) {
      if (!q.get('SELECT id FROM tasks WHERE user_id = ? AND date = ? AND title = ?', req.user.id, tomorrow, line)) {
        q.run("INSERT INTO tasks(user_id, date, title, source) VALUES(?, ?, ?, 'plan')", req.user.id, tomorrow, line);
      }
    }
  }
  logActivity(req.user.id, 'report', 'كتابة التقرير اليومي');
  res.json({ ok: true });
}));
app.get('/api/reports/mine', auth, (req, res) => {
  res.json({ rows: q.all('SELECT * FROM reports WHERE user_id = ? ORDER BY date DESC LIMIT 30', req.user.id) });
});

// ---------- محرك التعبئة التلقائية للتقرير اليومي ----------
app.get('/api/daily/auto-draft', auth, wrap((req, res) => {
  const d = today();
  const s = getSettings();
  const from = A.dayStartIso(d, s.timezone);
  const st = A.dayStats(req.user.id, d, s);
  const log = q.all(`SELECT i.type, i.outcome, c.name, c.company, c.type AS ctype FROM interactions i JOIN contacts c ON c.id = i.contact_id WHERE i.user_id = ? AND i.created_at >= ? ORDER BY i.created_at`, req.user.id, from);
  const newCons = q.all('SELECT name, company, type FROM contacts WHERE owner_id = ? AND created_at >= ?', req.user.id, from);
  const doneTasks = q.all('SELECT title FROM tasks WHERE user_id = ? AND date = ? AND done = 1', req.user.id, d);
  const completedToday = q.all("SELECT company, client_name FROM deals WHERE assigned_to = ? AND status = 'completed' AND completed_at >= ?", req.user.id, from);
  const acceptedToday = q.all('SELECT company, client_name FROM deals WHERE assigned_to = ? AND accepted_at >= ?', req.user.id, from);

  const doneLines = [];
  doneLines.push(`• إجمالي التواصل اليوم: ${st.touches} تواصل (مكالمات: ${st.calls} · عروض تمويل: ${st.offers}).`);
  if (newCons.length) doneLines.push(`• إضافة (${newCons.length}) منشأة/جهة جديدة: ${newCons.slice(0, 5).map((c) => c.company || c.name).join('، ')}.`);
  if (acceptedToday.length) doneLines.push(`• استلام (${acceptedToday.length}) معاملة جديدة: ${acceptedToday.slice(0, 4).map((x) => x.company || x.client_name).join('، ')}.`);
  if (completedToday.length) doneLines.push(`• إكمال وتقديم (${completedToday.length}) معاملة للجهة التمويلية: ${completedToday.map((x) => x.company || x.client_name).join('، ')}.`);
  if (doneTasks.length) doneLines.push(`• المهام المنجزة (${doneTasks.length}): ${doneTasks.slice(0, 5).map((t) => t.title).join(' | ')}.`);
  if (log.length) {
    const names = [...new Set(log.map((x) => x.company || x.name))].slice(0, 6);
    doneLines.push(`• أبرز العملاء والوسطاء الذين تم التواصل معهم: ${names.join('، ')}.`);
  }

  const planLines = [];
  const openDeals = q.all("SELECT company, client_name, status FROM deals WHERE assigned_to = ? AND status IN ('pending_accept','in_progress') ORDER BY deadline_at ASC LIMIT 4", req.user.id);
  for (const dl of openDeals) {
    planLines.push(`متابعة واستكمال معاملة ${dl.company || dl.client_name}`);
  }
  const staleBrokers = q.all("SELECT name, company FROM contacts WHERE owner_id = ? AND type = 'broker' AND archived = 0 ORDER BY COALESCE(last_contact_at, '1970-01-01') ASC LIMIT 2", req.user.id);
  for (const b of staleBrokers) {
    planLines.push(`التواصل مع الوسيط ${b.name}${b.company ? ` (${b.company})` : ''} لمتابعة المنشآت الجديدة`);
  }
  planLines.push(`تحقيق تارجت التواصل اليومي (${s.daily_call_target || 15} تواصل) ونشر إعلان تمويلي`);

  res.json({ done_text: doneLines.join('\n'), plan_text: planLines.join('\n') });
}));

// ---------- محرك "العميل التالي فوراً" (قائمة التواصل السريع حسب الأولوية) ----------
app.get('/api/next-leads', auth, wrap((req, res) => {
  const s = getSettings();
  const tz = s.timezone || 'Asia/Riyadh';
  const d = today();
  const bDays = Number(s.broker_followup_days) || 3;
  const cDays = Number(s.client_followup_days) || 2;
  const oDays = Number(s.offer_followup_days) || 2;
  const rows = q.all("SELECT * FROM contacts WHERE owner_id = ? AND archived = 0 AND status NOT IN ('funded','rejected','lost','inactive') ORDER BY COALESCE(last_contact_at, created_at) ASC LIMIT 60", req.user.id);
  const scored = rows.map((c) => {
    const gap = A.daysBetween(c.last_contact_at || c.created_at, tz);
    let priority = 50;
    let reason = `آخر تواصل منذ ${gap} يوم`;
    let script = `السلام عليكم أستاذ ${c.name}، معك ${req.user.full_name} من جنان برو للحلول التمويلية، حبيت أتابع معك بخصوص تمويل ${c.company || 'منشأتكم'} — متى يناسبك نتواصل لدقائق؟`;
    if (c.type === 'broker' && gap >= bDays) {
      priority = 100 + gap;
      reason = `وسيط لم يُتواصل معه منذ ${gap} أيام ⚠️`;
      script = `السلام عليكم أستاذ ${c.name}، بشرني عنك؟ معك ${req.user.full_name} من جنان برو، حبيت أطمّن عليك وأذكرك إن عندنا عروض تمويل سريعة للمنشآت (نقاط بيع وإقرارات) — إذا عندك منشأة جاهزة أرسلها لي ونخدمها فوراً.`;
    } else if (c.status === 'offer_sent' && gap >= oDays) {
      priority = 90 + gap;
      reason = `تم إرسال عرض منذ ${gap} أيام ولم يُتابع`;
      script = `السلام عليكم أستاذ ${c.name}، معك ${req.user.full_name} من جنان برو، بخصوص عرض التمويل المرسل لـ ${c.company || 'منشأتكم'} — هل عندك أي استفسار أو نبدأ برفع الطلب اليوم؟`;
    } else if (c.next_followup && c.next_followup <= d) {
      priority = 85;
      reason = `موعد متابعة مستحق (${c.next_followup})`;
    } else if (!c.last_contact_at) {
      priority = 80;
      reason = 'عميل جديد لم يُتواصل معه بعد';
      script = `السلام عليكم أستاذ ${c.name}، معك ${req.user.full_name} من شركة جنان برو للاستشارات التمويلية، يسعدنا دراسة أهلية ${c.company || 'منشأتكم'} وترشيح أفضل جهة تمويلية بأقل فائدة ممكنة.`;
    } else if (gap >= cDays) {
      priority = 65 + gap;
      reason = `عميل متأخر عن المتابعة (${gap} أيام)`;
    }
    return {
      id: c.id, name: c.name, company: c.company, phone: c.phone, type: c.type, status: c.status,
      days_since: gap, priority, reason, suggested_wa: script,
    };
  }).sort((a, b) => b.priority - a.priority).slice(0, 15);
  res.json({ rows: scored });
}));

// ---------- محرك التحفيز ومستوى الأداء وترتيب الموظف (أولوية الـ 15 يوماً) ----------
app.get('/api/me/rank', auth, wrap((req, res) => {
  const s = getSettings();
  const emps = q.all("SELECT id, full_name FROM users WHERE role = 'employee' AND active = 1 AND approval_status = 'approved'");
  const board = emps.map((e) => ({ id: e.id, score: A.computeComprehensiveScore(e.id, 15, s).totalScore }))
    .sort((a, b) => b.score - a.score);
  const myComp = A.computeComprehensiveScore(req.user.id, 15, s);
  const myIdx = board.findIndex((x) => x.id === req.user.id);
  const rank = myIdx >= 0 ? myIdx + 1 : 1;
  const topScore = board[0]?.score || myComp.totalScore;
  const tier = myComp.totalScore >= 85 ? '💎 نجم الفريق'
    : myComp.totalScore >= 70 ? '🥇 مستوى ذهبي'
      : myComp.totalScore >= 50 ? '🥈 مستوى فضي'
        : '🥉 مستوى برونزي';
  res.json({
    score_15d: myComp.totalScore,
    grade_15d: myComp.grade,
    tier,
    rank,
    total_emps: Math.max(1, board.length),
    points_to_first: Math.max(0, topScore - myComp.totalScore),
    distribution: Deals.getDistributionStatus(),
  });
}));

// ---------- محرك التارجت الشهري (3 طلبات شهرياً + إنذار خطر الاستبعاد بعد 3 أشهر متتالية) ----------
function computeMonthlyTargetStatus(userId, userCreatedAt, monthlyGoal = 3) {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth(); // 0-indexed
  const ymKey = (yr, mo) => `${yr}-${String(mo + 1).padStart(2, '0')}`;
  const currentMonth = ymKey(y, m);
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const daysLeftInMonth = Math.max(0, daysInMonth - now.getUTCDate());
  const createdYm = userCreatedAt ? String(userCreatedAt).slice(0, 7) : '1970-01';

  const countSubmittedInMonth = (ym) => {
    const r = q.get(
      "SELECT COUNT(*) AS n FROM deals WHERE assigned_to = ? AND status = 'completed' AND substr(COALESCE(completed_at, created_at), 1, 7) = ?",
      userId, ym,
    );
    return Number(r?.n || 0);
  };

  const currentCount = countSubmittedInMonth(currentMonth);
  const pastMonths = [];
  for (let i = 1; i <= 3; i++) {
    const dt = new Date(Date.UTC(y, m - i, 1));
    const ym = ymKey(dt.getUTCFullYear(), dt.getUTCMonth());
    const eligible = createdYm <= ym;
    const count = eligible ? countSubmittedInMonth(ym) : 0;
    pastMonths.push({ month: ym, count, eligible, met: !eligible || count >= monthlyGoal });
  }

  let consecutiveMissed = 0;
  for (const pm of pastMonths) {
    if (pm.eligible && pm.count < monthlyGoal) consecutiveMissed += 1;
    else break;
  }

  const remaining = Math.max(0, monthlyGoal - currentCount);
  let riskLevel = 'daily_reminder';
  let alertTitle = `🎯 تذكير التارجت الشهري: ${currentCount} / ${monthlyGoal} طلبات`;
  let alertBody = `الهدف الشهري المستهدف لكل موظف هو تقديم ${monthlyGoal} طلبات على الأقل شهرياً — متبقي لك ${remaining} ${remaining === 1 ? 'طلب' : 'طلبات'} خلال ${daysLeftInMonth} يوم.`;

  if (consecutiveMissed >= 3) {
    riskLevel = 'termination_risk';
    alertTitle = '🚨 تنبيه خطر استبعاد — لم تحقق التارجت لمدة 3 أشهر متتالية!';
    alertBody = `لم تحقق الهدف الشهري المستهدف (${monthlyGoal} طلبات شهرياً) لـ 3 أشهر متتالية (${pastMonths.map((p) => `${p.month}: ${p.count}/${monthlyGoal}`).join(' · ')}). استمرار عدم تحقيق التارجت يعرّضك للاستبعاد والاستغناء عن خدماتك — ارفع إنتاجيتك فوراً وتواصل مع الإدارة.`;
  } else if (consecutiveMissed === 2) {
    riskLevel = 'warning_2m';
    alertTitle = `⚠️ إنذار مبكر: لم تحقق التارجت لشهرين متتاليين (${currentCount}/${monthlyGoal} هذا الشهر)`;
    alertBody = `تبقّى لك ${remaining} ${remaining === 1 ? 'طلب' : 'طلبات'} هذا الشهر لتحقيق التارجت (${monthlyGoal} طلبات) وتفادي دخول منطقة خطر الاستبعاد (3 أشهر).`;
  } else if (currentCount >= monthlyGoal) {
    riskLevel = 'achieved';
    alertTitle = `✅ بطل! حققت التارجت الشهري (${currentCount} / ${monthlyGoal} طلبات)`;
    alertBody = `أداء ممتاز هذا الشهر — استمر في تقديم المعاملات لرفع تقييمك وأولوية توزيع المعاملات الجديدة.`;
  }

  return {
    goal: monthlyGoal,
    currentMonth,
    currentCount,
    remaining,
    daysLeftInMonth,
    pastMonths,
    consecutiveMissed,
    riskLevel,
    alertTitle,
    alertBody,
  };
}

function computeEmployeeDealBreakdown(userId) {
  const rows = q.all('SELECT status, details_json FROM deals WHERE assigned_to = ?', userId);
  const stages = {
    submitted: 0, received: 0, missing_docs: 0, approved: 0,
    funded: 0, disbursed: 0, transferred: 0, rejected: 0, cancelled: 0,
  };
  let pending = 0, in_progress = 0, completed = 0, cancelled = 0;
  let totalFundedAmount = 0, totalCommission = 0;
  for (const r of rows) {
    if (r.status === 'pending_accept') pending++;
    else if (r.status === 'in_progress') in_progress++;
    else if (r.status === 'completed') completed++;
    else if (r.status === 'cancelled') cancelled++;
    let det = {};
    try { det = r.details_json ? JSON.parse(r.details_json) : {}; } catch { det = {}; }
    const st = det.funding_stage || (r.status === 'cancelled' ? 'cancelled' : r.status === 'completed' ? 'submitted' : '');
    if (st && Object.prototype.hasOwnProperty.call(stages, st)) stages[st]++;
    if (['approved', 'funded', 'disbursed', 'transferred'].includes(st)) {
      if (Number(det.approved_amount) > 0) totalFundedAmount += Number(det.approved_amount);
      if (Number(det.commission_amount) > 0) totalCommission += Number(det.commission_amount);
    }
  }
  return {
    pending, in_progress, completed, cancelled,
    total: pending + in_progress + completed,
    stages,
    total_funded_amount: Math.round(totalFundedAmount),
    total_commission: Math.round(totalCommission),
  };
}

// ---------- المرشد ----------
app.get('/api/assistant', auth, wrap((req, res) => {
  const s = getSettings();
  const d = today();
  if (req.user.role !== 'admin') {
    const existingTasks = q.get('SELECT COUNT(*) n FROM tasks WHERE user_id = ? AND date = ?', req.user.id, d).n;
    if (!existingTasks) A.generateDailyTasks(req.user.id, s);
  }
  const { alerts, stats } = A.computeAlerts(req.user.id, s);
  const evaluation = A.computeEvaluation(req.user.id, d, s);
  const briefing = A.computeRobotBriefing(req.user.id, req.user.full_name, s);
  const monthlyTarget = computeMonthlyTargetStatus(req.user.id, req.user.created_at, 3);
  const dealBreakdown = computeEmployeeDealBreakdown(req.user.id);
  const tasks = q.all('SELECT t.*, c.name AS contact_name FROM tasks t LEFT JOIN contacts c ON c.id = t.contact_id WHERE t.user_id = ? AND t.date = ? ORDER BY t.done, t.id', req.user.id, d);
  const pipeline = q.all("SELECT status, COUNT(*) n FROM contacts WHERE owner_id = ? AND type = 'client' AND archived = 0 GROUP BY status", req.user.id);
  const counts = q.all('SELECT type, COUNT(*) n FROM contacts WHERE owner_id = ? AND archived = 0 GROUP BY type', req.user.id);
  const week = [];
  for (let i = 6; i >= 0; i--) { const day = A.addDays(d, -i); week.push({ date: day, ...A.dayStats(req.user.id, day, s) }); }
  const idea = A.ideaOfDay(req.user.id, 0);
  const idea2 = A.ideaOfDay(req.user.id, 1);
  res.json({
    alerts, stats, evaluation, briefing, monthlyTarget, dealBreakdown, tasks, pipeline, counts, week,
    tip: A.tipOfDay(req.user.id), tip2: A.tipOfDay(req.user.id, 11), idea, idea2,
    adTemplates: A.AD_TEMPLATES,
    coachTopics: A.COACH_QA.map(({ id, title }) => ({ id, title })),
    hour: A.tzHour(new Date(), s.timezone),
  });
}));
app.post('/api/assistant/generate-tasks', auth, wrap((req, res) => {
  const s = getSettings();
  const created = A.generateDailyTasks(req.user.id, s);
  res.json({ ok: true, createdCount: created.length, created });
}));
app.post('/api/assistant/ask', auth, wrap((req, res) => {
  const s = getSettings();
  const answer = A.askMentor(req.body?.question || '', req.user.id, s);
  res.json({ answer });
}));

// ---------- محادثة الذكاء الاصطناعي الحقيقية (Gemini AI) + مشرف تنفيذي فوري ----------
app.post('/api/ai/chat', auth, wrap(async (req, res) => {
  const s = getSettings();
  const message = String(req.body?.message || '').trim();
  const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
  if (!message) return bad(res, 'اكتب سؤالك أو طلبك للمرشد الذكي');
  const d = today();
  const timeNow = new Intl.DateTimeFormat('ar-SA', { timeZone: s.timezone || 'Asia/Riyadh', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date());
  const isAdmin = req.user.role === 'admin';
  const qNorm = A.normAr(message);

  // 1. أوامر تنفيذية حقيقية للمدير (تُنفَّذ فوراً في قاعدة البيانات)
  if (isAdmin) {
    // (أ) اعتماد جميع طلبات التسجيل المعلقة
    if (/(اعتمد|وافق|قبل|فعل).*(كل|جميع).*(الطلبات|المعلق|الموظفين)/.test(qNorm)) {
      const pend = q.all("SELECT * FROM users WHERE role = 'employee' AND approval_status = 'pending'");
      if (!pend.length) {
        return res.json({ reply: 'لا توجد حالياً أي طلبات تسجيل معلقة بانتظار الاعتماد ✓', aiPowered: false });
      }
      for (const u of pend) {
        q.run("UPDATE users SET approval_status = 'approved', active = 1 WHERE id = ?", u.id);
        const uname = String(u.username || '').toLowerCase();
        for (const k of loginAttempts.keys()) { if (k.endsWith(`|${uname}`)) loginAttempts.delete(k); }
        logActivity(req.user.id, 'user_approve', `الموافقة على تسجيل عبر المشرف الذكي: ${u.full_name}`);
      }
      return res.json({
        reply: `تم اعتماد وتفعيل جميع الطلبات المعلقة (${pend.length}) بنجاح ✓:\n${pend.map((u) => `• ${u.full_name} (@${u.username})`).join('\n')}\n\nيمكنهم الآن تسجيل الدخول إلى صفحاتهم فوراً.`,
        aiPowered: false,
        actionExecuted: true,
      });
    }

    // (ب) اعتماد أو تفعيل موظف محدد
    if (/^(اعتمد|وافق|فعل|نشط|اقبل)\b/.test(qNorm) || /(اعتمد حساب|وافق علي تسجيل|فعل حساب)/.test(qNorm)) {
      const target = A.findMentionedEmployee(qNorm, history);
      if (target) {
        q.run("UPDATE users SET approval_status = 'approved', active = 1 WHERE id = ?", target.id);
        const uname = String(target.username || '').toLowerCase();
        for (const k of loginAttempts.keys()) { if (k.endsWith(`|${uname}`)) loginAttempts.delete(k); }
        logActivity(req.user.id, 'user_approve', `اعتماد وتفعيل عبر المشرف الذكي: ${target.full_name}`);
        return res.json({
          reply: `تم اعتماد وتفعيل حساب الموظف «${target.full_name}» (@${target.username}) بنجاح ✓\nيستطيع الآن تسجيل الدخول إلى صفحته مباشرة.`,
          aiPowered: false,
          actionExecuted: true,
        });
      }
    }

    // (ج) إيقاف حساب موظف محدد
    if (/^(اوقف|وقف|عطل|احظر)\b/.test(qNorm) || /(اوقف حساب|وقف حساب)/.test(qNorm)) {
      const target = A.findMentionedEmployee(qNorm, history);
      if (target) {
        q.run('UPDATE users SET active = 0 WHERE id = ?', target.id);
        q.run('DELETE FROM sessions WHERE user_id = ?', target.id);
        logActivity(req.user.id, 'user_suspend', `إيقاف حساب عبر المشرف الذكي: ${target.full_name}`);
        return res.json({
          reply: `تم إيقاف حساب الموظف «${target.full_name}» (@${target.username}) وإنهاء جلساته النشطة بنجاح.`,
          aiPowered: false,
          actionExecuted: true,
        });
      }
    }

    // (د) إرسال تعميم فوري للجميع أو تنبيه/ملاحظة لموظف محدد
    const isBroadcast = /(ارسل تعميم|تعميم للجميع|عمم علي الفريق|عمم للفريق|رساله للفريق)/.test(qNorm);
    const isDirectNote = /(نبه|ذكر|وجه|ارسل ملاحظه|ارسل رساله|بلغ)/.test(qNorm);
    if (isBroadcast || isDirectNote) {
      const target = isBroadcast ? null : A.findMentionedEmployee(qNorm, history);
      if (isBroadcast || target) {
        const colonIdx = message.search(/[:：]/);
        let noteBody = colonIdx >= 0 ? message.slice(colonIdx + 1).trim() : '';
        if (!noteBody) {
          noteBody = message
            .replace(/^(أرسل|ارسل|نبّه|نبه|ذكّر|ذكر|وجّه|وجه|بلّغ|بلغ|عمم)\s*(تعميماً|تعميم|ملاحظة|رسالة|للجميع|على الفريق|للفريق)?/u, '')
            .trim();
          if (target) {
            noteBody = noteBody.replace(new RegExp(`(لـ?|إلى|الى|للموظف)?\\s*${target.full_name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u'), '').trim();
          }
        }
        if (noteBody.length >= 4) {
          const title = target ? `توجيه من المدير — ${target.full_name}` : 'تعميم إداري عاجل من المدير';
          const r = q.run(
            "INSERT INTO announcements(title, body, priority, target_user_id, created_by) VALUES(?, ?, 'urgent', ?, ?)",
            title, noteBody, target ? target.id : null, req.user.id,
          );
          const ann = q.get('SELECT a.*, u.full_name AS author_name FROM announcements a LEFT JOIN users u ON u.id = a.created_by WHERE a.id = ?', r.lastInsertRowid);
          if (ann) pushAnnouncement(ann);
          logActivity(req.user.id, 'announcement_send', `${target ? `تنبيه لـ ${target.full_name}` : 'تعميم للجميع'}: ${noteBody.slice(0, 80)}`);
          return res.json({
            reply: target
              ? `تم إرسال التوجيه الفوري إلى «${target.full_name}» بنجاح ✓\n• نص الرسالة: ${noteBody}`
              : `تم إرسال التعميم الفوري لجميع الموظفين بنجاح ✓\n• نص التعميم: ${noteBody}`,
            aiPowered: false,
            actionExecuted: true,
          });
        }
      }
    }
  }

  // 1.5 أوامر تنفيذية حقيقية للموظف (إنشاء مهام اليوم تلقائياً أو إضافة مهمة مخصصة)
  if (!isAdmin) {
    if (/(اعطني مهام|عطني مهام|جهز مهام|انشئ مهام|اضف مهامي|رتب مهام|مهام اليوم)/.test(qNorm)) {
      const existing = q.all('SELECT title FROM tasks WHERE user_id = ? AND date = ?', req.user.id, d).map((t) => t.title);
      const existsSet = new Set(existing);
      const created = [];
      const addTask = (title, contactId = null) => {
        if (!title || existsSet.has(title)) return;
        q.run("INSERT INTO tasks(user_id, date, title, contact_id, source) VALUES(?, ?, ?, ?, 'ai')", req.user.id, d, title, contactId);
        existsSet.add(title);
        created.push(title);
      };

      // 1. مهام للطلبات غير المكتملة
      const openDeals = q.all("SELECT * FROM deals WHERE assigned_to = ? AND status IN ('pending_accept','in_progress') ORDER BY deadline_at ASC LIMIT 3", req.user.id);
      for (const dl of openDeals) {
        const label = dl.company || dl.client_name || dl.phone;
        if (dl.status === 'pending_accept') addTask(`استلام معاملة "${label}" والتواصل مع العميل فوراً`, dl.contact_id || null);
        else {
          const m = A.getDealMissingDocs(dl);
          addTask(m.missing.length ? `استكمال نواقص معاملة "${label}": ${m.missing.slice(0, 2).join('، ')}` : `مراجعة ورفع معاملة "${label}" للجهة التمويلية`, dl.contact_id || null);
        }
      }
      // 2. مهمة للوسيط الأقدم تواصلاً
      const staleBroker = q.get("SELECT id, name, company FROM contacts WHERE owner_id = ? AND type = 'broker' AND archived = 0 ORDER BY COALESCE(last_contact_at, '1970-01-01') ASC LIMIT 1", req.user.id);
      if (staleBroker) addTask(`التواصل مع الوسيط ${staleBroker.name}${staleBroker.company ? ` (${staleBroker.company})` : ''} وطلب منشآت جديدة`, staleBroker.id);

      // 3. مهمة نشر إعلان تسويقي
      addTask('نشر إعلان تمويلي اليوم على واتساب ومجموعات المنشآت لجذب عملاء جدد');

      // 4. مهمة التارجت اليومي
      const st = A.dayStats(req.user.id, d, s);
      const remT = Math.max(0, st.target - st.touches);
      if (remT > 0) addTask(`إنجاز ${Math.min(5, remT)} مكالمات سريعة للوصول إلى تارجت اليوم (${st.touches}/${st.target})`);

      const allToday = q.all('SELECT title, done FROM tasks WHERE user_id = ? AND date = ? ORDER BY done ASC, id ASC', req.user.id, d);
      return res.json({
        reply: created.length
          ? `جهّزت وأضفت لك ${created.length} مهام عملية إلى جدول يومك (${d}) ✓:\n${created.map((t, i) => `${i + 1}. ${t}`).join('\n')}\n\nأنت أفضل يا ${req.user.full_name.split(/\s+/)[0]} — ابدأ بأول مهمة الآن وعلّم عليها فور إنجازها في صفحة «رفع التقرير اليومي»!`
          : `جدول مهامك اليوم جاهز ومحدّث بالفعل (${allToday.length} مهام):\n${allToday.map((t, i) => `${i + 1}. ${t.done ? '✓ ' : ''}${t.title}`).join('\n')}`,
        aiPowered: false,
        actionExecuted: created.length > 0,
      });
    }

    if (/^(اضف مهمه|سجل مهمه|ذكرني ب|مهمه جديده)/.test(qNorm)) {
      const taskTitle = message.replace(/^(أضف مهمة|اضف مهمة|اضف مهمه|سجل مهمة|سجل مهمه|ذكّرني بـ?|ذكرني بـ?|مهمة جديدة|مهمه جديده)\s*[:：]?\s*/u, '').trim();
      if (taskTitle.length >= 3) {
        q.run("INSERT INTO tasks(user_id, date, title, source) VALUES(?, ?, ?, 'ai')", req.user.id, d, taskTitle);
        return res.json({
          reply: `تمت إضافة المهمة إلى جدولك اليومي (${d}) بنجاح ✓:\n• ${taskTitle}`,
          aiPowered: false,
          actionExecuted: true,
        });
      }
    }
  }

  // سياق الجهات التمويلية الحي من قاعدة البيانات (يتحدث فوراً مع أي تعديل للمدير)
  const productsCtx = F.getProducts(false).map((p) =>
    `${p.entity} (${p.product}): الفائدة ${p.rateText}${p.adminFee ? ` + رسوم إدارية ${+(p.adminFee * 100).toFixed(1)}%` : ''}${p.termMonths ? ` | المدة حتى ${p.termMonths} شهر` : ''}${p.maxAmount ? ` | الحد الأقصى ${Number(p.maxAmount).toLocaleString('en-US')} ريال` : ''} | عمر المنشأة: ${p.age} | الشروط: ${p.conditions.join('، ')}`
  ).join('\n');

  // بناء سياق حي دقيق من قاعدة البيانات
  let context = '';
  if (isAdmin) {
    const br = A.computeAdminBriefing(s);
    const emps = q.all("SELECT id, full_name, username, active, approval_status FROM users WHERE role = 'employee'");
    const empPerf = emps.map((e) => {
      const ev = A.computeEvaluation(e.id, d, s);
      const att = q.get('SELECT check_in_at, late_minutes FROM attendance WHERE user_id = ? AND date = ?', e.id, d);
      const rep = q.get('SELECT id FROM reports WHERE user_id = ? AND date = ?', e.id, d);
      return `${e.full_name} (@${e.username}) [${e.approval_status}${!e.active ? '/موقوف' : ''}]: تقييم ${ev.score}/100 · حضور: ${att?.check_in_at ? (att.late_minutes > 0 ? `متأخر ${att.late_minutes}د` : 'في الموعد') : 'لم يحضر'} · التقرير: ${rep ? 'مرفوع' : 'لم يُرفع'}`;
    }).join('\n');
    const deals = q.all("SELECT d.company, d.client_name, d.status, d.sla_days, d.deadline_at, u.full_name AS emp FROM deals d JOIN users u ON u.id = d.assigned_to ORDER BY d.created_at DESC LIMIT 12");
    const ests = q.all('SELECT name, phone, incomplete_reason FROM establishments ORDER BY created_at DESC LIMIT 10');
    context = `أنت المشرف التنفيذي الذكي لمدير شركة "جنان برو" للحلول التمويلية. مهمتك الإشراف الدقيق على الموظفين وتقديم تحليل عملي فوري وتوصيات حازمة وواضحة بالعربية السعودية المهنية.
الوقت الحالي بتوقيت الرياض: ${timeNow} (${d}).

دليل الجهات التمويلية والشروط والفوائد المفعّلة في النظام:
${productsCtx}

أداء وحضور الموظفين اليوم (${emps.length}):
${empPerf || 'لا يوجد موظفون'}

المعاملات الأخيرة: ${deals.map((x) => `${x.company || x.client_name} (${x.status} - ${x.emp})`).join(' | ') || 'لا يوجد'}.
المنشآت المسجلة: ${ests.map((x) => `${x.name}${x.incomplete_reason ? ' [' + x.incomplete_reason + ']' : ''}`).join('، ') || 'لا يوجد'}.
ملخص التنبيهات الحالية: ${br.messages.map((m) => m.text).join(' // ')}.`;
  } else {
    const br = A.computeRobotBriefing(req.user.id, req.user.full_name, s);
    const ev = A.computeEvaluation(req.user.id, d, s);
    const myContacts = q.all("SELECT name, type, company, status, last_contact_at FROM contacts WHERE owner_id = ? AND archived = 0 ORDER BY COALESCE(last_contact_at, created_at) ASC LIMIT 15", req.user.id);
    const fmtC = (c) => `${c.type === 'broker' ? 'وسيط' : 'عميل'}: ${c.company || c.name} (آخر تواصل: ${c.last_contact_at ? new Date(c.last_contact_at).toLocaleString('ar-SA', { timeZone: s.timezone || 'Asia/Riyadh' }) : 'لم يُتواصل بعد'})`;
    context = `أنت المرشد الذكي والمشرف والمدرب الشخصي للموظف "${req.user.full_name}" في شركة "جنان برو" للتمويل. الوقت الحالي بتوقيت الرياض: ${timeNow} (${d}).
دليل الجهات التمويلية والشروط والفوائد المفعّلة في النظام:
${productsCtx}

تقييم الموظف اليوم: ${ev.score}/100 (${ev.grade}). نقاط التحسين: ${ev.improvements.join('، ')}.
قائمة عملاء ووسطاء الموظف وآخر تواصل معهم: ${myContacts.map(fmtC).join(' | ') || 'لا يوجد'}.
حالته ومعاملاته الحالية: ${br.messages.map((m) => m.text).join(' // ')}.`;
  }

  const apiKey = process.env.GEMINI_API_KEY || '';
  if (apiKey) {
    try {
      const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      const contents = [
        ...history
          .filter((h) => h && h.text && (h.role === 'user' || h.role === 'model'))
          .map((h) => ({ role: h.role, parts: [{ text: String(h.text).slice(0, 1500) }] })),
        { role: 'user', parts: [{ text: message }] },
      ];
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: `${context}\n\nأجب بالعربية السعودية المهنية باختصار وذكاء ومبادرة عملية، واعتمد حصرياً على الأرقام والبيانات الحية أعلاه.` }] },
          contents,
        }),
      });
      const data = await r.json();
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (reply) return res.json({ reply, aiPowered: true });
    } catch (err) {
      console.error('Gemini API error:', err.message);
    }
  }

  // رد ذكي محلي فوري من قاعدة بيانات الجهات والشركة عند عدم ضبط GEMINI_API_KEY
  const fallback = A.askMentor(message, req.user.id, s, { isAdmin, history });
  const parts = [fallback.advice];
  if (fallback.steps && fallback.steps.length) {
    parts.push(`ملاحظات وخطوات عملية:\n${fallback.steps.map((x, i) => `${i + 1}. ${x}`).join('\n')}`);
  }
  if (fallback.script) {
    parts.push(`نص مقترح:\n${fallback.script}`);
  }
  res.json({ reply: parts.join('\n\n'), aiPowered: false });
}));
app.get('/api/tips', auth, (req, res) => {
  const recentAds = q.all("SELECT id, details, created_at FROM activity WHERE user_id = ? AND action = 'ad_post' ORDER BY created_at DESC LIMIT 10", req.user.id);
  res.json({ tips: A.TIPS, ideas: A.IDEAS, adTemplates: A.AD_TEMPLATES, recentAds, social: parseSocial(req.user) });
});

// ---------- الترشيح وجهات التمويل الديناميكية ----------
app.get('/api/products', auth, (req, res) => {
  const includeInactive = req.user.role === 'admin' && req.query.all === '1';
  res.json({
    products: F.getProducts(includeInactive),
    docTemplates: { general: F.DOCS_GENERAL, rajhi_pos: F.DOCS_RAJHI_EMKAN_POS, rajhi_tax: F.DOCS_RAJHI_EMKAN_TAX },
  });
});
function notifyAllProductsUpdate(title, body, actorId) {
  const r = q.run(
    "INSERT INTO announcements(title, body, priority, target_user_id, created_by) VALUES(?, ?, 'normal', NULL, ?)",
    title, body, actorId,
  );
  const ann = q.get('SELECT a.*, u.full_name AS author_name FROM announcements a LEFT JOIN users u ON u.id = a.created_by WHERE a.id = ?', r.lastInsertRowid);
  if (ann) pushAnnouncement(ann);
}
app.post('/api/admin/products', requirePerm('manage_products'), wrap((req, res) => {
  const b = req.body || {};
  const p = F.saveProduct(null, b);
  logActivity(req.user.id, 'product_add', `إضافة جهة تمويلية: ${p.entity} — ${p.product}`);
  if (b.notify !== false) {
    notifyAllProductsUpdate(
      `جهة تمويلية جديدة: ${p.entity}`,
      `تمت إضافة جهة/منتج تمويلي جديد إلى الدليل والمرشد الإلكتروني:\n• الجهة: ${p.entity}\n• المنتج: ${p.product}\n• الفائدة: ${p.rateText}\n• عمر المنشأة: ${p.age}\n\nتم التحديث تلقائياً في دليل الجهات وأداة الترشيح الإلكتروني وحاسبة التمويل.`,
      req.user.id,
    );
  }
  res.json({ product: p });
}));
app.put('/api/admin/products/:id', requirePerm('manage_products'), wrap((req, res) => {
  const existing = F.getProduct(req.params.id);
  if (!existing) return bad(res, 'الجهة غير موجودة', 404);
  const b = req.body || {};
  const p = F.saveProduct(existing.id, b);
  logActivity(req.user.id, 'product_edit', `تحديث جهة تمويلية: ${p.entity} — ${p.product}`);
  if (b.notify !== false) {
    const statusNote = !p.active ? ' (تم إيقافها مؤقتاً)' : '';
    notifyAllProductsUpdate(
      `تحديث شروط التمويل: ${p.entity}`,
      `تم تحديث بيانات وشروط الجهة التمويلية في الدليل والمرشد الإلكتروني${statusNote}:\n• الجهة: ${p.entity} — ${p.product}\n• الفائدة: ${p.rateText}\n• عمر المنشأة: ${p.age}\n\nراجع دليل الجهات التمويلية؛ كما تم تحديث أداة الترشيح الإلكتروني تلقائياً.`,
      req.user.id,
    );
  }
  res.json({ product: p });
}));
app.delete('/api/admin/products/:id', requirePerm('manage_products'), wrap((req, res) => {
  const existing = F.getProduct(req.params.id);
  if (!existing) return bad(res, 'الجهة غير موجودة', 404);
  F.deleteProduct(existing.id);
  logActivity(req.user.id, 'product_delete', `حذف جهة تمويلية: ${existing.entity} — ${existing.product}`);
  if (req.query.notify === '1') {
    notifyAllProductsUpdate(
      `إزالة جهة تمويلية: ${existing.entity}`,
      `تمت إزالة (${existing.entity} — ${existing.product}) من دليل الجهات والمرشد الإلكتروني.`,
      req.user.id,
    );
  }
  res.json({ ok: true });
}));
app.post('/api/recommend', auth, wrap((req, res) => {
  const b = req.body || {};
  const result = F.recommend(b.input || {});
  if (b.save !== false) {
    let contactId = Number(b.contact_id) || null;
    const c = contactId ? q.get('SELECT * FROM contacts WHERE id = ?', contactId) : null;
    if (contactId && !canAccessContact(req, c)) contactId = null;
    const summary = result.best ? `الأنسب: ${result.best.entity} — ${result.best.product}` : 'لا توجد جهة مطابقة حالياً';
    const r = q.run('INSERT INTO recommendations(user_id, contact_id, establishment, input_json, summary, eligible_count) VALUES(?, ?, ?, ?, ?, ?)',
      req.user.id, contactId, result.input.name || null, JSON.stringify(result.input), summary, result.eligibleCount);
    result.id = r.lastInsertRowid;
    if (result.input.name) {
      recordEstablishment({
        name: result.input.name, owner_name: c?.name || null, phone: c?.phone || b.phone || null,
        city: c?.city || null, source: 'recommend', contact_id: contactId, registered_by: req.user.id,
      });
    }
  }
  res.json(result);
}));
app.post('/api/recommendations/:id/offer', auth, wrap((req, res) => {
  // تسجيل إرسال العرض للعميل كتفاعل
  const rec = q.get('SELECT * FROM recommendations WHERE id = ? AND user_id = ?', Number(req.params.id), req.user.id);
  if (!rec) return bad(res, 'غير موجود', 404);
  const contactId = Number(req.body.contact_id) || rec.contact_id;
  const c = contactId && q.get('SELECT * FROM contacts WHERE id = ?', contactId);
  if (!canAccessContact(req, c)) return res.json({ ok: true, logged: false });
  q.run('UPDATE recommendations SET contact_id = ? WHERE id = ?', c.id, rec.id);
  const at = nowIso();
  q.run("INSERT INTO interactions(contact_id, user_id, type, outcome, notes, created_at) VALUES(?, ?, 'offer', NULL, ?, ?)", c.id, req.user.id, rec.summary, at);
  q.run("UPDATE contacts SET last_contact_at = ?, status = CASE WHEN type = 'client' AND status IN ('new','contacted','interested') THEN 'offer_sent' ELSE status END, updated_at = ? WHERE id = ?", at, at, c.id);
  logActivity(req.user.id, 'interaction', `إرسال عرض — ${c.name}`);
  res.json({ ok: true, logged: true });
}));
app.get('/api/recommendations', auth, (req, res) => {
  const uid = req.user.role === 'admin' && req.query.user ? Number(req.query.user) : req.user.id;
  res.json({ rows: q.all('SELECT r.*, c.name AS contact_name FROM recommendations r LEFT JOIN contacts c ON c.id = r.contact_id WHERE r.user_id = ? ORDER BY r.created_at DESC LIMIT 50', uid) });
});

// ---------- لوحة المدير ----------
app.get('/api/admin/establishments', requirePerm('manage_establishments'), wrap((req, res) => {
  const where = ['1=1'], params = [];
  if (req.query.employee) { where.push('e.registered_by = ?'); params.push(Number(req.query.employee)); }
  if (req.query.q) {
    where.push('(e.name LIKE ? OR e.phone LIKE ? OR e.owner_name LIKE ? OR e.city LIKE ? OR e.incomplete_reason LIKE ?)');
    const l = `%${req.query.q}%`; params.push(l, l, l, l, l);
  }
  const rows = q.all(`
    SELECT e.*, u.full_name AS registered_by_name
    FROM establishments e
    LEFT JOIN users u ON u.id = e.registered_by
    WHERE ${where.join(' AND ')}
    ORDER BY e.created_at DESC LIMIT 1000
  `, ...params).map((r) => {
    let deal = null;
    if (r.deal_id) {
      deal = q.get(`${DEAL_SELECT} WHERE d.id = ?`, r.deal_id);
    } else if (r.contact_id) {
      deal = q.get(`${DEAL_SELECT} WHERE d.contact_id = ? ORDER BY d.id DESC LIMIT 1`, r.contact_id);
    } else if (r.phone) {
      deal = q.get(`${DEAL_SELECT} WHERE d.phone = ? ORDER BY d.id DESC LIMIT 1`, r.phone);
    }
    let linked_deal = null;
    if (deal) {
      let det = {};
      try { det = deal.details_json ? JSON.parse(deal.details_json) : {}; } catch { det = {}; }
      const files = q.all('SELECT id, original_name, size_bytes, created_at FROM deal_files WHERE deal_id = ? ORDER BY id DESC LIMIT 25', deal.id);
      linked_deal = {
        id: deal.id,
        status: deal.status,
        financing_type: deal.financing_type || '',
        requested_amount: deal.requested_amount || null,
        assigned_to: deal.assigned_to || null,
        assigned_name: deal.assigned_name || r.registered_by_name || '—',
        files_count: files.length,
        files,
        funding_stage: det.funding_stage || '',
        funding_stage_note: det.funding_stage_note || '',
        approved_amount: det.approved_amount || null,
        commission_amount: det.commission_amount || null,
        admin_missing_docs: det.admin_missing_docs || null,
        admin_notes: deal.admin_notes || '',
      };
    }
    return { ...r, deal_id: r.deal_id || linked_deal?.id || null, linked_deal };
  });
  if (req.query.format === 'csv') {
    const tz = getSettings().timezone;
    const fdt = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
    const srcLbl = { contact: 'جهات الاتصال', deal: 'المعاملات', recommend: 'أداة الترشيح' };
    const lines = [['اسم المنشأة', 'المسؤول / العميل', 'رقم الجوال', 'المدينة', 'سبب عدم إكمال الملف', 'الموظف المسجّل', 'المصدر', 'تاريخ التسجيل'].join(',')];
    for (const r of rows) {
      lines.push([r.name, r.owner_name || '', r.phone || '', r.city || '', r.incomplete_reason || '', r.registered_by_name || '', srcLbl[r.source] || r.source, fdt(r.created_at)]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="establishments_${today()}.csv"`);
    return res.send('\uFEFF' + lines.join('\n'));
  }
  const employees = q.all("SELECT id, full_name FROM users WHERE role = 'employee' AND approval_status = 'approved' ORDER BY full_name");
  res.json({ rows, employees, total: rows.length });
}));

// ضمان وجود معاملة مرتبطة بالمنشأة حتى يتمكن المدير من تسجيل حالتها (موافقة/رفض/نواقص) ورفع المستندات من صفحة المنشأة مباشرة
app.post('/api/admin/establishments/:id/ensure-deal', requirePerm('manage_deals'), wrap((req, res) => {
  const est = q.get('SELECT * FROM establishments WHERE id = ?', Number(req.params.id));
  if (!est) return bad(res, 'المنشأة غير موجودة', 404);
  if (est.deal_id) {
    const existing = q.get('SELECT id FROM deals WHERE id = ?', est.deal_id);
    if (existing) return res.json({ deal_id: existing.id });
  }
  const at = nowIso();
  const deadline = new Date(Date.now() + 10 * 86400_000).toISOString();
  const assignedTo = Number(req.body?.assigned_to) || est.registered_by || req.user.id;
  const r = q.run(
    `INSERT INTO deals(client_name, phone, company, city, status, assigned_to, contact_id, assigned_at, accepted_at, deadline_at, sla_days, created_by)
     VALUES(?, ?, ?, ?, 'in_progress', ?, ?, ?, ?, ?, 10, ?)`,
    est.owner_name || est.name,
    est.phone || '—',
    est.name,
    est.city || null,
    assignedTo,
    est.contact_id || null,
    at,
    at,
    deadline,
    req.user.id,
  );
  const newDealId = Number(r.lastInsertRowid);
  q.run('UPDATE establishments SET deal_id = ? WHERE id = ?', newDealId, est.id);
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    newDealId, req.user.id, 'created', `فتح ملف معاملة للمنشأة «${est.name}» من دليل المنشآت بواسطة ${req.user.full_name}`);
  res.status(201).json({ deal_id: newDealId });
}));

app.delete('/api/admin/establishments/:id', admin, wrap((req, res) => {
  q.run('DELETE FROM establishments WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
}));

app.get('/api/admin/overview', admin, wrap((req, res) => {
  const s = getSettings();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : today();
  const emps = q.all("SELECT * FROM users WHERE role = 'employee' AND approval_status = 'approved' ORDER BY active DESC, full_name");
  const nowMs = Date.now();
  const todayStartIso = `${d}T00:00:00.000Z`;
  const rows = emps.map((u) => {
    const att = q.get('SELECT * FROM attendance WHERE user_id = ? AND date = ?', u.id, d);
    const stats = A.dayStats(u.id, d, s);
    const { alerts } = A.computeAlerts(u.id, s);
    const counts = Object.fromEntries(q.all('SELECT type, COUNT(*) n FROM contacts WHERE owner_id = ? AND archived = 0 GROUP BY type', u.id).map((r) => [r.type, r.n]));
    const dealStats = computeEmployeeDealBreakdown(u.id);
    const lastAct = q.get('SELECT MAX(created_at) AS last_at, SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS today_n FROM activity WHERE user_id = ?', todayStartIso, u.id);
    const candidates = [u.last_login_at, lastAct?.last_at, att?.check_in_at].filter(Boolean).sort();
    const lastActiveAt = candidates.length ? candidates[candidates.length - 1] : null;
    const diffMs = lastActiveAt ? Math.max(0, nowMs - new Date(lastActiveAt).getTime()) : null;
    const minutesSince = diffMs !== null ? Math.floor(diffMs / 60000) : null;
    const daysSince = diffMs !== null ? Math.floor(diffMs / 86400000) : null;
    const enteredToday = Boolean(lastActiveAt && lastActiveAt.slice(0, 10) === today());
    const activityStatus = !lastActiveAt
      ? 'never'
      : minutesSince <= 15
        ? 'online'
        : enteredToday
          ? 'today'
          : daysSince >= 3
            ? 'inactive'
            : 'recent';
    const monthlyTarget = computeMonthlyTargetStatus(u.id, u.created_at, 3);
    return {
      user: publicUser(u),
      attendance: att || null,
      stats,
      overdue: alerts.filter((a) => a.level === 'danger').length,
      warnings: alerts.filter((a) => a.level === 'warn').length,
      counts,
      dealStats,
      monthlyTarget,
      presence: {
        last_active_at: lastActiveAt,
        minutes_since_active: minutesSince,
        days_since_active: daysSince,
        entered_today: enteredToday,
        today_actions: Number(lastAct?.today_n || 0),
        status: activityStatus,
      },
    };
  });
  const activeRows = rows.filter((r) => r.user.active);
  const loginRadar = {
    onlineCount: activeRows.filter((r) => r.presence.status === 'online').length,
    enteredTodayCount: activeRows.filter((r) => r.presence.entered_today).length,
    absentTodayCount: activeRows.filter((r) => !r.presence.entered_today).length,
    inactive3dCount: activeRows.filter((r) => r.presence.status === 'inactive').length,
    neverLoggedInCount: activeRows.filter((r) => r.presence.status === 'never').length,
    terminationRiskCount: activeRows.filter((r) => r.monthlyTarget?.riskLevel === 'termination_risk').length,
    list: rows.map((r) => ({
      id: r.user.id,
      full_name: r.user.full_name,
      username: r.user.username,
      phone: r.user.phone,
      active: r.user.active,
      monthlyTarget: r.monthlyTarget,
      ...r.presence,
    })).sort((a, b) => {
      const rank = { never: 0, inactive: 1, recent: 2, today: 3, online: 4 };
      return (rank[a.status] ?? 5) - (rank[b.status] ?? 5);
    }),
  };
  const totals = rows.reduce((t, r) => ({
    present: t.present + (r.attendance?.check_in_at ? 1 : 0), touches: t.touches + r.stats.touches, offers: t.offers + r.stats.offers,
    newContacts: t.newContacts + r.stats.newContacts, deals: t.deals + r.stats.deals, overdue: t.overdue + r.overdue,
    dealsPending: t.dealsPending + r.dealStats.pending, dealsInProgress: t.dealsInProgress + r.dealStats.in_progress, dealsCompleted: t.dealsCompleted + r.dealStats.completed,
  }), { present: 0, touches: 0, offers: 0, newContacts: 0, deals: 0, overdue: 0, dealsPending: 0, dealsInProgress: 0, dealsCompleted: 0 });
  const pipeline = q.all("SELECT status, COUNT(*) n FROM contacts WHERE type = 'client' AND archived = 0 GROUP BY status");
  const pendingApprovals = q.get("SELECT COUNT(*) n FROM users WHERE approval_status = 'pending'").n;
  const pendingResets = q.get("SELECT COUNT(*) n FROM password_reset_requests WHERE status = 'pending'").n;
  const establishmentsCount = q.get('SELECT COUNT(*) n FROM establishments').n;
  const recentEstablishments = q.all(`SELECT e.*, u.full_name AS registered_by_name FROM establishments e LEFT JOIN users u ON u.id = e.registered_by ORDER BY e.created_at DESC LIMIT 8`);
  const curMonth = d.slice(0, 7);
  const dedByEmp = new Map();
  for (const dr of q.all("SELECT user_id, COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total FROM deductions WHERE month_key = ? AND status = 'pending' GROUP BY user_id", curMonth)) {
    dedByEmp.set(dr.user_id, { count: dr.cnt, total: dr.total });
  }
  for (const r of rows) {
    const info = dedByEmp.get(r.id) || { count: 0, total: 0 };
    r.deductionsMonth = info;
  }
  const dedSum = q.get("SELECT COUNT(*) AS cnt, COALESCE(SUM(amount), 0) AS total FROM deductions WHERE month_key = ? AND status = 'pending'", curMonth) || { cnt: 0, total: 0 };
  const adminBriefing = A.computeAdminBriefing(s);
  res.json({ date: d, monthKey: curMonth, employees: rows, loginRadar, totals, activeCount: emps.filter((u) => u.active).length, pipeline, officesConfigured: (s.offices || []).length > 0, adminMustChange: !!req.user.must_change_password, pendingApprovals, pendingResets, establishmentsCount, recentEstablishments, deductionsSummary: { monthKey: curMonth, pendingCount: dedSum.cnt, pendingTotal: dedSum.total }, adminBriefing });
}));
app.get('/api/admin/requests', requirePerm('manage_users'), (req, res) => {
  const registrations = q.all("SELECT * FROM users WHERE approval_status = 'pending' ORDER BY created_at DESC").map(publicUser);
  const resets = q.all(`SELECT r.*, u.username, u.full_name, u.phone FROM password_reset_requests r JOIN users u ON u.id = r.user_id WHERE r.status = 'pending' ORDER BY r.created_at DESC`);
  res.json({ registrations, resets });
});
app.post('/api/admin/users/:id/approve', requirePerm('manage_users'), wrap((req, res) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!u) return bad(res, 'غير موجود', 404);
  q.run("UPDATE users SET approval_status = 'approved', active = 1 WHERE id = ?", u.id);
  const uname = String(u.username || '').toLowerCase();
  for (const k of loginAttempts.keys()) { if (k.endsWith(`|${uname}`)) loginAttempts.delete(k); }
  logActivity(req.user.id, 'user_approve', `الموافقة على تسجيل: ${u.full_name}`);
  res.json({ user: publicUser(q.get('SELECT * FROM users WHERE id = ?', u.id)) });
}));
app.post('/api/admin/users/:id/reject', requirePerm('manage_users'), wrap((req, res) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!u) return bad(res, 'غير موجود', 404);
  q.run("UPDATE users SET approval_status = 'rejected', active = 0 WHERE id = ?", u.id);
  q.run('DELETE FROM sessions WHERE user_id = ?', u.id);
  logActivity(req.user.id, 'user_reject', `رفض تسجيل: ${u.full_name}`);
  res.json({ ok: true });
}));
app.post('/api/admin/reset-requests/:id/resolve', admin, wrap((req, res) => {
  const r = q.get('SELECT * FROM password_reset_requests WHERE id = ?', Number(req.params.id));
  if (!r) return bad(res, 'غير موجود', 404);
  const pw = String(req.body?.password || '').trim();
  if (pw.length < 6) return bad(res, 'كلمة المرور الجديدة 6 أحرف على الأقل');
  q.run('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?', hashPassword(pw), r.user_id);
  q.run('DELETE FROM sessions WHERE user_id = ?', r.user_id);
  q.run("UPDATE password_reset_requests SET status = 'resolved', resolved_at = ? WHERE id = ?", nowIso(), r.id);
  const u = q.get('SELECT full_name FROM users WHERE id = ?', r.user_id);
  logActivity(req.user.id, 'password_reset_done', `تعيين كلمة مرور جديدة للموظف: ${u?.full_name || ''}`);
  res.json({ ok: true });
}));
app.post('/api/admin/reset-requests/:id/dismiss', admin, wrap((req, res) => {
  q.run("UPDATE password_reset_requests SET status = 'dismissed', resolved_at = ? WHERE id = ?", nowIso(), Number(req.params.id));
  res.json({ ok: true });
}));
app.get('/api/admin/employee/:id', admin, wrap((req, res) => {
  const s = getSettings();
  const u = q.get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!u) return bad(res, 'غير موجود', 404);
  const d = today();
  const { alerts, stats } = A.computeAlerts(u.id, s);
  const week = [];
  for (let i = 6; i >= 0; i--) { const day = A.addDays(d, -i); week.push({ date: day, ...A.dayStats(u.id, day, s) }); }
  const empDeals = q.all(`${DEAL_SELECT} WHERE d.assigned_to = ? ORDER BY CASE d.status WHEN 'pending_accept' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END, d.created_at DESC LIMIT 200`, u.id).map(Deals.enrichDeal);
  const dealStats = computeEmployeeDealBreakdown(u.id);
  const curMonth = d.slice(0, 7);
  const empDeductions = q.all(`SELECT dd.*, cu.full_name AS author_name FROM deductions dd LEFT JOIN users cu ON cu.id = dd.created_by WHERE dd.user_id = ? ORDER BY dd.created_at DESC LIMIT 100`, u.id);
  const deductionsMonthTotal = empDeductions.filter((x) => x.month_key === curMonth && x.status === 'pending').reduce((sum, x) => sum + (Number(x.amount) || 0), 0);
  res.json({
    user: publicUser(u), alerts, stats, week, deals: empDeals, dealStats,
    deductions: empDeductions, deductionsMonthTotal, monthKey: curMonth,
    attendance: q.all('SELECT * FROM attendance WHERE user_id = ? ORDER BY date DESC LIMIT 31', u.id),
    interactions: q.all(`SELECT i.*, c.name AS contact_name, c.type AS contact_type FROM interactions i JOIN contacts c ON c.id = i.contact_id WHERE i.user_id = ? ORDER BY i.created_at DESC LIMIT 100`, u.id),
    reports: q.all('SELECT * FROM reports WHERE user_id = ? ORDER BY date DESC LIMIT 30', u.id),
    tasks: q.all('SELECT t.*, c.name AS contact_name FROM tasks t LEFT JOIN contacts c ON c.id = t.contact_id WHERE t.user_id = ? AND t.date >= ? ORDER BY t.date DESC, t.done, t.id', u.id, A.addDays(d, -6)),
    recommendations: q.all('SELECT r.*, c.name AS contact_name FROM recommendations r LEFT JOIN contacts c ON c.id = r.contact_id WHERE r.user_id = ? ORDER BY r.created_at DESC LIMIT 50', u.id),
    activity: q.all("SELECT * FROM activity WHERE user_id = ? AND action NOT IN ('recommend', 'login', 'password', 'settings', 'letter_template') ORDER BY created_at DESC LIMIT 100", u.id),
  });
}));
app.get('/api/admin/users', requirePerm('manage_users'), (req, res) => res.json({ rows: q.all('SELECT * FROM users ORDER BY role, full_name').map(publicUser) }));
app.post('/api/admin/users', requirePerm('manage_users'), wrap((req, res) => {
  const b = req.body || {};
  const username = String(b.username || '').trim();
  if (!/^[a-zA-Z0-9._-]{3,32}$/.test(username)) return bad(res, 'اسم المستخدم: 3 أحرف إنجليزية/أرقام على الأقل بدون مسافات');
  if (!b.full_name) return bad(res, 'الاسم الكامل مطلوب');
  if (!b.password || String(b.password).length < 6) return bad(res, 'كلمة المرور 6 أحرف على الأقل');
  if (q.get('SELECT id FROM users WHERE username = ?', username)) return bad(res, 'اسم المستخدم مستخدم مسبقاً');
  const role = req.user.role === 'admin' && b.role === 'admin' ? 'admin' : 'employee';
  const permsJson = role === 'admin' ? null : sanitizePerms(b.permissions);
  const r = q.run('INSERT INTO users(username, password_hash, full_name, role, phone, onboarded, permissions_json) VALUES(?, ?, ?, ?, ?, ?, ?)',
    username, hashPassword(b.password), String(b.full_name).trim(), role, b.phone || null, role === 'admin' ? 1 : 0, permsJson);
  logActivity(req.user.id, 'user_add', `إنشاء حساب: ${b.full_name}`);
  res.json({ user: publicUser(q.get('SELECT * FROM users WHERE id = ?', r.lastInsertRowid)) });
}));
app.put('/api/admin/users/:id', requirePerm('manage_users'), wrap((req, res) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!u) return bad(res, 'غير موجود', 404);
  const b = req.body || {};
  if (u.id === req.user.id && b.active === false) return bad(res, 'لا يمكنك إيقاف حسابك');
  if (u.role === 'admin' && req.user.role !== 'admin') return bad(res, 'لا يمكنك تعديل حساب المدير', 403);
  if (b.password) {
    if (String(b.password).length < 6) return bad(res, 'كلمة المرور 6 أحرف على الأقل');
    q.run('UPDATE users SET password_hash = ? WHERE id = ?', hashPassword(b.password), u.id);
    q.run('DELETE FROM sessions WHERE user_id = ?', u.id);
  }
  const nextActive = b.active === undefined ? u.active : (b.active ? 1 : 0);
  const validStatuses = ['approved', 'pending', 'rejected'];
  let nextApproval = validStatuses.includes(b.approval_status) ? b.approval_status : (u.approval_status || 'approved');
  if (b.active === true && nextApproval !== 'approved' && !validStatuses.includes(b.approval_status)) {
    nextApproval = 'approved';
  }
  const nextRole = (u.id === req.user.id || req.user.role !== 'admin') ? u.role : (b.role === 'admin' ? 'admin' : b.role === 'employee' ? 'employee' : u.role);
  const nextPerms = b.permissions !== undefined ? (nextRole === 'admin' ? null : sanitizePerms(b.permissions)) : u.permissions_json;
  q.run('UPDATE users SET full_name = ?, phone = ?, active = ?, role = ?, approval_status = ?, permissions_json = ? WHERE id = ?',
    String(b.full_name || u.full_name).trim(), b.phone ?? u.phone, nextActive,
    nextRole, nextApproval, nextPerms, u.id);
  if (nextApproval === 'approved' && nextActive) {
    const uname = String(u.username || '').toLowerCase();
    for (const k of loginAttempts.keys()) { if (k.endsWith(`|${uname}`)) loginAttempts.delete(k); }
  }
  if (b.active === false || nextApproval !== 'approved') q.run('DELETE FROM sessions WHERE user_id = ?', u.id);
  res.json({ user: publicUser(q.get('SELECT * FROM users WHERE id = ?', u.id)) });
}));
app.delete('/api/admin/users/:id', requirePerm('manage_users'), wrap((req, res) => {
  const u = q.get('SELECT * FROM users WHERE id = ?', Number(req.params.id));
  if (!u) return bad(res, 'الموظف غير موجود', 404);
  if (u.id === req.user.id) return bad(res, 'لا يمكنك حذف حسابك الشخصي');
  if (u.role === 'admin') {
    if (req.user.role !== 'admin') return bad(res, 'لا يمكنك حذف حساب المدير', 403);
    const adminCnt = q.get("SELECT COUNT(*) n FROM users WHERE role = 'admin'").n;
    if (adminCnt <= 1) return bad(res, 'لا يمكن حذف المدير الوحيد في النظام');
  }
  const fallbackOwner = req.user.id;
  q.run('UPDATE contacts SET owner_id = ? WHERE owner_id = ?', fallbackOwner, u.id);
  q.run('UPDATE contacts SET created_by = NULL WHERE created_by = ?', u.id);
  q.run('UPDATE deals SET assigned_to = ? WHERE assigned_to = ?', fallbackOwner, u.id);
  q.run('UPDATE deals SET previous_owner_id = NULL WHERE previous_owner_id = ?', u.id);
  q.run('UPDATE deals SET created_by = NULL WHERE created_by = ?', u.id);
  q.run('UPDATE deal_files SET uploaded_by = NULL WHERE uploaded_by = ?', u.id);
  q.run('UPDATE deal_history SET user_id = NULL WHERE user_id = ?', u.id);
  q.run('UPDATE interactions SET user_id = ? WHERE user_id = ?', fallbackOwner, u.id);
  q.run('UPDATE recommendations SET user_id = ? WHERE user_id = ?', fallbackOwner, u.id);
  q.run('UPDATE establishments SET registered_by = NULL WHERE registered_by = ?', u.id);
  q.run('DELETE FROM sessions WHERE user_id = ?', u.id);
  q.run('DELETE FROM users WHERE id = ?', u.id);
  logActivity(req.user.id, 'user_delete', `حذف حساب الموظف: ${u.full_name} (@${u.username})`);
  res.json({ ok: true });
}));
app.get('/api/admin/attendance', requirePerm('view_attendance'), wrap((req, res) => {
  const to = /^\d{4}-\d{2}-\d{2}$/.test(req.query.to || '') ? req.query.to : today();
  const from = /^\d{4}-\d{2}-\d{2}$/.test(req.query.from || '') ? req.query.from : A.addDays(to, -6);
  const params = [from, to];
  let extra = '';
  if (req.query.user) { extra = ' AND a.user_id = ?'; params.push(Number(req.query.user)); }
  const rows = q.all(`SELECT a.*, u.full_name FROM attendance a JOIN users u ON u.id = a.user_id WHERE a.date BETWEEN ? AND ?${extra} ORDER BY a.date DESC, u.full_name`, ...params);
  if (req.query.format === 'csv') {
    const tz = getSettings().timezone;
    const t = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }) : '');
    const hrs = (r) => (r.check_in_at && r.check_out_at ? ((new Date(r.check_out_at) - new Date(r.check_in_at)) / 3600000).toFixed(2) : '');
    const lines = [['الموظف', 'التاريخ', 'الحضور', 'الانصراف', 'الساعات', 'التأخير', 'انصراف مبكر (خصم)', 'الموقع', 'المسافة (م)'].join(',')];
    for (const r of rows) lines.push([
      r.full_name, r.date, t(r.check_in_at), t(r.check_out_at), hrs(r),
      r.late_minutes > 0 ? formatDurationAr(r.late_minutes) : 'في الموعد',
      r.early_leave_minutes > 0 ? formatDurationAr(r.early_leave_minutes) : '—',
      r.check_in_office || '', r.check_in_distance ?? '',
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="attendance_${from}_${to}.csv"`);
    return res.send('\uFEFF' + lines.join('\n'));
  }
  res.json({ from, to, rows });
}));
app.get('/api/admin/activity', admin, (req, res) => {
  res.json({
    rows: q.all(
      "SELECT a.*, u.full_name FROM activity a LEFT JOIN users u ON u.id = a.user_id WHERE a.action NOT IN ('recommend', 'login', 'password', 'settings', 'letter_template') ORDER BY a.created_at DESC LIMIT ?",
      Math.min(Number(req.query.limit) || 150, 500),
    ),
  });
});
app.get('/api/admin/reports', requirePerm('view_attendance'), (req, res) => {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : today();
  res.json({ date: d, rows: q.all('SELECT r.*, u.full_name FROM reports r JOIN users u ON u.id = r.user_id WHERE r.date = ? ORDER BY u.full_name', d) });
});
app.get('/api/admin/settings', admin, (req, res) => res.json({ settings: getSettings() }));
app.put('/api/admin/settings', admin, wrap((req, res) => {
  const b = req.body || {};
  const patch = {};
  if (Array.isArray(b.offices)) {
    patch.offices = b.offices.map((o) => ({
      name: String(o.name || 'المكتب').trim(),
      address: String(o.address || '').trim(),
      lat: Number(o.lat),
      lng: Number(o.lng),
      radius: Math.max(30, Math.min(5000, Number(o.radius) || 150)),
    }))
      .filter((o) => Number.isFinite(o.lat) && Number.isFinite(o.lng));
  }
  for (const k of ['broker_followup_days', 'client_followup_days', 'offer_followup_days', 'partner_followup_days', 'daily_call_target', 'daily_new_contacts_target']) {
    if (b[k] !== undefined) patch[k] = Math.max(1, Math.min(100, Number(b[k]) || 1));
  }
  if (b.repeat_financing_days !== undefined) patch.repeat_financing_days = Math.max(1, Math.min(365, Number(b.repeat_financing_days) || 90));
  if (b.reengage_unfunded_days !== undefined) patch.reengage_unfunded_days = Math.max(1, Math.min(365, Number(b.reengage_unfunded_days) || 60));
  if (b.grace_minutes !== undefined) patch.grace_minutes = Math.max(0, Math.min(120, Number(b.grace_minutes) || 0));
  for (const k of ['company_name', 'work_start', 'work_end']) if (b[k]) patch[k] = String(b[k]);
  if (b.require_checkin !== undefined) patch.require_checkin = !!b.require_checkin;
  if (b.allow_local_wifi_checkin !== undefined) patch.allow_local_wifi_checkin = !!b.allow_local_wifi_checkin;
  if (b.auto_approve_employees !== undefined) patch.auto_approve_employees = !!b.auto_approve_employees;
  if (b.require_contact_proof !== undefined) patch.require_contact_proof = !!b.require_contact_proof;
  if (b.auto_attendance_deductions !== undefined) patch.auto_attendance_deductions = !!b.auto_attendance_deductions;
  if (b.late_rate_per_hour !== undefined) patch.late_rate_per_hour = Math.max(0, Math.min(5000, Number(b.late_rate_per_hour) || 0));
  if (b.early_leave_rate_per_hour !== undefined) patch.early_leave_rate_per_hour = Math.max(0, Math.min(5000, Number(b.early_leave_rate_per_hour) || 0));
  if (b.absence_day_deduction !== undefined) patch.absence_day_deduction = Math.max(0, Math.min(5000, Number(b.absence_day_deduction) || 0));
  logActivity(req.user.id, 'settings', 'تحديث الإعدادات');
  res.json({ settings: saveSettings(patch) });
}));
app.get('/api/geocode/reverse', auth, wrap(async (req, res) => {
  const lat = Number(req.query.lat), lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return bad(res, 'إحداثيات غير صالحة');
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=ar`, {
      headers: { 'User-Agent': 'JenanProApp/1.0' },
    });
    const j = await r.json();
    const a = j.address || {};
    const parts = [a.road || a.pedestrian, a.suburb || a.neighbourhood || a.quarter || a.city_district, a.city || a.town || a.state].filter(Boolean);
    const address = parts.length ? parts.join('، ') : (j.display_name || '');
    return res.json({ address, street: a.road || '', district: a.suburb || a.neighbourhood || a.quarter || '', city: a.city || a.town || '' });
  } catch {
    return res.json({ address: '' });
  }
}));

// ---------- التعاميم والبث الفوري (SSE) ----------
const sseClients = new Set(); // { res, userId, role }
function pushAnnouncement(ann) {
  const payload = `event: announcement\ndata: ${JSON.stringify(ann)}\n\n`;
  for (const c of sseClients) {
    if (ann.target_user_id) {
      if (c.userId !== ann.target_user_id) continue;
    } else if (ann.created_by && c.userId === ann.created_by) {
      continue;
    }
    try { c.res.write(payload); } catch { sseClients.delete(c); }
  }
}
app.get('/api/stream', auth, (req, res) => {
  // على Vercel Serverless لا نبقي اتصال SSE مفتوحاً حتى لا يستهلك حصة الوظائف الشهرية ويُوقف النشر
  if (process.env.VERCEL) return res.status(204).end();
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(': connected\n\n');
  const client = { res, userId: req.user.id, role: req.user.role };
  sseClients.add(client);
  const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch { clearInterval(hb); sseClients.delete(client); } }, 25000);
  req.on('close', () => { clearInterval(hb); sseClients.delete(client); });
});
app.get('/api/announcements/unread', auth, (req, res) => {
  const rows = req.user.role === 'admin'
    ? q.all(`
      SELECT a.*, u.full_name AS author_name
      FROM announcements a LEFT JOIN users u ON u.id = a.created_by
      WHERE (a.target_user_id = ? OR (a.target_user_id IS NULL AND COALESCE(a.created_by, 0) != ?))
        AND NOT EXISTS (SELECT 1 FROM announcement_reads r WHERE r.announcement_id = a.id AND r.user_id = ?)
      ORDER BY a.created_at DESC LIMIT 20`, req.user.id, req.user.id, req.user.id)
    : q.all(`
      SELECT a.*, u.full_name AS author_name
      FROM announcements a LEFT JOIN users u ON u.id = a.created_by
      WHERE (a.target_user_id IS NULL OR a.target_user_id = ?)
        AND NOT EXISTS (SELECT 1 FROM announcement_reads r WHERE r.announcement_id = a.id AND r.user_id = ?)
      ORDER BY a.created_at DESC LIMIT 20`, req.user.id, req.user.id);
  res.json({ rows });
});
app.get('/api/announcements', auth, (req, res) => {
  const rows = q.all(`
    SELECT a.*, u.full_name AS author_name,
      (SELECT read_at FROM announcement_reads r WHERE r.announcement_id = a.id AND r.user_id = ?) AS read_at
    FROM announcements a LEFT JOIN users u ON u.id = a.created_by
    WHERE (a.target_user_id IS NULL OR a.target_user_id = ?)
    ORDER BY a.created_at DESC LIMIT 50`, req.user.id, req.user.id);
  res.json({ rows });
});
app.post('/api/announcements/:id/read', auth, wrap((req, res) => {
  const id = Number(req.params.id);
  const ann = q.get('SELECT * FROM announcements WHERE id = ?', id);
  if (!ann) return bad(res, 'غير موجود', 404);
  if (ann.target_user_id && ann.target_user_id !== req.user.id && req.user.role !== 'admin') return bad(res, 'غير مصرح', 403);
  q.run('INSERT OR IGNORE INTO announcement_reads(announcement_id, user_id, read_at) VALUES(?, ?, ?)', id, req.user.id, nowIso());
  res.json({ ok: true });
}));
app.get('/api/admin/announcements', requirePerm('send_announcements'), (req, res) => {
  const activeEmps = q.all("SELECT id, full_name FROM users WHERE role = 'employee' AND active = 1 AND approval_status = 'approved' ORDER BY full_name");
  const rows = q.all(`
    SELECT a.*, t.full_name AS target_name, u.full_name AS author_name
    FROM announcements a
    LEFT JOIN users t ON t.id = a.target_user_id
    LEFT JOIN users u ON u.id = a.created_by
    ORDER BY a.created_at DESC LIMIT 100`);
  for (const r of rows) {
    r.readers = q.all('SELECT u.id AS user_id, u.full_name, ar.read_at FROM announcement_reads ar JOIN users u ON u.id = ar.user_id WHERE ar.announcement_id = ? ORDER BY ar.read_at DESC', r.id);
    const readIds = new Set(r.readers.map((x) => x.user_id));
    const targeted = r.target_user_id
      ? activeEmps.filter((e) => e.id === r.target_user_id)
      : activeEmps;
    r.unread_users = targeted.filter((e) => !readIds.has(e.id));
    r.target_count = r.target_user_id ? 1 : activeEmps.length;
  }
  res.json({ rows });
});
function normalizeArDigits(str) {
  return String(str || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}
function normalizeArMatch(str) {
  return String(str || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase();
}
function extractDeductionFromCircular(text, activeEmps, explicitTargetId) {
  const norm = normalizeArDigits(text);
  const amtMatch = /(?:خصم|بخصم|حسم|بحسم|غرامة|غرامه)\s*(?:مبلغ\s*)?(\d+(?:\.\d{1,2})?)\s*(?:ريال|ر\.?\s*س)?/i.exec(norm);
  if (!amtMatch) return null;
  const amount = Number(amtMatch[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;

  let matchedUserId = explicitTargetId || null;
  if (!matchedUserId && Array.isArray(activeEmps) && activeEmps.length) {
    const afterMatch = /(?:من|على)\s+([\u0600-\u06FFa-zA-Z]{2,24}(?:\s+[\u0600-\u06FFa-zA-Z]{2,24})?)/.exec(norm);
    const haystack = normalizeArMatch(afterMatch ? afterMatch[1] : norm);
    let best = null;
    for (const emp of activeEmps) {
      const fullNorm = normalizeArMatch(emp.full_name);
      const firstToken = fullNorm.split(' ')[0];
      if (fullNorm && haystack.includes(fullNorm)) { best = emp; break; }
      if (firstToken && firstToken.length >= 2 && (haystack.startsWith(firstToken) || haystack.includes(` ${firstToken}`) || (afterMatch && haystack.includes(firstToken)))) {
        best = emp;
      }
    }
    if (best) matchedUserId = best.id;
  }
  return { amount, userId: matchedUserId };
}

app.post('/api/admin/announcements', requirePerm('send_announcements'), wrap((req, res) => {
  const b = req.body || {};
  const title = String(b.title || '').trim();
  const body = String(b.body || '').trim();
  if (!title || !body) return bad(res, 'العنوان ونص التعميم مطلوبان');
  const priority = b.priority === 'urgent' ? 'urgent' : 'normal';
  const targetId = b.target_user_id ? Number(b.target_user_id) : null;
  let targetUser = null;
  if (targetId) {
    targetUser = q.get('SELECT id, full_name FROM users WHERE id = ?', targetId);
    if (!targetUser) return bad(res, 'الموظف المحدد غير موجود');
  }
  const r = q.run('INSERT INTO announcements(title, body, priority, target_user_id, created_by) VALUES(?, ?, ?, ?, ?)',
    title, body, priority, targetId, req.user.id);
  const ann = q.get('SELECT a.*, u.full_name AS author_name FROM announcements a LEFT JOIN users u ON u.id = a.created_by WHERE a.id = ?', r.lastInsertRowid);
  logActivity(req.user.id, 'announcement', `تعميم (${targetUser ? targetUser.full_name : 'الجميع'}): ${title}`);

  // Auto-record financial deduction when attached explicitly OR detected in circular text
  let deduction = null;
  const activeEmps = q.all("SELECT id, full_name FROM users WHERE role = 'employee' AND active = 1 AND approval_status = 'approved'");
  let dedAmount = Number(b.deduction_amount) || 0;
  let dedUserId = b.deduction_user_id ? Number(b.deduction_user_id) : targetId;
  let dedReason = String(b.deduction_reason || '').trim();
  if (b.deduction_enabled !== false && (!dedAmount || !dedUserId)) {
    const parsed = extractDeductionFromCircular(`${title} ${body}`, activeEmps, dedUserId);
    if (parsed) {
      if (!dedAmount) dedAmount = parsed.amount;
      if (!dedUserId) dedUserId = parsed.userId;
    }
  }
  if (b.deduction_enabled !== false && dedAmount > 0 && dedUserId) {
    const dedUser = q.get('SELECT id, full_name FROM users WHERE id = ?', dedUserId);
    if (dedUser) {
      const monthKey = /^\d{4}-\d{2}$/.test(String(b.deduction_month || '')) ? String(b.deduction_month) : today().slice(0, 7);
      const finalReason = dedReason || body;
      const dr = q.run(
        "INSERT INTO deductions(user_id, amount, reason, month_key, status, announcement_id, created_by) VALUES(?, ?, ?, ?, 'pending', ?, ?)",
        dedUser.id, dedAmount, finalReason, monthKey, ann.id, req.user.id,
      );
      deduction = q.get(`SELECT d.*, u.full_name AS employee_name, cu.full_name AS author_name FROM deductions d JOIN users u ON u.id = d.user_id LEFT JOIN users cu ON cu.id = d.created_by WHERE d.id = ?`, dr.lastInsertRowid);
      logActivity(req.user.id, 'deduction', `خصم تلقائي من تعميم: ${dedAmount} ر.س على ${dedUser.full_name}`);
    }
  }

  pushAnnouncement(ann);
  res.json({ announcement: ann, deduction });
}));
app.delete('/api/admin/announcements/:id', requirePerm('send_announcements'), (req, res) => {
  q.run('DELETE FROM announcements WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});

// ---------- نظام الخصميات والرواتب (للموظف وللأدمن) ----------
app.get('/api/me/deductions', auth, wrap((req, res) => {
  const monthKey = /^\d{4}-\d{2}$/.test(String(req.query.month || '')) ? String(req.query.month) : today().slice(0, 7);
  const rows = q.all(`
    SELECT d.*, cu.full_name AS author_name, a.title AS announcement_title
    FROM deductions d
    LEFT JOIN users cu ON cu.id = d.created_by
    LEFT JOIN announcements a ON a.id = d.announcement_id
    WHERE d.user_id = ?
    ORDER BY d.created_at DESC LIMIT 120`, req.user.id);
  const currentMonthRows = rows.filter((r) => r.month_key === monthKey);
  const currentMonthPending = currentMonthRows.filter((r) => r.status === 'pending').reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const currentMonthSettled = currentMonthRows.filter((r) => r.status === 'settled').reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const pendingCount = rows.filter((r) => r.status === 'pending').length;
  res.json({
    monthKey,
    rows,
    currentMonthPending,
    currentMonthSettled,
    pendingCount,
    latest: rows[0] || null,
  });
}));

app.get('/api/admin/deductions', admin, wrap((req, res) => {
  const monthKey = /^\d{4}-\d{2}$/.test(String(req.query.month || '')) ? String(req.query.month) : today().slice(0, 7);
  const showAll = req.query.all === '1';
  const syncResult = syncAttendanceDeductions(monthKey);
  const policy = getAttendanceDeductionPolicy(getSettings());
  const rows = showAll
    ? q.all(`
      SELECT d.*, u.full_name AS employee_name, cu.full_name AS author_name, a.title AS announcement_title
      FROM deductions d
      JOIN users u ON u.id = d.user_id
      LEFT JOIN users cu ON cu.id = d.created_by
      LEFT JOIN announcements a ON a.id = d.announcement_id
      ORDER BY d.created_at DESC LIMIT 300`)
    : q.all(`
      SELECT d.*, u.full_name AS employee_name, cu.full_name AS author_name, a.title AS announcement_title
      FROM deductions d
      JOIN users u ON u.id = d.user_id
      LEFT JOIN users cu ON cu.id = d.created_by
      LEFT JOIN announcements a ON a.id = d.announcement_id
      WHERE d.month_key = ?
      ORDER BY d.created_at DESC`, monthKey);

  const byMap = new Map();
  for (const r of rows) {
    if (!byMap.has(r.user_id)) {
      byMap.set(r.user_id, {
        user_id: r.user_id,
        employee_name: r.employee_name,
        count: 0,
        pending_count: 0,
        pending_total: 0,
        settled_total: 0,
        waived_total: 0,
      });
    }
    const g = byMap.get(r.user_id);
    g.count += 1;
    const amt = Number(r.amount) || 0;
    if (r.status === 'pending') { g.pending_count += 1; g.pending_total += amt; }
    else if (r.status === 'settled') g.settled_total += amt;
    else if (r.status === 'waived') g.waived_total += amt;
  }
  const byEmployee = Array.from(byMap.values()).sort((a, b) => b.pending_total - a.pending_total || b.count - a.count);
  const totals = {
    pendingTotal: rows.filter((r) => r.status === 'pending').reduce((s, r) => s + (Number(r.amount) || 0), 0),
    settledTotal: rows.filter((r) => r.status === 'settled').reduce((s, r) => s + (Number(r.amount) || 0), 0),
    waivedTotal: rows.filter((r) => r.status === 'waived').reduce((s, r) => s + (Number(r.amount) || 0), 0),
    count: rows.length,
    pendingCount: rows.filter((r) => r.status === 'pending').length,
  };
  res.json({ monthKey, rows, byEmployee, totals, policy, syncResult });
}));

app.post('/api/admin/deductions/sync-attendance', admin, wrap((req, res) => {
  const monthKey = /^\d{4}-\d{2}$/.test(String(req.body?.month_key || '')) ? String(req.body.month_key) : today().slice(0, 7);
  const result = syncAttendanceDeductions(monthKey);
  res.json({ ok: true, monthKey, ...result });
}));

app.post('/api/admin/deductions', admin, wrap((req, res) => {
  const b = req.body || {};
  const userId = Number(b.user_id);
  const amount = Number(b.amount);
  const reason = String(b.reason || '').trim();
  if (!userId) return bad(res, 'اختر الموظف');
  if (!Number.isFinite(amount) || amount <= 0) return bad(res, 'أدخل مبلغ خصم صحيح أكبر من صفر');
  if (!reason) return bad(res, 'سبب الخصم مطلوب');
  const emp = q.get('SELECT id, full_name FROM users WHERE id = ?', userId);
  if (!emp) return bad(res, 'الموظف غير موجود', 404);
  const monthKey = /^\d{4}-\d{2}$/.test(String(b.month_key || '')) ? String(b.month_key) : today().slice(0, 7);

  let annId = null;
  if (b.notify !== false) {
    const ar = q.run(
      "INSERT INTO announcements(title, body, priority, target_user_id, created_by) VALUES(?, ?, 'urgent', ?, ?)",
      `إشعار خصم مالي (${amount} ريال)`,
      `تم تسجيل خصم مالي بمبلغ ${amount} ريال سعودي على حسابك لشهر ${monthKey}.\nالسبب: ${reason}`,
      emp.id,
      req.user.id,
    );
    annId = ar.lastInsertRowid;
    const ann = q.get('SELECT a.*, u.full_name AS author_name FROM announcements a LEFT JOIN users u ON u.id = a.created_by WHERE a.id = ?', annId);
    if (ann) pushAnnouncement(ann);
  }

  const r = q.run(
    "INSERT INTO deductions(user_id, amount, reason, month_key, status, announcement_id, created_by, notes) VALUES(?, ?, ?, ?, 'pending', ?, ?, ?)",
    emp.id, amount, reason, monthKey, annId, req.user.id, String(b.notes || '').trim() || null,
  );
  logActivity(req.user.id, 'deduction', `تسجيل خصم ${amount} ر.س على ${emp.full_name}: ${reason}`);
  const row = q.get(`SELECT d.*, u.full_name AS employee_name, cu.full_name AS author_name FROM deductions d JOIN users u ON u.id = d.user_id LEFT JOIN users cu ON cu.id = d.created_by WHERE d.id = ?`, r.lastInsertRowid);
  res.json({ deduction: row });
}));

app.patch('/api/admin/deductions/:id', admin, wrap((req, res) => {
  const id = Number(req.params.id);
  const existing = q.get('SELECT * FROM deductions WHERE id = ?', id);
  if (!existing) return bad(res, 'السجل غير موجود', 404);
  const b = req.body || {};
  const nextStatus = ['pending', 'settled', 'waived'].includes(b.status) ? b.status : existing.status;
  const nextAmount = b.amount !== undefined && Number(b.amount) > 0 ? Number(b.amount) : existing.amount;
  const nextReason = b.reason !== undefined && String(b.reason).trim() ? String(b.reason).trim() : existing.reason;
  const nextNotes = b.notes !== undefined ? String(b.notes).trim() : existing.notes;
  const settledAt = nextStatus === 'settled' ? (existing.settled_at || nowIso()) : null;
  q.run('UPDATE deductions SET status = ?, amount = ?, reason = ?, notes = ?, settled_at = ? WHERE id = ?',
    nextStatus, nextAmount, nextReason, nextNotes, settledAt, id);
  res.json({ ok: true });
}));

app.post('/api/admin/deductions/settle-month', admin, wrap((req, res) => {
  const b = req.body || {};
  const userId = Number(b.user_id);
  const monthKey = /^\d{4}-\d{2}$/.test(String(b.month_key || '')) ? String(b.month_key) : today().slice(0, 7);
  if (!userId) return bad(res, 'الموظف مطلوب');
  const r = q.run("UPDATE deductions SET status = 'settled', settled_at = ? WHERE user_id = ? AND month_key = ? AND status = 'pending'",
    nowIso(), userId, monthKey);
  logActivity(req.user.id, 'deduction_settle', `تسوية خصميات شهر ${monthKey} للموظف #${userId} (${r.changes} بند)`);
  res.json({ ok: true, settledCount: r.changes });
}));

app.delete('/api/admin/deductions/:id', admin, wrap((req, res) => {
  q.run('DELETE FROM deductions WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
}));

// ---------- توزيع المعاملات العشوائي العادل + المهلة والملفات ----------
const DEAL_SELECT = `
  SELECT d.*, u.full_name AS assigned_name, u.phone AS assigned_phone,
    (SELECT COUNT(*) FROM deal_files f WHERE f.deal_id = d.id) AS files_count
  FROM deals d JOIN users u ON u.id = d.assigned_to`;
const canAccessDeal = (req, d) => d && (req.user.role === 'admin' || d.assigned_to === req.user.id);

app.get('/api/deals', auth, wrap((req, res) => {
  Deals.processDealTimers(pushAnnouncement);
  const rows = req.user.role === 'admin'
    ? q.all(`${DEAL_SELECT} ORDER BY CASE d.status WHEN 'pending_accept' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, COALESCE(d.deadline_at, d.created_at) ASC LIMIT 300`)
    : q.all(`${DEAL_SELECT} WHERE d.assigned_to = ? ORDER BY CASE d.status WHEN 'pending_accept' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, COALESCE(d.deadline_at, d.created_at) ASC LIMIT 200`, req.user.id);
  res.json({ rows: rows.map(Deals.enrichDeal) });
}));
app.get('/api/deals/:id', auth, wrap((req, res) => {
  Deals.processDealTimers(pushAnnouncement);
  const d = q.get(`${DEAL_SELECT} WHERE d.id = ?`, Number(req.params.id));
  if (!canAccessDeal(req, d)) return bad(res, 'غير موجود أو تم تحويل المعاملة لموظف آخر', 404);
  const files = q.all('SELECT f.*, u.full_name AS uploader_name FROM deal_files f LEFT JOIN users u ON u.id = f.uploaded_by WHERE f.deal_id = ? ORDER BY f.created_at DESC', d.id);
  const history = q.all('SELECT h.*, u.full_name AS user_name FROM deal_history h LEFT JOIN users u ON u.id = h.user_id WHERE h.deal_id = ? ORDER BY h.created_at DESC', d.id);
  res.json({ deal: Deals.enrichDeal(d), files, history });
}));
app.post('/api/deals', auth, wrap((req, res) => {
  const b = req.body || {};
  const phone = String(b.phone || '').trim();
  const company = String(b.company || '').trim() || null;
  const clientName = String(b.client_name || '').trim() || null;
  if (!phone && !company && !clientName) return bad(res, 'أدخل اسم المنشأة أو رقم التواصل');
  const at = nowIso();
  const deadline = Deals.plusDaysIso(10);
  const cr = q.run(
    `INSERT INTO contacts(owner_id, type, name, phone, company, city, status, notes, created_by) VALUES(?, 'client', ?, ?, ?, ?, 'new', ?, ?)`,
    req.user.id, clientName || company || phone, phone || null, company, String(b.city || '').trim() || null, String(b.employee_notes || '').trim() || null, req.user.id,
  );
  const contactId = cr.lastInsertRowid;
  const r = q.run(
    `INSERT INTO deals(client_name, phone, company, city, financing_type, requested_amount, employee_notes, status, assigned_to, contact_id, assigned_at, accepted_at, deadline_at, sla_days, created_by)
     VALUES(?, ?, ?, ?, ?, ?, ?, 'in_progress', ?, ?, ?, ?, ?, 10, ?)`,
    clientName, phone || '—', company, String(b.city || '').trim() || null,
    String(b.financing_type || '').trim() || null, Number(b.requested_amount) || null,
    String(b.employee_notes || '').trim() || null, req.user.id, contactId, at, at, deadline, req.user.id,
  );
  const deal = q.get(`${DEAL_SELECT} WHERE d.id = ?`, r.lastInsertRowid);
  recordEstablishment({
    name: company || clientName || phone, owner_name: company ? clientName : null,
    phone: phone || null, city: String(b.city || '').trim() || null, source: 'deal',
    contact_id: contactId, deal_id: deal.id, registered_by: req.user.id,
  });
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    deal.id, req.user.id, 'created', `إضافة منشأة جديدة بواسطة ${req.user.full_name} — بدأ العد التنازلي (10 أيام)`);
  logActivity(req.user.id, 'contact_add', `إضافة منشأة جديدة بسجل المعاملات: ${Deals.dealLabel(deal)} (مهلة 10 أيام)`);
  res.json({ deal: Deals.enrichDeal(deal) });
}));
app.post('/api/deals/:id/accept', auth, wrap((req, res) => {
  const d = q.get('SELECT * FROM deals WHERE id = ?', Number(req.params.id));
  if (!d || d.assigned_to !== req.user.id) return bad(res, 'غير موجود', 404);
  if (d.status !== 'pending_accept') return res.json({ deal: Deals.enrichDeal(q.get(`${DEAL_SELECT} WHERE d.id = ?`, d.id)) });
  const at = nowIso();
  const sla = d.sla_days || 10;
  const deadline = Deals.plusDaysIso(sla);
  // إنشاء جهة اتصال مرتبطة تلقائياً إن لم توجد
  let contactId = d.contact_id;
  if (!contactId) {
    const cr = q.run(`INSERT INTO contacts(owner_id, type, name, phone, company, city, status, notes, created_by) VALUES(?, 'client', ?, ?, ?, ?, 'new', ?, ?)`,
      req.user.id, d.client_name || d.company || d.phone, d.phone, d.company || null, d.city || null, d.admin_notes || null, req.user.id);
    contactId = cr.lastInsertRowid;
  }
  let details = {};
  try { details = d.details_json ? JSON.parse(d.details_json) : {}; } catch { details = {}; }
  const evalDeadline = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  details.eval_deadline_at = evalDeadline;
  q.run("UPDATE deals SET status = 'in_progress', accepted_at = ?, deadline_at = ?, contact_id = ?, details_json = ? WHERE id = ?", at, deadline, contactId, JSON.stringify(details), d.id);
  recordEstablishment({
    name: d.company || d.client_name || d.phone, owner_name: d.company ? d.client_name : null,
    phone: d.phone && d.phone !== '—' ? d.phone : null, city: d.city, source: 'deal',
    contact_id: contactId, deal_id: d.id, registered_by: req.user.id,
  });
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    d.id, req.user.id, 'accepted', `تم الاستلام بواسطة ${req.user.full_name} — بدأت مهلة ${sla} أيام + مهلة الرد على الأهلية خلال ساعة واحدة`);
  logActivity(req.user.id, 'deal_accept', `استلام معاملة: ${Deals.dealLabel(d)} (مهلة ${sla} أيام + تقييم خلال ساعة)`);
  const evalTimeAr = new Intl.DateTimeFormat('ar-SA', { timeZone: getSettings().timezone || 'Asia/Riyadh', hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date(evalDeadline));
  Deals.notifyEmployee(
    req.user.id,
    `⏱️ تنبيه عاجل: الرد خلال ساعة واحدة — ${Deals.dealLabel(d)}`,
    `تم استلام المعاملة وبدأ العد التنازلي الآن!\nيجب عليك فحص المنشأة ومرفقاتها والرد خلال ساعة واحدة فقط (قبل ${evalTimeAr}):\nهل المنشأة مناسبة ومؤهلة للتمويل أم لا؟`,
    'urgent',
    pushAnnouncement,
    d.created_by || null,
  );
  res.json({ deal: Deals.enrichDeal(q.get(`${DEAL_SELECT} WHERE d.id = ?`, d.id)), eval_deadline_at: evalDeadline });
}));
app.post('/api/deals/:id/evaluate', auth, wrap((req, res) => {
  const d = q.get('SELECT * FROM deals WHERE id = ?', Number(req.params.id));
  if (!canAccessDeal(req, d)) return bad(res, 'غير موجود', 404);
  const eligible = req.body?.eligible === true || req.body?.eligible === 'true';
  const reason = String(req.body?.reason || '').trim();
  if (!eligible && !reason) return bad(res, 'يرجى كتابة سبب عدم الأهلية');
  const at = nowIso();
  let details = {};
  try { details = d.details_json ? JSON.parse(d.details_json) : {}; } catch { details = {}; }
  const withinHour = details.eval_deadline_at ? Date.now() <= new Date(details.eval_deadline_at).getTime() : true;
  details.eval_result = eligible ? 'eligible' : 'not_eligible';
  details.eval_reason = reason || (eligible ? 'المنشأة مناسبة ومؤهلة للتمويل' : '');
  details.eval_at = at;
  details.eval_by = req.user.full_name;
  details.eval_within_hour = withinHour;
  q.run('UPDATE deals SET details_json = ? WHERE id = ?', JSON.stringify(details), d.id);
  const verdictTxt = eligible ? 'مناسبة ومؤهلة للتمويل ✓' : `غير مؤهلة (${reason})`;
  const slaTag = withinHour ? 'خلال الساعة' : 'بعد انتهاء مهلة الساعة';
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    d.id, req.user.id, 'evaluated', `تقييم الأهلية الأولي (${slaTag}): ${verdictTxt}`);
  logActivity(req.user.id, 'deal_evaluate', `تقييم أهلية معاملة ${Deals.dealLabel(d)}: ${verdictTxt} (${slaTag})`);
  res.json({ deal: Deals.enrichDeal(q.get(`${DEAL_SELECT} WHERE d.id = ?`, d.id)) });
}));
app.put('/api/deals/:id', auth, wrap((req, res) => {
  const d = q.get('SELECT * FROM deals WHERE id = ?', Number(req.params.id));
  if (!canAccessDeal(req, d)) return bad(res, 'غير موجود', 404);
  const b = req.body || {};
  const details = b.details ? JSON.stringify(b.details) : d.details_json;
  q.run(`UPDATE deals SET client_name=?, company=?, city=?, financing_type=?, requested_amount=?, employee_notes=?, details_json=? WHERE id=?`,
    b.client_name ?? d.client_name, b.company ?? d.company, b.city ?? d.city,
    b.financing_type ?? d.financing_type, b.requested_amount !== undefined ? (Number(b.requested_amount) || null) : d.requested_amount,
    b.employee_notes ?? d.employee_notes, details, d.id);
  if (d.contact_id && (b.client_name || b.company || b.city)) {
    q.run('UPDATE contacts SET name = COALESCE(?, name), company = COALESCE(?, company), city = COALESCE(?, city), updated_at = ? WHERE id = ?',
      b.client_name || null, b.company || null, b.city || null, nowIso(), d.contact_id);
  }
  recordEstablishment({
    name: b.company ?? d.company ?? b.client_name ?? d.client_name ?? d.phone,
    owner_name: (b.company ?? d.company) ? (b.client_name ?? d.client_name) : null,
    phone: d.phone && d.phone !== '—' ? d.phone : null,
    city: b.city ?? d.city, source: 'deal', contact_id: d.contact_id, deal_id: d.id, registered_by: req.user.id,
  });
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    d.id, req.user.id, 'updated', `تحديث بيانات المعاملة بواسطة ${req.user.full_name}`);
  res.json({ deal: Deals.enrichDeal(q.get(`${DEAL_SELECT} WHERE d.id = ?`, d.id)) });
}));
app.post('/api/deals/:id/complete', auth, wrap((req, res) => {
  const d = q.get('SELECT * FROM deals WHERE id = ?', Number(req.params.id));
  if (!canAccessDeal(req, d)) return bad(res, 'غير موجود', 404);
  const at = nowIso();
  const note = String(req.body?.note || '').trim();
  let details = {};
  try { details = d.details_json ? JSON.parse(d.details_json) : {}; } catch { details = {}; }
  if (req.body?.audit && typeof req.body.audit === 'object') {
    details.pre_submit_audit = { ...req.body.audit, audited_at: at, audited_by: req.user.full_name };
  }
  q.run("UPDATE deals SET status = 'completed', completed_at = ?, details_json = ?, employee_notes = CASE WHEN ? != '' THEN COALESCE(employee_notes || char(10), '') || ? ELSE employee_notes END WHERE id = ?",
    at, JSON.stringify(details), note, note, d.id);
  if (d.contact_id) q.run("UPDATE contacts SET status = 'submitted', updated_at = ? WHERE id = ?", at, d.contact_id);
  const auditTag = req.body?.audit?.passed ? ' (تمت مراجعة المراجع الذكي قبل الرفع ✓)' : '';
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    d.id, req.user.id, 'completed', `تم إكمال المعاملة وتقديمها بواسطة ${req.user.full_name}${auditTag}${note ? ': ' + note : ''}`);
  logActivity(req.user.id, 'deal_complete', `إكمال معاملة: ${Deals.dealLabel(d)}${auditTag}`);
  res.json({ deal: Deals.enrichDeal(q.get(`${DEAL_SELECT} WHERE d.id = ?`, d.id)) });
}));
app.post('/api/deals/:id/files', auth, express.json({ limit: '15mb' }), wrap((req, res) => {
  const d = q.get('SELECT * FROM deals WHERE id = ?', Number(req.params.id));
  if (!canAccessDeal(req, d)) return bad(res, 'غير موجود', 404);
  const { name, mime, data } = req.body || {};
  if (!name || !data) return bad(res, 'اختر ملفاً للرفع');
  const cleanName = path.basename(String(name)).slice(0, 180);
  const ext = path.extname(cleanName).toLowerCase();
  if (!['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.doc', '.docx', '.xls', '.xlsx', '.txt', '.zip'].includes(ext)) {
    return bad(res, 'نوع الملف غير مدعوم (المدعوم: PDF، صور، Word، Excel، ZIP)');
  }
  const b64 = String(data).includes(',') ? String(data).split(',')[1] : String(data);
  const buf = Buffer.from(b64, 'base64');
  if (!buf.length || buf.length > 10 * 1024 * 1024) return bad(res, 'حجم الملف يجب ألا يتجاوز 10 ميجابايت');
  const stored = `${d.id}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, stored), buf);
  const r = q.run('INSERT INTO deal_files(deal_id, uploaded_by, original_name, stored_name, mime_type, size_bytes) VALUES(?, ?, ?, ?, ?, ?)',
    d.id, req.user.id, cleanName, stored, String(mime || 'application/octet-stream').slice(0, 100), buf.length);
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    d.id, req.user.id, 'file_upload', `رفع ملف: ${cleanName}`);
  logActivity(req.user.id, 'deal_file', `رفع ملف (${cleanName}) لمعاملة ${Deals.dealLabel(d)}`);
  res.json({ file: q.get('SELECT * FROM deal_files WHERE id = ?', r.lastInsertRowid) });
}));

function normalizeArText(s) {
  return String(s || '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function hijriToApproxGregorianIso(hYear, hMonth, hDay) {
  // Approximate Kuwaiti algorithm (accurate within ~1 day for 1400-1500H)
  const jd = Math.floor((11 * hYear + 3) / 30) + 354 * hYear + 30 * hMonth - Math.floor((hMonth - 1) / 2) + hDay + 1948440 - 385;
  const l = jd + 68569;
  const n = Math.floor((4 * l) / 146097);
  const l2 = l - Math.floor((146097 * n + 3) / 4);
  const i = Math.floor((4000 * (l2 + 1)) / 1461001);
  const l3 = l2 - Math.floor((1461 * i) / 4) + 31;
  const j = Math.floor((80 * l3) / 2447);
  const day = l3 - Math.floor((2447 * j) / 80);
  const l4 = Math.floor(j / 11);
  const month = j + 2 - 12 * l4;
  const year = 100 * (n - 49) + i + l4;
  if (year < 2000 || year > 2100) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function inspectDocumentBuffer(buf, ext, docType, explicitExpiry, ctx = {}) {
  const checks = [];
  const warnings = [];
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 24);
  let text = '';

  // 1. Duplicate file check across other slots
  if (ctx.existingHashes && ctx.existingHashes.has(sha256)) {
    const dupLabel = ctx.existingHashes.get(sha256);
    if (dupLabel && dupLabel !== ctx.docLabel) {
      const msg = `تكرار ملف: هذا الملف مطابق تماماً لمستند مرفوع مسبقاً في خانة «${dupLabel}» — تأكد من عدم الرفع بالخطأ!`;
      warnings.push(msg);
      checks.push({ label: 'عدم تكرار الملف', ok: false, detail: msg });
    }
  } else {
    checks.push({ label: 'عدم تكرار الملف', ok: true, detail: 'ملف فريد غير مكرر في خانة أخرى' });
  }

  if (ext === '.txt') {
    text = buf.toString('utf8');
  } else if (ext === '.pdf') {
    const isPdf = buf.slice(0, 5).toString('ascii') === '%PDF-';
    checks.push({ label: 'سلامة ملف PDF', ok: isPdf, detail: isPdf ? 'ملف PDF سليم' : 'ترويسة PDF غير صالحة' });
    const raw = buf.toString('latin1');
    if (/\/Encrypt\b/.test(raw)) {
      warnings.push('ملف PDF محمي بكلمة مرور — قد ترفضه الجهة التمويلية، يُنصح برفع نسخة غير محمية.');
    }
    const pages = (raw.match(/\/Type\s*\/Page\b/g) || []).length;
    if (pages > 0) checks.push({ label: 'عدد الصفحات', ok: true, detail: `${pages} صفحة` });
    text = buf.toString('utf8').replace(/[^\u0600-\u06FF0-9a-zA-Z\s/\-.:]/g, ' ');
  } else if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
    checks.push({ label: 'صورة مرفقة', ok: buf.length > 5000, detail: buf.length > 5000 ? 'دقة مناسبة للفحص البصري' : 'حجم الصورة صغير جداً — تأكد من وضوحها' });
    if (buf.length <= 5000) warnings.push('حجم الصورة صغير جداً وقد تكون غير واضحة للجهة التمويلية.');
  } else {
    text = buf.toString('utf8').replace(/[^\u0600-\u06FF0-9a-zA-Z\s/\-.:]/g, ' ');
  }

  const normText = normalizeArText(text);
  const hasRichText = normText.length > 60;

  // 2. Wrong-slot conflict detection + ZATCA VAT Return vs Filing Acknowledgement vs Payment Receipt
  if (hasRichText) {
    const SLOT_SIGNATURES = [
      { type: 'cr', label: 'السجل التجاري', rx: /السجل التجاري|وزاره التجاره|سجل تجاري/ },
      { type: 'bank_statement', label: 'كشف الحساب البنكي', rx: /كشف حساب|الرصيد الافتتاحي|iban|رصيد الحساب|كشف الحساب/ },
      { type: 'zakat', label: 'شهادة الزكاة والضريبة', rx: /شهاده الزكاه|شهاده تسجيل/ },
      { type: 'gosi', label: 'شهادة التأمينات الاجتماعية', rx: /التامينات الاجتماعيه|المؤسسه العامه للتامينات/ },
      { type: 'national_address', label: 'العنوان الوطني', rx: /العنوان الوطني|سبل|البريد السعودي|المختصر/ },
      { type: 'id', label: 'الهوية الوطنية / الإقامة', rx: /الهويه الوطنيه|بطاقه الاحوال|هويه مقيم/ },
    ];

    // تفريق دقيق لمستندات ضريبة القيمة المضافة (ZATCA): إقرار ضريبي تفصيلي vs إشعار استلام إقرار vs إشعار سداد
    const isVatAckReceipt = /اشعار استلام|تم استلام الاقرار|استلام اقرار ضريبي|acknowledgement|receipt of filing|تاكيد استلام الاقرار/.test(normText);
    const isVatReturnDetail = /المبيعات الخاضعه|اجمالي المبيعات|المشتريات الخاضعه|ضريبه المخرجات|صافي الضريبه المستحقه|نموذج الاقرار الضريبي|standard rated sales|total vat due/.test(normText);
    const isVatPaymentReceipt = /ايصال سداد|اشعار سداد|تم السداد|رقم الفاتوره|فاتوره سداد|المبلغ المسدد|سداد المدفوعات|sadad|payment receipt/.test(normText);

    if (docType === 'tax_return' || docType === 'tax_returns') {
      if (isVatAckReceipt && !isVatReturnDetail) {
        const msg = 'تنبيه هام: هذا الملف «إشعار استلام إقرار ضريبي» وليس «الإقرار الضريبي التفصيلي»! المطلوب للتمويل هو نموذج الإقرار الضريبي الذي يوضح المبيعات والمشتريات.';
        warnings.push(msg);
        checks.push({ label: 'تفريق الإقرار عن إشعار الاستلام', ok: false, detail: msg });
      } else if (isVatPaymentReceipt && !isVatReturnDetail) {
        const msg = 'تنبيه تعارض خانة: هذا الملف «إشعار سداد ضريبي» وليس «إقراراً ضريبياً» — يرجى وضعه في أيقونة إشعار السداد!';
        warnings.push(msg);
        checks.push({ label: 'تطابق نوع المستند', ok: false, detail: msg });
      } else if (isVatReturnDetail) {
        checks.push({ label: 'التحقق من الإقرار الضريبي', ok: true, detail: 'تم التحقق: إقرار ضريبي تفصيلي (يحتوي بيانات المبيعات والضريبة) ✓' });
      }
    } else if (docType === 'tax_payment') {
      if (isVatReturnDetail && !isVatPaymentReceipt) {
        const msg = 'تنبيه تعارض خانة: هذا الملف «إقرار ضريبي» وليس «إشعار سداد» — يرجى وضعه في أيقونة الإقرار الضريبي!';
        warnings.push(msg);
        checks.push({ label: 'تطابق نوع المستند', ok: false, detail: msg });
      } else if (isVatAckReceipt && !isVatPaymentReceipt) {
        const msg = 'تنبيه هام: هذا «إشعار استلام إقرار» وليس «إشعار سداد الضريبة» — المطلوب إيصال/إشعار السداد الفعلي!';
        warnings.push(msg);
        checks.push({ label: 'تطابق إشعار السداد', ok: false, detail: msg });
      } else if (isVatPaymentReceipt) {
        checks.push({ label: 'التحقق من إشعار السداد', ok: true, detail: 'تم التحقق: إشعار/إيصال سداد ضريبي ✓' });
      }
    }

    const ownSig = SLOT_SIGNATURES.find((s) => s.type === docType);
    if (ownSig && !ownSig.rx.test(normText)) {
      const otherHit = SLOT_SIGNATURES.find((s) => s.type !== docType && s.rx.test(normText));
      if (otherHit) {
        const msg = `تعارض خانة المستند: النص داخل الملف يخص «${otherHit.label}» وليس «${ownSig.label}» — تأكد من وضعه في أيقونته الصحيحة!`;
        warnings.push(msg);
        checks.push({ label: 'تطابق نوع المستند', ok: false, detail: msg });
      }
    } else if (ownSig && ownSig.rx.test(normText)) {
      checks.push({ label: 'تطابق نوع المستند', ok: true, detail: `تم التحقق من محتوى ${ownSig.label} ✓` });
    }

    // مطابقة النماذج المرجعية المدرّبة من قِبل الأدمن (مكتبة تعريف المستندات)
    try {
      const s = getSettings();
      const templates = Array.isArray(s.doc_reference_templates) ? s.doc_reference_templates : [];
      if (templates.length) {
        const scoreTpl = (tpl) => {
          const kws = Array.isArray(tpl.keywords) ? tpl.keywords : [];
          if (!kws.length) return 0;
          const hits = kws.filter((k) => normText.includes(normalizeArText(k))).length;
          return hits / kws.length;
        };
        const scored = templates.map((t) => ({ tpl: t, score: scoreTpl(t) })).sort((a, b) => b.score - a.score);
        const best = scored[0];
        if (best && best.score >= 0.45) {
          const expectedMatch = scored.find((x) => x.tpl.doc_type === docType);
          if (best.tpl.doc_type !== docType && (!expectedMatch || best.score - expectedMatch.score >= 0.25)) {
            const msg = `تعارض حسب مكتبة المستندات المدرّبة: هذا الملف يطابق نموذج «${best.tpl.name}» (${Math.round(best.score * 100)}%) وليس الخانة المطلوبة!`;
            warnings.push(msg);
            checks.push({ label: 'مطابقة النماذج المدرّبة', ok: false, detail: msg });
          } else if (best.tpl.doc_type === docType) {
            checks.push({ label: 'مطابقة النماذج المدرّبة', ok: true, detail: `يطابق النموذج المرجعي «${best.tpl.name}» (${Math.round(best.score * 100)}%) ✓` });
          }
        }
      }
    } catch { /* ignore */ }

    // 3. Facility / Owner name consistency check
    const stopWords = new Set(['مؤسسه', 'شركه', 'المحدوده', 'للتجاره', 'للمقاولات', 'التجاريه', 'ذات', 'مسؤوليه', 'محدوده', 'بن', 'بنت', 'عبد', 'ال']);
    const companyTokens = normalizeArText(ctx.company || '').split(' ').filter((w) => w.length >= 3 && !stopWords.has(w));
    const ownerTokens = normalizeArText(ctx.clientName || '').split(' ').filter((w) => w.length >= 3 && !stopWords.has(w));
    if (companyTokens.length && ['cr', 'zakat', 'vat', 'gosi', 'bank_statement', 'saudization', 'baladi', 'tax_returns', 'tax_return', 'tax_payment'].includes(docType)) {
      const matched = companyTokens.some((t) => normText.includes(t));
      if (!matched) {
        const msg = `تعارض محتمل في اسم المنشأة: لم يُعثر على «${ctx.company}» داخل نص المستند — راجع تطابق الاسم قبل الرفع.`;
        warnings.push(msg);
        checks.push({ label: 'تطابق اسم المنشأة', ok: false, detail: msg });
      } else {
        checks.push({ label: 'تطابق اسم المنشأة', ok: true, detail: `متطابق مع «${ctx.company}» ✓` });
      }
    }
    if (ownerTokens.length && ['id', 'application_form'].includes(docType)) {
      const matched = ownerTokens.some((t) => normText.includes(t));
      if (!matched) {
        const msg = `تعارض محتمل في اسم المالك: لم يُعثر على «${ctx.clientName}» داخل نص المستند — راجع تطابق الاسم.`;
        warnings.push(msg);
        checks.push({ label: 'تطابق اسم المالك', ok: false, detail: msg });
      } else {
        checks.push({ label: 'تطابق اسم المالك', ok: true, detail: `متطابق مع «${ctx.clientName}» ✓` });
      }
    }
  }

  // 4. فحص نموذج الطلب
  if (docType === 'application_form') {
    const hasCR = /\b[147]\d{9}\b/.test(text) || /السجل التجاري|سجل تجاري/.test(text);
    const hasId = /\b[12]\d{9}\b/.test(text) || /الهوية|الإقامة/.test(text);
    const hasPhone = /\b05\d{8}\b/.test(text) || /جوال|هاتف/.test(text);
    const hasSign = /توقيع|التوقيع|الختم|ختم|المفوض/.test(text);
    const hasAmount = /المبلغ|التمويل|ريال/.test(text);
    if (text.trim().length > 40) {
      checks.push({ label: 'بيانات السجل التجاري', ok: hasCR, detail: hasCR ? 'موجود في النموذج' : 'لم يُرصد نصياً — تأكد منه بصرياً' });
      checks.push({ label: 'رقم الهوية / الإقامة', ok: hasId, detail: hasId ? 'موجود في النموذج' : 'لم يُرصد نصياً — تأكد منه بصرياً' });
      checks.push({ label: 'رقم الجوال والتواصل', ok: hasPhone, detail: hasPhone ? 'موجود في النموذج' : 'لم يُرصد نصياً — تأكد منه بصرياً' });
      checks.push({ label: 'مبلغ التمويل المطلوب', ok: hasAmount, detail: hasAmount ? 'موجود في النموذج' : 'تأكد من كتابة المبلغ المطلوب' });
      checks.push({ label: 'خانة التوقيع والختم', ok: hasSign, detail: hasSign ? 'مرصودة — تحقق من التوقيع الفعلي بصرياً' : 'تأكد من وجود التوقيع والختم في أسفل النموذج' });
    } else {
      warnings.push('النموذج عبارة عن صورة أو PDF ممسوح ضوئياً — راجع المعاينة الفورية للتأكد من تعبئة جميع الحقول والتواقيع والأختام.');
    }
  }

  // 5. فحص تاريخ الانتهاء (ميلادي + هجري 144x)
  let detectedDate = /^\d{4}-\d{2}-\d{2}$/.test(String(explicitExpiry || '').trim()) ? String(explicitExpiry).trim() : null;
  let hijriSource = null;
  if (!detectedDate && text) {
    const isoM = text.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/);
    if (isoM) {
      detectedDate = `${isoM[1]}-${String(isoM[2]).padStart(2, '0')}-${String(isoM[3]).padStart(2, '0')}`;
    } else {
      const dmyM = text.match(/\b(0?[1-9]|[12]\d|3[01])[-/](0?[1-9]|1[0-2])[-/](20\d{2})\b/);
      if (dmyM) {
        detectedDate = `${dmyM[3]}-${String(dmyM[2]).padStart(2, '0')}-${String(dmyM[1]).padStart(2, '0')}`;
      } else {
        const hYmd = text.match(/\b(14[45]\d)[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|30)\b/);
        const hDmy = !hYmd ? text.match(/\b(0?[1-9]|[12]\d|30)[-/](0?[1-9]|1[0-2])[-/](14[45]\d)\b/) : null;
        if (hYmd) {
          hijriSource = `${hYmd[1]}/${hYmd[2]}/${hYmd[3]} هـ`;
          detectedDate = hijriToApproxGregorianIso(Number(hYmd[1]), Number(hYmd[2]), Number(hYmd[3]));
        } else if (hDmy) {
          hijriSource = `${hDmy[3]}/${hDmy[2]}/${hDmy[1]} هـ`;
          detectedDate = hijriToApproxGregorianIso(Number(hDmy[3]), Number(hDmy[2]), Number(hDmy[1]));
        }
      }
    }
  }

  let expiryStatus = 'unknown';
  let daysRemaining = null;
  let expiryMessage = 'لم يُحدد تاريخ انتهاء — أدخل تاريخ الانتهاء إن كان المستند له صلاحية محددة.';
  if (detectedDate) {
    const diff = Math.ceil((new Date(detectedDate + 'T23:59:59Z') - Date.now()) / 86400000);
    daysRemaining = diff;
    const dateLabel = hijriSource ? `${hijriSource} (≈ ${detectedDate})` : detectedDate;
    if (diff < 0) {
      expiryStatus = 'expired';
      expiryMessage = `منتهي الصلاحية منذ ${Math.abs(diff)} يوم (${dateLabel}) — يجب تجديد المستند قبل رفع الطلب!`;
      warnings.push(expiryMessage);
    } else if (diff <= 30) {
      expiryStatus = 'expiring_soon';
      expiryMessage = `قارب على الانتهاء — متبقي ${diff} يوم فقط (${dateLabel}).`;
      warnings.push(expiryMessage);
    } else {
      expiryStatus = 'valid';
      expiryMessage = `ساري المفعول (متبقي ${diff} يوم حتى ${dateLabel}).`;
    }
    checks.push({ label: 'صلاحية المستند', ok: expiryStatus !== 'expired', detail: expiryMessage });
  }

  return { checks, warnings, expiryDate: detectedDate, expiryStatus, daysRemaining, expiryMessage, sha256 };
}

function buildZipFromBuffers(entries) {
  const parts = [];
  const centrals = [];
  let offset = 0;
  for (const ent of entries) {
    const raw = Buffer.isBuffer(ent.data) ? ent.data : Buffer.from(String(ent.data || ''), 'utf8');
    const comp = zlib.deflateRawSync(raw, { level: 6 });
    const nameBuf = Buffer.from(ent.name, 'utf8');
    const crc = crc32(raw);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nameBuf.length, 26);
    parts.push(lh, nameBuf, comp);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + comp.length;
  }
  const cBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cBuf.length, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cBuf, eocd]);
}

app.post('/api/deals/:id/inspect-file', auth, express.json({ limit: '15mb' }), wrap((req, res) => {
  const d = q.get('SELECT * FROM deals WHERE id = ?', Number(req.params.id));
  if (!canAccessDeal(req, d)) return bad(res, 'غير موجود', 404);
  const { name, mime, data, doc_type = 'other', doc_label = 'مستند', expiry_date = '', slot_key = '' } = req.body || {};
  if (!name || !data) return bad(res, 'اختر ملفاً للفحص');
  const cleanName = path.basename(String(name)).slice(0, 180);
  const ext = path.extname(cleanName).toLowerCase();
  if (!['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.doc', '.docx', '.xls', '.xlsx', '.txt', '.zip'].includes(ext)) {
    return bad(res, 'نوع الملف غير مدعوم (المدعوم: PDF، صور، Word، Excel، ZIP)');
  }
  const b64 = String(data).includes(',') ? String(data).split(',')[1] : String(data);
  const buf = Buffer.from(b64, 'base64');
  if (!buf.length || buf.length > 10 * 1024 * 1024) return bad(res, 'حجم الملف يجب ألا يتجاوز 10 ميجابايت');

  const stored = `${d.id}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, stored), buf);
  const r = q.run('INSERT INTO deal_files(deal_id, uploaded_by, original_name, stored_name, mime_type, size_bytes) VALUES(?, ?, ?, ?, ?, ?)',
    d.id, req.user.id, cleanName, stored, String(mime || 'application/octet-stream').slice(0, 100), buf.length);
  const fileRow = q.get('SELECT * FROM deal_files WHERE id = ?', r.lastInsertRowid);

  let details = {};
  try { details = d.details_json ? JSON.parse(d.details_json) : {}; } catch { details = {}; }
  const inspected = Array.isArray(details.inspected_docs) ? details.inspected_docs : [];
  const existingHashes = new Map();
  for (const prev of inspected) {
    if (prev.sha256) existingHashes.set(prev.sha256, prev.doc_label || prev.file_name);
  }

  const report = inspectDocumentBuffer(buf, ext, doc_type, expiry_date, {
    company: d.company,
    clientName: d.client_name,
    phone: d.phone,
    docLabel: String(doc_label || cleanName),
    existingHashes,
  });

  const entry = {
    file_id: fileRow.id,
    file_name: cleanName,
    doc_type,
    slot_key: String(slot_key || doc_label || ''),
    doc_label: String(doc_label || cleanName),
    sha256: report.sha256,
    expiry_date: report.expiryDate,
    expiry_status: report.expiryStatus,
    days_remaining: report.daysRemaining,
    expiry_message: report.expiryMessage,
    checks: report.checks,
    warnings: report.warnings,
    inspected_at: nowIso(),
  };
  inspected.unshift(entry);
  details.inspected_docs = inspected.slice(0, 80);

  // ربط الملف تلقائياً بخانة المستند وتحديث قائمة التحقق
  if (slot_key) {
    const slotMap = details.slot_files && typeof details.slot_files === 'object' ? { ...details.slot_files } : {};
    const curList = Array.isArray(slotMap[slot_key]) ? slotMap[slot_key] : [];
    curList.push({ file_id: fileRow.id, file_name: cleanName, warnings_count: report.warnings.length, expiry_status: report.expiryStatus });
    slotMap[slot_key] = curList;
    details.slot_files = slotMap;
    const checked = new Set(Array.isArray(details.docs_checked) ? details.docs_checked : []);
    checked.add(slot_key);
    details.docs_checked = [...checked];
  }

  q.run('UPDATE deals SET details_json = ? WHERE id = ?', JSON.stringify(details), d.id);
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    d.id, req.user.id, 'doc_inspect', `رفع وفحص ${entry.doc_label} (${cleanName}): ${report.warnings.length ? `يوجد ${report.warnings.length} تنبيه ⚠️` : 'سليم ✓'}`);
  res.json({ file: fileRow, inspection: entry, details });
}));

// توليد وتحميل حزمة ZIP منظمة لجميع مستندات المعاملة
app.get('/api/deals/:id/zip', auth, wrap((req, res) => {
  const d = q.get(`${DEAL_SELECT} WHERE d.id = ?`, Number(req.params.id));
  if (!canAccessDeal(req, d)) return bad(res, 'غير مصرح', 403);
  const files = q.all('SELECT * FROM deal_files WHERE deal_id = ? ORDER BY id ASC', d.id);
  if (!files.length) return bad(res, 'لا توجد مستندات مرفوعة لضغطها بعد', 400);

  let details = {};
  try { details = d.details_json ? JSON.parse(d.details_json) : {}; } catch { details = {}; }
  const inspectedByFile = new Map();
  for (const x of (Array.isArray(details.inspected_docs) ? details.inspected_docs : [])) {
    if (x.file_id && !inspectedByFile.has(x.file_id)) inspectedByFile.set(x.file_id, x);
  }

  const entries = [];
  const usedNames = new Set();
  const summaryLines = [
    `=== حزمة مستندات معاملة #TRX-${d.id} ===`,
    `اسم المنشأة: ${d.company || '—'}`,
    `اسم المالك / المسؤول: ${d.client_name || '—'}`,
    `رقم الجوال: ${d.phone || '—'}`,
    `نوع التمويل / الجهة: ${d.financing_type || '—'}`,
    `الموظف المسؤول: ${d.assigned_name || '—'}`,
    `تاريخ تجهيز الحزمة: ${nowIso()}`,
    `عدد الملفات المرفقة: ${files.length}`,
    '',
    '--- ملخص المستندات وتنبيهات الفحص الذكي ---',
  ];

  files.forEach((f, idx) => {
    const full = path.join(UPLOAD_DIR, path.basename(f.stored_name));
    if (!fs.existsSync(full)) return;
    const insp = inspectedByFile.get(f.id);
    const prefix = String(idx + 1).padStart(2, '0');
    const slotTag = insp?.doc_label ? String(insp.doc_label).replace(/[\\/:*?"<>|]/g, '_').slice(0, 48) + '_' : '';
    let entryName = `${prefix}_${slotTag}${path.basename(f.original_name).replace(/[\\/:*?"<>|]/g, '_')}`;
    let counter = 1;
    while (usedNames.has(entryName)) {
      const ext = path.extname(entryName);
      entryName = `${entryName.slice(0, -ext.length)}_${counter++}${ext}`;
    }
    usedNames.add(entryName);
    entries.push({ name: entryName, data: fs.readFileSync(full) });
    const warnText = insp?.warnings?.length ? `⚠️ تنبيهات: ${insp.warnings.join(' | ')}` : '✓ سليم';
    summaryLines.push(`${prefix}. ${insp?.doc_label || f.original_name} (${f.original_name}) -> ${warnText}`);
  });

  if (!entries.length) return bad(res, 'الملفات غير متوفرة على القرص حالياً', 404);
  entries.unshift({ name: '00_ملخص_المعاملة_والفحص.txt', data: Buffer.from('\uFEFF' + summaryLines.join('\r\n'), 'utf8') });

  const zipBuf = buildZipFromBuffers(entries);
  const safeBase = String(d.company || d.client_name || `deal_${d.id}`).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="TRX_${d.id}.zip"; filename*=UTF-8''${encodeURIComponent(`ملف_${safeBase}_TRX${d.id}.zip`)}`);
  res.send(zipBuf);
}));

// ضغط ورفع المعاملة للإدارة كطلب مرفوع للجهات التمويلية (حالة ابتدائية: تم التقديم)
app.post('/api/deals/:id/submit-package', auth, wrap((req, res) => {
  const d = q.get(`${DEAL_SELECT} WHERE d.id = ?`, Number(req.params.id));
  if (!canAccessDeal(req, d)) return bad(res, 'غير موجود', 404);
  const filesCount = q.get('SELECT COUNT(*) AS c FROM deal_files WHERE deal_id = ?', d.id)?.c || 0;
  if (!filesCount) return bad(res, 'ارفع المستندات الأساسية أولاً قبل إرسال الحزمة للإدارة', 400);

  const at = nowIso();
  const note = String(req.body?.note || '').trim();
  const readiness = req.body?.readiness && typeof req.body.readiness === 'object' ? req.body.readiness : null;
  let details = {};
  try { details = d.details_json ? JSON.parse(d.details_json) : {}; } catch { details = {}; }

  details.funding_stage = 'submitted';
  details.funding_stage_updated_at = at;
  details.funding_stage_updated_by = req.user.full_name;
  details.package_submitted_at = at;
  details.package_files_count = filesCount;
  if (readiness) details.package_readiness = readiness;
  delete details.admin_missing_docs;
  // إنهاء وحرق جلسة الوسيط/العميل المؤقتة تلقائياً فور الرفع للإدارة
  if (details.guest_portal && details.guest_portal.active) {
    details.guest_portal = {
      ...details.guest_portal,
      active: false,
      revoked_at: at,
      revoked_by: req.user.full_name,
      revoke_reason: 'تم استلام الملفات ورفع الحزمة للإدارة',
    };
  }

  q.run(
    "UPDATE deals SET status = 'completed', completed_at = COALESCE(completed_at, ?), details_json = ?, employee_notes = CASE WHEN ? != '' THEN COALESCE(employee_notes || char(10), '') || ? ELSE employee_notes END WHERE id = ?",
    at, JSON.stringify(details), note, note, d.id,
  );
  if (d.contact_id) q.run("UPDATE contacts SET status = 'submitted', updated_at = ? WHERE id = ?", at, d.contact_id);

  const pctStr = readiness?.overallPct != null ? ` (جاهزية ${readiness.overallPct}% · ${filesCount} ملف)` : ` (${filesCount} ملف)`;
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    d.id, req.user.id, 'package_submitted', `تم ضغط ورفع حزمة المعاملة للإدارة (تم التقديم 🔵)${pctStr} بواسطة ${req.user.full_name}${note ? ': ' + note : ''}`);
  logActivity(req.user.id, 'deal_package_submit', `رفع حزمة ZIP لمعاملة ${Deals.dealLabel(d)}${pctStr}`);

  // إشعار فوري لكل المدراء (الأدمن)
  const admins = q.all("SELECT id FROM users WHERE role = 'admin' AND active = 1");
  for (const adm of admins) {
    Deals.notifyEmployee(
      adm.id,
      `📦 طلب تمويل جديد مرفوع (ZIP) — ${d.company || d.client_name || d.phone}`,
      `رفع الموظف ${req.user.full_name} حزمة مستندات معاملة #TRX-${d.id}${pctStr}.\nافتح لوحة المعاملات لتحميل الملف المضغوط ZIP وتحديث حالة الطلب بضغطة زر.`,
      'urgent',
      pushAnnouncement,
      req.user.id,
    );
  }

  res.json({ deal: Deals.enrichDeal(q.get(`${DEAL_SELECT} WHERE d.id = ?`, d.id)), zip_url: `/api/deals/${d.id}/zip` });
}));

// ---------- بوابة الرفع المؤقتة للوسيط / العميل بكود دخول لمرة واحدة (Zero-Trust One-Time Portal) ----------
const guestPinAttempts = new Map();

function checkGuestRateLimit(ip, token) {
  const key = `${ip || 'x'}|${String(token || '').slice(0, 32)}`;
  const now = Date.now();
  const rec = guestPinAttempts.get(key) || { n: 0, resetAt: now + 15 * 60_000 };
  if (now > rec.resetAt) { rec.n = 0; rec.resetAt = now + 15 * 60_000; }
  rec.n += 1;
  guestPinAttempts.set(key, rec);
  return rec.n <= 12;
}

function resolveActiveGuestDeal(token, pin) {
  const cleanToken = String(token || '').trim();
  const cleanPin = String(pin || '').trim();
  if (!/^[a-f0-9]{16,40}$/i.test(cleanToken)) return { err: 'رابط الجلسة غير صالح', code: 404 };
  if (!/^\d{6}$/.test(cleanPin)) return { err: 'أدخل كود الدخول المكوّن من 6 أرقام', code: 400 };
  const candidates = q.all('SELECT * FROM deals WHERE details_json LIKE ? ORDER BY id DESC LIMIT 10', `%${cleanToken}%`);
  for (const d of candidates) {
    let details = {};
    try { details = d.details_json ? JSON.parse(d.details_json) : {}; } catch { continue; }
    const gp = details.guest_portal;
    if (!gp || gp.token !== cleanToken) continue;
    if (!gp.active) {
      return { err: 'تم إغلاق هذه الجلسة بأمان بعد استلام الملفات — لا يمكن الدخول إلا بكود جديد من الموظف المختص.', code: 403, closed: true };
    }
    if (gp.expires_at && Date.now() > new Date(gp.expires_at).getTime()) {
      return { err: 'انتهت صلاحية كود الدخول المؤقت — اطلب كوداً جديداً من الموظف المختص.', code: 403, closed: true };
    }
    if (sha(cleanPin) !== gp.pin_hash) {
      return { err: 'كود الدخول غير صحيح — تأكد من الأرقام الـ 6 وحاول مجدداً.', code: 401 };
    }
    return { deal: d, details, gp };
  }
  return { err: 'رابط الجلسة غير موجود أو انتهت صلاحيته', code: 404, closed: true };
}

function buildGuestSafePayload(d, details, gp) {
  const inspectedSummary = (Array.isArray(details.inspected_docs) ? details.inspected_docs : []).map((x) => ({
    file_id: x.file_id,
    file_name: x.file_name,
    slot_key: x.slot_key,
    doc_label: x.doc_label,
    expiry_status: x.expiry_status,
    warnings: x.warnings || [],
  }));
  return {
    deal_id: d.id,
    company: d.company || 'منشأة العميل',
    client_name: d.client_name || '',
    financing_type: d.financing_type || '',
    guest_name: gp.guest_name || '',
    doc_preset: details.doc_preset || 'general',
    is_foreign: !!details.is_foreign,
    is_contracting: !!details.is_contracting,
    custom_docs: Array.isArray(details.custom_docs) ? details.custom_docs : [],
    slot_files: details.slot_files && typeof details.slot_files === 'object' ? details.slot_files : {},
    docs_checked: Array.isArray(details.docs_checked) ? details.docs_checked : [],
    inspected_docs: inspectedSummary,
    expires_at: gp.expires_at,
    submitted_at: gp.submitted_at || null,
  };
}

function createGuestPortalSession(d, reqUser, guestName = '', presetOverride = '') {
  const at = nowIso();
  const token = crypto.randomBytes(12).toString('hex');
  const pin = String(crypto.randomInt(100000, 999999));
  const expiresAt = new Date(Date.now() + 72 * 3600_000).toISOString();
  const cleanGuest = String(guestName || '').trim().slice(0, 80);

  let details = {};
  try { details = d.details_json ? JSON.parse(d.details_json) : {}; } catch { details = {}; }
  if (presetOverride && !details.doc_preset) details.doc_preset = String(presetOverride).slice(0, 40);
  details.guest_portal = {
    token,
    pin_hash: sha(pin),
    active: true,
    guest_name: cleanGuest,
    created_at: at,
    created_by: reqUser.full_name,
    created_by_id: reqUser.id,
    created_by_role: reqUser.role,
    expires_at: expiresAt,
    submitted_at: null,
    revoked_at: null,
  };
  q.run('UPDATE deals SET details_json = ? WHERE id = ?', JSON.stringify(details), d.id);
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    d.id, reqUser.id, 'guest_invite', `توليد رابط وكود رفع مؤقت للوسيط/العميل${cleanGuest ? ` (${cleanGuest})` : ''} بواسطة ${reqUser.full_name}`);
  logActivity(reqUser.id, 'guest_invite', `فتح جلسة رفع مؤقتة (${cleanGuest || 'وسيط/عميل'}) لمعاملة #TRX-${d.id}`);

  // إشعار فوري لكل المدراء (الأدمن) بعلمهم بكل جلسة تُفتح ومَن فتحها
  const admins = q.all("SELECT id FROM users WHERE role = 'admin' AND active = 1");
  const roleLabel = reqUser.role === 'admin' ? 'المدير' : 'الموظف';
  for (const adm of admins) {
    if (adm.id === reqUser.id) continue;
    Deals.notifyEmployee(
      adm.id,
      `🔐 فتح جلسة رفع لوسيط/عميل — ${d.company || d.client_name || d.phone} (#TRX-${d.id})`,
      `فتح ${roleLabel} «${reqUser.full_name}» جلسة رفع مؤقتة للوسيط/العميل${cleanGuest ? ` (${cleanGuest})` : ''} على معاملة #TRX-${d.id}.\nستنتهي الجلسة وتُحرق تلقائياً فور مراجعة الموظف للملفات وضغطها ZIP وإرسالها للإدارة.`,
      'normal',
      pushAnnouncement,
      reqUser.id,
    );
  }
  return { deal_id: d.id, company: d.company || d.client_name || d.phone, token, pin, url_path: `/#/guest/${token}`, expires_at: expiresAt };
}

// 1) توليد رابط وكود 6 أرقام مؤقت للوسيط/العميل من داخل المعاملة (لأي موظف صاحب المعاملة أو الأدمن)
app.post('/api/deals/:id/guest-invite', auth, wrap((req, res) => {
  const d = q.get('SELECT * FROM deals WHERE id = ?', Number(req.params.id));
  if (!canAccessDeal(req, d)) return bad(res, 'غير موجود', 404);
  const out = createGuestPortalSession(d, req.user, req.body?.guest_name || '');
  res.json(out);
}));

// 1-ب) فتح جلسة رفع سريعة للوسيط/العميل من أي موظف أو من الأدمن (على معاملة حالية أو معاملة فورية جديدة)
app.post('/api/guest-sessions/quick-open', auth, wrap((req, res) => {
  const { deal_id, company = '', client_name = '', phone = '', guest_name = '', doc_preset = 'general' } = req.body || {};
  let d = null;
  if (deal_id) {
    d = q.get('SELECT * FROM deals WHERE id = ?', Number(deal_id));
    if (!canAccessDeal(req, d)) return bad(res, 'لا تملك صلاحية على هذه المعاملة', 403);
  } else {
    const cleanCompany = String(company || '').trim().slice(0, 120);
    const cleanClient = String(client_name || guest_name || '').trim().slice(0, 120);
    const cleanPhone = String(phone || '').trim().slice(0, 30) || '—';
    if (!cleanCompany && !cleanClient) return bad(res, 'أدخل اسم المنشأة أو اسم الوسيط / العميل');
    const at = nowIso();
    const deadline = new Date(Date.now() + 10 * 86400_000).toISOString();
    const initDetails = { doc_preset: String(doc_preset || 'general').slice(0, 40) };
    const r = q.run(
      `INSERT INTO deals(client_name, phone, company, status, assigned_to, assigned_at, accepted_at, deadline_at, sla_days, details_json, created_by)
       VALUES(?, ?, ?, 'in_progress', ?, ?, ?, ?, 10, ?, ?)`,
      cleanClient || cleanCompany,
      cleanPhone,
      cleanCompany || cleanClient,
      req.user.id,
      at,
      at,
      deadline,
      JSON.stringify(initDetails),
      req.user.id,
    );
    d = q.get('SELECT * FROM deals WHERE id = ?', r.lastInsertRowid);
    q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
      d.id, req.user.id, 'created', `إنشاء معاملة سريعة لفتح جلسة رفع للوسيط/العميل بواسطة ${req.user.full_name}`);
  }
  const out = createGuestPortalSession(d, req.user, guest_name || client_name || '', doc_preset);
  res.status(201).json(out);
}));

// 1-ج) لوحة مراقبة جلسات الوسطاء والعملاء للأدمن (معرفة كل جلسة ومَن فتحها وحالتها)
app.get('/api/admin/guest-sessions', admin, wrap((req, res) => {
  const rows = q.all(
    `SELECT d.id, d.company, d.client_name, d.phone, d.status, d.assigned_to, d.details_json,
            u.full_name AS assigned_name,
            (SELECT COUNT(*) FROM deal_files f WHERE f.deal_id = d.id) AS files_count
     FROM deals d
     LEFT JOIN users u ON u.id = d.assigned_to
     WHERE d.details_json LIKE '%guest_portal%'
     ORDER BY d.id DESC LIMIT 120`,
  );
  const now = Date.now();
  const sessions = [];
  for (const r of rows) {
    let details = {};
    try { details = r.details_json ? JSON.parse(r.details_json) : {}; } catch { continue; }
    const gp = details.guest_portal;
    if (!gp || !gp.token) continue;
    const expired = Boolean(gp.expires_at && now > new Date(gp.expires_at).getTime());
    let statusKey = 'open_waiting_upload';
    if (!gp.active) statusKey = gp.revoke_reason ? 'burned_zip' : 'revoked';
    else if (expired) statusKey = 'expired';
    else if (gp.submitted_at) statusKey = 'uploaded_pending_review';
    sessions.push({
      deal_id: r.id,
      company: r.company || r.client_name || r.phone,
      client_name: r.client_name || '',
      phone: r.phone || '',
      deal_status: r.status,
      assigned_to: r.assigned_to,
      assigned_name: r.assigned_name || '—',
      files_count: Number(r.files_count || 0),
      active: Boolean(gp.active && !expired),
      guest_name: gp.guest_name || '',
      created_by: gp.created_by || r.assigned_name || '—',
      created_by_id: gp.created_by_id || null,
      created_by_role: gp.created_by_role || 'employee',
      created_at: gp.created_at || null,
      expires_at: gp.expires_at || null,
      submitted_at: gp.submitted_at || null,
      revoked_at: gp.revoked_at || null,
      revoked_by: gp.revoked_by || null,
      revoke_reason: gp.revoke_reason || null,
      guest_note: gp.guest_note || '',
      status_key: statusKey,
    });
  }
  sessions.sort((a, b) => Number(b.active) - Number(a.active) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
  res.json({
    sessions,
    summary: {
      active: sessions.filter((s) => s.active).length,
      uploadedPending: sessions.filter((s) => s.status_key === 'uploaded_pending_review').length,
      burnedZip: sessions.filter((s) => s.status_key === 'burned_zip').length,
      total: sessions.length,
    },
  });
}));

// 2) إغلاق وحرق جلسة الوسيط/العميل نهائياً (لا يمكنه الدخول إلا بكود جديد)
app.post('/api/deals/:id/guest-revoke', auth, wrap((req, res) => {
  const d = q.get('SELECT * FROM deals WHERE id = ?', Number(req.params.id));
  if (!canAccessDeal(req, d)) return bad(res, 'غير موجود', 404);
  const at = nowIso();
  let details = {};
  try { details = d.details_json ? JSON.parse(d.details_json) : {}; } catch { details = {}; }
  if (details.guest_portal) {
    details.guest_portal = { ...details.guest_portal, active: false, revoked_at: at, revoked_by: req.user.full_name };
    q.run('UPDATE deals SET details_json = ? WHERE id = ?', JSON.stringify(details), d.id);
    q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
      d.id, req.user.id, 'guest_revoke', `إنهاء وحرق جلسة الوسيط/العميل بواسطة ${req.user.full_name}`);
  }
  res.json({ ok: true });
}));

// 3) التحقق من كود الوسيط/العميل وفتح بوابة المستندات المعزولة فقط
app.post('/api/guest/verify', wrap((req, res) => {
  const { token, pin } = req.body || {};
  if (!checkGuestRateLimit(req.ip, token)) return bad(res, 'محاولات كثيرة جداً — انتظر 15 دقيقة', 429);
  const resolved = resolveActiveGuestDeal(token, pin);
  if (resolved.err) return res.status(resolved.code || 400).json({ error: resolved.err, closed: !!resolved.closed });
  res.json({ portal: buildGuestSafePayload(resolved.deal, resolved.details, resolved.gp) });
}));

// 4) رفع وفحص مستند داخل أيقونته من بوابة الوسيط/العميل
app.post('/api/guest/upload', express.json({ limit: '15mb' }), wrap((req, res) => {
  const { token, pin, name, mime, data, doc_type = 'other', doc_label = 'مستند', slot_key = '' } = req.body || {};
  if (!checkGuestRateLimit(req.ip, token)) return bad(res, 'محاولات كثيرة جداً — انتظر 15 دقيقة', 429);
  const resolved = resolveActiveGuestDeal(token, pin);
  if (resolved.err) return res.status(resolved.code || 400).json({ error: resolved.err, closed: !!resolved.closed });
  const { deal: d, details, gp } = resolved;

  if (!name || !data) return bad(res, 'اختر ملفاً للرفع');
  const cleanName = path.basename(String(name)).slice(0, 180);
  const ext = path.extname(cleanName).toLowerCase();
  if (!['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.doc', '.docx', '.xls', '.xlsx', '.txt', '.zip'].includes(ext)) {
    return bad(res, 'نوع الملف غير مدعوم (المدعوم: PDF، صور، Word، Excel، ZIP)');
  }
  const b64 = String(data).includes(',') ? String(data).split(',')[1] : String(data);
  const buf = Buffer.from(b64, 'base64');
  if (!buf.length || buf.length > 10 * 1024 * 1024) return bad(res, 'حجم الملف يجب ألا يتجاوز 10 ميجابايت');

  const stored = `${d.id}_g_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, stored), buf);
  const r = q.run('INSERT INTO deal_files(deal_id, uploaded_by, original_name, stored_name, mime_type, size_bytes) VALUES(?, ?, ?, ?, ?, ?)',
    d.id, d.assigned_to || null, cleanName, stored, String(mime || 'application/octet-stream').slice(0, 100), buf.length);
  const fileRow = q.get('SELECT * FROM deal_files WHERE id = ?', r.lastInsertRowid);

  const inspected = Array.isArray(details.inspected_docs) ? details.inspected_docs : [];
  const existingHashes = new Map();
  for (const prev of inspected) { if (prev.sha256) existingHashes.set(prev.sha256, prev.doc_label || prev.file_name); }
  const report = inspectDocumentBuffer(buf, ext, doc_type, '', {
    company: d.company, clientName: d.client_name, phone: d.phone, docLabel: String(doc_label || cleanName), existingHashes,
  });
  const entry = {
    file_id: fileRow.id, file_name: cleanName, doc_type, slot_key: String(slot_key || doc_label || ''),
    doc_label: String(doc_label || cleanName), sha256: report.sha256, expiry_date: report.expiryDate,
    expiry_status: report.expiryStatus, days_remaining: report.daysRemaining, expiry_message: report.expiryMessage,
    checks: report.checks, warnings: report.warnings, inspected_at: nowIso(), uploaded_via: 'guest_portal',
  };
  inspected.unshift(entry);
  details.inspected_docs = inspected.slice(0, 80);
  if (slot_key) {
    const slotMap = details.slot_files && typeof details.slot_files === 'object' ? { ...details.slot_files } : {};
    const curList = Array.isArray(slotMap[slot_key]) ? slotMap[slot_key] : [];
    curList.push({ file_id: fileRow.id, file_name: cleanName, warnings_count: report.warnings.length, expiry_status: report.expiryStatus, via_guest: true });
    slotMap[slot_key] = curList;
    details.slot_files = slotMap;
    const checked = new Set(Array.isArray(details.docs_checked) ? details.docs_checked : []);
    checked.add(slot_key);
    details.docs_checked = [...checked];
  }
  q.run('UPDATE deals SET details_json = ? WHERE id = ?', JSON.stringify(details), d.id);
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    d.id, null, 'guest_upload', `رفع عبر بوابة الوسيط/العميل${gp.guest_name ? ` (${gp.guest_name})` : ''}: ${entry.doc_label} (${cleanName})`);

  res.json({ ok: true, inspection: entry, portal: buildGuestSafePayload(d, details, gp) });
}));

// 5) إنهاء الرفع من جهة الوسيط/العميل وإرسال إشعار فوري للموظف المختص والأدمن للمراجعة
app.post('/api/guest/finish', wrap((req, res) => {
  const { token, pin, note = '' } = req.body || {};
  const resolved = resolveActiveGuestDeal(token, pin);
  if (resolved.err) return res.status(resolved.code || 400).json({ error: resolved.err, closed: !!resolved.closed });
  const { deal: d, details, gp } = resolved;
  const at = nowIso();
  const filesCount = q.get('SELECT COUNT(*) AS c FROM deal_files WHERE deal_id = ?', d.id)?.c || 0;
  details.guest_portal = { ...gp, submitted_at: at, guest_note: String(note || '').trim().slice(0, 300) };
  q.run('UPDATE deals SET details_json = ? WHERE id = ?', JSON.stringify(details), d.id);
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    d.id, null, 'guest_finish', `أنهى الوسيط/العميل${gp.guest_name ? ` (${gp.guest_name})` : ''} رفع المستندات (${filesCount} ملف) بانتظار مراجعة الموظف`);
  const notified = new Set();
  if (d.assigned_to) {
    notified.add(d.assigned_to);
    Deals.notifyEmployee(
      d.assigned_to,
      `📥 وصلت مستندات الوسيط/العميل — ${d.company || d.client_name || d.phone} (#TRX-${d.id})`,
      `أكمل ${gp.guest_name || 'الوسيط/العميل'} رفع المستندات عبر البوابة الآمنة (${filesCount} ملف).\nافتح معاملة #TRX-${d.id} الآن لمراجعة المستندات، ضغطها ZIP وإرسالها للإدارة، وستنتهي وتُحرق جلسة الوسيط تلقائياً.`,
      'urgent',
      pushAnnouncement,
      null,
    );
  }
  const admins = q.all("SELECT id FROM users WHERE role = 'admin' AND active = 1");
  for (const adm of admins) {
    if (notified.has(adm.id)) continue;
    Deals.notifyEmployee(
      adm.id,
      `📥 اكتمل رفع مستندات جلسة وسيط/عميل — ${d.company || d.client_name || d.phone} (#TRX-${d.id})`,
      `أنهى ${gp.guest_name || 'الوسيط/العميل'} رفع (${filesCount} ملف) في الجلسة التي فتحها ${gp.created_by || 'الموظف'}.\nبانتظار مراجعة الموظف وضغط الملفات ZIP وإرسالها للإدارة لحرق الجلسة تلقائياً.`,
      'normal',
      pushAnnouncement,
      null,
    );
  }
  res.json({ ok: true, filesCount, submitted_at: at });
}));

// تحديث حالة الطلب المرفوع بضغطة زر من الأدمن (تحديث فوري للموظف بأيقونات الألوان ومبلغ التمويل)
const FUNDING_STAGE_META = {
  submitted: { label: 'تم التقديم', emoji: '🔵' },
  received: { label: 'تم الاستلام', emoji: '🟣' },
  missing_docs: { label: 'نواقص', emoji: '🟡' },
  approved: { label: 'مكتمل / موافقة', emoji: '🟢' },
  funded: { label: 'تم التمويل', emoji: '🏦' },
  disbursed: { label: 'استلم التمويل $', emoji: '💵' },
  transferred: { label: 'تم التحويل', emoji: '💸' },
  rejected: { label: 'مرفوض', emoji: '🔴' },
  cancelled: { label: 'كنسل', emoji: '⚫' },
};
const AMOUNT_STAGES = ['approved', 'funded', 'disbursed', 'transferred'];

app.post('/api/admin/deals/:id/funding-stage', requirePerm('manage_deals'), wrap((req, res) => {
  const d = q.get(`${DEAL_SELECT} WHERE d.id = ?`, Number(req.params.id));
  if (!d) return bad(res, 'المعاملة غير موجودة', 404);
  const stage = String(req.body?.stage || '').trim();
  const at = nowIso();
  const note = String(req.body?.note || '').trim().slice(0, 500);
  const dealName = d.company || d.client_name || d.phone;

  let details = {};
  try { details = d.details_json ? JSON.parse(d.details_json) : {}; } catch { details = {}; }

  // 1) إرسال ملاحظة فقط بدون تغيير حالة الطلب إطلاقاً
  if (stage === 'note_only') {
    if (!note) return bad(res, 'اكتب الملاحظة أولاً');
    details.funding_stage_note = note;
    q.run('UPDATE deals SET details_json = ?, admin_notes = ? WHERE id = ?', JSON.stringify(details), note, d.id);
    q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
      d.id, req.user.id, 'admin_note', `ملاحظة إدارة على طلب «${dealName}»: ${note}`);
    logActivity(req.user.id, 'deal_note', `ملاحظة على #TRX-${d.id} (${dealName})`);
    if (d.assigned_to) {
      Deals.notifyEmployee(
        d.assigned_to,
        `📝 ملاحظة على طلب «${dealName}» (#TRX-${d.id})`,
        `📌 اسم الطلب: «${dealName}» (#TRX-${d.id})\n📝 ملاحظة الإدارة: ${note}`,
        'normal',
        pushAnnouncement,
        req.user.id,
      );
    }
    return res.json({ deal: Deals.enrichDeal(q.get(`${DEAL_SELECT} WHERE d.id = ?`, d.id)) });
  }

  // 2) إرجاع الطلب إلى «قيد التجهيز» وإزالة شارة الحالة (في حال الضغط بالخطأ)
  if (stage === 'reset') {
    delete details.funding_stage;
    delete details.funding_stage_updated_at;
    delete details.funding_stage_updated_by;
    delete details.approved_amount;
    delete details.commission_amount;
    delete details.admin_missing_docs;
    q.run("UPDATE deals SET status = 'in_progress', completed_at = NULL, details_json = ? WHERE id = ?", JSON.stringify(details), d.id);
    q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
      d.id, req.user.id, 'stage_reset', `إرجاع طلب «${dealName}» إلى قيد التجهيز بواسطة ${req.user.full_name}`);
    logActivity(req.user.id, 'deal_stage_reset', `إرجاع #TRX-${d.id} (${dealName}) لقيد التجهيز`);
    return res.json({ deal: Deals.enrichDeal(q.get(`${DEAL_SELECT} WHERE d.id = ?`, d.id)) });
  }

  const meta = FUNDING_STAGE_META[stage];
  if (!meta) return bad(res, 'حالة غير صالحة');

  const rawAmt = req.body?.amount;
  const amount = rawAmt !== undefined && rawAmt !== null && String(rawAmt).trim() !== '' ? Number(rawAmt) : null;
  const rawComm = req.body?.commission;
  const commission = rawComm !== undefined && rawComm !== null && String(rawComm).trim() !== '' ? Number(rawComm) : null;

  details.funding_stage = stage;
  details.funding_stage_updated_at = at;
  details.funding_stage_updated_by = req.user.full_name;
  details.funding_stage_note = note || '';
  if (AMOUNT_STAGES.includes(stage)) {
    if (amount !== null && Number.isFinite(amount) && amount > 0) details.approved_amount = amount;
    if (commission !== null && Number.isFinite(commission) && commission >= 0) details.commission_amount = commission;
  } else {
    delete details.approved_amount;
    delete details.commission_amount;
  }

  // عند التغيير من «نواقص» لأي حالة أخرى تختفي «نواقص» تماماً وتظهر الحالة الجديدة
  if (stage === 'missing_docs') {
    details.admin_missing_docs = {
      docs: note ? note.split(/[،,\n]+/).map((s) => s.trim()).filter(Boolean) : [],
      note: note || 'يرجى استكمال المستندات الناقصة وإعادة الرفع',
      at,
      by: req.user.full_name,
    };
  } else {
    delete details.admin_missing_docs;
  }

  const nextDealStatus = stage === 'cancelled'
    ? 'cancelled'
    : stage === 'missing_docs' && d.status === 'completed'
      ? 'in_progress'
      : (['submitted', 'received', ...AMOUNT_STAGES].includes(stage) ? 'completed' : d.status);

  q.run(
    'UPDATE deals SET status = ?, completed_at = CASE WHEN ? = \'completed\' AND completed_at IS NULL THEN ? ELSE completed_at END, details_json = ?, admin_notes = CASE WHEN ? != \'\' THEN ? ELSE admin_notes END WHERE id = ?',
    nextDealStatus, nextDealStatus, at, JSON.stringify(details), note, note, d.id,
  );

  if (d.contact_id) {
    if (['funded', 'disbursed', 'transferred'].includes(stage)) {
      q.run("UPDATE contacts SET status = 'funded', funded_at = COALESCE(funded_at, ?), updated_at = ? WHERE id = ?", at, at, d.contact_id);
    } else if (stage === 'approved') {
      q.run("UPDATE contacts SET status = 'approved', updated_at = ? WHERE id = ?", at, d.contact_id);
    } else if (stage === 'rejected' || stage === 'cancelled') {
      q.run("UPDATE contacts SET status = 'rejected', updated_at = ? WHERE id = ?", at, d.contact_id);
    }
  }

  const amtTxt = AMOUNT_STAGES.includes(stage) && details.approved_amount ? ` · مبلغ التمويل: ${Number(details.approved_amount).toLocaleString('en-US')} ر.س` : '';
  const commTxt = AMOUNT_STAGES.includes(stage) && details.commission_amount ? ` · العمولة: ${Number(details.commission_amount).toLocaleString('en-US')} ر.س` : '';
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    d.id, req.user.id, `stage_${stage}`, `تحديث حالة الطلب: ${meta.emoji} ${meta.label}${amtTxt}${commTxt}${note ? ` — ${note}` : ''}`);
  logActivity(req.user.id, 'deal_stage', `تحديث حالة #TRX-${d.id} إلى ${meta.label}${amtTxt}${commTxt}`);

  if (d.assigned_to) {
    Deals.notifyEmployee(
      d.assigned_to,
      `${meta.emoji} تحديث وتعليمات طلب «${dealName}» (#TRX-${d.id}): ${meta.label}`,
      `📌 اسم الطلب: «${dealName}» (#TRX-${d.id})\nتم تحديث حالة الطلب إلى «${meta.label}»${amtTxt}${commTxt}.${note ? `\n📣 تعليمات الإدارة حول طلب «${dealName}»: ${note}` : ''}`,
      ['missing_docs', 'funded', 'disbursed', 'transferred'].includes(stage) ? 'urgent' : 'normal',
      pushAnnouncement,
      req.user.id,
    );
  }

  res.json({ deal: Deals.enrichDeal(q.get(`${DEAL_SELECT} WHERE d.id = ?`, d.id)) });
}));

// مكتبة تعريف المستندات المرجعية (تدريب الفاحص الذكي من قِبل الأدمن)
app.get('/api/admin/doc-templates', admin, wrap((req, res) => {
  const s = getSettings();
  res.json({ rows: Array.isArray(s.doc_reference_templates) ? s.doc_reference_templates : [] });
}));
app.post('/api/admin/doc-templates', admin, express.json({ limit: '15mb' }), wrap((req, res) => {
  const { name, doc_type = 'other', keywords = '', sample_name = '', sample_data = '' } = req.body || {};
  const cleanName = String(name || '').trim().slice(0, 80);
  if (!cleanName) return bad(res, 'أدخل اسم نموذج المستند');

  const kwSet = new Set(
    String(keywords || '').split(/[،,\n]+/).map((k) => normalizeArText(k)).filter((k) => k.length >= 3),
  );
  // استخراج الكلمات المفتاحية المميزة تلقائياً من الملف النموذجي المرفوع إن وُجد
  let sampleSize = 0;
  if (sample_data) {
    const b64 = String(sample_data).includes(',') ? String(sample_data).split(',')[1] : String(sample_data);
    const buf = Buffer.from(b64, 'base64');
    sampleSize = buf.length;
    const rawText = buf.toString('utf8').replace(/[^\u0600-\u06FF0-9a-zA-Z\s]/g, ' ');
    const stop = new Set(['من', 'في', 'على', 'الى', 'عن', 'مع', 'هذا', 'هذه', 'التي', 'الذي', 'المملكة', 'العربية', 'السعودية', 'تاريخ', 'رقم', 'اسم', 'the', 'and', 'for', 'pdf', 'obj', 'endobj', 'stream', 'endstream']);
    const freq = new Map();
    for (const w of normalizeArText(rawText).split(' ')) {
      if (w.length < 4 || /^\d+$/.test(w) || stop.has(w)) continue;
      freq.set(w, (freq.get(w) || 0) + 1);
    }
    const topWords = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([w]) => w);
    topWords.forEach((w) => kwSet.add(w));
  }
  if (!kwSet.size) return bad(res, 'ارفع ملفاً نموذجياً يحتوي نصاً أو أضف 3 كلمات مميزة على الأقل لتعريف المستند');

  const s = getSettings();
  const list = Array.isArray(s.doc_reference_templates) ? [...s.doc_reference_templates] : [];
  const item = {
    id: crypto.randomBytes(6).toString('hex'),
    name: cleanName,
    doc_type: String(doc_type || 'other').slice(0, 40),
    keywords: [...kwSet].slice(0, 25),
    sample_name: String(sample_name || '').slice(0, 120),
    sample_size: sampleSize,
    created_at: nowIso(),
    created_by: req.user.full_name,
  };
  list.unshift(item);
  saveSettings({ doc_reference_templates: list.slice(0, 60) });
  logActivity(req.user.id, 'doc_template_add', `تدريب الفاحص على نموذج: ${cleanName} (${item.keywords.length} كلمة مميزة)`);
  res.json({ template: item, rows: list.slice(0, 60) });
}));
app.delete('/api/admin/doc-templates/:id', admin, wrap((req, res) => {
  const s = getSettings();
  const list = (Array.isArray(s.doc_reference_templates) ? s.doc_reference_templates : []).filter((x) => x.id !== req.params.id);
  saveSettings({ doc_reference_templates: list });
  res.json({ ok: true, rows: list });
}));

app.get('/api/deals/:id/files/:fid', auth, wrap((req, res) => {
  const d = q.get('SELECT * FROM deals WHERE id = ?', Number(req.params.id));
  if (!canAccessDeal(req, d)) return bad(res, 'غير مصرح', 403);
  const f = q.get('SELECT * FROM deal_files WHERE id = ? AND deal_id = ?', Number(req.params.fid), d.id);
  if (!f) return bad(res, 'الملف غير موجود', 404);
  const full = path.join(UPLOAD_DIR, path.basename(f.stored_name));
  if (!fs.existsSync(full)) return bad(res, 'الملف غير موجود على القرص', 404);
  res.setHeader('Content-Type', f.mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.original_name)}`);
  fs.createReadStream(full).pipe(res);
}));
app.delete('/api/deals/:id/files/:fid', auth, wrap((req, res) => {
  const d = q.get('SELECT * FROM deals WHERE id = ?', Number(req.params.id));
  if (!canAccessDeal(req, d)) return bad(res, 'غير مصرح', 403);
  const f = q.get('SELECT * FROM deal_files WHERE id = ? AND deal_id = ?', Number(req.params.fid), d.id);
  if (!f) return bad(res, 'غير موجود', 404);
  try { fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(f.stored_name))); } catch { /* ignore */ }
  q.run('DELETE FROM deal_files WHERE id = ?', f.id);
  // تنظيف ارتباط الملف من تفاصيل الأيقونات إن وجد
  let details = {};
  try { details = d.details_json ? JSON.parse(d.details_json) : {}; } catch { details = {}; }
  if (details.slot_files && typeof details.slot_files === 'object') {
    for (const [k, arr] of Object.entries(details.slot_files)) {
      if (!Array.isArray(arr)) continue;
      const filtered = arr.filter((x) => Number(x.file_id) !== f.id);
      if (filtered.length) details.slot_files[k] = filtered;
      else {
        delete details.slot_files[k];
        if (Array.isArray(details.docs_checked)) details.docs_checked = details.docs_checked.filter((c) => c !== k);
      }
    }
  }
  if (Array.isArray(details.inspected_docs)) {
    details.inspected_docs = details.inspected_docs.filter((x) => Number(x.file_id) !== f.id);
  }
  q.run('UPDATE deals SET details_json = ? WHERE id = ?', JSON.stringify(details), d.id);
  res.json({ ok: true });
}));

// إدارة توزيع المعاملات وبيان الموظفين (للمدير)
app.get('/api/admin/deals', requirePerm('manage_deals'), wrap((req, res) => {
  Deals.processDealTimers(pushAnnouncement);
  const empId = Number(req.query.employee) || 0;
  const where = empId ? ' WHERE d.assigned_to = ?' : '';
  const raw = empId
    ? q.all(`${DEAL_SELECT}${where} ORDER BY CASE d.status WHEN 'pending_accept' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, COALESCE(d.deadline_at, d.created_at) ASC LIMIT 500`, empId)
    : q.all(`${DEAL_SELECT} ORDER BY CASE d.status WHEN 'pending_accept' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, COALESCE(d.deadline_at, d.created_at) ASC LIMIT 500`);
  const rows = raw.map(Deals.enrichDeal);
  if (req.query.format === 'csv') {
    const tz = getSettings().timezone;
    const fdt = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
    const stLbl = { pending_accept: 'بانتظار الاستلام', in_progress: 'تحت التجهيز', completed: 'تم تقديم الطلب', cancelled: 'ملغاة' };
    const lines = [['الموظف', 'المنشأة / العميل', 'الجوال', 'الجهة / نوع التمويل', 'المبلغ المطلوب', 'الحالة', 'تاريخ الإسناد', 'تاريخ الاستلام', 'تاريخ تقديم الطلب', 'المرفقات'].join(',')];
    for (const d of rows) {
      lines.push([
        d.assigned_name || '',
        d.company || d.client_name || '',
        d.phone || '',
        d.financing_type || '',
        d.requested_amount || '',
        stLbl[d.status] || d.status,
        fdt(d.assigned_at || d.created_at),
        fdt(d.accepted_at),
        fdt(d.completed_at),
        d.files_count || 0,
      ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="deals_report_${today()}.csv"`);
    return res.send('\uFEFF' + lines.join('\n'));
  }
  res.json({ rows, fairness: Deals.getFairnessStats(), distribution: Deals.getDistributionStatus() });
}));
app.post('/api/admin/deals', requirePerm('manage_deals'), wrap((req, res) => {
  const b = req.body || {};
  const phone = String(b.phone || '').trim();
  const company = String(b.company || '').trim() || null;
  const clientName = String(b.client_name || '').trim() || null;
  if (!phone && !company && !clientName) return bad(res, 'أدخل رقم التواصل أو معلومات المنشأة');
  const chosen = Deals.pickFairRandomEmployee();
  if (!chosen) return bad(res, 'لا يوجد موظفون نشطون ومعتمدون لتوزيع المعاملة عليهم');
  const r = q.run(`INSERT INTO deals(client_name, phone, company, city, financing_type, requested_amount, admin_notes, status, assigned_to, sla_days, created_by)
    VALUES(?, ?, ?, ?, ?, ?, ?, 'pending_accept', ?, 10, ?)`,
    clientName, phone || '—', company, String(b.city || '').trim() || null,
    String(b.financing_type || '').trim() || null, Number(b.requested_amount) || null,
    String(b.admin_notes || '').trim() || null, chosen.id, req.user.id);
  const deal = q.get(`${DEAL_SELECT} WHERE d.id = ?`, r.lastInsertRowid);
  const label = Deals.dealLabel(deal);
  const modeTag = chosen.distribution_mode === 'merit_15d'
    ? `اختيار الأفضل تقييماً (${chosen.score_15d}/100 — بعد 15 يوماً)`
    : `توزيع عشوائي عادل (عبئه الحالي: ${chosen.active_load})`;
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    deal.id, req.user.id, 'assigned', `${modeTag} إلى ${chosen.full_name}`);
  logActivity(req.user.id, 'deal_assign', `توزيع معاملة (${label}) إلى ${chosen.full_name} — ${modeTag}`);
  const filesCount = Number(b.files_count) || 0;
  Deals.notifyEmployee(
    chosen.id,
    `📋 طلب جديد مسند إليك — ${label} (#TRX-${deal.id})`,
    `📌 اسم الطلب: «${label}» (#TRX-${deal.id})\nتم اختيارك لاستلام هذا الطلب:${phone ? `\n• الجوال: ${phone}` : ''}${filesCount ? `\n• المرفقات المرفوعة مع الطلب: ${filesCount} ملف` : ''}${b.admin_notes ? `\n• تعليمات الإدارة: ${b.admin_notes}` : ''}\n\nادخل على قسم "المعاملات" واضغط "تم الاستلام" ليبدأ العد التنازلي (10 أيام) — وتذكّر: يجب عليك الرد خلال ساعة واحدة من الاستلام هل المنشأة مناسبة ومؤهلة أم لا!`,
    'urgent',
    pushAnnouncement,
    req.user.id,
  );
  res.json({ deal: Deals.enrichDeal(deal), chosen });
}));
app.post('/api/admin/deals/:id/reassign', requirePerm('manage_deals'), wrap((req, res) => {
  const d = q.get('SELECT * FROM deals WHERE id = ?', Number(req.params.id));
  if (!d) return bad(res, 'غير موجود', 404);
  const next = Deals.reassignDeal(d, req.user.id, pushAnnouncement, false, req.body?.target_user_id || null);
  if (!next) return bad(res, 'لا يوجد موظف آخر متاح لتحويل المعاملة إليه');
  res.json({ deal: Deals.enrichDeal(q.get(`${DEAL_SELECT} WHERE d.id = ?`, d.id)), next });
}));
app.post('/api/admin/deals/:id/missing-docs', requirePerm('manage_deals'), wrap((req, res) => {
  const d = q.get('SELECT * FROM deals WHERE id = ?', Number(req.params.id));
  if (!d) return bad(res, 'غير موجود', 404);
  const docs = Array.isArray(req.body?.docs)
    ? req.body.docs.map((x) => String(x || '').trim()).filter(Boolean)
    : String(req.body?.docs || '').split(/[\n،,]+/).map((x) => x.trim()).filter(Boolean);
  const note = String(req.body?.note || '').trim();
  if (!docs.length && !note) return bad(res, 'حدد المستند الناقص أو اكتب ملاحظة النواقص');
  let details = {};
  try { details = d.details_json ? JSON.parse(d.details_json) : {}; } catch { details = {}; }
  details.admin_missing_docs = { docs, note, requested_at: nowIso(), requested_by: req.user.full_name };
  q.run('UPDATE deals SET details_json = ? WHERE id = ?', JSON.stringify(details), d.id);
  const label = Deals.dealLabel(d);
  const docsText = docs.join('، ');
  q.run('INSERT INTO deal_history(deal_id, user_id, action, details) VALUES(?, ?, ?, ?)',
    d.id, req.user.id, 'missing_docs', `طلب نواقص من المدير: ${docsText || note}`);
  logActivity(req.user.id, 'deal_missing_docs', `طلب نواقص لمعاملة ${label}: ${docsText || note}`);
  Deals.notifyEmployee(
    d.assigned_to,
    `نواقص مستندات — معاملة ${label}`,
    `معاملة "${label}" تحتاج استكمال المستندات التالية فوراً:\n• ${docs.length ? docs.join('\n• ') : note}${docs.length && note ? `\n\nملاحظة المدير: ${note}` : ''}\n\nافتح المعاملة وارفع المستندات الناقصة الآن.`,
    'urgent',
    pushAnnouncement,
    req.user.id,
  );
  res.json({ deal: Deals.enrichDeal(q.get(`${DEAL_SELECT} WHERE d.id = ?`, d.id)) });
}));
app.delete('/api/admin/deals/:id', admin, (req, res) => {
  const files = q.all('SELECT stored_name FROM deal_files WHERE deal_id = ?', Number(req.params.id));
  for (const f of files) { try { fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(f.stored_name))); } catch { /* ignore */ } }
  q.run('DELETE FROM deals WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});

// فحص تلقائي لمهل المعاملات كل دقيقة (تنبيه الـ 5 أيام + السحب التلقائي بعد 10 أو 7 أيام)
if (!process.env.VERCEL) {
  setInterval(() => { try { Deals.processDealTimers(pushAnnouncement); } catch (e) { console.error(e); } }, 60 * 1000);
  setTimeout(() => { try { Deals.processDealTimers(pushAnnouncement); } catch (e) { console.error(e); } }, 2000);
}

// ---------- مولّد الخطابات الذكي ----------
const FORMAL_FINANCING_LETTER_TITLE = 'خطاب طلب تمويل رسمي لجهة تمويلية (مع جدول الأغراض والبيانات المالية)';
const FORMAL_FINANCING_LETTER_BODY = 'السادة / {{نوع_الجهة}} {{الجهة_التمويلية}} المحترمين\nالسلام عليكم ورحمة الله وبركاته،،\n\nنحن {{نوع_المنشأة}} {{اسم_المنشأة}}، الرقم الموحد ({{الرقم_الموحد}})، نرغب في الحصول على تمويل بمبلغ ({{المبلغ}}) ريال سعودي، وذلك لغرض {{الغرض_العام}}، وفق التفصيل الموضح أدناه:\n\n{{جدول_الأغراض}}\n\nعلماً بأن عدد الموظفين لدى المنشأة ({{عدد_الموظفين}}) موظف، وإجمالي رواتبهم الشهرية ({{إجمالي_الرواتب}}) ريال سعودي، كما يتقاضى المالك راتباً شهرياً بمبلغ ({{راتب_المالك}}) ريال سعودي.\nونفيدكم بأن نسبة الربح السنوي للمنشأة تقارب ({{نسبة_الربح_السنوي}}%)، ونسبة إجمالي عمليات نقاط البيع (POS) من إجمالي عمليات الحساب البنكي تقارب ({{نسبة_نقاط_البيع}}%).\n{{ملاحظات}}\n\nوتفضلوا بقبول فائق الاحترام والتقدير،،\n\nمقدمه / {{اسم_المالك}}\n{{نوع_المنشأة}} {{اسم_المنشأة}}\nالتاريخ: {{التاريخ}}';
app.get('/api/letters/templates', auth, (req, res) => {
  if (!q.get('SELECT id FROM letter_templates WHERE title = ? LIMIT 1', FORMAL_FINANCING_LETTER_TITLE)) {
    q.run('INSERT INTO letter_templates(title, category, body) VALUES(?, ?, ?)', FORMAL_FINANCING_LETTER_TITLE, 'طلب تمويل', FORMAL_FINANCING_LETTER_BODY);
  }
  res.json({ rows: q.all('SELECT * FROM letter_templates ORDER BY id DESC') });
});
app.post('/api/letters/templates', auth, wrap((req, res) => {
  const b = req.body || {};
  const title = String(b.title || '').trim();
  const body = String(b.body || '').trim();
  const category = String(b.category || 'خطاب عام').trim();
  if (!title || !body) return bad(res, 'عنوان الخطاب ونص القالب مطلوبان');
  const r = q.run('INSERT INTO letter_templates(title, category, body, created_by) VALUES(?, ?, ?, ?)', title, category, body, req.user.id);
  logActivity(req.user.id, 'letter_template', `حفظ قالب خطاب جديد: ${title}`);
  res.json({ template: q.get('SELECT * FROM letter_templates WHERE id = ?', r.lastInsertRowid) });
}));
app.delete('/api/letters/templates/:id', admin, (req, res) => {
  q.run('DELETE FROM letter_templates WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});

// فحص صحة السيرفر والمحركات التشغيلية وشارات الإشعارات الحية
app.get('/api/health', (req, res) => res.json({
  ok: true,
  app: 'jenan-pro',
  time: new Date().toISOString(),
  uptime_sec: Math.round(process.uptime()),
  cloud_db: isCloudDbEnabled,
  serverless: !!process.env.VERCEL,
}));
app.get('/api/admin/productivity', admin, wrap((req, res) => {
  const s = getSettings();
  const days = Math.max(7, Math.min(60, Number(req.query.days) || 15));
  const emps = q.all("SELECT id, full_name, username, active FROM users WHERE role = 'employee' AND approval_status = 'approved' ORDER BY full_name");
  const rows = emps.map((e) => {
    const comp = A.computeComprehensiveScore(e.id, days, s);
    return { id: e.id, full_name: e.full_name, username: e.username, active: !!e.active, ...comp };
  }).sort((a, b) => b.totalScore - a.totalScore);

  const avgScore = rows.length ? Math.round(rows.reduce((acc, r) => acc + r.totalScore, 0) / rows.length) : 0;
  const totCompleted = rows.reduce((acc, r) => acc + r.breakdown.deals.completed, 0);
  const totOverdue = rows.reduce((acc, r) => acc + r.breakdown.deals.overdue, 0);
  const totTouches = rows.reduce((acc, r) => acc + r.breakdown.communication.touches, 0);
  const totVerified = rows.reduce((acc, r) => acc + r.breakdown.communication.verifiedTouches, 0);
  const totEvalOnTime = rows.reduce((acc, r) => acc + r.breakdown.evalSpeed.onTime, 0);
  const totEvalAll = rows.reduce((acc, r) => acc + r.breakdown.evalSpeed.total, 0);
  const verifiedPct = totTouches > 0 ? Math.round((totVerified / totTouches) * 100) : 100;
  const sla1hPct = totEvalAll > 0 ? Math.round((totEvalOnTime / totEvalAll) * 100) : 100;

  if (req.query.format === 'csv') {
    const hdr = ['الموظف', 'التقييم الشامل (100)', 'التقدير', 'المعاملات (20)', 'جودة الطلبات (15)', 'الرد خلال ساعة (10)', 'الحضور (15)', 'التواصل الموثق (15)', 'التقارير (15)', 'المهام والتعاميم (10)'].join(',');
    const lines = [hdr, ...rows.map((r) => [
      r.full_name, r.totalScore, r.grade,
      r.breakdown.deals.score, r.breakdown.quality.score, r.breakdown.evalSpeed.score,
      r.breakdown.attendance.score, r.breakdown.communication.score, r.breakdown.reports.score, r.breakdown.discipline.score,
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))];
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="productivity_${days}d.csv"`);
    return res.send('\uFEFF' + lines.join('\n'));
  }

  res.json({
    days,
    distribution: Deals.getDistributionStatus(),
    summary: { avgScore, totCompleted, totOverdue, totTouches, totVerified, verifiedPct, sla1hPct, empCount: rows.length },
    rows,
  });
}));
app.get('/api/nav-badges', auth, wrap((req, res) => {
  if (req.user.role === 'admin') {
    const pendingUsers = q.get("SELECT COUNT(*) c FROM users WHERE approval_status = 'pending'").c;
    const pendingResets = q.get("SELECT COUNT(*) c FROM password_reset_requests WHERE status = 'pending'").c;
    const urgentDeals = q.get(`SELECT COUNT(*) c FROM deals
      WHERE status = 'pending_accept'
         OR (status = 'in_progress' AND deadline_at IS NOT NULL AND (julianday(deadline_at) - julianday('now')) <= 3)`).c;
    return res.json({ badges: { '#/admin/users': pendingUsers + pendingResets, '#/admin/deals': urgentDeals } });
  }
  const myPending = q.get("SELECT COUNT(*) c FROM deals WHERE assigned_to = ? AND status IN ('pending_accept', 'in_progress')", req.user.id).c;
  res.json({ badges: { '#/deals': myPending } });
}));

// تحميل حزمة كود التطبيق كاملة كملف ZIP (للمدير فقط — بدون node_modules أو قاعدة البيانات)
const zlib = require('zlib');
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function buildProjectZip(rootDir) {
  const skip = new Set(['node_modules', 'data', '.git']);
  const files = [];
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (skip.has(ent.name)) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (ent.isFile()) files.push({ full, rel: path.relative(rootDir, full).split(path.sep).join('/') });
    }
  };
  walk(rootDir);
  const parts = [], centrals = [];
  let offset = 0;
  for (const f of files) {
    const raw = fs.readFileSync(f.full);
    const comp = zlib.deflateRawSync(raw, { level: 9 });
    const nameBuf = Buffer.from(f.rel, 'utf8');
    const crc = crc32(raw);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nameBuf.length, 26);
    parts.push(lh, nameBuf, comp);

    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt32LE(offset, 42);
    centrals.push(ch, nameBuf);
    offset += lh.length + nameBuf.length + comp.length;
  }
  const cBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cBuf.length, 12); eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cBuf, eocd]);
}
app.get('/api/admin/download-code', admin, wrap((req, res) => {
  const zipBuf = buildProjectZip(__dirname);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="jenan-pro-tmwely.zip"');
  res.send(zipBuf);
}));

// ---------- الواجهة ----------
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, p) => { if (/\.(html|js|css|webmanifest)$/.test(p)) res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate'); },
}));
app.get(/^\/(?!api).*/, (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'حدث خطأ غير متوقع' }); });

const PORT = Number(process.env.PORT) || 3000;
if (!process.env.VERCEL) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n✔ جنان برو — يعمل محلياً على هذا الجهاز: http://localhost:${PORT}`);
    const lan = getLanUrls(PORT);
    if (lan.length) console.log(`✔ رابط الموظفين على شبكة المكتب (Wi-Fi): ${lan.join('  |  ')}\n`);
  });
}

module.exports = app;
