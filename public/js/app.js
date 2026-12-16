// ===== جنان برو — نقطة الدخول والتوجيه =====
import { state, api, icon, esc, toast, fail, $, firstName, greeting, getLocation, fmtTime, fmtDT, go, loading, fmtDateLong, fmtClockAr, sheet } from './core.js';
import { LOGO_SRC } from './brand.js';

const VIEWS = {
  home: () => import('./home.js'), contacts: () => import('./contacts.js'), recommend: () => import('./recommend.js'),
  calculator: () => import('./calculator.js'),
  daily: () => import('./daily.js'), more: () => import('./more.js'), admin: () => import('./admin.js'), deals: () => import('./deals.js'),
  'pdf-tools': () => import('./pdf-tools.js'),
};
const root = document.getElementById('root');
export let deferredInstall = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstall = e;
  document.querySelectorAll('#top-install, #pl-install-btn, #pl-install-cta').forEach((el) => el.classList.remove('hidden'));
});
window.addEventListener('appinstalled', () => {
  deferredInstall = null;
  document.querySelectorAll('#top-install, #pl-install-btn, #pl-install-cta').forEach((el) => el.classList.add('hidden'));
  toast('تم تثبيت تطبيق جنان برو على جهازك بنجاح ✓');
});

async function triggerAppInstall() {
  if (deferredInstall) {
    deferredInstall.prompt();
    const res = await deferredInstall.userChoice;
    if (res?.outcome === 'accepted') deferredInstall = null;
    return;
  }
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);
  const isDesktop = !isIOS && !isAndroid;
  sheet({
    title: 'تثبيت تطبيق جنان برو على جهازك',
    body: `<div class="stack" style="gap:12px">
      <div class="row" style="gap:12px;align-items:center;background:var(--aqua-50);padding:12px;border-radius:14px">
        <img src="/icons/icon-192.png" alt="جنان برو" style="width:56px;height:56px;border-radius:14px;box-shadow:var(--shadow-1)">
        <div>
          <div style="font-weight:800;font-size:1rem;color:var(--navy-900)">جنان برو — Jenan PRO</div>
          <div class="xs muted">يعمل كأيقونة تطبيق مستقل على الشاشة الرئيسية بدون الحاجة لمتجر التطبيقات</div>
        </div>
      </div>

      <div class="card flat stack" style="gap:6px;${isIOS ? 'border:2px solid var(--aqua-500);background:var(--aqua-50)' : ''}">
        <div style="font-weight:700">📱 آيفون وآيباد (Safari) ${isIOS ? '<span class="badge aqua">جهازك الحالي</span>' : ''}</div>
        <ol class="small" style="margin:0;padding-right:18px;line-height:1.8">
          <li>افتح الرابط في متصفح <b>Safari</b> (وليس داخل واتساب).</li>
          <li>اضغط على زر <b>المشاركة ⬆️</b> أسفل الشاشة.</li>
          <li>اختر <b>«إضافة إلى الصفحة الرئيسية» (Add to Home Screen)</b> ثم اضغط <b>«إضافة»</b>.</li>
        </ol>
      </div>

      <div class="card flat stack" style="gap:6px;${isAndroid ? 'border:2px solid var(--aqua-500);background:var(--aqua-50)' : ''}">
        <div style="font-weight:700">🤖 أندرويد (Chrome / Edge) ${isAndroid ? '<span class="badge aqua">جهازك الحالي</span>' : ''}</div>
        <ol class="small" style="margin:0;padding-right:18px;line-height:1.8">
          <li>اضغط على القائمة <b>⋮</b> أعلى المتصفح.</li>
          <li>اختر <b>«تثبيت التطبيق» (Install app)</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b>.</li>
        </ol>
      </div>

      <div class="card flat stack" style="gap:6px;${isDesktop ? 'border:2px solid var(--aqua-500);background:var(--aqua-50)' : ''}">
        <div style="font-weight:700">💻 كمبيوتر (ويندوز / ماك — Chrome أو Edge) ${isDesktop ? '<span class="badge aqua">جهازك الحالي</span>' : ''}</div>
        <ol class="small" style="margin:0;padding-right:18px;line-height:1.8">
          <li>اضغط على أيقونة <b>التثبيت ⊕</b> الموجودة في شريط العنوان أعلى المتصفح.</li>
          <li>أو من القائمة <b>⋮ ← حفظ ومشاركة ← تثبيت الصفحة كتطبيق</b>، وستظهر أيقونة جنان برو على سطح المكتب!</li>
        </ol>
      </div>

      <div class="row wrap" style="gap:8px">
        <button type="button" class="btn outline grow" id="inst-copy-url">${icon('copy', 'sm')} نسخ رابط التطبيق</button>
        <button type="button" class="btn ok grow" id="inst-share-open">${icon('share', 'sm')} مشاركة التطبيق للفريق</button>
      </div>
    </div>`,
    onMount: (sEl, close) => {
      $('#inst-copy-url', sEl).onclick = () => {
        navigator.clipboard?.writeText(location.origin).then(() => toast('تم نسخ رابط التطبيق ✓')).catch(() => toast(location.origin));
      };
      $('#inst-share-open', sEl).onclick = () => { close(); openShareAppSheet(); };
    },
  });
}

