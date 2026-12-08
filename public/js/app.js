// ===== جنان برو — نقطة الدخول والتوجيه =====
import { state, api, icon, esc, toast, fail, $, firstName, greeting, getLocation, fmtTime, fmtDT, go, loading, fmtDateLong, fmtClockAr, sheet } from './core.js';
import { LOGO_SRC } from './brand.js';

const VIEWS = {
  home: () => import('./home.js'), contacts: () => import('./contacts.js'), recommend: () => import('./recommend.js'),
  calculator: () => import('./calculator.js'),
  daily: () => import('./daily.js'), more: () => import('./more.js'), admin: () => import('./admin.js'), deals: () => import('./deals.js'),
};
const root = document.getElementById('root');
export let deferredInstall = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e;
  document.getElementById('top-install')?.classList.remove('hidden');
});
window.addEventListener('appinstalled', () => {
  deferredInstall = null;
  document.getElementById('top-install')?.classList.add('hidden');
});
window.addEventListener('jenan:logout', () => { stopAnnouncements(); state.me = null; renderLogin(); });
// توجيه مباشر مضمون لكل روابط وأيقونات التطبيق حتى داخل إطارات المعاينة
document.addEventListener('click', (e) => {
  const a = e.target?.closest?.('a[href^="#/"]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank') return;
  const href = a.getAttribute('href');
  if (!href) return;
  e.preventDefault();
  go(href);
});
if ('serviceWorker' in navigator) {
  let swReloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swReloaded) return;
    swReloaded = true;
    location.reload();
  });
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

async function boot() {
  try {
    const me = await api('/me');
    Object.assign(state, { me: me.user, settings: me.settings, attendance: me.attendance, today: me.today });
    afterLogin(false);
  } catch { renderLogin(); }
}
export async function refreshMe() {
  const me = await api('/me');
  Object.assign(state, { me: me.user, settings: me.settings, attendance: me.attendance, today: me.today });
}

// ---------- واجهة ما قبل الدخول + نافذة الدخول/التسجيل المنبثقة ----------
function renderLogin(mode = 'login', openModal = false) {
  const isReg = mode === 'register';
  const isForgot = mode === 'forgot';
  const miniBotSvg = `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="29" y="4" width="6" height="8" rx="3" fill="#0ea5e9"/>
    <circle cx="32" cy="5" r="4" fill="#38bdf8"/>
    <rect x="10" y="14" width="44" height="36" rx="14" fill="#e0f2fe" stroke="#0284c7" stroke-width="2.6"/>
    <rect x="17" y="22" width="30" height="16" rx="8" fill="#0b2536"/>
    <circle cx="26" cy="30" r="3.5" fill="#38bdf8"/>
    <circle cx="38" cy="30" r="3.5" fill="#38bdf8"/>
    <path d="M25 43c2.2 2.2 11.8 2.2 14 0" stroke="#0284c7" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`;
  const keyBadgeSvg = `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <rect x="28" y="32" width="30" height="22" rx="5" fill="#38bdf8" stroke="#0284c7" stroke-width="2"/>
    <circle cx="37" cy="41" r="3.5" fill="#fff"/>
    <path d="M32.5 49c.8-2.8 8.2-2.8 9 0" stroke="#fff" stroke-width="2" stroke-linecap="round"/>
    <rect x="44" y="39" width="9" height="2.4" rx="1.2" fill="#e0f2fe"/>
    <rect x="44" y="44" width="6.5" height="2.4" rx="1.2" fill="#e0f2fe"/>
    <circle cx="36" cy="20" r="11" fill="#fde047" stroke="#ca8a04" stroke-width="2.2"/>
    <circle cx="38.5" cy="17.5" r="3.2" fill="#fffbeb" stroke="#ca8a04" stroke-width="1.8"/>
    <path d="M28 28L10 46l4 4 4-4 3 3 3-3-3-3 10-10" fill="#facc15" stroke="#ca8a04" stroke-width="2.2" stroke-linejoin="round"/>
  </svg>`;

  root.innerHTML = `
  <div class="prelogin">
    <header class="pl-header">
      <div class="pl-header-in">
        <div class="pl-brand">
          <img class="pl-logo" src="${LOGO_SRC}" alt="جنان برو">
          <span class="pl-brand-sub">مرشدك الذكي في التسويق والمبيعات والحلول التمويلية</span>
        </div>
        <button type="button" class="pl-portal-btn" id="pl-portal-btn">
          <span class="pl-key-em" aria-hidden="true">🔑</span>
          <span>بوابة الدخول</span>
        </button>
      </div>
    </header>

    <main class="pl-body">
      <section class="pl-hero">
        <div class="pl-copy">
          <h1 class="pl-title">مرحباً بك في جنان برو <span>(Jenan PRO)</span></h1>
          <p class="pl-sub">منصتك الذكية للتميّز في التسويق، المبيعات والحلول التمويلية</p>

          <button type="button" class="pl-cta-btn" id="pl-open-auth">
            <span class="pl-cta-ic">${keyBadgeSvg}</span>
            <span class="pl-cta-txt">
              <span class="pl-cta-kicker">دخول الموظفين | إنشاء حساب جديد</span>
              <span class="pl-cta-main">اضغط هنا للدخول أو التسجيل 🔑</span>
            </span>
          </button>

          <div class="pl-cta-hint">
            <span class="pl-hint-dot" aria-hidden="true"></span>
            <span>اضغط لفتح نافذة الدخول المنبثقة</span>
          </div>

          <div class="pl-guide-pill">
            <span class="pl-guide-bot">${miniBotSvg}</span>
            <p><b>مرشدك الذكي:</b> جاهز لتوجيهك في كل خطوة ومتابعة مبيعاتك وحلولك التمويلية</p>
          </div>
        </div>

        <div class="pl-art">
          <img class="pl-hero-img" src="/hero-illustration.jpg" alt="جنان برو — منصة التسويق والمبيعات والحلول التمويلية">
        </div>
      </section>

      <section class="pl-features" aria-label="مميزات المنصة">
        <article class="pl-feat">
          <div class="pl-feat-ic ic-sales" aria-hidden="true">
            <svg viewBox="0 0 48 48" fill="none">
              <rect x="6" y="28" width="7" height="13" rx="2.5" fill="#38bdf8"/>
              <rect x="17" y="21" width="7" height="20" rx="2.5" fill="#0ea5e9"/>
              <rect x="28" y="13" width="7" height="28" rx="2.5" fill="#0284c7"/>
              <path d="M8 21L21 12l7 4 12-9" stroke="#10b981" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
              <path d="M34 7h6v6" stroke="#10b981" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div class="pl-feat-body">
            <h2>١. التسويق الذكي وإدارة المبيعات</h2>
            <p>تتبع الحملات التسويقية، إدارة العملاء، وتحليل الأداء الفوري لزيادة المبيعات</p>
          </div>
        </article>

        <article class="pl-feat">
          <div class="pl-feat-ic ic-finance" aria-hidden="true">
            <svg viewBox="0 0 48 48" fill="none">
              <rect x="9" y="6" width="24" height="34" rx="5" fill="#1e3a5f"/>
              <rect x="13" y="11" width="16" height="7" rx="2" fill="#7dd3fc"/>
              <rect x="13" y="22" width="4" height="4" rx="1" fill="#cbd5e1"/>
              <rect x="19" y="22" width="4" height="4" rx="1" fill="#cbd5e1"/>
              <rect x="25" y="22" width="4" height="4" rx="1" fill="#38bdf8"/>
              <rect x="13" y="29" width="4" height="4" rx="1" fill="#cbd5e1"/>
              <rect x="19" y="29" width="4" height="4" rx="1" fill="#cbd5e1"/>
              <circle cx="34" cy="33" r="9" fill="#facc15" stroke="#ca8a04" stroke-width="2"/>
              <path d="M34 28.5v9M31.5 31.2c0-1.1 1.1-1.8 2.5-1.8s2.5.7 2.5 1.8c0 2.2-5 1.4-5 3.6 0 1.1 1.1 1.8 2.5 1.8s2.5-.7 2.5-1.8" stroke="#854d0e" stroke-width="1.8" stroke-linecap="round"/>
            </svg>
          </div>
          <div class="pl-feat-body">
            <h2>٢. الحلول التمويلية المتكاملة</h2>
            <p>حاسبة تمويلية ذكية، تقييم الائتمان الفوري، وتقديم التسهيلات المعتمدة للعملاء</p>
          </div>
        </article>

        <article class="pl-feat">
          <div class="pl-feat-ic ic-security" aria-hidden="true">
            <svg viewBox="0 0 48 48" fill="none">
              <rect x="7" y="11" width="28" height="24" rx="5" fill="#e0f2fe" stroke="#0284c7" stroke-width="2.2"/>
              <circle cx="17" cy="20" r="4" fill="#0ea5e9"/>
              <path d="M11 30c1.2-3.5 10.8-3.5 12 0" stroke="#0ea5e9" stroke-width="2.4" stroke-linecap="round"/>
              <rect x="24" y="18" width="7" height="2.4" rx="1.2" fill="#0284c7"/>
              <rect x="24" y="23" width="5" height="2.4" rx="1.2" fill="#38bdf8"/>
              <path d="M35 20l9 3.5v6.5c0 5.5-3.8 9.6-9 11.5-5.2-1.9-9-6-9-11.5v-6.5L35 20z" fill="#0ea5e9" stroke="#fff" stroke-width="2"/>
              <path d="M31.5 30.5l2.5 2.5 5-5.5" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
          <div class="pl-feat-body">
            <h2>٣. تمكين الموظفين والأمان الشامل</h2>
            <p>توجيه ذكي خطوة بخطوة، حماية بيانات مشفّرة، وتواصل مباشر مع الدعم الفني</p>
          </div>
        </article>
      </section>

      <section class="pl-stats" aria-label="إحصائيات المنصة">
        <div class="pl-stat"><b>+50,000</b><span>عملاء نشطين</span></div>
        <div class="pl-stat"><b>+92%</b><span>مبيعات محققة</span></div>
        <div class="pl-stat"><b>+30</b><span>حلول تمويلية معتمدة</span></div>
        <div class="pl-stat"><b>98.5%</b><span>رضا الموظفين</span></div>
      </section>
    </main>

    <footer class="pl-footer">
      تطبيق داخلي مخصص لموظفي جنان برو • جميع الحقوق محفوظة © 2026 • نظام حماية مشفّر • لا تشارك بيانات دخولك • الإصدار 2.4.0
    </footer>

    <div class="pl-modal-backdrop ${openModal ? '' : 'hidden'}" id="pl-auth-modal" role="dialog" aria-modal="true" aria-labelledby="pl-modal-title">
      <div class="pl-modal">
        <button type="button" class="pl-modal-close" id="pl-modal-close" aria-label="إغلاق">✕</button>
        <div class="pl-modal-head">
          <img class="pl-modal-logo" src="${LOGO_SRC}" alt="جنان برو">
          <h2 id="pl-modal-title">${isForgot ? 'استعادة كلمة المرور' : isReg ? 'إنشاء حساب موظف جديد' : 'بوابة دخول الموظفين'}</h2>
        </div>

        ${!isForgot ? `<div class="seg pl-seg">
          <button type="button" id="tab-lg" class="${!isReg ? 'on' : ''}">تسجيل الدخول</button>
          <button type="button" id="tab-rg" class="${isReg ? 'on' : ''}">تسجيل موظف جديد</button>
        </div>` : ''}

        ${isForgot ? `
          <form class="stack" id="fg-form">
            <p class="xs muted">أدخل اسم المستخدم أو رقم الجوال، وسيصل طلبك للمدير لتعيين كلمة مرور جديدة لك.</p>
            <div class="field"><label for="fg-id">اسم المستخدم أو رقم الجوال</label>
              <input class="input ltr" id="fg-id" required placeholder="username أو 05xxxxxxxx"></div>
            <div class="field"><label for="fg-note">ملاحظة للمدير (اختياري)</label>
              <input class="input" id="fg-note" placeholder="مثلاً: نسيت كلمة المرور"></div>
            <button class="btn lg block" id="fg-submit" type="submit">${icon('send', 'sm')} إرسال الطلب للمدير</button>
            <button class="btn outline sm block" type="button" id="fg-back">العودة لتسجيل الدخول</button>
          </form>
        ` : isReg ? `
          <form class="stack" id="rg-form" autocomplete="on">
            <p class="xs" style="color:var(--aqua-700)">بعد التسجيل يُرسل طلبك للمدير، وتستطيع الدخول فور موافقته.</p>
            <div class="field"><label for="rg-name">الاسم الكامل *</label>
              <input class="input" id="rg-name" name="name" autocomplete="name" required placeholder="مثلاً: محمد القحطاني"></div>
            <div class="field"><label for="rg-user">اسم المستخدم (إنجليزي بدون مسافات) *</label>
              <input class="input ltr" id="rg-user" name="username" autocomplete="username" autocapitalize="none" required pattern="[a-zA-Z0-9._-]{3,32}" placeholder="mohammed"></div>
            <div class="field"><label for="rg-phone">رقم الجوال *</label>
              <input class="input ltr" id="rg-phone" name="tel" type="tel" autocomplete="tel" required placeholder="05xxxxxxxx"></div>
            <div class="field"><label for="rg-pass">كلمة المرور (6 أحرف فأكثر) *</label>
              <input class="input ltr" id="rg-pass" name="new-password" type="password" autocomplete="new-password" minlength="6" required placeholder="••••••••"></div>
            <div class="field"><label for="rg-pass2">تأكيد كلمة المرور *</label>
              <input class="input ltr" id="rg-pass2" type="password" autocomplete="new-password" minlength="6" required placeholder="••••••••"></div>
            <button class="btn lg block" id="rg-submit" type="submit">${icon('users', 'sm')} إرسال طلب التسجيل</button>
          </form>
        ` : `
          <form class="stack" id="login-form" autocomplete="on">
            <div class="field"><label for="lg-user">اسم المستخدم</label>
              <input class="input ltr" id="lg-user" name="username" autocomplete="username" autocapitalize="none" required placeholder="username"></div>
            <div class="field"><label for="lg-pass">كلمة المرور</label>
              <input class="input ltr" id="lg-pass" name="password" type="password" autocomplete="current-password" required placeholder="••••••••"></div>
            <div class="spread" style="margin:-2px 0">
              <label class="row small" style="cursor:pointer;color:var(--ink-2);gap:8px">
                <input type="checkbox" id="lg-rem" checked style="width:18px;height:18px;accent-color:var(--aqua-500)">
                <span>حفظ الدخول وتذكرني</span>
              </label>
              <button type="button" id="go-forgot" style="background:none;border:0;color:var(--aqua-700);cursor:pointer;font-size:.82rem;padding:4px;font-weight:600">نسيت كلمة المرور؟</button>
            </div>
            <button class="btn lg block" id="lg-submit" type="submit">${icon('key')} دخول</button>
          </form>
        `}
      </div>
    </div>
  </div>`;

  const modal = $('#pl-auth-modal');
  const openAuth = () => {
    modal.classList.remove('hidden');
    setTimeout(() => ($('#lg-user') || $('#rg-name') || $('#fg-id'))?.focus(), 60);
  };
  const closeAuth = () => modal.classList.add('hidden');

  $('#pl-portal-btn').onclick = openAuth;
  $('#pl-open-auth').onclick = openAuth;
  $('#pl-modal-close').onclick = closeAuth;
  modal.onclick = (e) => { if (e.target === modal) closeAuth(); };

  if ($('#tab-lg')) $('#tab-lg').onclick = () => renderLogin('login', true);
  if ($('#tab-rg')) $('#tab-rg').onclick = () => renderLogin('register', true);
  if ($('#go-forgot')) $('#go-forgot').onclick = () => renderLogin('forgot', true);
  if ($('#fg-back')) $('#fg-back').onclick = () => renderLogin('login', true);

  if ($('#login-form')) {
    const savedUser = localStorage.getItem('jenan_user');
    if (savedUser) $('#lg-user').value = savedUser;
    $('#login-form').onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#lg-submit'); btn.disabled = true;
      const username = $('#lg-user').value.trim();
      const remember = $('#lg-rem').checked;
      try {
        await api('/login', { method: 'POST', body: { username, password: $('#lg-pass').value, remember } });
        if (remember) localStorage.setItem('jenan_user', username);
        else localStorage.removeItem('jenan_user');
        await refreshMe();
        afterLogin(true);
      } catch (err) { fail(err); btn.disabled = false; }
    };
  }
  if ($('#rg-form')) {
    $('#rg-form').onsubmit = async (e) => {
      e.preventDefault();
      if ($('#rg-pass').value !== $('#rg-pass2').value) return toast('كلمة المرور غير متطابقة', 'err');
      const btn = $('#rg-submit'); btn.disabled = true;
      try {
        const r = await api('/register', {
          method: 'POST',
          body: { full_name: $('#rg-name').value, username: $('#rg-user').value, phone: $('#rg-phone').value, password: $('#rg-pass').value },
        });
        toast(r.message);
        renderLogin('login', true);
      } catch (err) { fail(err); btn.disabled = false; }
    };
  }
  if ($('#fg-form')) {
    $('#fg-form').onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#fg-submit'); btn.disabled = true;
      try {
        const r = await api('/forgot-password', { method: 'POST', body: { identifier: $('#fg-id').value, note: $('#fg-note').value } });
        toast(r.message);
        renderLogin('login', true);
      } catch (err) { fail(err); btn.disabled = false; }
    };
  }
}