function openShareAppSheet() {
  const url = location.origin;
  const inviteText = [
    'مرحباً، إليك رابط تحميل وتثبيت تطبيق «جنان برو — Jenan PRO»:',
    url,
    '',
    'طريقة التثبيت كأيقونة على جهازك:',
    '• آيفون (Safari): افتح الرابط ← اضغط مشاركة ⬆️ ← إضافة إلى الصفحة الرئيسية.',
    '• أندرويد / كمبيوتر (Chrome أو Edge): افتح الرابط ← اضغط «تثبيت التطبيق».',
    'ثم أنشئ حسابك من «تسجيل موظف جديد» لبدء العمل فوراً.',
  ].join('\n');
  const waHref = `https://wa.me/?text=${encodeURIComponent(inviteText)}`;
  const canNativeShare = typeof navigator.share === 'function';

  sheet({
    title: 'مشاركة رابط تحميل وتثبيت التطبيق',
    body: `<div class="stack" style="gap:12px">
      <div class="row" style="gap:12px;align-items:center;background:var(--aqua-50);padding:12px;border-radius:14px">
        <img src="/icons/icon-192.png" alt="جنان برو" style="width:52px;height:52px;border-radius:14px;box-shadow:var(--shadow-1)">
        <div class="grow" style="min-width:0">
          <div style="font-weight:800;color:var(--navy-900)">شارك التطبيق مع فريقك ومن تريد</div>
          <div class="xs muted">عند فتح الرابط يستطيع أي موظف تثبيته كأيقونة على الآيفون أو الأندرويد أو الكمبيوتر مباشرة</div>
        </div>
      </div>

      <div class="field">
        <label>رابط التطبيق المباشر</label>
        <div class="row" style="gap:8px">
          <input class="input ltr grow" id="sh-url" readonly value="${esc(url)}">
          <button type="button" class="btn sm" id="sh-copy-link">${icon('copy', 'sm')} نسخ الرابط</button>
        </div>
      </div>

      <div class="field">
        <label>رسالة الدعوة الجاهزة مع خطوات التثبيت</label>
        <textarea class="input small" id="sh-msg" rows="6" readonly style="line-height:1.7">${esc(inviteText)}</textarea>
      </div>

      <div class="row wrap" style="gap:8px">
        <a class="btn ok grow" href="${waHref}" target="_blank" rel="noopener">${icon('wa', 'sm')} إرسال عبر واتساب</a>
        ${canNativeShare ? `<button type="button" class="btn grow" id="sh-native">${icon('share', 'sm')} مشاركة مباشرة</button>` : ''}
        <button type="button" class="btn outline grow" id="sh-copy-msg">${icon('copy', 'sm')} نسخ الرسالة والرابط</button>
      </div>
    </div>`,
    onMount: (sEl) => {
      $('#sh-copy-link', sEl).onclick = () => {
        navigator.clipboard?.writeText(url).then(() => toast('تم نسخ رابط التطبيق ✓')).catch(() => { $('#sh-url', sEl).select(); document.execCommand('copy'); toast('تم النسخ ✓'); });
      };
      $('#sh-copy-msg', sEl).onclick = () => {
        navigator.clipboard?.writeText(inviteText).then(() => toast('تم نسخ رسالة الدعوة والرابط ✓')).catch(() => { $('#sh-msg', sEl).select(); document.execCommand('copy'); toast('تم النسخ ✓'); });
      };
      if ($('#sh-native', sEl)) {
        $('#sh-native', sEl).onclick = async () => {
          try { await navigator.share({ title: 'تطبيق جنان برو — Jenan PRO', text: inviteText, url }); } catch { /* cancelled */ }
        };
      }
    },
  });
}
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
  const gm = String(location.hash || '').match(/^#\/guest\/([a-f0-9]{16,40})$/i);
  if (gm) {
    // منع تثبيت التطبيق كـ PWA أو تخزين أي ملفات مؤقتة على جهاز الوسيط/العميل
    document.querySelectorAll('link[rel="manifest"], link[rel="apple-touch-icon"]').forEach((l) => l.remove());
    document.title = 'بوابة رفع مؤقتة';
    if ('caches' in window) {
      caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {});
    }
    const m = await VIEWS.deals();
    return m.renderGuestUploadPortal(root, gm[1]);
  }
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
        <div class="row" style="gap:8px;align-items:center">
          <button type="button" class="btn chrome sm" id="pl-share-btn" title="مشاركة رابط تحميل وتثبيت التطبيق">
            ${icon('share', 'sm')} <span>مشاركة</span>
          </button>
          <button type="button" class="btn chrome sm ${isStandalone() ? 'hidden' : ''}" id="pl-install-btn" title="تثبيت التطبيق كأيقونة على جهازك">
            ${icon('download', 'sm')} <span>تثبيت التطبيق</span>
          </button>
          <button type="button" class="pl-portal-btn" id="pl-portal-btn">
            <span class="pl-key-em" aria-hidden="true">🔑</span>
            <span>بوابة الدخول</span>
          </button>
        </div>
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

          <button type="button" class="btn outline sm ${isStandalone() ? 'hidden' : ''}" id="pl-install-cta" style="margin-top:8px;align-self:flex-start;background:rgba(255,255,255,.85)">
            ${icon('download', 'sm')} <span>تحميل وتثبيت التطبيق (آيفون · أندرويد · كمبيوتر)</span>
          </button>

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
      <div class="pl-modal ${isReg ? 'pl-modal-reg' : 'pl-modal-login'}">
        <button type="button" class="pl-modal-close" id="pl-modal-close" aria-label="إغلاق">✕</button>

        ${isReg ? `
          <span class="pl-deco pl-deco-left" aria-hidden="true">
            <svg viewBox="0 0 72 72" fill="none">
              <rect x="10" y="16" width="52" height="40" rx="10" fill="#e0f2fe" stroke="#0ea5e9" stroke-width="2.5" transform="rotate(-10 36 36)"/>
              <rect x="14" y="18" width="44" height="10" rx="4" fill="#38bdf8" transform="rotate(-10 36 36)"/>
              <circle cx="26" cy="40" r="6" fill="#0284c7"/>
              <path d="M18 52c1.5-5 14.5-5 16 0" stroke="#0284c7" stroke-width="2.6" stroke-linecap="round"/>
              <rect x="38" y="34" width="16" height="3.5" rx="1.75" fill="#0284c7" transform="rotate(-10 46 36)"/>
              <rect x="39" y="42" width="12" height="3.5" rx="1.75" fill="#38bdf8" transform="rotate(-10 45 44)"/>
            </svg>
          </span>
          <span class="pl-deco pl-deco-right" aria-hidden="true">
            <svg viewBox="0 0 72 72" fill="none">
              <path d="M36 8l22 8v16c0 15-9.5 26-22 32-12.5-6-22-17-22-32V16l22-8z" fill="url(#shG)" stroke="#0284c7" stroke-width="2.4"/>
              <path d="M26 36l7 7 14-15" stroke="#fff" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
              <defs><linearGradient id="shG" x1="14" y1="8" x2="58" y2="64" gradientUnits="userSpaceOnUse"><stop stop-color="#bae6fd"/><stop offset="1" stop-color="#0284c7"/></linearGradient></defs>
            </svg>
          </span>
        ` : `
          <span class="pl-deco pl-deco-left" aria-hidden="true">
            <svg viewBox="0 0 72 72" fill="none">
              <circle cx="44" cy="24" r="14" fill="#fde047" stroke="#ca8a04" stroke-width="2.5"/>
              <circle cx="47" cy="21" r="4.5" fill="#fffbeb" stroke="#ca8a04" stroke-width="2"/>
              <path d="M34 34L12 56l5 5 5-5 4 4 4-4-4-4 13-13" fill="#facc15" stroke="#ca8a04" stroke-width="2.5" stroke-linejoin="round"/>
            </svg>
          </span>
          <span class="pl-deco pl-deco-right" aria-hidden="true">${miniBotSvg}</span>
        `}

        <div class="pl-modal-head">
          <img class="pl-modal-logo" src="${LOGO_SRC}" alt="جنان برو">
          <span class="pl-modal-tagline">مرشدك الذكي في التسويق والمبيعات والحلول التمويلية</span>
        </div>

        <div class="pl-modal-card">
          <div class="pl-modal-badge" aria-hidden="true">
            ${isReg ? `
              <svg viewBox="0 0 48 48" fill="none">
                <circle cx="24" cy="24" r="20" fill="#10b981"/>
                <circle cx="24" cy="24" r="16" fill="#34d399"/>
                <path d="M16 24.5l5.5 5.5 11-12" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            ` : `
              <svg viewBox="0 0 52 52" fill="none">
                <path d="M17 22v-6a9 9 0 0 1 18 0v6" stroke="#64748b" stroke-width="3.6" stroke-linecap="round"/>
                <rect x="11" y="21" width="26" height="22" rx="6" fill="#facc15" stroke="#ca8a04" stroke-width="2"/>
                <circle cx="24" cy="31" r="2.6" fill="#854d0e"/>
                <path d="M24 33v4" stroke="#854d0e" stroke-width="2.4" stroke-linecap="round"/>
                <path d="M37 24l9 3.5v6c0 5-3.5 9-9 11-5.5-2-9-6-9-11v-6L37 24z" fill="#0ea5e9" stroke="#fff" stroke-width="2"/>
                <path d="M33.5 34l2.5 2.5 5-5.5" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            `}
          </div>

          <h2 class="pl-modal-title" id="pl-modal-title">${isForgot ? 'استعادة كلمة المرور' : isReg ? 'إنشاء حساب موظف جديد' : 'تسجيل الدخول'}</h2>
          <p class="pl-modal-sub">${isForgot ? 'أدخل اسم المستخدم أو رقم الجوال لإرسال طلب التعيين للمدير' : isReg ? 'يرجى تعبئة البيانات لتقديم طلب تسجيل موظف' : 'مرحباً بك مجدداً، يرجى إدخال بياناتك'}</p>

          ${isForgot ? `
            <form class="pl-form" id="fg-form">
              <div class="pl-field">
                <label class="pl-flabel" for="fg-id">اسم المستخدم أو رقم الجوال</label>
                <div class="pl-inp-wrap">
                  <span class="pl-inp-ic">${icon('users', 'sm')}</span>
                  <input class="pl-inp ltr" id="fg-id" required placeholder="username أو 05xxxxxxxx">
                </div>
              </div>
              <div class="pl-field">
                <label class="pl-flabel" for="fg-note">ملاحظة للمدير (اختياري)</label>
                <div class="pl-inp-wrap">
                  <span class="pl-inp-ic">${icon('send', 'sm')}</span>
                  <input class="pl-inp" id="fg-note" placeholder="مثلاً: نسيت كلمة المرور">
                </div>
              </div>
              <button class="pl-submit-btn" id="fg-submit" type="submit">${icon('send', 'sm')} <span>إرسال الطلب للمدير</span></button>
              <div class="pl-switch">تذكرت كلمة المرور؟ <button type="button" id="fg-back">تسجيل الدخول</button></div>
            </form>
          ` : isReg ? `
            <form class="pl-form" id="rg-form" autocomplete="on">
              <div class="pl-reg-grid">
                <div class="pl-field">
                  <div class="pl-inp-wrap">
                    <span class="pl-inp-ic">${icon('users', 'sm')}</span>
                    <input class="pl-inp" id="rg-name" name="name" autocomplete="name" required placeholder="الاسم الكامل *">
                  </div>
                </div>
                <div class="pl-field">
                  <div class="pl-inp-wrap">
                    <span class="pl-inp-ic">${icon('briefcase', 'sm')}</span>
                    <input class="pl-inp ltr" id="rg-user" name="username" autocomplete="username" autocapitalize="none" required pattern="[a-zA-Z0-9._\\-]{3,32}" placeholder="اسم المستخدم / الرقم الوظيفي *">
                  </div>
                </div>
                <div class="pl-field">
                  <div class="pl-inp-wrap">
                    <span class="pl-inp-ic">${icon('phone', 'sm')}</span>
                    <input class="pl-inp ltr" id="rg-phone" name="tel" type="tel" autocomplete="tel" required placeholder="رقم الهاتف * (05xxxxxxxx)">
                  </div>
                </div>
                <div class="pl-field">
                  <div class="pl-inp-wrap">
                    <span class="pl-inp-ic">${icon('send', 'sm')}</span>
                    <input class="pl-inp ltr" id="rg-email" name="email" type="email" autocomplete="email" placeholder="البريد الإلكتروني (اختياري)">
                  </div>
                </div>
                <div class="pl-field">
                  <div class="pl-inp-wrap">
                    <span class="pl-inp-ic">${icon('key', 'sm')}</span>
                    <input class="pl-inp ltr" id="rg-pass" name="new-password" type="password" autocomplete="new-password" minlength="6" required placeholder="كلمة المرور (6+ أحرف) *">
                    <span class="pl-strength" id="rg-strength" aria-hidden="true"><i></i></span>
                  </div>
                </div>
                <div class="pl-field">
                  <div class="pl-inp-wrap">
                    <span class="pl-inp-ic">${icon('grid', 'sm')}</span>
                    <select class="pl-inp pl-select" id="rg-dept" aria-label="القسم / الإدارة">
                      <option value="">القسم / الإدارة (اختياري)</option>
                      <option>المبيعات والحلول التمويلية</option>
                      <option>التسويق الرقمي</option>
                      <option>خدمة العملاء</option>
                      <option>العمليات والمتابعة</option>
                      <option>الإدارة</option>
                    </select>
                  </div>
                </div>
                <div class="pl-field pl-span-2">
                  <div class="pl-inp-wrap">
                    <span class="pl-inp-ic">${icon('key', 'sm')}</span>
                    <input class="pl-inp ltr" id="rg-pass2" type="password" autocomplete="new-password" minlength="6" required placeholder="تأكيد كلمة المرور *">
                  </div>
                </div>
              </div>

              <label class="pl-agree">
                <input type="checkbox" id="rg-agree" checked required>
                <span>أوافق على <b>الشروط والأحكام</b> و<b>سياسة خصوصية</b> موظفي جنان برو</span>
              </label>

              <button class="pl-submit-btn" id="rg-submit" type="submit">
                ${icon('users', 'sm')}
                <span>إنشاء الحساب وإرسال الطلب ✨</span>
              </button>

              <div class="pl-switch">لديك حساب بالفعل؟ <button type="button" id="tab-lg">تسجيل الدخول</button></div>
              <div class="pl-sec-note">ℹ️ سيتم تفعيل حسابك فور مراجعته من قبل الإدارة</div>
            </form>
          ` : `
            <form class="pl-form" id="login-form" autocomplete="on">
              <div class="pl-field">
                <label class="pl-flabel" for="lg-user">اسم المستخدم أو الرقم الوظيفي</label>
                <div class="pl-inp-wrap">
                  <span class="pl-inp-ic">${icon('users', 'sm')}</span>
                  <input class="pl-inp ltr" id="lg-user" name="username" autocomplete="username" autocapitalize="none" required placeholder="username">
                  <button type="button" class="pl-inp-act" id="lg-clear" title="مسح" aria-label="مسح اسم المستخدم">✕</button>
                </div>
              </div>

              <div class="pl-field">
                <label class="pl-flabel" for="lg-pass">كلمة المرور</label>
                <div class="pl-inp-wrap">
                  <span class="pl-inp-ic">${icon('key', 'sm')}</span>
                  <input class="pl-inp ltr" id="lg-pass" name="password" type="password" autocomplete="current-password" required placeholder="••••••••">
                  <button type="button" class="pl-inp-act" id="lg-eye" title="إظهار / إخفاء كلمة المرور" aria-label="إظهار كلمة المرور">👁</button>
                </div>
              </div>

              <div class="pl-login-opts">
                <label class="pl-rem">
                  <input type="checkbox" id="lg-rem" checked>
                  <span>حفظ الدخول وتذكرني</span>
                </label>
                <button type="button" class="pl-link-btn" id="go-forgot">نسيت كلمة المرور؟</button>
              </div>

              <button class="pl-submit-btn" id="lg-submit" type="submit">
                <span>دخول</span>
                <span aria-hidden="true">🔑</span>
              </button>

              <div class="pl-switch">ليس لديك حساب؟ <button type="button" id="tab-rg">إنشاء حساب جديد</button></div>
              <div class="pl-sec-note">🔒 اتصال آمن ومشفّر • لا تشارك بيانات دخولك</div>
            </form>
          `}
        </div>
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
  if ($('#pl-install-btn')) $('#pl-install-btn').onclick = triggerAppInstall;
  if ($('#pl-install-cta')) $('#pl-install-cta').onclick = triggerAppInstall;
  if ($('#pl-share-btn')) $('#pl-share-btn').onclick = openShareAppSheet;
  $('#pl-modal-close').onclick = closeAuth;
  modal.onclick = (e) => { if (e.target === modal) closeAuth(); };

  if ($('#tab-lg')) $('#tab-lg').onclick = () => renderLogin('login', true);
  if ($('#tab-rg')) $('#tab-rg').onclick = () => renderLogin('register', true);
  if ($('#go-forgot')) $('#go-forgot').onclick = () => renderLogin('forgot', true);
  if ($('#fg-back')) $('#fg-back').onclick = () => renderLogin('login', true);

  if ($('#login-form')) {
    const savedUser = localStorage.getItem('jenan_user');
    if (savedUser) $('#lg-user').value = savedUser;
    if ($('#lg-clear')) $('#lg-clear').onclick = () => { $('#lg-user').value = ''; $('#lg-user').focus(); };
    if ($('#lg-eye')) {
      $('#lg-eye').onclick = () => {
        const p = $('#lg-pass');
        const show = p.type === 'password';
        p.type = show ? 'text' : 'password';
        $('#lg-eye').textContent = show ? '🙈' : '👁';
      };
    }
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
    const passIn = $('#rg-pass');
    const strBar = $('#rg-strength i');
    if (passIn && strBar) {
      passIn.oninput = () => {
        const v = passIn.value || '';
        const score = (v.length >= 6 ? 1 : 0) + (v.length >= 9 ? 1 : 0) + (/[0-9]/.test(v) && /[a-zA-Z]/.test(v) ? 1 : 0);
        strBar.style.width = v.length ? `${Math.max(25, score * 33.3)}%` : '0%';
        strBar.style.background = score >= 3 ? '#10b981' : score === 2 ? '#f59e0b' : '#ef4444';
      };
    }
    $('#rg-form').onsubmit = async (e) => {
      e.preventDefault();
      if ($('#rg-pass').value !== $('#rg-pass2').value) return toast('كلمة المرور غير متطابقة', 'err');
      if (!$('#rg-agree').checked) return toast('يرجى الموافقة على الشروط والأحكام أولاً', 'err');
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
const EMPLOYEE_VIDEO_SCENES = [
  {
    badge: 'المشهد 1 من 8 · المقدمة والخدمات',
    icon: '🚀',
    accent: '#0ea5e9',
    title: 'أهلاً بك في منصة «تمويلي — جنان برو»',
    body: 'منصتك الذكية المتكاملة لترشيح الجهات التمويلية، متابعة العملاء والوسطاء، إدارة معاملات التمويل، ومضاعفة إنتاجيتك وعمولاتك اليومية بأعلى معايير الاحترافية.',
    highlights: ['ترشيح ذكي لأفضل جهة تمويلية', 'حاسبة تمويل وخطابات رسمية بالهوية', 'مرشد آلي يتابع معك خطوة بخطوة'],
  },
  {
    badge: 'المشهد 2 من 8 · الانضباط والتارجت',
    icon: '🎯',
    accent: '#8b5cf6',
    title: 'مهلة الـ 10 أيام والتارجت الشهري (3 طلبات)',
    body: 'عند استلام أي معاملة يبدأ العد التنازلي (10 أيام) مع تنبيه عند بقاء 5 أيام — وعند انتهاء المهلة دون إنجاز تُسحب تلقائياً لموظف آخر. والهدف الشهري لكل موظف هو تقديم 3 طلبات على الأقل شهرياً.',
    highlights: ['مهلة 10 أيام + سحب وتحويل تلقائي', 'الهدف الشهري: 3 طلبات شهرياً', 'تقييم 15 يوم يحدد أولوية التوزيع'],
  },
  {
    badge: 'المشهد 3 من 8 · الفحص الذكي والإقرارات',
    icon: '📂',
    accent: '#10b981',
    title: 'أيقونات المستندات، الإقرارات الربعية، وقاعدة 70%–75%',
    body: 'تفتح لك أيقونات المستندات حسب نوع التمويل (بما فيها 16 أيقونة ربع سنوية للإقرارات الضريبية وإشعارات السداد لعامين). ويفحص النظام كل ملف فور رفعه ليكشف الانتهاء وتعارض الأسماء والتكرار.',
    highlights: ['16 أيقونة ربع سنوية للقيمة المضافة', 'كشف تلقائي للانتهاء والملفات المكررة', 'جاهزية 70%–75% للرفع الفوري'],
  },
  {
    badge: 'المشهد 4 من 8 · بوابة الوسيط والعميل',
    icon: '🔐',
    accent: '#0284c7',
    title: 'بوابة رفع الوسيط / العميل الآمنة (كود 6 أرقام)',
    body: 'من الرئيسية أو من داخل أي معاملة، اضغط «🔐 فتح جلسة رفع لوسيط / عميل» لتوليد رابط معزول وكود 6 أرقام. يرفع الوسيط المستندات فقط دون رؤية النظام، وفور مراجعتك وضغطها ZIP وإرسالها للإدارة تُحرق الجلسة وتختفي نهائياً.',
    highlights: ['كود 6 أرقام + رابط معزول Zero-Trust', 'منع تثبيت التطبيق ومسح آثار الجلسة', 'تنتهي وتُحرق تلقائياً بعد ضغط ZIP'],
  },
  {
    badge: 'المشهد 5 من 8 · أدوات PDF و ZIP',
    icon: '🧰',
    accent: '#f59e0b',
    title: 'استوديو أدوات الملفات الذكية (PDF & ZIP)',
    body: 'من «المزيد» أو من داخل المعاملة، حوّل صور الهوية والسجل إلى PDF واحد، ادمج عدة ملفات PDF في ملف مرتب، اضغط الملفات الثقيلة لتقبلها بوابات البنوك، أو اجمع مستندات العميل في ملف ZIP واحد بأسماء عربية.',
    highlights: ['تحويل الصور إلى PDF خفيف (A4)', 'دمج عدة ملفات PDF بالترتيب', 'ضغط الملفات وتجميع حزمة ZIP'],
  },
  {
    badge: 'المشهد 6 من 8 · الحالات الـ 9 والعمولات',
    icon: '💰',
    accent: '#059669',
    title: 'ملخص طلباتي وحالاتها الـ 9 وعمولاتي',
    body: 'في صفحتك الرئيسية تتابع لحظياً عدادات جميع طلباتك بأيقونات ملونة: 🔵 تقديم · 🟣 استلام · 🟡 نواقص · 🟢 موافقة · 🏦 تم التمويل · 💵 استلم التمويل · 💸 تم التحويل · 🔴 مرفوض · ⚫ كنسل — مع إجمالي التمويل وعمولاتك بالريال.',
    highlights: ['9 حالات ملونة لحظية لكل طلب', 'حساب تلقائي لإجمالي التمويل', 'متابعة شفافة ومباشرة لعمولاتك'],
  },
  {
    badge: 'المشهد 7 من 8 · التنبيهات باسم الطلب',
    icon: '🔔',
    accent: '#06b6d4',
    title: 'إشعارات وتعليمات فورية باسم الطلب ورقمه',
    body: 'كل تعليمات أو نواقص أو موافقة من الإدارة تصلك فوراً مع صوت جرس ورسالة واضحة تحمل اسم الطلب ورقمه (#TRX) — وبمجرد استكمال المستند الناقص تختفي حالة «نواقص» وتستكمل المعاملة مسارها.',
    highlights: ['اسم الطلب ورقمه في كل تعليمة وإشعار', 'صوت تنبيه وجرس فوري للمستجدات', 'توثيق كامل لتاريخ كل إجراء'],
  },
  {
    badge: 'المشهد 8 من 8 · الخاتمة المهنية الهامة',
    icon: '🏛️',
    accent: '#ef4444',
    title: 'آلية العمل الرسمية المعتمدة — هنا وليس عبر واتساب',
    body: 'تنبيه مهني هام: جميع المعاملات، رفع المستندات، استكمال النواقص، والتعليمات الإدارية تتم حصراً عبر منصة «تمويلي — جنان برو»، ولا يُعتمد إرسال الملفات أو النواقص عبر واتساب؛ ضماناً لسرية بيانات العملاء وتوثيق كل خطوة وحفظ حقوق الموظف والشركة.\n\nنتمنى لك مسيرة موفّقة وإنجازات متميزة!',
    highlights: ['رفع جميع الملفات والنواقص حصراً بالمنصة', 'لا يُعتمد إرسال المستندات عبر واتساب', 'حفظ كامل لسرية العملاء وحقوق الموظف'],
    isClosing: true,
  },
];

const ADMIN_VIDEO_SCENES = [
  {
    badge: 'نسخة الأدمن · 1 من 8 · لوحة القيادة',
    icon: '👑',
    accent: '#0ea5e9',
    title: 'لوحة قيادة مدير النظام — «تمويلي — جنان برو»',
    body: 'مركز تحكم شامل لإدارة فريق التمويل، توزيع المعاملات بعدالة أو حسب الكفاءة، متابعة الأداء والحضور والتقارير اليومية، ومراقبة كل طلب من لحظة تسجيله حتى تحويل التمويل وصرف العمولات.',
    highlights: ['رؤية لحظية شاملة للفريق والمعاملات', 'قاعدة بيانات سحابية دائمة ومؤمّنة', 'وصول سريع بالبحث الفوري واختصار Ctrl+K'],
  },
  {
    badge: 'نسخة الأدمن · 2 من 8 · التوزيع والحالات الـ 9',
    icon: '⚡',
    accent: '#8b5cf6',
    title: 'توزيع المعاملات، الحالات الـ 9، والعمولات',
    body: 'وزّع المعاملات عشوائياً بعدالة أو للأعلى تقييماً. ومن شريط الحالة الملوّن سجّل أي مرحلة من الـ 9 (تقديم، استلام، نواقص، موافقة، تم التمويل، استلم التمويل، تم التحويل، مرفوض، كنسل) مع مبلغ التمويل وعمولة الموظف — أو أرسل ملاحظة فقط دون تغيير الحالة.',
    highlights: ['9 حالات ملونة + تأكيد باسم الطلب', 'تسجيل مبلغ التمويل وعمولة الموظف', 'زر إرسال ملاحظة فقط + زر إرجاع لقيد التجهيز'],
  },
  {
    badge: 'نسخة الأدمن · 3 من 8 · دليل المنشآت الموحّد',
    icon: '🏢',
    accent: '#10b981',
    title: 'دليل المنشآت المسجلة — التحكم من صفحة واحدة',
    body: 'اضغط على أي منشأة فتفتح صفحتها بطلباتها واسم الموظف المسؤول ومستنداتها المرفوعة. سجّل من نفس الصفحة الموافقة أو الرفض أو النواقص باختيار المستند المطلوب بضغطة زر، وحمّل ZIP أو ارفع مستنداً مباشرة.',
    highlights: ['أيقونات الحالة الـ 9 داخل صفحة المنشأة', 'اختيار المستند الناقص بضغطة زر', 'عرض وتحميل ZIP ورفع المستندات من نفس الصفحة'],
  },
  {
    badge: 'نسخة الأدمن · 4 من 8 · رادار جلسات الوسطاء',
    icon: '🔐',
    accent: '#0284c7',
    title: 'رادار جلسات الوسطاء والعملاء — عِلم فوري 100%',
    body: 'يصلك إشعار فوري لحظة فتح أي موظف لجلسة رفع لوسيط أو عميل. وفي «رادار الجلسات» ترى كل جلسة مفتوحة أو منتهية، ومَن فتحها، وعدد ملفاتها — ويمكنك فتح جلسة مباشرة من الأدمن أو حرق أي جلسة بضغطة زر.',
    highlights: ['إشعار فوري للأدمن بكل جلسة ومَن فتحها', 'فتح جلسة بكود 6 أرقام من الأدمن مباشرة', 'حرق تلقائي بعد ZIP أو حرق يدوي فوري'],
  },
  {
    badge: 'نسخة الأدمن · 5 من 8 · رادار وصفحة كل موظف',
    icon: '👥',
    accent: '#f59e0b',
    title: 'رادار نشاط الموظفين + صفحة كل موظف الكاملة',
    body: 'يكشف رادار الدخول المتصلين الآن والغائبين أكثر من 3 أيام مع زر تنبيه فوري وتنبيه خطر التقصير 3 أشهر. وبالضغط على أي موظف تفتح صفحته الكاملة: تقييمه، أيقونات طلباته، عمولاته، حضوره، وتقاريره.',
    highlights: ['رادار الخمول والتارجت + تنبيه بضغطة زر', 'صفحة كاملة لكل موظف عند الضغط عليه', 'متابعة عمولات وإنجازات كل موظف بدقة'],
  },
  {
    badge: 'نسخة الأدمن · 6 من 8 · تزويد العملاء والتدريب',
    icon: '🧠',
    accent: '#06b6d4',
    title: 'تزويد العملاء والوسطاء (OCR) + تدريب الفاحص الذكي',
    body: 'ارفع صور أرقام العملاء أو الوسطاء ليستخرجها النظام تلقائياً ويوزعها على الموظفين مع متابعة مَن تواصل ومَن لم يتواصل. ودرّب الفاحص الذكي عبر «مكتبة تعريف المستندات» ليميز النماذج الرسمية تلقائياً.',
    highlights: ['استخراج الأرقام من الصور وتوزيعها فوراً', 'قياس نسبة تواصل كل موظف لحظياً', 'مكتبة تدريب الفاحص الذكي للوثائق'],
  },
  {
    badge: 'نسخة الأدمن · 7 من 8 · أدوات PDF و ZIP والخطابات',
    icon: '🧰',
    accent: '#059669',
    title: 'استوديو PDF & ZIP + مولّد الخطابات والحاسبة',
    body: 'حوّل الصور إلى PDF، ادمج عدة ملفات PDF، اضغط الملفات الثقيلة، وجمّع حزم ZIP محلياً بأمان تام — بالإضافة لمولّد الخطابات وعروض التمويل بالهوية الرسمية وحاسبة التمويل الاحترافية.',
    highlights: ['تحويل صور PDF + دمج + ضغط + ZIP', 'خطابات وعروض رسمية بالهوية والطباعة PDF', 'حاسبة التمويل العادية والعكسية'],
  },
  {
    badge: 'نسخة الأدمن · 8 من 8 · الحوكمة والتوثيق الرسمي',
    icon: '🏛️',
    accent: '#ef4444',
    title: 'حوكمة كاملة — كل تعليمة ومستند موثّق باسم الطلب',
    body: 'كل تعليمة أو حالة ترسلها تصل للموظف المختص فوراً باسم الطلب ورقمه (#TRX) وتُحفظ في سجل المعاملة وسجل النشاط السحابي. يمكنك إعادة تشغيل هذا الفيديو (بنسخة الأدمن أو نسخة الموظفين) في أي وقت من أيقونة 🎬 بالأعلى.',
    highlights: ['تعليمات رسمية باسم الطلب ورقمه دائماً', 'سجل نشاط وتوثيق كامل لكل خطوة', 'إعادة تشغيل الفيديو في أي وقت من أيقونة 🎬'],
    isClosing: true,
  },
];

function mountVideoPlayer(container, { initialMode = 'employee', isModal = false, onFinish = null } = {}) {
  const isAdminUser = state.me?.role === 'admin';
  const name = firstName(state.me?.full_name || 'بك');
  let mode = initialMode === 'admin' ? 'admin' : 'employee';
  let idx = 0;
  let playing = true;
  let voiceOn = false;
  let timer = null;
  const SCENE_MS = 7000;

  const getScenes = () => (mode === 'admin' ? ADMIN_VIDEO_SCENES : EMPLOYEE_VIDEO_SCENES);
  const stopVoice = () => { try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } };
  const cleanup = () => { clearTimeout(timer); stopVoice(); };
  const speakScene = (sc) => {
    if (!voiceOn || !('speechSynthesis' in window)) return;
    stopVoice();
    try {
      const utt = new SpeechSynthesisUtterance(`${sc.title}. ${sc.body}`);
      utt.lang = 'ar-SA';
      utt.rate = 0.96;
      window.speechSynthesis.speak(utt);
    } catch { /* ignore */ }
  };

  const renderScene = () => {
    clearTimeout(timer);
    const scenes = getScenes();
    if (idx >= scenes.length) idx = scenes.length - 1;
    const sc = scenes[idx];
    const isLast = idx === scenes.length - 1;
    const progressPct = Math.round(((idx + 1) / scenes.length) * 100);
    const darkBtnStyle = 'background:rgba(255,255,255,.14);color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.35)';
    const disabledPrevStyle = idx === 0
      ? 'background:rgba(255,255,255,.06);color:rgba(255,255,255,.45);box-shadow:inset 0 0 0 1px rgba(255,255,255,.15);opacity:1'
      : darkBtnStyle;

    container.innerHTML = `
      <div class="card stack" style="gap:14px;background:linear-gradient(155deg,#0b2538,#071826);color:#fff;border:1.5px solid rgba(47,214,236,.4);border-radius:22px;padding:22px;box-shadow:0 24px 60px rgba(0,0,0,.55);width:100%;max-width:720px;margin:0 auto">
        <div class="spread wrap" style="gap:8px">
          <div class="row wrap" style="gap:8px;align-items:center">
            <img src="${LOGO_SRC}" alt="جنان برو" style="height:30px;width:auto">
            <span class="badge" style="background:rgba(47,214,236,.16);color:#67e8f9;border:1px solid rgba(47,214,236,.4)">🎬 الفيديو التعريفي · أهلاً يا ${esc(name)}</span>
          </div>
          <div class="row wrap" style="gap:6px">
            <button type="button" class="btn sm outline" id="ov-voice" style="${darkBtnStyle}">${voiceOn ? '🔊 الصوت مفعّل' : '🔇 تشغيل الصوت'}</button>
            <button type="button" class="btn sm outline" id="ov-play" style="${darkBtnStyle}">${playing ? '⏸ إيقاف مؤقت' : '▶ تشغيل'}</button>
            ${isModal ? `<button type="button" class="btn sm outline" id="ov-close" style="${darkBtnStyle}">✕ إغلاق</button>` : ''}
          </div>
        </div>

        ${isAdminUser ? `<div class="row wrap" style="gap:6px;background:rgba(255,255,255,.06);padding:6px;border-radius:12px">
          <button type="button" class="btn sm grow" id="ov-mode-admin" style="${mode === 'admin' ? 'background:#0ea5e9;color:#fff' : 'background:transparent;color:#cbd5e1;box-shadow:none'}">👑 نسخة الأدمن (8 مشاهد)</button>
          <button type="button" class="btn sm grow" id="ov-mode-emp" style="${mode === 'employee' ? 'background:#10b981;color:#fff' : 'background:transparent;color:#cbd5e1;box-shadow:none'}">👤 نسخة الموظفين (8 مشاهد)</button>
        </div>` : ''}

        <div style="display:grid;grid-template-columns:repeat(${scenes.length},1fr);gap:6px">
          ${scenes.map((_, i) => `<button type="button" data-ov-jump="${i}" title="المشهد ${i + 1}" style="height:7px;border:0;padding:0;cursor:pointer;border-radius:99px;background:${i <= idx ? sc.accent : 'rgba(255,255,255,.18)'};transition:background .3s"></button>`).join('')}
        </div>

        <div class="stack" style="gap:12px;padding:18px;border-radius:16px;background:${sc.isClosing ? 'linear-gradient(135deg,rgba(239,68,68,.18),rgba(15,23,42,.85))' : 'rgba(255,255,255,.06)'};border:1.5px solid ${sc.isClosing ? '#ef4444' : 'rgba(255,255,255,.12)'};text-align:right">
          <div class="spread wrap" style="gap:8px">
            <span class="badge" style="background:${sc.accent};color:#fff;font-weight:800">${esc(sc.badge)}</span>
            <span style="font-size:2.2rem;line-height:1">${sc.icon}</span>
          </div>
          <h2 style="margin:0;color:#fff;font-size:1.28rem;line-height:1.45">${esc(sc.title)}</h2>
          <p style="margin:0;color:#e2e8f0;font-size:.97rem;line-height:1.85;white-space:pre-line">${esc(sc.body)}</p>
          <div class="row wrap" style="gap:6px;margin-top:4px">
            ${sc.highlights.map((h) => `<span class="badge" style="background:rgba(255,255,255,.1);color:#f8fafc;border:1px solid rgba(255,255,255,.18);padding:5px 10px">✓ ${esc(h)}</span>`).join('')}
          </div>
        </div>

        <div class="spread wrap" style="gap:8px;align-items:center">
          <div class="row" style="gap:6px">
            <button type="button" class="btn outline sm" id="ov-prev" style="${disabledPrevStyle}" ${idx === 0 ? 'disabled' : ''}>السابق</button>
            ${!isLast ? `<button type="button" class="btn sm" id="ov-next" style="background:${sc.accent};color:#fff">المشهد التالي ◀</button>` : ''}
          </div>
          <div class="xs" style="color:#94a3b8">${progressPct}% (${idx + 1}/${scenes.length})</div>
          ${isLast
            ? `<button type="button" class="btn ok lg" id="wl-go" style="font-weight:800">${isModal ? '✓ فهمت — إغلاق الفيديو' : '✓ فهمت وألتزم بآلية العمل — دخول للبرنامج'}</button>`
            : `<button type="button" class="btn outline sm" id="ov-skip" style="${darkBtnStyle}">الانتقال للخاتمة ⏭</button>`}
        </div>
      </div>`;

    speakScene(sc);

    $('#ov-voice', container).onclick = () => { voiceOn = !voiceOn; if (!voiceOn) stopVoice(); renderScene(); };
    $('#ov-play', container).onclick = () => { playing = !playing; renderScene(); };
    $('#ov-prev', container).onclick = () => { if (idx > 0) { idx--; renderScene(); } };
    if ($('#ov-next', container)) $('#ov-next', container).onclick = () => { if (idx < scenes.length - 1) { idx++; renderScene(); } };
    if ($('#ov-skip', container)) $('#ov-skip', container).onclick = () => { idx = scenes.length - 1; playing = false; renderScene(); };
    if ($('#ov-close', container)) $('#ov-close', container).onclick = () => { cleanup(); if (onFinish) onFinish(); };
    if ($('#ov-mode-admin', container)) $('#ov-mode-admin', container).onclick = () => { mode = 'admin'; idx = 0; playing = true; renderScene(); };
    if ($('#ov-mode-emp', container)) $('#ov-mode-emp', container).onclick = () => { mode = 'employee'; idx = 0; playing = true; renderScene(); };
    $$('[data-ov-jump]', container).forEach((b) => { b.onclick = () => { idx = Number(b.dataset.ovJump); renderScene(); }; });
    if ($('#wl-go', container)) {
      $('#wl-go', container).onclick = async () => {
        cleanup();
        if (onFinish) await onFinish();
      };
    }

    if (playing && !isLast) {
      timer = setTimeout(() => { idx++; renderScene(); }, SCENE_MS);
    }
  };

  renderScene();
  return cleanup;
}

export function openInteractiveVideoTour(initialMode = null) {
  document.getElementById('jenan-video-ov')?.remove();
  const ov = document.createElement('div');
  ov.id = 'jenan-video-ov';
  ov.className = 'ann-overlay';
  ov.style.cssText = 'position:fixed;inset:0;z-index:200;background:rgba(4,15,24,.82);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;overflow-y:auto';
  document.body.appendChild(ov);
  const mode = initialMode || (state.me?.role === 'admin' ? 'admin' : 'employee');
  const stop = mountVideoPlayer(ov, {
    initialMode: mode,
    isModal: true,
    onFinish: () => ov.remove(),
  });
  ov.onclick = (e) => { if (e.target === ov) { stop(); ov.remove(); } };
}

async function renderWelcome(first) {
  const name = firstName(state.me.full_name);
  if (!first) {
    root.innerHTML = `
    <main class="auth" style="text-align:center">
      <img class="logo" src="${LOGO_SRC}" alt="جنان برو" style="width:min(200px,55vw)">
      <h1 style="color:#fff;font-size:1.6rem;margin-top:22px;min-height:2.2em" id="wl-h"></h1>
      <p style="color:var(--silver-200);max-width:440px;min-height:3.6em;font-size:1rem" id="wl-p"></p>
      <div class="row wrap" style="justify-content:center;gap:10px;margin-top:10px">
        <button class="btn chrome lg" id="wl-go" style="min-width:190px">متابعة ${icon('left')}</button>
        <button class="btn outline lg" id="wl-replay" style="background:rgba(255,255,255,.14);color:#fff;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.45)">🎬 مشاهدة الفيديو التعريفي</button>
      </div>
    </main>`;
    let auto = null;
    let cancelled = false;
    $('#wl-go').onclick = () => { cancelled = true; clearTimeout(auto); continueFlow(); };
    $('#wl-replay').onclick = () => { cancelled = true; clearTimeout(auto); renderWelcome(true); };
    await typeText($('#wl-h'), `${greeting()} يا ${name} 👋`);
    if (cancelled) return;
    await typeText($('#wl-p'), 'جاهز ليوم جديد من الإنجاز؟ تابع معاملاتك وتارجت الشهر من هنا.', 18);
    if (cancelled) return;
    auto = setTimeout(() => { if (!cancelled) $('#wl-go')?.click(); }, 5500);
    return;
  }

  root.innerHTML = `<main class="auth" id="wl-video-host" style="padding:18px;width:100%"></main>`;
  mountVideoPlayer($('#wl-video-host'), {
    initialMode: state.me?.role === 'admin' ? 'admin' : 'employee',
    isModal: false,
    onFinish: async () => {
      if (!state.me.onboarded) {
        try { await api('/me/onboarded', { method: 'POST' }); state.me.onboarded = true; } catch { /* ignore */ }
      }
      continueFlow();
    },
  });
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
let sse = null, annPoll = null, liveRefreshTimer = null, liveOnlineHandler = null;
const annQueue = [];
const annSeen = new Set();
let annShowing = false;

let annVisHandler = null;
function stopAnnouncements() {
  if (sse) { try { sse.close(); } catch { /* ignore */ } sse = null; }
  if (annPoll) { clearInterval(annPoll); annPoll = null; }
  if (liveRefreshTimer) { clearInterval(liveRefreshTimer); liveRefreshTimer = null; }
  if (annVisHandler) { document.removeEventListener('visibilitychange', annVisHandler); annVisHandler = null; }
  if (liveOnlineHandler) { window.removeEventListener('online', liveOnlineHandler); liveOnlineHandler = null; }
  annQueue.length = 0; annSeen.clear(); annShowing = false;
  document.getElementById('ann-overlay')?.remove();
}
function playBellChime(urgent = false) {
  try {
    if (navigator.vibrate) navigator.vibrate(urgent ? [220, 100, 220, 100, 220] : [180, 80, 180]);
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = urgent ? [880, 1174.66, 880, 1318.5] : [880, 1174.66];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = ctx.currentTime + i * 0.16;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.34);
    });
    setTimeout(() => { try { ctx.close(); } catch { /* ignore */ } }, 1200);
  } catch { /* audio autoplay blocked before interaction */ }
}