function afterLogin(fresh) {
  const u = state.me;
  if (u.role !== 'admin' && !u.onboarded) return renderWelcome(true);
  if (fresh) return renderWelcome(false);
  continueFlow();
}
function continueFlow() {
  const u = state.me;
  if (u.role !== 'admin' && state.settings.require_checkin && !state.attendance?.check_in_at) return renderCheckinGate();
  renderShell();
}

// ---------- الترحيب ----------
function typeText(el, text, speed = 28) {
  return new Promise((res) => {
    el.classList.add('typing'); let i = 0;
    const t = setInterval(() => { el.textContent = text.slice(0, ++i); if (i >= text.length) { clearInterval(t); el.classList.remove('typing'); res(); } }, speed);
  });
}
async function renderWelcome(first) {
  const name = firstName(state.me.full_name);
  const steps = [
    ['سجّل حضورك من موقع العمل كل يوم', 'pin'],
    ['أضف أرقام عملائك ووسطائك والجهات التي تتعامل معها', 'users'],
    ['ضع خطة يومك وسأذكّرك بكل متابعة', 'calendar'],
    ['أدخل بيانات أي منشأة وسأرشّح لك الجهة التمويلية الأنسب', 'compass'],
  ];
  root.innerHTML = `
  <main class="auth" style="text-align:center">
    <img class="logo" src="${LOGO_SRC}" alt="جنان برو" style="width:min(200px,55vw)">
    <h1 style="color:#fff;font-size:1.6rem;margin-top:22px;min-height:2.2em" id="wl-h"></h1>
    <p style="color:var(--silver-200);max-width:440px;min-height:4.8em;font-size:1rem" id="wl-p"></p>
    ${first ? `<div class="welcome-steps hidden" id="wl-steps" style="width:100%;max-width:440px">
      ${steps.map((s, i) => `<div style="animation-delay:${i * 0.12}s"><b>${i + 1}</b><span class="grow">${s[0]}</span>${icon(s[1])}</div>`).join('')}
    </div>` : ''}
    <button class="btn chrome lg ${first ? 'hidden' : ''}" id="wl-go" style="min-width:220px;margin-top:10px">${first ? 'لنبدأ الرحلة' : 'متابعة'} ${icon('left')}</button>
  </main>`;
  const skip = () => { clearTimeout(auto); $('#wl-go')?.click(); };
  let auto;
  await typeText($('#wl-h'), first ? `أهلاً يا ${name} 👋` : `${greeting()} يا ${name} 👋`);
  await typeText($('#wl-p'), first
    ? 'سنبدأ سوياً رحلتنا في التسويق والمبيعات، وسوف أتابع معك خطوة بخطوة لترفع إنتاجيتك في المبيعات.'
    : 'جاهز ليوم جديد من الإنجاز؟ لديّ لك متابعات ونصائح اليوم.', 18);
  if (first) $('#wl-steps').classList.remove('hidden');
  const btn = $('#wl-go'); btn.classList.remove('hidden');
  btn.onclick = async () => {
    clearTimeout(auto);
    if (first) { try { await api('/me/onboarded', { method: 'POST' }); state.me.onboarded = true; } catch { /* ignore */ } }
    continueFlow();
  };
  if (!first) { auto = setTimeout(skip, 2200); }
}

// ---------- بوابة الحضور ----------
function renderCheckinGate() {
  const name = firstName(state.me.full_name);
  const ws = fmtClockAr(state.settings?.work_start, '08:30');
  const we = fmtClockAr(state.settings?.work_end, '16:30');
  root.innerHTML = `
  <main class="auth" style="text-align:center">
    <div class="gate-pin">${icon('pin')}</div>
    <h1 style="color:#fff">قبل أن نبدأ يا ${esc(name)}</h1>
    <p style="color:var(--silver-300);max-width:380px;margin:8px auto 4px">${!window.isSecureContext && state.settings?.allow_local_wifi_checkin !== false ? 'أنت متصل بشبكة المكتب المحلية (Wi-Fi) — اضغط لتسجيل حضورك.' : 'سجّل حضورك من موقع العمل. سيُطلب منك السماح بالوصول إلى موقعك (GPS).'}</p>
    <p class="small" style="color:var(--aqua-300);margin-bottom:4px">${fmtDateLong(state.today)}</p>
    <p class="xs" style="color:var(--silver-200);margin-bottom:20px">ساعات الدوام الرسمي: من <b>${ws}</b> حتى <b>${we}</b></p>
    <div class="panel stack" style="max-width:380px">
      <button class="btn lg block" id="gate-in">${icon('pin')} تسجيل الحضور</button>
      <p class="small" id="gate-msg" style="color:var(--silver-300);min-height:1.5em"></p>
      <button class="btn ghost sm" id="gate-out" style="background:rgba(255,255,255,.08);color:var(--silver-200)">${icon('logout', 'sm')} تسجيل الخروج</button>
    </div>
    ${!state.settings.offices_configured ? '<p class="xs" style="color:var(--silver-500);margin-top:16px">ملاحظة: لم يحدد المدير موقع المكتب بعد، سيُسجَّل حضورك مباشرة.</p>' : ''}
  </main>`;
  $('#gate-in').onclick = async () => {
    const btn = $('#gate-in'), msg = $('#gate-msg');
    btn.disabled = true; msg.textContent = !window.isSecureContext ? 'جارٍ تسجيل الحضور عبر شبكة المكتب…' : 'جارٍ تحديد موقعك…';
    try {
      const loc = await getLocation();
      msg.textContent = loc.wifi_local ? 'تم التحقق من شبكة المكتب المحلية، جارٍ التسجيل…' : `تم تحديد الموقع (دقة ${loc.accuracy} م)، جارٍ التسجيل…`;
      const r = await api('/attendance/check-in', { method: 'POST', body: loc });
      state.attendance = r.attendance;
      if (r.late_minutes > 0) {
        sheet({
          title: 'ملاحظة تأخير عن الدوام',
          body: `<div class="stack" style="text-align:center">
            <div class="badge danger" style="align-self:center;font-size:.95rem;padding:6px 14px">متأخر ${esc(r.late_text)}</div>
            <p style="font-size:1.05rem;line-height:1.8;font-weight:600;color:var(--navy-900)">${esc(r.notice)}</p>
            <p class="small muted">تم تسجيل حضورك الساعة ${fmtTime(r.attendance.check_in_at)} وتوثيق مدة التأخير في سجل الحضور.</p>
            <button class="btn lg block" id="late-ok">${icon('check')} فهمت — دخول للتطبيق</button>
          </div>`,
          onMount: (sEl, close) => { $('#late-ok', sEl).onclick = () => { close(); renderShell(); }; },
        });
      } else {
        toast(`تم تسجيل حضورك ${fmtTime(r.attendance.check_in_at)} في الموعد — يوم موفق!`);
        renderShell();
      }
    } catch (e) { msg.textContent = e.message; msg.style.color = '#ff9aa5'; btn.disabled = false; }
  };
  $('#gate-out').onclick = logout;
}
export async function logout() {
  stopAnnouncements();
  try { await api('/logout', { method: 'POST' }); } catch { /* ignore */ }
  state.me = null; location.hash = ''; renderLogin();
}