function notifyDesktop(ann) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const tag = ann.target_user_id ? 'رسالة خاصة من المدير' : ann.priority === 'urgent' ? 'تعميم عاجل — جنان برو' : 'تعميم جديد — جنان برو';
    const n = new Notification(`${tag}: ${ann.title || ''}`, {
      body: String(ann.body || '').slice(0, 160),
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: `jenan-ann-${ann.id}`,
      requireInteraction: ann.priority === 'urgent',
    });
    n.onclick = () => { window.focus(); n.close(); };
  } catch { /* ignore */ }
}

function enqueueAnnouncement(ann) {
  if (!ann || annSeen.has(ann.id)) return;
  annSeen.add(ann.id);
  annQueue.push(ann);
  playBellChime(ann.priority === 'urgent');
  notifyDesktop(ann);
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
  const isAdmin = state.me?.role === 'admin';
  const combinedText = `${a.title || ''} ${a.body || ''}`;
  const trxMatch = combinedText.match(/#TRX-(\d+)|معاملة #(\d+)/);
  const trxId = trxMatch ? (trxMatch[1] || trxMatch[2]) : null;
  const isDealAlert = Boolean(trxId) || /معاملة|المعاملات|نواقص|ZIP|طلب تمويل|تحديث فوري/.test(combinedText);
  const isLeadAlert = !isAdmin && /تزويد فوري|عملاء جدد|وسطاء جدد|تم تحويل (عميل|وسيط)/.test(combinedText);
  const hasJump = isDealAlert || isLeadAlert;
  ov.className = 'ann-overlay';
  ov.innerHTML = `
  <div class="ann-modal ${isUrgent ? 'urgent' : ''}" role="alertdialog" aria-modal="true">
    <div class="ann-head">
      <div class="row" style="gap:10px">
        <div class="ann-ic">${icon(isUrgent ? 'alert' : 'bell')}</div>
        <div>
          <div class="ann-tag">${isAdmin ? 'إشعار فوري للإدارة — يحتاج مراجعة' : isPrivate ? 'رسالة خاصة لك من الإدارة' : isUrgent ? 'تعميم عاجل لجميع الموظفين' : 'تعميم إداري جديد'}</div>
          <h2>${esc(a.title)}</h2>
        </div>
      </div>
    </div>
    <div class="ann-body">
      <p style="white-space:pre-wrap;line-height:1.85;font-size:1rem">${esc(a.body)}</p>
      <div class="xs muted" style="margin-top:14px">${esc(a.author_name || 'النظام')} · ${fmtDT(a.created_at)}</div>
    </div>
    <div class="ann-foot ${hasJump ? 'row' : ''}" style="${hasJump ? 'gap:8px' : ''}">
      ${isDealAlert ? `<button class="btn lg grow" id="ann-open-deals">${icon('briefcase')} ${trxId ? `فتح ومراجعة #TRX-${trxId}` : 'فتح ومراجعة المعاملات'}</button>` : ''}
      ${isLeadAlert ? `<button class="btn lg grow" id="ann-open-leads">${icon('phone')} فتح عملائي / وسطائي</button>` : ''}
      <button class="btn ${hasJump ? 'outline' : isUrgent ? 'danger' : ''} lg ${hasJump ? '' : 'block'}" id="ann-ack">${icon('check')} تم الاطلاع</button>
    </div>
  </div>`;
  document.body.appendChild(ov);
  const ack = async (jumpHref = '') => {
    const btn = $('#ann-ack', ov); if (btn) btn.disabled = true;
    try { await api(`/announcements/${a.id}/read`, { method: 'POST' }); } catch { /* ignore */ }
    ov.remove();
    refreshNavBadges();
    if (jumpHref) { annQueue.length = 0; annShowing = false; go(jumpHref); return; }
    showNextAnnouncement();
  };
  $('#ann-ack', ov).onclick = () => ack('');
  if ($('#ann-open-deals', ov)) {
    $('#ann-open-deals', ov).onclick = () => ack(trxId ? `#/deal/${trxId}` : (isAdmin ? '#/admin/deals' : '#/deals'));
  }
  if ($('#ann-open-leads', ov)) $('#ann-open-leads', ov).onclick = () => ack(/وسيط|وسطاء/.test(combinedText) ? '#/contacts/broker' : '#/contacts/client');
}
async function checkUnreadAnnouncements() {
  if (!state.me) return;
  try {
    const { rows } = await api('/announcements/unread');
    rows.slice().reverse().forEach(enqueueAnnouncement);
  } catch { /* ignore */ }
}
function startAnnouncements() {
  if (!state.me) return;
  stopAnnouncements();
  checkUnreadAnnouncements();
  if ('EventSource' in window && state.settings?.realtime_sse !== false) {
    try {
      sse = new EventSource('/api/stream');
      sse.addEventListener('announcement', (e) => {
        try { enqueueAnnouncement(JSON.parse(e.data)); refreshNavBadges(); } catch { /* ignore */ }
      });
    } catch { /* ignore */ }
  }
  annPoll = setInterval(() => {
    if (document.visibilityState === 'visible') checkUnreadAnnouncements();
  }, state.settings?.realtime_sse === false ? 45000 : 25000);
  annVisHandler = () => {
    if (document.visibilityState === 'visible') { checkUnreadAnnouncements(); refreshNavBadges(); }
  };
  document.addEventListener('visibilitychange', annVisHandler);
}

// ---------- الهيكل والتوجيه ----------
const NAV_EMP = [
  ['#/home', 'home', 'الرئيسية / المتابعة'],
  ['#/deals', 'briefcase', 'معاملاتي النشطة'],
  ['#/guest-open', 'key', '🔐 فتح حساب وسيط / عميل'],
  ['#/pdf-tools', 'download', '🧰 أدوات PDF والضغط'],
  ['#/contacts', 'users', 'المنشآت والعملاء'],
  ['#/deductions', 'alert', 'الخصميات'],
  ['#/announcements', 'bell', 'التعاميم والرسائل'],
  ['#/daily', 'calendar', 'التقرير اليومي'],
  ['#/more', 'grid', 'الأدوات والمزيد'],
];
const NAV_ADMIN = [
  ['#/admin', 'home', 'الرئيسية والموظفون'],
  ['#/admin/deals', 'briefcase', 'طلبات الجهات التمويلية'],
  ['#/guest-open', 'key', '🔐 فتح حساب وسيط / عميل'],
  ['#/pdf-tools', 'download', '🧰 أدوات PDF والضغط'],
  ['#/admin/establishments', 'compass', 'المنشآت المسجلة'],
  ['#/admin/deductions', 'alert', 'الخصميات والرواتب'],
  ['#/admin/announcements', 'bell', 'التعاميم والرسائل'],
  ['#/admin/users', 'users', 'إدارة الفريق والصلاحيات'],
  ['#/more', 'grid', 'المزيد والإعدادات'],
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
  const perms = state.me.permissions || {};
  const extraEmpNav = [];
  if (!isAdmin) {
    if (perms.manage_deals) extraEmpNav.push(['#/admin/deals', 'spark', 'توزيع المعاملات']);
    if (perms.manage_establishments) extraEmpNav.push(['#/admin/establishments', 'briefcase', 'كل المنشآت المسجلة']);
    if (perms.manage_users) extraEmpNav.push(['#/admin/users', 'users', 'إدارة الموظفين']);
    if (perms.send_announcements) extraEmpNav.push(['#/admin/announcements', 'bell', 'إرسال التعاميم']);
    if (perms.view_attendance) extraEmpNav.push(['#/admin/attendance', 'pin', 'حضور الفريق']);
  }
  const nav = isAdmin ? NAV_ADMIN : [...NAV_EMP, ...extraEmpNav];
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
        <div class="side-tagline">مرشدك الذكي في التسويق والمبيعات والحلول التمويلية</div>
      </div>
      <div class="side-user" id="side-user-btn" title="الملف الشخصي">
        <div class="su-av">${esc(state.me.full_name.trim()[0] || 'م')}</div>
        <div class="su-info">
          <div class="su-name">${esc(isAdmin ? 'مدير النظام • Jenan PRO' : state.me.full_name)}</div>
          <div class="su-status"><span class="su-dot"></span> متصل</div>
        </div>
      </div>
      <div class="side-links">
        ${nav.map(([h, ic, l], idx) => `<a href="${h}" data-nav="${h}" class="${idx >= 5 ? 'mob-hide' : ''}" id="nav-${h.replace(/[#/]/g, '') || 'home'}">${icon(ic)}<span>${l}</span></a>`).join('')}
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
        <form class="top-search" id="top-search-form">
          <span class="ts-ic" aria-hidden="true">🔍</span>
          <input class="ts-inp" id="top-search-in" type="search" placeholder="بحث في المعاملات، الموظفين، والمنشآت…">
        </form>
        <button type="button" class="top-secure" id="top-live-sync" title="تحديث تلقائي دوري كل 30 ثانية — اضغط للتحديث الفوري الآن" style="cursor:pointer;border:0">🔄 <span id="top-sync-txt">محدّث الآن</span></button>
        <button class="theme-btn" id="theme-toggle" title="تبديل الوضع الفاتح / الداكن">${curTheme === 'dark' ? '☀️' : '🌙'}</button>
        <button type="button" class="theme-btn" id="top-video" title="🎬 الفيديو التعريفي الشامل لمزايا التطبيق (نسخة الأدمن + الموظفين)">🎬</button>
        <button type="button" class="theme-btn" id="top-cmd" title="محرك الأوامر والوصول السريع (Ctrl+K)">⚡</button>
        <button type="button" class="theme-btn" id="top-bell" title="مركز الإشعارات والتعاميم" style="position:relative">
          ${icon('bell', 'sm')}
          <span id="top-bell-cnt" class="hidden" style="position:absolute;top:-4px;left:-4px;min-width:18px;height:18px;padding:0 5px;border-radius:99px;background:#ef4444;color:#fff;font-size:.68rem;font-weight:800;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 0 0 2px #fff">0</span>
        </button>
        <button type="button" class="btn chrome sm" id="top-share" title="مشاركة رابط تحميل وتثبيت التطبيق">${icon('share', 'sm')} مشاركة</button>
        <button type="button" class="btn chrome sm ${showInstallBtn ? '' : 'hidden'}" id="top-install" title="تثبيت التطبيق كأيقونة على جهازك">${icon('download', 'sm')} تثبيت التطبيق</button>
        ${isAdmin ? `<button type="button" class="top-add-btn" id="top-add-deal">+ إضافة معاملة</button>` : ''}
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
  if ($('#top-video')) $('#top-video').onclick = () => openInteractiveVideoTour();
  $('#avatar-btn').onclick = () => go('#/more');
  if ($('#side-user-btn')) $('#side-user-btn').onclick = () => go('#/more');
  if ($('#nav-guest-open')) {
    $('#nav-guest-open').onclick = async (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        const m = await VIEWS.deals();
        if (typeof m.openQuickGuestSessionModal === 'function') {
          m.openQuickGuestSessionModal({ onCreated: () => route(true) });
        } else {
          go(isAdmin ? '#/admin' : '#/deals');
        }
      } catch (err) { fail(err); }
    };
  }
  if ($('#top-add-deal')) $('#top-add-deal').onclick = () => go('#/admin/deals');
  if ($('#top-install')) $('#top-install').onclick = triggerAppInstall;
  if ($('#top-share')) $('#top-share').onclick = openShareAppSheet;
  if ($('#top-bell')) {
    $('#top-bell').onclick = async () => {
      try {
        const notifSupported = 'Notification' in window;
        const notifPerm = notifSupported ? Notification.permission : 'unsupported';
        const notifBanner = notifSupported && notifPerm !== 'granted'
          ? `<div class="banner info" style="margin-bottom:8px">${icon('bell', 'sm')}<span class="grow">فعّل إشعارات الجهاز لتصلك تنبيهات التعاميم والرسائل الخاصة مع صوت الجرس حتى لو التطبيق بالخلفية.</span><button type="button" class="btn sm" id="bell-enable-notif">تفعيل الآن</button></div>`
          : '';
        if (isAdmin) {
          const [reqs, ov] = await Promise.all([
            api('/admin/requests').catch(() => ({ registrations: [], resets: [] })),
            api('/admin/overview').catch(() => ({ adminBriefing: { messages: [] } })),
          ]);
          const msgs = ov.adminBriefing?.messages || [];
          sheet({
            title: 'مركز الإشعارات والتنبيهات — المدير',
            body: `<div class="stack" style="gap:10px">
              ${notifBanner}
              <div class="row wrap" style="gap:8px">
                <button type="button" class="btn outline sm" id="bell-test-sound">${icon('bell', 'sm')} تجربة صوت الجرس</button>
                <button type="button" class="btn sm" id="bell-go-ann">إرسال تعميم / رسالة خاصة</button>
              </div>
              ${reqs.registrations?.length ? `<div class="alert-item danger"><div class="ai">${icon('users', 'sm')}</div><div class="tx"><div>يوجد <b>${reqs.registrations.length}</b> طلب تسجيل موظف جديد بانتظار موافقتك.</div><div class="acts"><button type="button" class="btn danger sm" data-bg="#/admin/users">مراجعة الآن</button></div></div></div>` : ''}
              ${msgs.length ? msgs.slice(0, 6).map((m) => `<div class="alert-item ${m.tone || 'info'}"><div class="ai">${icon(m.icon || 'bell', 'sm')}</div><div class="tx"><div>${esc(m.text)}</div>${m.action ? `<div class="acts"><button type="button" class="btn sm" data-bg="${esc(m.action.href)}">${esc(m.action.label)}</button></div>` : ''}</div></div>`).join('') : '<p class="small muted">لا توجد تنبيهات جديدة حالياً.</p>'}
            </div>`,
            onMount: (sEl, close) => {
              if ($('#bell-enable-notif', sEl)) {
                $('#bell-enable-notif', sEl).onclick = async () => {
                  const p = await Notification.requestPermission();
                  if (p === 'granted') { playBellChime(false); toast('تم تفعيل إشعارات الجهاز بنجاح ✓'); close(); }
                  else toast('لم يتم منح إذن الإشعارات من المتصفح', 'err');
                };
              }
              $('#bell-test-sound', sEl).onclick = () => { playBellChime(true); toast('🔔 تم اختبار صوت جرس التنبيه'); };
              $('#bell-go-ann', sEl).onclick = () => { close(); go('#/admin/announcements'); };
              sEl.querySelectorAll('[data-bg]').forEach((b) => { b.onclick = () => { close(); go(b.dataset.bg); }; });
            },
          });
        } else {
          const { rows } = await api('/announcements').catch(() => ({ rows: [] }));
          sheet({
            title: 'مركز الإشعارات والتعاميم والرسائل الخاصة',
            body: `<div class="stack" style="gap:10px">
              ${notifBanner}
              <div class="row wrap" style="gap:8px">
                <button type="button" class="btn outline sm" id="bell-test-sound">${icon('bell', 'sm')} تجربة صوت الجرس</button>
                <button type="button" class="btn sm" id="bell-go-all">فتح صفحة التعاميم الكاملة</button>
              </div>
              ${rows.length ? rows.slice(0, 10).map((a) => `
                <div class="alert-item ${a.priority === 'urgent' ? 'danger' : a.read_at ? 'info' : 'warn'}">
                  <div class="ai">${icon(a.priority === 'urgent' ? 'alert' : 'bell', 'sm')}</div>
                  <div class="tx">
                    <div style="font-weight:700">${esc(a.title)} ${a.target_user_id ? '<span class="badge aqua">رسالة خاصة</span>' : ''} ${!a.read_at ? '<span class="badge danger">جديد</span>' : ''}</div>
                    <div class="small" style="white-space:pre-wrap;margin-top:4px">${esc(a.body)}</div>
                    <div class="xs muted" style="margin-top:4px">${esc(a.author_name || 'المدير')} · ${fmtDT(a.created_at)}</div>
                    ${!a.read_at ? `<div class="acts"><button type="button" class="btn ok sm" data-bell-read="${a.id}">${icon('check', 'sm')} تم الاطلاع</button></div>` : ''}
                  </div>
                </div>`).join('') : '<p class="small muted">لا توجد تعاميم أو رسائل حالياً.</p>'}
            </div>`,
            onMount: (sEl, close) => {
              if ($('#bell-enable-notif', sEl)) {
                $('#bell-enable-notif', sEl).onclick = async () => {
                  const p = await Notification.requestPermission();
                  if (p === 'granted') { playBellChime(false); toast('تم تفعيل إشعارات الجهاز بنجاح ✓'); close(); }
                  else toast('لم يتم منح إذن الإشعارات من المتصفح', 'err');
                };
              }
              $('#bell-test-sound', sEl).onclick = () => { playBellChime(true); toast('🔔 تم اختبار صوت جرس التنبيه'); };
              $('#bell-go-all', sEl).onclick = () => { close(); go('#/announcements'); };
              sEl.querySelectorAll('[data-bell-read]').forEach((b) => {
                b.onclick = async () => {
                  b.disabled = true;
                  try { await api(`/announcements/${b.dataset.bellRead}/read`, { method: 'POST' }); toast('تم تسجيل الاطلاع ✓'); refreshNavBadges(); close(); } catch (err) { fail(err); b.disabled = false; }
                };
              });
            },
          });
        }
      } catch (err) { fail(err); }
    };
  }
  if ($('#top-search-form')) {
    $('#top-search-form').onsubmit = (e) => {
      e.preventDefault();
      const qVal = $('#top-search-in').value.trim();
      if (!qVal) return;
      go(isAdmin ? '#/admin/establishments' : '#/contacts');
      toast(`جارٍ الانتقال للبحث عن: ${qVal}`);
    };
  }
  const orbChatHistory = [];
  const openRobotSheet = async () => {
    try {
      const data = isAdmin ? await api('/admin/overview') : await api('/assistant');
      const br = isAdmin ? data.adminBriefing : data.briefing;
      const msgs = br?.messages || [];
      const admSettings = isAdmin ? (await api('/admin/settings')).settings : null;
      const quickPrompts = isAdmin
        ? [
          'تقييم الفريق اليوم',
          'من لم يحضر اليوم؟',
          'من لم يرفع التقرير اليومي؟',
          'المعاملات المتأخرة',
          'أقل فائدة في الجهات التمويلية',
          'اعتمد كل الطلبات المعلقة',
        ]
        : [
          'أعطني مهام اليوم',
          'تارجت اليوم',
          'طلبات لم تستكمل',
          'الوسطاء المتأخرون',
          'أعطني إعلان جاهز',
          'أقل فائدة في الجهات التمويلية',
        ];
      sheet({
        title: isAdmin ? `المشرف التنفيذي الذكي للمدير · ${br?.timeNow || ''}` : `المرشد الآلي المباشر · ${br?.timeNow || ''}`,
        wide: true,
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
          <div class="spread">
            <div style="font-weight:700;font-size:.9rem;color:var(--navy-900)">${icon('spark', 'sm')} ${isAdmin ? 'تحدث مع المشرف التنفيذي الذكي (تحليل + تنفيذ أوامر مباشرة)' : 'تحدث مع المرشد الذكي مباشرة (AI)'}</div>
            ${orbChatHistory.length ? '<button type="button" class="btn ghost sm" id="orb-clear-chat">مسح المحادثة</button>' : ''}
          </div>
          <div class="row wrap" style="gap:6px" id="orb-quick-chips">
            ${quickPrompts.map((p) => `<button type="button" class="btn outline sm" style="font-size:.76rem;padding:5px 10px" data-orb-q="${esc(p)}">${esc(p)}</button>`).join('')}
          </div>
          <div id="orb-chat-log" class="stack" style="gap:8px;max-height:360px;overflow-y:auto;padding:4px 2px"></div>
          <form class="row" id="orb-chat-form" style="gap:8px">
            <input class="input grow" id="orb-chat-in" placeholder="${isAdmin ? 'مثال: تقييم الفريق، تقرير خالد، نبه خالد: ...، فائدة تأجير كم؟' : 'مثال: فائدة تأجير كم؟، احسب قسط 500 الف، ماذا أفعل الآن؟'}" required>
            <button class="btn" type="submit" id="orb-chat-btn">${icon('send', 'sm')}</button>
          </form>
        </div>`,
        onMount: (sEl, close) => {
          const log = $('#orb-chat-log', sEl);
          const paintMsg = (role, text, meta = {}) => {
            if (role === 'user') {
              log.insertAdjacentHTML('beforeend', `<div class="card flat small" style="background:var(--navy-900);color:#fff;align-self:flex-start;max-width:88%">${esc(text)}</div>`);
            } else {
              const badge = meta.actionExecuted
                ? '<span class="badge ok" style="margin-bottom:4px">✓ تم التنفيذ فوراً</span><br>'
                : meta.aiPowered ? '<span class="badge aqua" style="margin-bottom:4px">Gemini AI</span><br>' : '';
              log.insertAdjacentHTML('beforeend', `<div class="card flat small" style="background:var(--aqua-50);white-space:pre-wrap;line-height:1.75;max-width:96%">${badge}${esc(text)}</div>`);
            }
            log.scrollTop = log.scrollHeight;
          };
          for (const h of orbChatHistory) paintMsg(h.role, h.text, h.meta);

          const sendChat = async (qText) => {
            const inp = $('#orb-chat-in', sEl);
            const btn = $('#orb-chat-btn', sEl);
            if (!qText) return;
            inp.value = ''; btn.disabled = true;
            paintMsg('user', qText);
            const prevHistory = orbChatHistory.slice(-8).map((h) => ({ role: h.role === 'user' ? 'user' : 'model', text: h.text }));
            orbChatHistory.push({ role: 'user', text: qText });
            const waitId = 'w-' + Date.now();
            log.insertAdjacentHTML('beforeend', `<div class="xs muted" id="${waitId}">يحلّل المشرف الذكي البيانات…</div>`);
            log.scrollTop = log.scrollHeight;
            try {
              const r = await api('/ai/chat', { method: 'POST', body: { message: qText, history: prevHistory } });
              sEl.querySelector('#' + waitId)?.remove();
              const meta = { aiPowered: !!r.aiPowered, actionExecuted: !!r.actionExecuted };
              orbChatHistory.push({ role: 'model', text: r.reply, meta });
              paintMsg('model', r.reply, meta);
              if (r.actionExecuted) {
                refreshNavBadges();
                route();
              }
            } catch (err) {
              sEl.querySelector('#' + waitId)?.remove();
              fail(err);
            } finally { btn.disabled = false; inp.focus(); }
          };

          const sw = $('#orb-auto-app', sEl);
          if (sw) {
            sw.onchange = async () => {
              try {
                await api('/admin/settings', { method: 'PUT', body: { auto_approve_employees: sw.checked } });
                toast(sw.checked ? 'تم تفعيل القبول التلقائي عبر المرشد الذكي ✓' : 'تم إيقاف القبول التلقائي');
              } catch (err) { fail(err); }
            };
          }
          if ($('#orb-clear-chat', sEl)) {
            $('#orb-clear-chat', sEl).onclick = () => { orbChatHistory.length = 0; log.innerHTML = ''; };
          }
          sEl.querySelectorAll('[data-orb-q]').forEach((b) => {
            b.onclick = () => sendChat(b.dataset.orbQ);
          });
          sEl.querySelectorAll('[data-orb-app]').forEach((b) => {
            b.onclick = async () => {
              try { await api(`/admin/users/${b.dataset.orbApp}/approve`, { method: 'POST' }); toast('تم قبول الموظف وتفعيل حسابه فوراً ✓'); close(); refreshNavBadges(); route(); } catch (err) { fail(err); }
            };
          });
          sEl.querySelectorAll('[data-orb-rej]').forEach((b) => {
            b.onclick = async () => {
              try { await api(`/admin/users/${b.dataset.orbRej}/reject`, { method: 'POST' }); toast('تم رفض الطلب'); close(); refreshNavBadges(); route(); } catch (err) { fail(err); }
            };
          });
          sEl.querySelectorAll('[data-orb-go]').forEach((b) => { b.onclick = () => { close(); go(b.dataset.orbGo); }; });
          $('#orb-chat-form', sEl).onsubmit = async (e) => {
            e.preventDefault();
            await sendChat($('#orb-chat-in', sEl).value.trim());
          };
        },
      });
    } catch (e) { fail(e); }
  };
  $('#robot-orb').onclick = openRobotSheet;
  $('#side-robot').onclick = openRobotSheet;

  const openCommandPalette = () => {
    const actions = [
      ...(isAdmin ? [
        { title: 'توزيع معاملة جديدة (عشوائي / أفضل تقييم)', kw: 'توزيع معاملة اضافة مرفقات', run: () => go('#/admin/deals') },
        { title: 'إدارة الموظفين والصلاحيات والموافقات', kw: 'موظف موافقة حذف صلاحيات', run: () => go('#/admin/users') },
        { title: 'إرسال تعميم فوري أو رسالة خاصة', kw: 'تعميم رسالة جرس', run: () => go('#/admin/announcements') },
        { title: 'المنشآت المسجلة وتصدير Excel', kw: 'منشآت اكسل', run: () => go('#/admin/establishments') },
        { title: 'سجل الحضور والانصراف والتأخير', kw: 'حضور انصراف تأخير', run: () => go('#/admin/attendance') },
        { title: 'إعدادات النظام والموقع والدوام', kw: 'اعدادات موقع دوام', run: () => go('#/admin/settings') },
      ] : [
        { title: 'معاملاتي النشطة وإضافة منشأة (10 أيام)', kw: 'معاملاتي منشأة اضافة', run: () => go('#/deals') },
        { title: 'المنشآت والعملاء والوسطاء', kw: 'عملاء وسطاء منشآت تواصل', run: () => go('#/contacts') },
        { title: 'رفع التقرير اليومي والمهام', kw: 'تقرير مهام يومي', run: () => go('#/daily') },
        { title: 'التعاميم والتوجيهات وسجل الاطلاع', kw: 'تعاميم رسائل اطلاع', run: () => go('#/announcements') },
      ]),
      { title: 'أداة الترشيح الذكي للجهات التمويلية', kw: 'ترشيح اهلية جهات', run: () => go('#/recommend') },
      { title: 'حاسبة التمويل والأقساط', kw: 'حاسبة قسط فائدة', run: () => go('#/calculator') },
      { title: 'مولّد الخطابات الذكي وحفظ PDF والطباعة', kw: 'خطاب pdf طباعة', run: () => go('#/letters') },
      { title: 'دليل جهات التمويل والشروط والفوائد', kw: 'جهات فوائد الراجحي تأجير امكان التنمية', run: () => go('#/guide') },
      { title: 'فتح المشرف / المرشد الذكي (AI)', kw: 'مساعد مرشد ذكي تقييم', run: () => openRobotSheet() },
      { title: 'مشاركة رابط تحميل وتثبيت التطبيق', kw: 'مشاركة رابط تثبيت ايفون', run: () => openShareAppSheet() },
      { title: 'تبديل الوضع الفاتح / الداكن', kw: 'ثيم داكن فاتح ليلي', run: () => applyTheme((document.documentElement.getAttribute('data-theme') || 'light') === 'dark' ? 'light' : 'dark') },
    ];
    sheet({
      title: '⚡ محرك الأوامر والوصول السريع (Ctrl+K)',
      body: `<div class="stack" style="gap:10px">
        <input class="input" id="cmd-in" placeholder="اكتب ما تريد الوصول إليه فوراً (مثلاً: خطاب، توزيع، موظف، فوائد، تعميم…)" autofocus>
        <div id="cmd-list" class="stack" style="gap:6px;max-height:320px;overflow-y:auto"></div>
      </div>`,
      onMount: (sEl, close) => {
        const inp = $('#cmd-in', sEl);
        const listEl = $('#cmd-list', sEl);
        const paintCmd = () => {
          const q = inp.value.trim().toLowerCase();
          const filtered = q ? actions.filter((a) => `${a.title} ${a.kw}`.toLowerCase().includes(q)) : actions;
          listEl.innerHTML = filtered.length
            ? filtered.map((a, i) => `<button type="button" class="adm-pop-item spread clickable" style="width:100%;text-align:right" data-cmd-i="${i}"><b>${esc(a.title)}</b><span class="xs muted">↵</span></button>`).join('')
            : '<p class="xs muted">لا توجد أوامر مطابقة</p>';
          listEl.querySelectorAll('[data-cmd-i]').forEach((b) => {
            b.onclick = () => { const fn = filtered[Number(b.dataset.cmdI)]?.run; close(); fn?.(); };
          });
        };
        inp.oninput = paintCmd;
        inp.onkeydown = (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            listEl.querySelector('[data-cmd-i]')?.click();
          }
        };
        paintCmd();
        setTimeout(() => inp.focus(), 50);
      },
    });
  };
  if ($('#top-cmd')) $('#top-cmd').onclick = openCommandPalette;
  if (!window.__jenanCmdBound) {
    window.__jenanCmdBound = true;
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        document.getElementById('top-cmd')?.click();
      }
    });
  }
  window.onhashchange = route;
  startAnnouncements();

  // محرك التحديث الدوري الذكي للبيانات (كل 30 ثانية + فور العودة للصفحة أو الاتصال) دون إزعاج أثناء الكتابة
  const LIVE_VIEWS = new Set(['#/admin', '#/admin/deals', '#/admin/users', '#/admin/establishments', '#/admin/attendance', '#/admin/activity', '#/admin/announcements', '#/home', '#/deals', '#/announcements']);
  const stampSync = () => {
    const el = document.getElementById('top-sync-txt');
    if (el) el.textContent = `محدّث ${fmtTime(new Date().toISOString())}`;
  };
  const hasUnsavedInput = () => {
    const ae = document.activeElement;
    if (ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName)) return true;
    const view = document.getElementById('view');
    if (!view) return false;
    for (const f of view.querySelectorAll('form textarea, form input[type="text"], form input[type="tel"], form input[type="number"]')) {
      if (f.id && ['dl-search', 'md-search', 'us-search', 'top-search-in'].includes(f.id)) continue;
      if (f.value && f.value.trim().length > 0 && !f.readOnly && f.defaultValue !== f.value) return true;
    }
    return false;
  };
  const runLiveRefresh = async (manual = false) => {
    if (!state.me || document.visibilityState !== 'visible') return;
    await refreshNavBadges();
    if (!isAdmin) checkUnreadAnnouncements();
    const curHash = (location.hash || (isAdmin ? '#/admin' : '#/home')).split('?')[0];
    if (!manual) {
      if (document.querySelector('.overlay') || hasUnsavedInput() || !LIVE_VIEWS.has(curHash)) {
        stampSync();
        return;
      }
    }
    const y = window.scrollY;
    await route(true);
    window.scrollTo(0, y);
    stampSync();
    if (manual) toast('تم تحديث جميع البيانات والمؤشرات الآن ✓');
  };
  if ($('#top-live-sync')) $('#top-live-sync').onclick = () => runLiveRefresh(true);
  if (liveRefreshTimer) clearInterval(liveRefreshTimer);
  liveRefreshTimer = setInterval(() => runLiveRefresh(false), 30000);
  liveOnlineHandler = () => runLiveRefresh(false);
  window.addEventListener('online', liveOnlineHandler);
  stampSync();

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
    let bellTotal = 0;
    Object.entries(badges || {}).forEach(([href, c]) => {
      setNavBadge(href, c);
      bellTotal += Number(c) || 0;
    });
    const bellCnt = document.getElementById('top-bell-cnt');
    if (bellCnt) {
      bellCnt.textContent = bellTotal > 99 ? '99+' : String(bellTotal);
      bellCnt.classList.toggle('hidden', bellTotal <= 0);
    }
  } catch { /* ignore */ }
}

let routeSeq = 0;
async function route(silent = false) {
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
  if (!silent) {
    view.innerHTML = loading();
    window.scrollTo(0, 0);
  }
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
      case 'pdf-tools': mod = 'pdf-tools'; fn = 'renderPdfTools'; break;
      case 'guest-open': {
        const m = await VIEWS.deals();
        if (typeof m.openQuickGuestSessionModal === 'function') m.openQuickGuestSessionModal();
        go(isAdmin ? '#/admin' : '#/home');
        return;
      }
      case 'guide': mod = 'more'; fn = 'renderGuide'; break;
      case 'tips': mod = 'more'; fn = 'renderTips'; break;
      case 'attendance': mod = 'more'; fn = 'renderMyAttendance'; break;
      case 'announcements': mod = 'more'; fn = 'renderMyAnnouncements'; break;
      case 'deductions': mod = 'more'; fn = 'renderMyDeductions'; break;
      case 'password': mod = 'more'; fn = 'renderPassword'; break;
      case 'install': mod = 'more'; fn = 'renderInstall'; break;
      case 'admin': {
        const p = state.me.permissions || {};
        const permMap = { deals: p.manage_deals, leads: p.manage_deals, users: p.manage_users, establishments: p.manage_establishments, announcements: p.send_announcements, attendance: p.view_attendance, reports: p.view_attendance };
        if (!isAdmin && !permMap[parts[1]]) { go('#/home'); return; }
        if (parts[1] === 'deals') { mod = 'deals'; fn = 'renderAdminDeals'; break; }
        mod = 'admin'; fn = { undefined: 'renderOverview', emp: 'renderEmployee', employee: 'renderEmployee', leads: 'renderAdminLeads', users: 'renderUsers', establishments: 'renderEstablishments', announcements: 'renderAnnouncements', deductions: 'renderDeductions', attendance: 'renderAttendance', reports: 'renderReports', activity: 'renderActivity', settings: 'renderSettings' }[parts[1]] || 'renderOverview'; arg = parts[2];
        break;
      }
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