// ---------- التعاميم الفورية للموظف ----------
let sse = null, annPoll = null;
const annQueue = [];
const annSeen = new Set();
let annShowing = false;

function stopAnnouncements() {
  if (sse) { try { sse.close(); } catch { /* ignore */ } sse = null; }
  if (annPoll) { clearInterval(annPoll); annPoll = null; }
  annQueue.length = 0; annSeen.clear(); annShowing = false;
  document.getElementById('ann-overlay')?.remove();
}
function enqueueAnnouncement(ann) {
  if (!ann || annSeen.has(ann.id)) return;
  annSeen.add(ann.id);
  annQueue.push(ann);
  if (!annShowing) showNextAnnouncement();
}
function showNextAnnouncement() {
  if (!annQueue.length) { annShowing = false; return; }
  annShowing = true;
  const a = annQueue.shift();
  const isUrgent = a.priority === 'urgent';
  const isPrivate = !!a.target_user_id;
  document.getElementById('ann-overlay')?.remove();
  const ov = document.createElement('div');
  ov.id = 'ann-overlay';
  const isDealAlert = /معاملة|المعاملات/.test(`${a.title} ${a.body}`);
  ov.className = 'ann-overlay';
  ov.innerHTML = `
  <div class="ann-modal ${isUrgent ? 'urgent' : ''}" role="alertdialog" aria-modal="true">
    <div class="ann-head">
      <div class="row" style="gap:10px">
        <div class="ann-ic">${icon(isUrgent ? 'alert' : 'bell')}</div>
        <div>
          <div class="ann-tag">${isPrivate ? 'رسالة خاصة لك من المدير' : isUrgent ? 'تعميم عاجل لجميع الموظفين' : 'تعميم إداري جديد'}</div>
          <h2>${esc(a.title)}</h2>
        </div>
      </div>
    </div>
    <div class="ann-body">
      <p style="white-space:pre-wrap;line-height:1.85;font-size:1rem">${esc(a.body)}</p>
      <div class="xs muted" style="margin-top:14px">${esc(a.author_name || 'المدير')} · ${fmtDT(a.created_at)}</div>
    </div>
    <div class="ann-foot ${isDealAlert ? 'row' : ''}" style="${isDealAlert ? 'gap:8px' : ''}">
      ${isDealAlert ? `<button class="btn lg grow" id="ann-open-deals">${icon('briefcase')} فتح المعاملات</button>` : ''}
      <button class="btn ${isDealAlert ? 'outline' : isUrgent ? 'danger' : ''} lg ${isDealAlert ? '' : 'block'}" id="ann-ack">${icon('check')} تم الاطلاع</button>
    </div>
  </div>`;
  document.body.appendChild(ov);
  const ack = async (jumpDeals = false) => {
    const btn = $('#ann-ack', ov); if (btn) btn.disabled = true;
    try { await api(`/announcements/${a.id}/read`, { method: 'POST' }); } catch { /* ignore */ }
    ov.remove();
    refreshNavBadges();
    if (jumpDeals) { annQueue.length = 0; annShowing = false; go('#/deals'); return; }
    showNextAnnouncement();
  };
  $('#ann-ack', ov).onclick = () => ack(false);
  if ($('#ann-open-deals', ov)) $('#ann-open-deals', ov).onclick = () => ack(true);
}
async function checkUnreadAnnouncements() {
  if (!state.me || state.me.role === 'admin') return;
  try {
    const { rows } = await api('/announcements/unread');
    rows.slice().reverse().forEach(enqueueAnnouncement);
  } catch { /* ignore */ }
}
function startAnnouncements() {
  if (!state.me || state.me.role === 'admin') return;
  stopAnnouncements();
  checkUnreadAnnouncements();
  if ('EventSource' in window) {
    try {
      sse = new EventSource('/api/stream');
      sse.addEventListener('announcement', (e) => {
        try { enqueueAnnouncement(JSON.parse(e.data)); refreshNavBadges(); } catch { /* ignore */ }
      });
    } catch { /* ignore */ }
  }
  annPoll = setInterval(checkUnreadAnnouncements, 18000);
}

// ---------- الهيكل والتوجيه ----------
const NAV_EMP = [
  ['#/home', 'home', 'المرشد'], ['#/deals', 'briefcase', 'المعاملات'], ['#/contacts', 'users', 'المنشآت'],
  ['#/recommend', 'compass', 'الترشيح'], ['#/more', 'grid', 'المزيد'],
];
const NAV_ADMIN = [
  ['#/admin', 'chart', 'المتابعة'], ['#/admin/deals', 'spark', 'توزيع معاملة'], ['#/contacts', 'users', 'المنشآت'],
  ['#/admin/users', 'briefcase', 'الموظفون'], ['#/more', 'grid', 'المزيد'],
];
function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}
function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  localStorage.setItem('jenan_theme', t);
  const b = document.getElementById('theme-toggle');
  if (b) b.textContent = t === 'dark' ? '☀️' : '🌙';
}
applyTheme(localStorage.getItem('jenan_theme') || 'light');

function renderShell() {
  const isAdmin = state.me.role === 'admin';
  const nav = isAdmin ? NAV_ADMIN : NAV_EMP;
  const showInstallBtn = !isStandalone();
  const curTheme = document.documentElement.getAttribute('data-theme') || 'light';
  const robotSvg = `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect x="29" y="4" width="6" height="8" rx="3" fill="#2fd6ec"/>
        <circle cx="32" cy="5" r="4" fill="#86efac"/>
        <rect x="10" y="14" width="44" height="36" rx="14" fill="#0f344d" stroke="#2fd6ec" stroke-width="2.5"/>
        <rect x="17" y="22" width="30" height="16" rx="8" fill="#071a28"/>
        <circle cx="26" cy="30" r="3.5" fill="#2fd6ec"/>
        <circle cx="38" cy="30" r="3.5" fill="#2fd6ec"/>
        <path d="M25 43c2.2 2.2 11.8 2.2 14 0" stroke="#86efac" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`;
  root.innerHTML = `
  <div class="app">
    <nav class="bottomnav" id="nav">
      <div class="side-header">
        <img class="side-brand" src="${LOGO_SRC}" alt="جنان برو">
        <div class="side-tagline">منصة التمويل وإدارة الأداء</div>
      </div>
      <div class="side-links">
        ${nav.map(([h, ic, l]) => `<a href="${h}" data-nav="${h}" id="nav-${h.replace(/[#/]/g, '') || 'home'}">${icon(ic)}<span>${l}</span></a>`).join('')}
      </div>
      <div class="side-robot-wrap">
        <button type="button" class="side-robot" id="side-robot" title="المرشد الآلي الذكي">
          <div class="sr-top">
            <div class="sr-avatar">
              ${robotSvg}
              <span class="sr-pulse" aria-hidden="true"></span>
            </div>
            <div class="sr-status"><span class="sr-live"></span> متصل الآن</div>
          </div>
          <div class="sr-title">المرشد الآلي الذكي</div>
          <div class="sr-sub">${isAdmin ? 'متابعة لحظية للفريق، الموافقات الفورية، والإجابة على استفساراتك' : 'مساعدك الذكي في الترشيح، صياغة الخطابات، ومتابعة معاملاتك'}</div>
          <div class="sr-cta">${icon('spark', 'sm')} <span>تحدث مع المرشد</span></div>
        </button>
      </div>
    </nav>
    <div class="shell-col">
      <header class="topbar">
        <img class="brand" src="${LOGO_SRC}" alt="جنان برو">
        <div class="title"><h1 id="page-title">جنان برو</h1><div class="sub" id="page-sub"></div></div>
        <button class="theme-btn" id="theme-toggle" title="تبديل الوضع الفاتح / الداكن">${curTheme === 'dark' ? '☀️' : '🌙'}</button>
        <button class="btn chrome sm ${showInstallBtn ? '' : 'hidden'}" id="top-install" title="تثبيت التطبيق">${icon('download', 'sm')} تثبيت</button>
        <button class="avatar" id="avatar-btn" title="${esc(state.me.full_name)}">${esc(state.me.full_name.trim()[0] || '؟')}</button>
      </header>
      <main class="main" id="view"></main>
    </div>
    <button type="button" class="robot-orb" id="robot-orb" title="المرشد الآلي الذكي">
      <span class="orb-dot"></span>
      ${robotSvg}
    </button>
  </div>`;
  $('#theme-toggle').onclick = () => applyTheme((document.documentElement.getAttribute('data-theme') || 'light') === 'dark' ? 'light' : 'dark');
  $('#avatar-btn').onclick = () => go('#/more');
  $('#top-install').onclick = async () => { if (!deferredInstall) return go('#/install'); deferredInstall.prompt(); await deferredInstall.userChoice; };
  const openRobotSheet = async () => {
    try {
      const data = isAdmin ? await api('/admin/overview') : await api('/assistant');
      const br = isAdmin ? data.adminBriefing : data.briefing;
      const msgs = br?.messages || [];
      const admSettings = isAdmin ? (await api('/admin/settings')).settings : null;
      sheet({
        title: isAdmin ? `المساعد الذكي للمدير · ${br?.timeNow || ''}` : `المرشد الآلي المباشر · ${br?.timeNow || ''}`,
        body: `<div class="stack" style="gap:10px">
          ${isAdmin ? `<div class="toggle-row" style="background:var(--aqua-50);padding:10px 12px;border-radius:14px">
            <div><div class="t">صلاحية المرشد لقبول الموظفين الجدد تلقائياً</div><div class="d">يقبل المرشد أي طلب تسجيل موظف جديد فوراً بدون انتظار</div></div>
            <label class="switch"><input type="checkbox" id="orb-auto-app" ${admSettings?.auto_approve_employees ? 'checked' : ''}><span></span></label>
          </div>` : ''}
          ${msgs.length ? msgs.map((m) => `
            <div class="alert-item ${m.tone || 'info'}">
              <div class="ai">${icon(m.icon || 'spark', 'sm')}</div>
              <div class="tx">
                <div>${esc(m.text)}</div>
                <div class="acts">
                  ${m.approveUserId ? `<button type="button" class="btn ok sm" data-orb-app="${m.approveUserId}">${icon('check', 'sm')} قبول فوري</button><button type="button" class="btn danger sm" data-orb-rej="${m.approveUserId}">${icon('x', 'sm')} رفض</button>` : ''}
                  ${m.action ? `<button type="button" class="btn sm" data-orb-go="${m.action.href}">${esc(m.action.label)}</button>` : ''}
                </div>
              </div>
            </div>`).join('') : '<p class="small muted">كل شيء منظم حالياً — لا توجد تنبيهات جديدة.</p>'}
          <hr class="divider">
          <div style="font-weight:700;font-size:.88rem;color:var(--navy-900)">${icon('spark', 'sm')} تحدث مع المرشد الذكي مباشرة (AI)</div>
          <div id="orb-chat-log" class="stack" style="gap:6px;max-height:220px;overflow-y:auto"></div>
          <form class="row" id="orb-chat-form" style="gap:8px">
            <input class="input grow" id="orb-chat-in" placeholder="اسأله أي شيء عن الفريق، المعاملات، التسويق، أو صياغة خطاب…" required>
            <button class="btn" type="submit" id="orb-chat-btn">${icon('send', 'sm')}</button>
          </form>
        </div>`,
        onMount: (sEl, close) => {
          const sw = $('#orb-auto-app', sEl);
          if (sw) {
            sw.onchange = async () => {
              try {
                await api('/admin/settings', { method: 'PUT', body: { auto_approve_employees: sw.checked } });
                toast(sw.checked ? 'تم تفعيل القبول التلقائي عبر المرشد الذكي ✓' : 'تم إيقاف القبول التلقائي');
              } catch (err) { fail(err); }
            };
          }
          sEl.querySelectorAll('[data-orb-app]').forEach((b) => {
            b.onclick = async () => {
              try { await api(`/admin/users/${b.dataset.orbApp}/approve`, { method: 'POST' }); toast('تم قبول الموظف وتفعيل حسابه فوراً ✓'); close(); route(); } catch (err) { fail(err); }
            };
          });
          sEl.querySelectorAll('[data-orb-rej]').forEach((b) => {
            b.onclick = async () => {
              try { await api(`/admin/users/${b.dataset.orbRej}/reject`, { method: 'POST' }); toast('تم رفض الطلب'); close(); route(); } catch (err) { fail(err); }
            };
          });
          sEl.querySelectorAll('[data-orb-go]').forEach((b) => { b.onclick = () => { close(); go(b.dataset.orbGo); }; });
          $('#orb-chat-form', sEl).onsubmit = async (e) => {
            e.preventDefault();
            const inp = $('#orb-chat-in', sEl);
            const btn = $('#orb-chat-btn', sEl);
            const log = $('#orb-chat-log', sEl);
            const qText = inp.value.trim();
            if (!qText) return;
            inp.value = ''; btn.disabled = true;
            log.insertAdjacentHTML('beforeend', `<div class="card flat small" style="background:var(--navy-900);color:#fff;align-self:flex-start">${esc(qText)}</div>`);
            const waitId = 'w-' + Date.now();
            log.insertAdjacentHTML('beforeend', `<div class="xs muted" id="${waitId}">يفكر المرشد الذكي…</div>`);
            log.scrollTop = log.scrollHeight;
            try {
              const r = await api('/ai/chat', { method: 'POST', body: { message: qText } });
              sEl.querySelector('#' + waitId)?.remove();
              log.insertAdjacentHTML('beforeend', `<div class="card flat small" style="background:var(--aqua-50);white-space:pre-wrap;line-height:1.7">${r.aiPowered ? '<span class="badge aqua" style="margin-bottom:4px">Gemini AI</span><br>' : ''}${esc(r.reply)}</div>`);
              log.scrollTop = log.scrollHeight;
            } catch (err) {
              sEl.querySelector('#' + waitId)?.remove();
              fail(err);
            } finally { btn.disabled = false; }
          };
        },
      });
    } catch (e) { fail(e); }
  };
  $('#robot-orb').onclick = openRobotSheet;
  $('#side-robot').onclick = openRobotSheet;
  window.onhashchange = route;
  if (!isAdmin) startAnnouncements();
  refreshNavBadges();
  if (!location.hash || location.hash === '#/' || (isAdmin && location.hash === '#/home')) location.hash = isAdmin ? '#/admin' : '#/home';
  else route();
}
export function setTitle(t, sub = '') { $('#page-title').textContent = t; $('#page-sub').textContent = sub; document.title = `${t} — جنان برو`; }
export function setNavBadge(href, count) {
  const a = document.querySelector(`[data-nav="${href}"]`);
  if (!a) return;
  a.querySelector('.dot')?.remove();
  if (count > 0) a.insertAdjacentHTML('beforeend', `<span class="dot">${count > 99 ? '99+' : count}</span>`);
}
export function setBadge(count) { setNavBadge('#/home', count); }
export async function refreshNavBadges() {
  if (!state.me) return;
  try {
    const { badges } = await api('/nav-badges');
    Object.entries(badges || {}).forEach(([href, c]) => setNavBadge(href, c));
  } catch { /* ignore */ }
}

let routeSeq = 0;
async function route() {
  if (!state.me) return;
  const view = document.getElementById('view');
  if (!view) return;
  const hash = location.hash || '#/home';
  const parts = hash.replace(/^#\//, '').split('/');
  const isAdmin = state.me.role === 'admin';
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const h = a.dataset.nav;
    a.classList.toggle('active',
      hash === h
      || (h === '#/deals' && parts[0] === 'deal')
      || (h === '#/admin/deals' && parts[0] === 'deal')
      || (h !== '#/admin' && hash.startsWith(h + '/'))
      || (h === '#/admin' && /^#\/admin(\/emp.*)?$/.test(hash))
      || (h === '#/more' && ['daily', 'calculator', 'letters', 'guide', 'tips', 'attendance', 'announcements', 'password', 'install'].includes(parts[0]))
      || (h === '#/more' && (isAdmin && parts[0] === 'recommend'))
      || (h === '#/more' && /^#\/admin\/(establishments|attendance|announcements|reports|activity|settings)/.test(hash)));
  });
  const seq = ++routeSeq;
  view.innerHTML = loading();
  window.scrollTo(0, 0);
  try {
    let mod, fn, arg;
    switch (parts[0]) {
      case 'home': mod = 'home'; fn = 'renderHome'; break;
      case 'deals': mod = 'deals'; fn = isAdmin ? 'renderAdminDeals' : 'renderMyDeals'; break;
      case 'deal': mod = 'deals'; fn = 'renderDealDetail'; arg = parts[1]; break;
      case 'contacts': mod = 'contacts'; fn = 'renderContacts'; arg = parts[1]; break;
      case 'contact': mod = 'contacts'; fn = 'renderContactPage'; arg = parts[1]; break;
      case 'recommend': mod = 'recommend'; fn = 'renderRecommend'; arg = parts[1]; break;
      case 'calculator': mod = 'calculator'; fn = 'renderCalculator'; arg = parts[1]; break;
      case 'letters': mod = 'more'; fn = 'renderLetters'; break;
      case 'daily': mod = 'daily'; fn = 'renderDaily'; break;
      case 'more': mod = 'more'; fn = 'renderMore'; break;
      case 'guide': mod = 'more'; fn = 'renderGuide'; break;
      case 'tips': mod = 'more'; fn = 'renderTips'; break;
      case 'attendance': mod = 'more'; fn = 'renderMyAttendance'; break;
      case 'announcements': mod = 'more'; fn = 'renderMyAnnouncements'; break;
      case 'password': mod = 'more'; fn = 'renderPassword'; break;
      case 'install': mod = 'more'; fn = 'renderInstall'; break;
      case 'admin':
        if (!isAdmin) { go('#/home'); return; }
        if (parts[1] === 'deals') { mod = 'deals'; fn = 'renderAdminDeals'; break; }
        mod = 'admin'; fn = { undefined: 'renderOverview', emp: 'renderEmployee', users: 'renderUsers', establishments: 'renderEstablishments', announcements: 'renderAnnouncements', attendance: 'renderAttendance', reports: 'renderReports', activity: 'renderActivity', settings: 'renderSettings' }[parts[1]] || 'renderOverview'; arg = parts[2];
        break;
      default: go(isAdmin ? '#/admin' : '#/home'); return;
    }
    const m = await VIEWS[mod]();
    if (seq !== routeSeq) return;
    const page = document.createElement('div');
    page.className = 'page';
    view.innerHTML = '';
    view.appendChild(page);
    await m[fn](page, arg);
    refreshNavBadges();
  } catch (e) {
    console.error(e);
    if (seq === routeSeq) view.innerHTML = `<div class="card">${esc(e.message || 'حدث خطأ')}</div>`;
  }
}

boot();
