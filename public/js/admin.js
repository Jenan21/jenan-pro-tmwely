// ===== لوحة المدير (متابعة الموظفين، الحضور، جهات الاتصال، التقارير، الإعدادات) =====
import { api, icon, esc, toast, fail, $, $$, sheet, confirmBox, fmtTime, fmtDate, fmtDT, go, empty, localDate, INTER, OUTCOMES, getLocation, copyText, downloadFile, waLink, telLink, formatDurationAr } from './core.js';
import { setTitle, openInteractiveVideoTour } from './app.js';
import { openQuickGuestSessionModal } from './deals.js';

export async function renderOverview(el) {
  let date = localDate(0);
  setTitle('لوحة تحكم مدير النظام | الصفحة الرئيسية', `اليوم: ${fmtDate(date)}`);

  const load = async () => {
    const [d, gsData] = await Promise.all([
      api(`/admin/overview?date=${date}`),
      api('/admin/guest-sessions').catch(() => ({ sessions: [], summary: { active: 0, uploadedPending: 0, burnedZip: 0, total: 0 } })),
    ]);
    setTitle('لوحة تحكم مدير النظام | الصفحة الرئيسية', `اليوم: ${fmtDate(d.date)}`);
    const t = d.totals;
    const totalDeals = (t.dealsPending || 0) + (t.dealsInProgress || 0) + (t.dealsCompleted || 0);
    const activeDeals = (t.dealsPending || 0) + (t.dealsInProgress || 0);

    el.innerHTML = `<div class="stack adm-exec">
      ${d.pendingApprovals ? `<div class="banner" style="background:var(--danger-50);color:var(--danger)">${icon('users', 'sm')}<span class="grow">يوجد <b>${d.pendingApprovals}</b> طلب تسجيل موظف جديد بانتظار موافقتك.</span><a class="btn danger sm" href="#/admin/users">مراجعة الآن</a></div>` : ''}
      ${d.pendingResets ? `<div class="banner">${icon('key', 'sm')}<span class="grow">يوجد <b>${d.pendingResets}</b> طلب استعادة كلمة مرور بانتظارك.</span><a class="btn sm" href="#/admin/users">تعيين كلمة مرور</a></div>` : ''}
      ${d.adminMustChange ? `<div class="banner">${icon('key', 'sm')}<span class="grow">كلمة مرور المدير ما زالت الافتراضية — يُنصح بتغييرها الآن.</span><a class="btn sm" href="#/password">تغيير</a></div>` : ''}
      ${!d.officesConfigured ? `<div class="banner info">${icon('pin', 'sm')}<span class="grow">لم يتم تحديد إحداثيات المكتب بعد — حدد موقع العمل لتفعيل نطاق الحضور والانصراف.</span><a class="btn sm" href="#/admin/settings">تحديد الموقع</a></div>` : ''}

      <section class="adm-hero-banner">
        <div class="adm-hero-top">
          <div>
            <h2 class="adm-hero-h">أهلاً بك، مدير النظام 👋 <span>• لوحة التحكم المتكاملة لإدارة وتوزيع المعاملات وتوجيه الفريق</span></h2>
          </div>
          <input class="adm-date-pick" type="date" id="ad-date" value="${d.date}" aria-label="تاريخ المتابعة">
        </div>
        <div class="adm-kpi-grid">
          <a href="#/admin/deals" class="adm-kpi">
            <div class="adm-kpi-ic kpi-deals" aria-hidden="true">
              <svg viewBox="0 0 44 44" fill="none"><rect x="6" y="24" width="6" height="13" rx="2" fill="#38bdf8"/><rect x="16" y="18" width="6" height="19" rx="2" fill="#0ea5e9"/><rect x="26" y="12" width="6" height="25" rx="2" fill="#0284c7"/><path d="M8 18l10-7 6 3 11-8" stroke="#10b981" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
            </div>
            <div class="adm-kpi-body">
              <div class="adm-kpi-l">المعاملات الموزعة</div>
              <div class="adm-kpi-v"><b class="num">${totalDeals}</b> معاملة</div>
              <div class="adm-kpi-s">جارية: ${activeDeals} · مقدّمة: ${t.dealsCompleted || 0}</div>
            </div>
          </a>
          <a href="#/admin/establishments" class="adm-kpi">
            <div class="adm-kpi-ic kpi-est" aria-hidden="true">
              <svg viewBox="0 0 44 44" fill="none"><rect x="8" y="8" width="20" height="29" rx="4" fill="#bae6fd" stroke="#0284c7" stroke-width="2"/><rect x="24" y="15" width="12" height="22" rx="3" fill="#e0f2fe" stroke="#0284c7" stroke-width="2"/><rect x="13" y="14" width="4" height="4" rx="1" fill="#0284c7"/><rect x="19" y="14" width="4" height="4" rx="1" fill="#0284c7"/><rect x="13" y="21" width="4" height="4" rx="1" fill="#0284c7"/><rect x="19" y="21" width="4" height="4" rx="1" fill="#0284c7"/></svg>
            </div>
            <div class="adm-kpi-body">
              <div class="adm-kpi-l">المنشآت المسجلة</div>
              <div class="adm-kpi-v"><b class="num">${d.establishmentsCount || 0}</b> منشأة</div>
              <div class="adm-kpi-s">تصدير Excel وبحث متقدم</div>
            </div>
          </a>
          <a href="#/admin/attendance" class="adm-kpi">
            <div class="adm-kpi-ic kpi-att" aria-hidden="true">
              <svg viewBox="0 0 44 44" fill="none"><rect x="6" y="11" width="32" height="24" rx="5" fill="#e0f2fe" stroke="#0ea5e9" stroke-width="2"/><circle cx="16" cy="21" r="4" fill="#0284c7"/><path d="M10.5 31c1-3.2 10-3.2 11 0" stroke="#0284c7" stroke-width="2.2" stroke-linecap="round"/><rect x="24" y="18" width="9" height="2.4" rx="1.2" fill="#0284c7"/><rect x="24" y="23.5" width="6.5" height="2.4" rx="1.2" fill="#38bdf8"/></svg>
            </div>
            <div class="adm-kpi-body">
              <div class="adm-kpi-l">حضور الموظفين</div>
              <div class="adm-kpi-v"><b class="num">${t.present}</b> / ${d.activeCount} متواجد</div>
              <div class="adm-kpi-s">الدوام 8:30 · متابعة لحظية</div>
            </div>
          </a>
          <a href="#/admin/deductions" class="adm-kpi" style="${(d.deductionsSummary?.pendingTotal || 0) > 0 ? 'border-color:#fca5a5;background:#fff5f5' : ''}">
            <div class="adm-kpi-ic" style="background:${(d.deductionsSummary?.pendingTotal || 0) > 0 ? '#fee2e2' : '#ecfdf5'};color:${(d.deductionsSummary?.pendingTotal || 0) > 0 ? '#dc2626' : '#059669'};font-size:1.35rem;display:grid;place-items:center" aria-hidden="true">💸</div>
            <div class="adm-kpi-body">
              <div class="adm-kpi-l">الخصميات (${esc(d.monthKey || 'الشهر')})</div>
              <div class="adm-kpi-v"><b class="num" style="color:${(d.deductionsSummary?.pendingTotal || 0) > 0 ? '#dc2626' : '#059669'}">${Number(d.deductionsSummary?.pendingTotal || 0).toLocaleString('en-US')}</b> ريال</div>
              <div class="adm-kpi-s">${d.deductionsSummary?.pendingCount || 0} بند قيد الخصم عند الراتب</div>
            </div>
          </a>
        </div>
      </section>

      <!-- 1. قسم الموظفين — الاسم وكم طلب، ضغطة واحدة للدخول لصفحته الكاملة -->
      <div class="spread wrap" style="gap:8px;align-items:center">
        <div class="adm-sec-h" style="margin:0">👥 قسم الموظفين (${d.employees.length}) — اضغط على أي موظف لفتح صفحته الكاملة</div>
        <a href="#/admin/users" class="btn outline sm">إدارة الحسابات والصلاحيات</a>
      </div>
      ${d.employees.length ? `<div class="grid two" style="gap:12px">
        ${d.employees.map((r) => {
          const ds = r.dealStats || { pending: 0, in_progress: 0, completed: 0, total: 0 };
          const ded = r.deductionsMonth || { count: 0, total: 0 };
          return `
          <div class="emp" data-emp="${r.user.id}" style="cursor:pointer">
            <div class="row" style="align-items:center;gap:12px">
              <div class="mini-score" style="--p:${r.stats.score}"><span>${r.stats.score}</span></div>
              <div class="grow" style="min-width:0">
                <div class="row wrap" style="gap:6px;align-items:center">
                  <strong style="font-size:1rem">${esc(r.user.full_name)}</strong>
                  ${!r.user.active ? '<span class="badge danger">موقوف</span>' : r.attendance?.check_in_at ? (r.attendance.check_out_at ? '<span class="badge">انصرف</span>' : '<span class="badge ok">حاضر</span>') : '<span class="badge warn">لم يحضر</span>'}
                  ${ded.total > 0 ? `<span class="badge danger">💸 خصم ${Number(ded.total).toLocaleString('en-US')} ر.س</span>` : ''}
                </div>
                <div class="row wrap xs" style="gap:8px;margin-top:6px">
                  <span class="badge aqua">📋 الطلبات: <b>${ds.total}</b></span>
                  <span class="badge">جارية: <b>${ds.in_progress + ds.pending}</b></span>
                  <span class="badge ok">مكتملة: <b>${ds.completed}</b></span>
                  ${r.overdue ? `<span class="badge danger">متأخرة: ${r.overdue}</span>` : ''}
                </div>
              </div>
              <span class="xs muted" style="font-weight:800">صفحة الموظف ←</span>
            </div>
          </div>`;
        }).join('')}
      </div>` : `<div class="card">${empty('users', 'لا يوجد موظفون بعد', 'أضف أول موظف من إدارة الفريق')}</div>`}

      <!-- 2. الأقسام الرئيسية المنظمة -->
      <div class="adm-sec-h">🗂️ الأقسام الرئيسية</div>
      <section class="adm-ops-grid">
        <article class="adm-op-card">
          <div class="adm-op-top">
            <div class="adm-op-ic op-spark">${icon('briefcase')}</div>
            <div class="adm-op-txt">
              <h3>طلبات الجهات التمويلية</h3>
              <p>توزيع المعاملات، متابعة الحالات والمهل</p>
            </div>
          </div>
          <button type="button" class="adm-op-btn" data-pop="deals">🏦 فتح قسم الطلبات</button>
        </article>

        <article class="adm-op-card">
          <div class="adm-op-top">
            <div class="adm-op-ic op-est">${icon('compass')}</div>
            <div class="adm-op-txt">
              <h3>المنشآت المسجلة</h3>
              <p>سجل المنشآت والشركات والبحث وتصدير Excel</p>
            </div>
          </div>
          <button type="button" class="adm-op-btn" data-pop="est">🏢 فتح قسم المنشآت</button>
        </article>

        <article class="adm-op-card">
          <div class="adm-op-top">
            <div class="adm-op-ic" style="background:#fee2e2;color:#dc2626;font-size:1.3rem;display:grid;place-items:center">💸</div>
            <div class="adm-op-txt">
              <h3>قسم الخصميات والرواتب</h3>
              <p>كشف خصميات الموظفين الشهرية والتسوية عند الراتب</p>
            </div>
          </div>
          <a href="#/admin/deductions" class="adm-op-btn" style="text-decoration:none;text-align:center">💸 فتح الخصميات</a>
        </article>

        <article class="adm-op-card">
          <div class="adm-op-top">
            <div class="adm-op-ic op-ann">${icon('bell')}</div>
            <div class="adm-op-txt">
              <h3>التعاميم والرسائل الفورية</h3>
              <p>إرسال تعميم (مع تسجيل خصم تلقائي عند اللزوم)</p>
            </div>
          </div>
          <button type="button" class="adm-op-btn" data-pop="ann">📣 إرسال تعميم</button>
        </article>
      </section>

      <!-- 3. رادار النشاط والأدوات الإضافية (قابلة للفتح بدون زحمة) -->
      ${(() => {
        const lr = d.loginRadar || { onlineCount: 0, enteredTodayCount: 0, absentTodayCount: 0, inactive3dCount: 0, neverLoggedInCount: 0, list: [] };
        return `<details class="card" id="ad-login-radar">
          <summary class="spread wrap" style="list-style:none;cursor:pointer;gap:8px;align-items:center">
            <div>
              <strong style="color:var(--navy-900)">👁️ رادار دخول ونشاط الموظفين</strong>
              <span class="xs muted" style="margin-right:8px">متصل: ${lr.onlineCount} · دخل اليوم: ${lr.enteredTodayCount} · لم يدخل: ${lr.absentTodayCount}</span>
            </div>
            <span class="badge">عرض الرادار ▾</span>
          </summary>
          <div class="stack" style="gap:10px;margin-top:12px">
            <div class="row wrap" style="gap:6px" id="ad-lr-filters">
              <button type="button" class="btn sm" data-lr-f="all">الكل (${lr.list.length})</button>
              <button type="button" class="btn outline sm" data-lr-f="online" style="border-color:#22c55e;color:#15803d">🟢 متصل (${lr.onlineCount})</button>
              <button type="button" class="btn outline sm" data-lr-f="today" style="border-color:#3b82f6;color:#1d4ed8">🔵 اليوم (${lr.enteredTodayCount})</button>
              <button type="button" class="btn outline sm" data-lr-f="absent_today" style="border-color:#f59e0b;color:#b45309">🟡 لم يدخل (${lr.absentTodayCount})</button>
              <button type="button" class="btn outline sm" data-lr-f="inactive" style="border-color:#ef4444;color:#b91c1c">🔴 غائب (${lr.inactive3dCount + lr.neverLoggedInCount})</button>
            </div>
            <div id="ad-lr-body"></div>
          </div>
        </details>`;
      })()}

      <details class="card">
        <summary class="spread wrap" style="list-style:none;cursor:pointer;gap:8px;align-items:center">
          <strong style="color:var(--navy-900)">🧰 السجلات والأدوات الذكية والإعدادات (الحضور، التقارير، الحاسبة، PDF، الفيديو)</strong>
          <span class="badge">فتح الأدوات ▾</span>
        </summary>
        <section class="adm-tools-grid" style="margin-top:14px">
          <button type="button" class="adm-tool-card" data-pop="reports"><div class="adm-tool-ic op-rep">${icon('file')}</div><div><h3>التقارير اليومية</h3><p>إنجازات وخطط الفريق</p></div></button>
          <button type="button" class="adm-tool-card" data-pop="att"><div class="adm-tool-ic op-att">${icon('pin')}</div><div><h3>سجل الحضور والانصراف</h3><p>متابعة وتصدير حضور الفريق</p></div></button>
          <button type="button" class="adm-tool-card" data-pop="productivity"><div class="adm-tool-ic op-spark">${icon('target')}</div><div><h3>محرك الإنتاجية (15 يوم)</h3><p>مؤشرات الأداء وتصدير Excel</p></div></button>
          <button type="button" class="adm-tool-card" data-pop="banks"><div class="adm-tool-ic op-bank">${icon('compass')}</div><div><h3>جهات التمويل والشروط</h3><p>إدارة الجهات وتحديث الشروط</p></div></button>
          <button type="button" class="adm-tool-card" data-pop="recommend"><div class="adm-tool-ic op-bank">${icon('compass')}</div><div><h3>أداة الترشيح الذكي</h3><p>ترشيح الجهة الأنسب لأي منشأة</p></div></button>
          <button type="button" class="adm-tool-card" data-pop="calc"><div class="adm-tool-ic op-calc">${icon('calc')}</div><div><h3>حاسبة التمويل</h3><p>القسط وصافي التمويل</p></div></button>
          <button type="button" class="adm-tool-card" data-pop="letters"><div class="adm-tool-ic op-pdf">${icon('file')}</div><div><h3>مولّد الخطابات الذكي</h3><p>نسخ وطباعة PDF</p></div></button>
          <a class="adm-tool-card" href="#/pdf-tools" style="text-decoration:none;color:inherit"><div class="adm-tool-ic op-pdf">${icon('download')}</div><div><h3>أدوات PDF والضغط</h3><p>دمج، ضغط، ZIP</p></div></a>
          <button type="button" class="adm-tool-card" data-pop="doc-templates"><div class="adm-tool-ic op-spark">${icon('shield')}</div><div><h3>مكتبة تعريف المستندات</h3><p>تدريب الفاحص الذكي</p></div></button>
          <button type="button" class="adm-tool-card" id="ad-video-tour"><div class="adm-tool-ic op-spark">${icon('spark')}</div><div><h3>🎬 الفيديو التعريفي الشامل</h3><p>شرح مرئي وصوتي للنظام</p></div></button>
          <button type="button" class="adm-tool-card" data-pop="activity"><div class="adm-tool-ic op-act">${icon('chart')}</div><div><h3>سجل النشاط المباشر</h3><p>حركات النظام لحظة بلحظة</p></div></button>
          <button type="button" class="adm-tool-card" data-pop="settings"><div class="adm-tool-ic op-set">${icon('settings')}</div><div><h3>إعدادات النظام والدوام</h3><p>الموقع وساعات الدوام</p></div></button>
          <button type="button" class="adm-tool-card" data-pop="tips"><div class="adm-tool-ic op-tip">${icon('spark')}</div><div><h3>أفكار التسويق والإعلانات</h3><p>قوالب جاهزة للفريق</p></div></button>
          <button type="button" class="adm-tool-card" data-pop="install"><div class="adm-tool-ic op-inst">${icon('download')}</div><div><h3>تثبيت التطبيق</h3><p>جوال وكمبيوتر</p></div></button>
        </section>
      </details>

      <section class="card">
        <div class="card-h">
          <h2>${icon('briefcase')} آخر المنشآت المسجلة (${d.establishmentsCount || 0})</h2>
          <a class="btn outline sm" href="#/admin/establishments">عرض الكل</a>
        </div>
        ${(d.recentEstablishments || []).length ? `<div class="table-wrap"><table class="t">
          <thead><tr><th>اسم المنشأة</th><th>رقم الجوال</th><th>سبب عدم الإكمال</th><th>سجّلها الموظف</th><th>التاريخ</th></tr></thead>
          <tbody>${d.recentEstablishments.map((e) => `<tr>
            <td><b>${esc(e.name)}</b>${e.owner_name ? `<div class="xs muted">${esc(e.owner_name)}</div>` : ''}</td>
            <td class="ltr">${e.phone ? `<a href="${telLink(e.phone)}">${esc(e.phone)}</a>` : '—'}</td>
            <td class="xs">${e.incomplete_reason ? `<span class="badge warn">${esc(e.incomplete_reason)}</span>` : '<span class="muted">—</span>'}</td>
            <td class="small">${esc(e.registered_by_name || '—')}</td>
            <td class="xs muted">${fmtDT(e.created_at)}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : `<p class="small muted">ستُضاف هنا تلقائياً كل منشأة جديدة يسجلها أي موظف (الاسم ورقم الجوال وسبب عدم الإكمال).</p>`}
      </section>

      <section class="card stack" style="gap:10px;border:1.5px solid rgba(14,165,233,.35)" id="ad-guest-sessions">
        <div class="spread wrap" style="gap:8px">
          <div>
            <h3 style="margin:0;color:var(--navy-900)">🔐 رادار جلسات الوسطاء والعملاء (علم ومتابعة فورية للأدمن)</h3>
            <div class="xs muted">يعرض كل جلسة رفع مؤقتة فُتحت، ومَن فتحها من الموظفين أو الإدارة، وحالتها حتى تُحرق وتختفي تلقائياً بعد ضغط الملفات ZIP وإرسالها للإدارة</div>
          </div>
          <div class="row wrap" style="gap:6px">
            <span class="badge ok">🟢 مفتوحة الآن: ${gsData?.summary?.active || 0}</span>
            ${gsData?.summary?.uploadedPending ? `<span class="badge warn">📥 بانتظار مراجعة الموظف وZIP: ${gsData.summary.uploadedPending}</span>` : ''}
            <span class="badge aqua">🔥 منتهية بعد ZIP: ${gsData?.summary?.burnedZip || 0}</span>
            <button type="button" class="btn sm" id="ad-open-guest-session" style="background:#0f344d;color:#fff">+ 🔐 فتح جلسة لوسيط / عميل</button>
          </div>
        </div>
        ${(gsData?.sessions || []).length ? `<div class="table-wrap"><table class="t">
          <thead><tr><th>المعاملة / المنشأة</th><th>الوسيط / العميل</th><th>فُتحت بواسطة</th><th>الملفات</th><th>حالة الجلسة</th><th>إجراء</th></tr></thead>
          <tbody>${gsData.sessions.slice(0, 25).map((gs) => {
            const stBadge = gs.status_key === 'open_waiting_upload'
              ? '<span class="badge ok">🟢 مفتوحة (بانتظار الرفع)</span>'
              : gs.status_key === 'uploaded_pending_review'
                ? '<span class="badge warn">📥 تم الرفع — بانتظار الموظف وZIP</span>'
                : gs.status_key === 'burned_zip'
                  ? '<span class="badge aqua">🔥 انتهت واحترقت بعد ZIP</span>'
                  : gs.status_key === 'expired'
                    ? '<span class="badge">⏰ منتهية الصلاحية</span>'
                    : '<span class="badge danger">⛔ أُغلقت وأُحرقت</span>';
            return `<tr>
              <td><b>#TRX-${gs.deal_id} · ${esc(gs.company)}</b>${gs.created_at ? `<div class="xs muted">فُتحت ${fmtDT(gs.created_at)}</div>` : ''}</td>
              <td class="small">${esc(gs.guest_name || gs.client_name || 'وسيط / عميل')}</td>
              <td><b>${esc(gs.created_by)}</b><div class="xs muted">${gs.created_by_role === 'admin' ? 'مدير النظام' : 'موظف'}</div></td>
              <td class="num"><b>${gs.files_count}</b></td>
              <td>${stBadge}${gs.revoked_at ? `<div class="xs muted">${fmtDT(gs.revoked_at)}${gs.revoked_by ? ` · ${esc(gs.revoked_by)}` : ''}</div>` : ''}</td>
              <td><div class="row" style="gap:6px">
                <a class="btn outline sm" href="#/deal/${gs.deal_id}">📂 المعاملة</a>
                ${gs.active ? `<button type="button" class="btn danger sm" data-gs-revoke="${gs.deal_id}">🔥 حرق</button>` : ''}
              </div></td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>` : `<p class="small muted">لا توجد جلسات وسطاء مفتوحة حالياً — يمكن لأي موظف أو للأدمن فتح جلسة جديدة وإرسال رابط الدخول وكود 6 أرقام فوراً.</p>`}
      </section>
    </div>`;

    if ($('#ad-video-tour', el)) {
      $('#ad-video-tour', el).onclick = () => openInteractiveVideoTour('admin');
    }
    if ($('#ad-open-guest-session', el)) {
      $('#ad-open-guest-session', el).onclick = () => openQuickGuestSessionModal({ onCreated: () => load() });
    }
    $$('[data-gs-revoke]', el).forEach((btn) => {
      btn.onclick = async () => {
        const dealId = Number(btn.dataset.gsRevoke);
        if (!await confirmBox(`هل تريد إنهاء وحرق جلسة الوسيط/العميل لمعاملة #TRX-${dealId} نهائياً الآن؟`, 'إنهاء وحرق الجلسة', true)) return;
        btn.disabled = true;
        try {
          await api(`/deals/${dealId}/guest-revoke`, { method: 'POST' });
          toast('🔥 تم إنهاء وحرق الجلسة نهائياً ✓');
          load();
        } catch (err) {
          fail(err);
          btn.disabled = false;
        }
      };
    });

    // رادار دخول ونشاط الموظفين (تصفية فورية + تنبيه بضغطة زر)
    const lrList = d.loginRadar?.list || [];
    let lrFilter = 'all';
    const fmtAgo = (item) => {
      if (item.status === 'never' || !item.last_active_at) return 'لم يدخل البرنامج أبداً';
      if (item.minutes_since_active <= 2) return 'الآن';
      if (item.minutes_since_active < 60) return `منذ ${item.minutes_since_active} دقيقة`;
      if (item.minutes_since_active < 24 * 60) return `منذ ${Math.floor(item.minutes_since_active / 60)} ساعة`;
      return `منذ ${item.days_since_active} يوم`;
    };
    const lrBadge = (item) => {
      if (!item.active) return '<span class="badge danger">حساب موقوف</span>';
      if (item.status === 'online') return '<span class="badge ok" style="background:#dcfce7;color:#15803d;border:1px solid #86efac">🟢 متصل الآن</span>';
      if (item.status === 'today') return '<span class="badge aqua" style="background:#dbeafe;color:#1d4ed8;border:1px solid #93c5fd">🔵 دخل اليوم</span>';
      if (item.status === 'recent') return `<span class="badge warn">🟡 غائب (${fmtAgo(item)})</span>`;
      if (item.status === 'inactive') return `<span class="badge danger">🔴 لم يدخل ${fmtAgo(item)}</span>`;
      return '<span class="badge danger" style="background:#1e293b;color:#fff">⚫ لم يدخل أبداً</span>';
    };
    const paintLoginRadar = () => {
      const box = $('#ad-lr-body', el);
      if (!box) return;
      const filtered = lrList.filter((x) => {
        if (lrFilter === 'online') return x.status === 'online';
        if (lrFilter === 'today') return x.entered_today;
        if (lrFilter === 'absent_today') return !x.entered_today;
        if (lrFilter === 'inactive') return x.status === 'inactive' || x.status === 'never';
        return true;
      });
      box.innerHTML = filtered.length ? `<div class="table-wrap"><table class="t">
        <thead><tr><th>الموظف</th><th>حالة الدخول</th><th>التارجت الشهري (3 طلبات)</th><th>آخر دخول / نشاط</th><th>حركات اليوم</th><th>إجراء سريع</th></tr></thead>
        <tbody>${filtered.map((u) => {
          const mt = u.monthlyTarget;
          const mtHtml = !mt ? '—' : mt.riskLevel === 'termination_risk'
            ? `<span class="badge danger" style="font-weight:800">🚨 خطر استبعاد (3 أشهر تحت التارجت)</span><div class="xs muted">${mt.currentCount}/${mt.goal} هذا الشهر</div>`
            : mt.riskLevel === 'warning_2m'
              ? `<span class="badge warn">⚠️ إنذار شهرين (${mt.currentCount}/${mt.goal})</span>`
              : mt.riskLevel === 'achieved'
                ? `<span class="badge ok">✅ حقق التارجت (${mt.currentCount}/${mt.goal})</span>`
                : `<span class="badge aqua">🎯 ${mt.currentCount}/${mt.goal} هذا الشهر</span>`;
          return `<tr>
          <td><b style="cursor:pointer;color:var(--navy-900)" data-lr-emp="${u.id}">${esc(u.full_name)}</b><div class="xs muted">@${esc(u.username)}</div></td>
          <td>${lrBadge(u)}</td>
          <td>${mtHtml}</td>
          <td class="xs">${u.last_active_at ? `<b>${fmtAgo(u)}</b><div class="muted">${fmtDT(u.last_active_at)}</div>` : '<span class="muted">لم يسجل دخولاً بعد</span>'}</td>
          <td class="num">${u.today_actions || 0}</td>
          <td><div class="row" style="gap:6px">
            <button type="button" class="btn outline sm" data-lr-nudge="${u.id}" data-lr-name="${esc(u.full_name)}" title="إرسال تنبيه فوري داخل البرنامج">📣 تنبيه</button>
            ${u.phone ? `<a class="iconbtn wa" target="_blank" rel="noopener" href="${waLink(u.phone, `السلام عليكم ${u.full_name}، نرجو الدخول لبرنامج تمويلي وتحديث معاملاتك اليوم (الهدف الشهري 3 طلبات).`)}" title="تذكير واتساب">${icon('wa', 'sm')}</a>` : ''}
          </div></td>
        </tr>`;
        }).join('')}</tbody>
      </table></div>` : `<div class="xs muted" style="padding:8px">لا يوجد موظفون مطابقون لهذه التصفية حالياً ✓</div>`;

      $$('[data-lr-emp]', box).forEach((b) => { b.onclick = () => go(`#/admin/emp/${b.dataset.lrEmp}`); });
      $$('[data-lr-nudge]', box).forEach((b) => {
        b.onclick = async () => {
          b.disabled = true;
          try {
            await api('/admin/announcements', {
              method: 'POST',
              body: {
                title: 'تنبيه متابعة من مدير النظام',
                body: `مرحباً ${b.dataset.lrName}، يرجى الدخول لبرنامج تمويلي والاطلاع على معاملاتك ومهامك اليوم وتحديثها.`,
                priority: 'urgent',
                target_user_id: Number(b.dataset.lrNudge),
              },
            });
            toast(`تم إرسال تنبيه فوري إلى ${b.dataset.lrName} ✓`);
          } catch (err) { fail(err); } finally { b.disabled = false; }
        };
      });
    };
    $$('[data-lr-f]', el).forEach((b) => {
      b.onclick = () => {
        lrFilter = b.dataset.lrF;
        $$('[data-lr-f]', el).forEach((x) => { x.classList.toggle('outline', x !== b); });
        paintLoginRadar();
      };
    });
    paintLoginRadar();

    const openAdminPopup = async (kind) => {
      document.getElementById('adm-pop-ov')?.remove();
      const ov = document.createElement('div');
      ov.id = 'adm-pop-ov';
      ov.className = 'adm-pop-backdrop';
      const closePop = () => ov.remove();

      const buildModal = (title, sub, icCls, icName, bodyHtml) => {
        ov.innerHTML = `
        <div class="adm-pop" role="dialog" aria-modal="true">
          <div class="adm-pop-head">
            <div class="adm-pop-ht">
              <div class="adm-op-ic ${icCls}">${icon(icName)}</div>
              <div>
                <h2>${title}</h2>
                <p>${sub}</p>
              </div>
            </div>
            <button type="button" class="adm-pop-close" id="adm-pop-x" aria-label="إغلاق">✕</button>
          </div>
          <div class="adm-pop-body">${bodyHtml}</div>
        </div>`;
        document.body.appendChild(ov);
        $('#adm-pop-x', ov).onclick = closePop;
        ov.onclick = (e) => { if (e.target === ov) closePop(); };
      };

      try {
        if (kind === 'deals') {
          buildModal(
            'توزيع المعاملات العشوائي العادل',
            'إسناد تلقائي عادل ومتوازن • مهل الإنجاز: 7 إلى 10 أيام',
            'op-spark', 'spark',
            `<div class="adm-pop-chips">
              <div class="adm-pop-chip">📋 المعاملات الجارية: <b>${activeDeals}</b></div>
              <div class="adm-pop-chip">👥 الموظفون المتاحون: <b>${d.activeCount}</b></div>
            </div>
            <div class="adm-pop-table-wrap"><table class="adm-pop-table">
              <thead><tr><th>الموظف</th><th>تحت التجهيز</th><th>تم تقديمها</th><th>الحالة</th></tr></thead>
              <tbody>${d.employees.length ? d.employees.map((r) => {
                const ds = r.dealStats || { pending: 0, in_progress: 0, completed: 0 };
                return `<tr><td><b>${esc(r.user.full_name)}</b></td><td class="num">${ds.pending + ds.in_progress}</td><td class="num" style="color:var(--ok)">${ds.completed}</td><td>${r.attendance?.check_in_at ? '<span class="badge ok">متواجد</span>' : '<span class="badge warn">غير مسجل</span>'}</td></tr>`;
              }).join('') : '<tr><td colspan="4" class="muted">لا يوجد موظفون مسجلون بعد</td></tr>'}</tbody>
            </table></div>
            <button type="button" class="pl-submit-btn" id="pop-go-deals">⚡ توزيع المعاملات الآن</button>
            <div class="pl-sec-note">✅ تم تقديم ${t.dealsCompleted || 0} معاملة بنجاح · المهل تُراقب تلقائياً</div>`
          );
          $('#pop-go-deals', ov).onclick = () => { closePop(); go('#/admin/deals'); };
        } else if (kind === 'est') {
          const estRes = await api('/admin/establishments').catch(() => ({ rows: d.recentEstablishments || [] }));
          const rows = estRes.rows || d.recentEstablishments || [];
          const renderRows = (list) => list.length ? list.slice(0, 12).map((e) => `<tr>
            <td><b>${esc(e.name)}</b></td>
            <td class="ltr">${e.phone ? esc(e.phone) : '—'}</td>
            <td>${esc(e.registered_by_name || '—')}</td>
            <td>${e.incomplete_reason ? `<span class="badge warn">${esc(e.incomplete_reason)}</span>` : '<span class="badge ok">مسجلة</span>'}</td>
          </tr>`).join('') : '<tr><td colspan="4" class="muted">لا توجد نتائج مطابقة</td></tr>';
          buildModal(
            'المنشآت المسجلة (الاسم والجوال)',
            `إجمالي المنشآت المسجلة: ${d.establishmentsCount || rows.length} منشأة`,
            'op-est', 'briefcase',
            `<div class="adm-pop-toolbar">
              <input class="pl-inp adm-pop-search" id="pop-est-q" placeholder="🔍 ابحث باسم المنشأة أو الجوال…">
              <button type="button" class="adm-op-btn" id="pop-est-open">📂 السجل الكامل وتصدير Excel</button>
            </div>
            <div class="adm-pop-table-wrap"><table class="adm-pop-table">
              <thead><tr><th>المنشأة</th><th>رقم الجوال</th><th>الموظف</th><th>الحالة</th></tr></thead>
              <tbody id="pop-est-tb">${renderRows(rows)}</tbody>
            </table></div>`
          );
          $('#pop-est-q', ov).oninput = (e) => {
            const qv = e.target.value.trim().toLowerCase();
            $('#pop-est-tb', ov).innerHTML = renderRows(qv ? rows.filter((x) => `${x.name} ${x.phone || ''} ${x.registered_by_name || ''}`.toLowerCase().includes(qv)) : rows);
          };
          $('#pop-est-open', ov).onclick = () => { closePop(); go('#/admin/establishments'); };
        } else if (kind === 'banks') {
          const pRes = await api('/products?all=1').catch(() => ({ products: [] }));
          const prods = pRes.products || [];
          const paintProd = (p) => p ? `
            <div class="adm-pop-grid3">
              <div class="adm-pop-stat"><span>الجهة / البنك</span><b>${esc(p.bank || p.name)}</b></div>
              <div class="adm-pop-stat"><span>الحد الأقصى</span><b>${p.maxAmount ? Number(p.maxAmount).toLocaleString('en-US') + ' ريال' : 'حسب التقييم'}</b></div>
              <div class="adm-pop-stat"><span>النسبة السنوية</span><b>${p.rate ? p.rate + '%' : 'تنافسية'}</b></div>
            </div>
            ${p.docs?.length ? `<div class="adm-pop-docs"><b>الوثائق المطلوبة:</b> ${p.docs.slice(0, 5).map((doc) => `<span class="badge aqua">${esc(doc)}</span>`).join(' ')}</div>` : ''}
          ` : '<p class="small muted">اختر جهة تمويل لعرض شروطها.</p>';
          buildModal(
            'إدارة جهات التمويل والشروط',
            'تعديل الشروط وإضافة جهة تمويل — يتحدث فوراً لدى الموظفين والمرشد',
            'op-bank', 'compass',
            `<div class="pl-field">
              <label class="pl-flabel">جهة التمويل (${prods.length} جهة)</label>
              <select class="pl-inp adm-pop-search" id="pop-bank-sel">${prods.map((p, idx) => `<option value="${idx}">${esc(p.name || p.bank)}</option>`).join('')}</select>
            </div>
            <div id="pop-bank-info">${paintProd(prods[0])}</div>
            <button type="button" class="pl-submit-btn" id="pop-go-guide">💾 تعديل الشروط وإدارة الجهات فوراً</button>`
          );
          if ($('#pop-bank-sel', ov)) $('#pop-bank-sel', ov).onchange = (e) => { $('#pop-bank-info', ov).innerHTML = paintProd(prods[Number(e.target.value)]); };
          $('#pop-go-guide', ov).onclick = () => { closePop(); go('#/guide'); };
        } else if (kind === 'ann') {
          buildModal(
            'التعاميم والرسائل الفورية',
            'إرسال تعميم مباشر يظهر فوراً على شاشة الفريق أو لموظف محدد',
            'op-ann', 'bell',
            `<form class="pl-form" id="pop-ann-form">
              <div class="adm-pop-grid2">
                <div class="pl-field">
                  <label class="pl-flabel">المستهدفون</label>
                  <select class="pl-inp adm-pop-search" id="pop-ann-target">
                    <option value="">👥 جميع الموظفين</option>
                    ${d.employees.map((r) => `<option value="${r.user.id}">👤 ${esc(r.user.full_name)}</option>`).join('')}
                  </select>
                </div>
                <div class="pl-field">
                  <label class="pl-flabel">الأولوية</label>
                  <select class="pl-inp adm-pop-search" id="pop-ann-prio">
                    <option value="normal">عادي</option>
                    <option value="urgent">🚨 عاجل</option>
                  </select>
                </div>
              </div>
              <div class="pl-field">
                <label class="pl-flabel">عنوان التعميم</label>
                <input class="pl-inp adm-pop-search" id="pop-ann-title" required placeholder="مثلاً: تحديث شروط الجهات التمويلية للربع الحالي">
              </div>
              <div class="pl-field">
                <label class="pl-flabel">نص التعميم</label>
                <textarea class="pl-inp adm-pop-search" id="pop-ann-body" rows="3" required placeholder="اكتب تفاصيل التعميم هنا…"></textarea>
              </div>
              <button type="submit" class="pl-submit-btn" id="pop-ann-send">📣 إرسال التعميم فوراً</button>
              <button type="button" class="adm-op-btn" id="pop-ann-all">سجل التعاميم السابقة</button>
            </form>`
          );
          $('#pop-ann-all', ov).onclick = () => { closePop(); go('#/admin/announcements'); };
          $('#pop-ann-form', ov).onsubmit = async (e) => {
            e.preventDefault();
            const btn = $('#pop-ann-send', ov); btn.disabled = true;
            try {
              await api('/admin/announcements', {
                method: 'POST',
                body: {
                  title: $('#pop-ann-title', ov).value.trim(),
                  body: $('#pop-ann-body', ov).value.trim(),
                  priority: $('#pop-ann-prio', ov).value,
                  target_user_id: $('#pop-ann-target', ov).value || null,
                },
              });
              toast('تم إرسال التعميم الفوري بنجاح ✓');
              closePop();
            } catch (err) { fail(err); btn.disabled = false; }
          };
        } else if (kind === 'reports') {
          const rRes = await api(`/admin/reports?date=${date}`).catch(() => ({ rows: [] }));
          const reps = rRes.rows || [];
          buildModal(
            'التقارير اليومية للموظفين',
            `تقارير يوم ${fmtDate(date)} • إجمالي التقارير: ${reps.length}`,
            'op-rep', 'file',
            `<div class="stack" style="gap:8px;max-height:280px;overflow-y:auto">
              ${reps.length ? reps.map((r) => `<div class="adm-pop-item">
                <div class="spread"><b>${esc(r.full_name || r.username || 'موظف')}</b><span class="badge ok">مكتمل</span></div>
                <p class="xs muted" style="margin-top:4px">${esc((r.summary || r.accomplished || r.notes || 'تم رفع التقرير اليومي').slice(0, 140))}</p>
              </div>`).join('') : '<p class="small muted" style="text-align:center;padding:18px 0">لم يُرفع أي تقرير يومي لهذا التاريخ بعد.</p>'}
            </div>
            <button type="button" class="pl-submit-btn" id="pop-go-rep">📋 فتح صفحة التقارير الكاملة</button>`
          );
          $('#pop-go-rep', ov).onclick = () => { closePop(); go('#/admin/reports'); };
        } else if (kind === 'calc' || kind === 'letters') {
          buildModal(
            'حاسبة التمويل الاحترافية ومولّد الخطابات',
            'حساب فوري للقسط وإجمالي الفائدة مع تجهيز خطابات PDF',
            'op-calc', 'calc',
            `<div class="adm-pop-grid3">
              <div class="pl-field"><label class="pl-flabel">مبلغ التمويل (ريال)</label><input class="pl-inp adm-pop-search ltr" type="number" id="pc-amt" value="500000" min="10000" step="10000"></div>
              <div class="pl-field"><label class="pl-flabel">فترة السداد (أشهر)</label><input class="pl-inp adm-pop-search ltr" type="number" id="pc-m" value="60" min="6" max="120"></div>
              <div class="pl-field"><label class="pl-flabel">نسبة الفائدة (%)</label><input class="pl-inp adm-pop-search ltr" type="number" id="pc-r" value="3.2" min="0" max="30" step="0.1"></div>
            </div>
            <div class="adm-pop-calc-res">
              <div><span>القسط الشهري التقريبي</span><b id="pc-mon" class="num">9,667 ريال</b></div>
              <div><span>إجمالي الفائدة</span><b id="pc-int" class="num">80,000 ريال</b></div>
            </div>
            <div class="adm-pop-grid2">
              <button type="button" class="pl-submit-btn" id="pop-go-let">📄 فتح مولّد الخطابات PDF</button>
              <button type="button" class="adm-op-btn" id="pop-go-calc">🧮 فتح الحاسبة الكاملة</button>
            </div>`
          );
          const recalc = () => {
            const amt = Math.max(0, Number($('#pc-amt', ov).value) || 0);
            const m = Math.max(1, Number($('#pc-m', ov).value) || 1);
            const r = Math.max(0, Number($('#pc-r', ov).value) || 0);
            const totalInt = amt * (r / 100) * (m / 12);
            const monthly = (amt + totalInt) / m;
            $('#pc-mon', ov).textContent = `${Math.round(monthly).toLocaleString('en-US')} ريال`;
            $('#pc-int', ov).textContent = `${Math.round(totalInt).toLocaleString('en-US')} ريال`;
          };
          ['#pc-amt', '#pc-m', '#pc-r'].forEach((s) => { $(s, ov).oninput = recalc; });
          recalc();
          $('#pop-go-let', ov).onclick = () => { closePop(); go('#/letters'); };
          $('#pop-go-calc', ov).onclick = () => { closePop(); go('#/calculator'); };
        } else if (kind === 'att') {
          const lateCount = d.employees.filter((r) => (r.attendance?.late_minutes || 0) > 0).length;
          const absentCount = Math.max(0, d.activeCount - (t.present || 0));
          buildModal(
            'سجل الحضور والانصراف للموظفين',
            `متابعة الحضور اليومي (${fmtDate(date)}) وتوثيق الموقع (GPS)`,
            'op-att', 'pin',
            `<div class="adm-pop-chips adm-pop-chips-3">
              <div class="adm-pop-chip">✅ الحضور: <b style="color:var(--ok)">${t.present || 0}</b></div>
              <div class="adm-pop-chip">⏰ التأخير: <b style="color:var(--warn)">${lateCount}</b></div>
              <div class="adm-pop-chip">❌ الغياب: <b style="color:var(--danger)">${absentCount}</b></div>
            </div>
            <div class="adm-pop-table-wrap"><table class="adm-pop-table">
              <thead><tr><th>الموظف</th><th>الحضور</th><th>الانصراف</th><th>الحالة</th></tr></thead>
              <tbody>${d.employees.length ? d.employees.map((r) => {
                const a = r.attendance;
                const st = !a?.check_in_at ? '<span class="badge warn">لم يحضر</span>'
                  : (a.late_minutes > 0 ? `<span class="badge danger">متأخر (${formatDurationAr(a.late_minutes)})</span>` : '<span class="badge ok">حاضر</span>');
                return `<tr><td><b>${esc(r.user.full_name)}</b></td><td class="num">${a?.check_in_at ? fmtTime(a.check_in_at) : '—'}</td><td class="num">${a?.check_out_at ? fmtTime(a.check_out_at) : '—'}</td><td>${st}</td></tr>`;
              }).join('') : '<tr><td colspan="4" class="muted">لا يوجد موظفون بعد</td></tr>'}</tbody>
            </table></div>
            <button type="button" class="pl-submit-btn" id="pop-go-att">⬇ فتح سجل الحضور وتصدير Excel</button>`
          );
          $('#pop-go-att', ov).onclick = () => { closePop(); go('#/admin/attendance'); };
        } else if (kind === 'activity') {
          const fetchActs = async () => (await api('/admin/activity?limit=25').catch(() => ({ rows: [] }))).rows || [];
          let acts = await fetchActs();
          const renderActs = (list) => list.length ? list.slice(0, 15).map((a) => `<div class="adm-pop-item">
            <div class="spread"><b>${esc(a.full_name || a.username || 'النظام')}</b><span class="xs muted">${fmtDT(a.created_at)}</span></div>
            <div class="xs muted" style="margin-top:3px">${esc(a.details || a.action || '')}</div>
          </div>`).join('') : '<p class="small muted" style="text-align:center;padding:14px 0">لا توجد حركات مسجلة بعد.</p>';
          buildModal(
            'سجل النشاط المباشر',
            'متابعة كافة الحركات والعمليات لحظة بلحظة • تحديث مباشر 🟢',
            'op-act', 'chart',
            `<div class="adm-pop-toolbar">
              <select class="pl-inp adm-pop-search" id="pop-act-emp">
                <option value="">الموظف: الكل</option>
                ${d.employees.map((r) => `<option value="${esc(r.user.full_name)}">${esc(r.user.full_name)}</option>`).join('')}
              </select>
              <button type="button" class="adm-op-btn" id="pop-act-ref">🔄 تحديث السجل</button>
            </div>
            <div class="stack" id="pop-act-list" style="gap:6px;max-height:270px;overflow-y:auto">${renderActs(acts)}</div>
            <button type="button" class="pl-submit-btn" id="pop-go-act">📈 فتح السجل الكامل</button>`
          );
          const applyActFilter = () => {
            const empName = $('#pop-act-emp', ov).value;
            $('#pop-act-list', ov).innerHTML = renderActs(empName ? acts.filter((a) => (a.full_name || '') === empName) : acts);
          };
          $('#pop-act-emp', ov).onchange = applyActFilter;
          $('#pop-act-ref', ov).onclick = async () => { acts = await fetchActs(); applyActFilter(); toast('تم تحديث السجل المباشر ✓'); };
          $('#pop-go-act', ov).onclick = () => { closePop(); go('#/admin/activity'); };
        } else if (kind === 'recommend') {
          const pRes = await api('/products?all=1').catch(() => ({ products: [] }));
          const topProds = (pRes.products || []).filter((p) => p.active !== false).slice(0, 4);
          buildModal(
            'أداة ترشيح الجهات التمويلية',
            'فحص الأهلية وترشيح الجهات التمويلية الأنسب لكل منشأة فوراً',
            'op-bank', 'compass',
            `<div class="stack" style="gap:8px">
              ${topProds.length ? topProds.map((p, idx) => `<div class="adm-pop-item spread">
                <div>
                  <b>${esc(p.name || p.bank)}</b>
                  <div class="xs muted">النسبة: ${p.rate ? p.rate + '%' : 'تنافسية'} · الحد الأقصى: ${p.maxAmount ? Number(p.maxAmount).toLocaleString('en-US') + ' ريال' : 'حسب التقييم'}</div>
                </div>
                ${idx === 0 ? '<span class="badge ok">الخيار الأنسب ★</span>' : '<span class="badge aqua">مؤهل</span>'}
              </div>`).join('') : '<p class="small muted">افتح أداة الترشيح لإدخال بيانات المنشأة وفحص الأهلية.</p>'}
            </div>
            <div class="adm-pop-grid2">
              <button type="button" class="pl-submit-btn" id="pop-go-rec">🧭 بدء فحص الأهلية الآن</button>
              <button type="button" class="adm-op-btn" id="pop-go-pdf">📄 مولّد خطابات PDF</button>
            </div>`
          );
          $('#pop-go-rec', ov).onclick = () => { closePop(); go('#/recommend'); };
          $('#pop-go-pdf', ov).onclick = () => { closePop(); go('#/letters'); };
        } else if (kind === 'tips') {
          const tRes = await api('/tips').catch(() => ({ tips: [], ideas: [], adTemplates: [] }));
          const ads = tRes.adTemplates || [];
          const tips = tRes.tips || [];
          const items = ads.length ? ads.slice(0, 4).map((a) => ({ title: a.title || a.platform || 'قالب إعلاني', body: a.text || a.body || '' }))
            : tips.slice(0, 4).map((x) => ({ title: x.title || 'نصيحة تسويقية', body: x.body || x.text || String(x) }));
          buildModal(
            'أفكار التسويق والإعلانات الجاهزة',
            'قوالب واتساب وإعلانات جاهزة للنسخ الفوري لرفع المبيعات',
            'op-tip', 'spark',
            `<div class="stack" style="gap:8px;max-height:290px;overflow-y:auto">
              ${items.length ? items.map((it, i) => `<div class="adm-pop-item">
                <div class="spread"><b>${esc(it.title)}</b><button type="button" class="btn outline sm" data-copy-tip="${i}">📋 نسخ النص</button></div>
                <p class="xs muted" style="margin-top:5px;white-space:pre-line">${esc(it.body.slice(0, 180))}${it.body.length > 180 ? '…' : ''}</p>
              </div>`).join('') : '<p class="small muted">افتح مكتبة التسويق لعرض جميع القوالب والأفكار.</p>'}
            </div>
            <button type="button" class="pl-submit-btn" id="pop-go-tips">💡 فتح مكتبة التسويق والإعلانات الكاملة</button>`
          );
          ov.querySelectorAll('[data-copy-tip]').forEach((b) => {
            b.onclick = () => { copyText(items[Number(b.dataset.copyTip)]?.body || ''); toast('تم نسخ النص بنجاح ✓'); };
          });
          $('#pop-go-tips', ov).onclick = () => { closePop(); go('#/tips'); };
        } else if (kind === 'productivity') {
          const pRes = await api('/admin/productivity?days=15').catch(() => ({ summary: {}, rows: [], distribution: {} }));
          const sm = pRes.summary || {};
          const pRows = pRes.rows || [];
          buildModal(
            'محرك الإنتاجية والتقييم الشامل (آخر 15 يوماً)',
            pRes.distribution?.label || 'تحليل شامل من 7 محاور تشغيلية للفريق',
            'op-spark', 'target',
            `<div class="adm-pop-grid3">
              <div class="adm-pop-stat"><span>متوسط تقييم الفريق</span><b class="num">${sm.avgScore ?? 0}/100</b></div>
              <div class="adm-pop-stat"><span>الالتزام بالرد خلال ساعة</span><b class="num" style="color:var(--ok)">${sm.sla1hPct ?? 100}%</b></div>
              <div class="adm-pop-stat"><span>التواصل الموثّق بصورة</span><b class="num" style="color:var(--aqua-700)">${sm.verifiedPct ?? 100}%</b></div>
            </div>
            <div class="adm-pop-table-wrap"><table class="t">
              <thead><tr><th>#</th><th>الموظف</th><th>التقييم</th><th>المعاملات</th><th>الجودة</th><th>الرد 1س</th><th>التواصل</th></tr></thead>
              <tbody>${pRows.length ? pRows.map((r, i) => `
                <tr class="clickable" data-pe="${r.id}">
                  <td class="num">${i + 1}</td>
                  <td><b>${esc(r.full_name)}</b><div class="xs muted">${esc(r.grade)}</div></td>
                  <td><span class="badge ${r.totalScore >= 70 ? 'ok' : r.totalScore >= 45 ? 'warn' : 'danger'}">${r.totalScore}/100</span></td>
                  <td class="num">${r.breakdown.deals.score}/${r.breakdown.deals.max}</td>
                  <td class="num">${r.breakdown.quality.score}/${r.breakdown.quality.max}</td>
                  <td class="num">${r.breakdown.evalSpeed.score}/${r.breakdown.evalSpeed.max}</td>
                  <td class="num">${r.breakdown.communication.score}/${r.breakdown.communication.max}</td>
                </tr>`).join('') : '<tr><td colspan="7" class="muted">لا توجد بيانات موظفين بعد</td></tr>'}</tbody>
            </table></div>
            <div class="row wrap" style="gap:8px">
              <a class="btn ok sm grow" href="/api/admin/productivity?days=15&format=csv" style="justify-content:center">${icon('download', 'sm')} تصدير تقرير الإنتاجية Excel</a>
              <button type="button" class="btn outline sm grow" id="pop-go-deals-p">فتح توزيع المعاملات</button>
            </div>`
          );
          ov.querySelectorAll('[data-pe]').forEach((tr) => { tr.onclick = () => { closePop(); go(`#/admin/emp/${tr.dataset.pe}`); }; });
          $('#pop-go-deals-p', ov).onclick = () => { closePop(); go('#/admin/deals'); };
        } else if (kind === 'doc-templates') {
          const tRes = await api('/admin/doc-templates').catch(() => ({ rows: [] }));
          let tplRows = tRes.rows || [];
          const renderTplModal = () => {
            buildModal(
              '🧠 مكتبة تعريف المستندات (تدريب الفاحص الذكي)',
              'ارفع نماذج حقيقية للمستندات ليتعلّم النظام بصمتها ويفرّق تلقائياً بين الإقرار الضريبي وإشعار الاستلام وإشعار السداد وغيرها',
              'op-spark', 'shield',
              `<div class="stack" style="gap:12px">
                <form class="card flat stack" id="dt-form" style="gap:10px;background:var(--aqua-50);border:1px solid var(--aqua-200)">
                  <div class="form-grid two">
                    <div class="field"><label>اسم النموذج *</label><input class="input" id="dt-name" required placeholder="مثلاً: إقرار ضريبي تفصيلي ZATCA"></div>
                    <div class="field"><label>تصنيف المستند *</label>
                      <select class="input" id="dt-type">
                        <option value="tax_return">📊 إقرار ضريبي تفصيلي</option>
                        <option value="tax_payment">💳 إشعار / إيصال سداد ضريبي</option>
                        <option value="tax_ack_receipt">⚠️ إشعار استلام إقرار (للتنبيه عند رفعه بالخطأ)</option>
                        <option value="cr">🏛️ السجل التجاري / مستخرج</option>
                        <option value="bank_statement">🏦 كشف حساب بنكي</option>
                        <option value="zakat">🧾 شهادة الزكاة والدخل</option>
                        <option value="gosi">🛡️ شهادة التأمينات الاجتماعية</option>
                        <option value="national_address">📍 العنوان الوطني</option>
                        <option value="id">🪪 الهوية الوطنية / الإقامة</option>
                        <option value="application_form">📝 نموذج / خطاب طلب تمويل</option>
                        <option value="other">📄 مستند آخر</option>
                      </select>
                    </div>
                  </div>
                  <div class="field"><label>كلمات مميزة إضافية (اختياري — مفصولة بفاصلة)</label>
                    <input class="input" id="dt-kw" placeholder="مثلاً: المبيعات الخاضعة للنسبة الأساسية، إجمالي المبيعات، صافي الضريبة">
                  </div>
                  <div class="field"><label>ارفع ملفاً نموذجياً ليقرأ النظام بصمته تلقائياً (PDF / نص / Word)</label>
                    <input class="input" type="file" id="dt-file" accept=".pdf,.txt,.doc,.docx">
                  </div>
                  <button type="submit" class="btn ok lg block" id="dt-save">🧠 حفظ وتعريف المستند في الفاحص الذكي</button>
                </form>
                <div class="stack" style="gap:8px">
                  <strong class="small">النماذج المعرّفة حالياً (${tplRows.length})</strong>
                  ${tplRows.length ? tplRows.map((t) => `<div class="card flat spread wrap" style="gap:8px;background:#f8fafc">
                    <div>
                      <b>${esc(t.name)}</b> <span class="badge aqua">${esc(t.doc_type)}</span>
                      ${t.sample_name ? `<div class="xs muted">📎 ${esc(t.sample_name)}</div>` : ''}
                      <div class="xs muted" style="margin-top:3px">الكلمات المميزة: ${esc((t.keywords || []).slice(0, 8).join(' · '))}</div>
                    </div>
                    <button type="button" class="btn danger sm" data-dt-del="${esc(t.id)}">حذف</button>
                  </div>`).join('') : '<div class="xs muted">لم تُضف نماذج مرجعية بعد — ارفع أول نموذج ليبدأ الفاحص بالتعرف عليه فوراً.</div>'}
                </div>
              </div>`,
            );
            $('#dt-form', ov).onsubmit = async (e) => {
              e.preventDefault();
              const btn = $('#dt-save', ov); btn.disabled = true;
              try {
                const file = $('#dt-file', ov).files?.[0] || null;
                let sampleData = '';
                if (file) {
                  sampleData = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
                }
                const res = await api('/admin/doc-templates', {
                  method: 'POST',
                  body: {
                    name: $('#dt-name', ov).value.trim(),
                    doc_type: $('#dt-type', ov).value,
                    keywords: $('#dt-kw', ov).value.trim(),
                    sample_name: file?.name || '',
                    sample_data: sampleData,
                  },
                });
                tplRows = res.rows || [];
                toast('تم تدريب الفاحص الذكي على النموذج بنجاح ✓');
                renderTplModal();
              } catch (err) { fail(err); btn.disabled = false; }
            };
            ov.querySelectorAll('[data-dt-del]').forEach((b) => {
              b.onclick = async () => {
                try {
                  const res = await api(`/admin/doc-templates/${b.dataset.dtDel}`, { method: 'DELETE' });
                  tplRows = res.rows || [];
                  toast('تم حذف النموذج');
                  renderTplModal();
                } catch (err) { fail(err); }
              };
            });
          };
          renderTplModal();
        } else if (kind === 'settings') {
          const sRes = await api('/admin/settings').catch(() => ({ settings: {} }));
          const st = sRes.settings || {};
          buildModal(
            'إعدادات الموقع والدوام والتنبيهات',
            'إعدادات ساعات العمل، نطاق GPS، وصلاحيات المرشد الذكي',
            'op-set', 'settings',
            `<div class="adm-pop-grid3">
              <div class="adm-pop-stat"><span>بداية الدوام</span><b>${esc(st.work_start || '08:30')}</b></div>
              <div class="adm-pop-stat"><span>نهاية الدوام</span><b>${esc(st.work_end || '16:30')}</b></div>
              <div class="adm-pop-stat"><span>مهلة التأخير</span><b>${st.grace_minutes ?? 0} دقيقة</b></div>
            </div>
            <div class="adm-pop-item spread">
              <div><b>إحداثيات الموقع (Geofencing)</b><div class="xs muted">${d.officesConfigured ? 'مفعّلة ومحددة للمكتب الرئيسي' : 'غير محددة بعد — اضغط الإعدادات لتحديدها'}</div></div>
              <span class="badge ${d.officesConfigured ? 'ok' : 'warn'}">${d.officesConfigured ? 'مفعّل' : 'غير محدد'}</span>
            </div>
            <div class="adm-pop-item spread">
              <div><b>القبول التلقائي للموظفين الجدد</b><div class="xs muted">قبول فوري عبر المرشد الذكي بدون انتظار</div></div>
              <span class="badge ${st.auto_approve_employees ? 'ok' : ''}">${st.auto_approve_employees ? 'مفعّل' : 'يدوي'}</span>
            </div>
            <button type="button" class="pl-submit-btn" id="pop-go-set">⚙️ تعديل وحفظ الإعدادات</button>`
          );
          $('#pop-go-set', ov).onclick = () => { closePop(); go('#/admin/settings'); };
        } else if (kind === 'install') {
          buildModal(
            'تثبيت التطبيق على الجوال والكمبيوتر',
            'يعمل بأيقونة مستقلة (PWA) على جميع الأجهزة بدون متجر تطبيقات',
            'op-inst', 'download',
            `<div class="adm-pop-item">
              <b>📱 تطبيق الجوال (iOS وأندرويد)</b>
              <div class="xs muted" style="margin-top:4px">آيفون: افتح الرابط في Safari ← زر المشاركة ← «إضافة إلى الشاشة الرئيسية». أندرويد: افتح في Chrome ← «تثبيت التطبيق».</div>
            </div>
            <div class="adm-pop-item">
              <b>💻 تطبيق الكمبيوتر (Windows وmacOS)</b>
              <div class="xs muted" style="margin-top:4px">اضغط أيقونة التثبيت في شريط عنوان المتصفح (Chrome / Edge) ليصبح تطبيقاً مستقلاً على سطح المكتب مع تحديث تلقائي.</div>
            </div>
            <button type="button" class="pl-submit-btn" id="pop-go-inst">📲 فتح دليل التثبيت السريع</button>`
          );
          $('#pop-go-inst', ov).onclick = () => { closePop(); go('#/install'); };
        }
      } catch (err) { fail(err); }
    };

    $('#ad-date', el).onchange = (e) => { date = e.target.value || localDate(0); load(); };
    $$('[data-emp]', el).forEach((c) => { c.onclick = () => go(`#/admin/emp/${c.dataset.emp}`); });
    $$('[data-pop]', el).forEach((b) => { b.onclick = () => openAdminPopup(b.dataset.pop); });
  };
  await load();
}

export async function renderEmployee(el, id) {
  const d = await api(`/admin/employee/${id}`);
  setTitle(d.user.full_name, `متابعة الموظف · @${d.user.username}`);
  const urgent = d.alerts.filter((a) => a.level === 'danger' || a.level === 'warn');
  const ds = d.dealStats || { pending: 0, in_progress: 0, completed: 0, total: 0 };
  const deals = d.deals || [];

  const isPending = d.user.approval_status === 'pending';
  const isRejected = d.user.approval_status === 'rejected';
  const isApprovedActive = d.user.active && d.user.approval_status === 'approved';
  const statusBadge = isPending
    ? '<span class="badge warn">بانتظار الموافقة</span>'
    : isRejected
      ? '<span class="badge danger">مرفوض</span>'
      : d.user.active
        ? '<span class="badge ok">نشط</span>'
        : '<span class="badge danger">موقوف</span>';

  el.innerHTML = `<div class="stack">
    <div class="spread wrap" style="gap:8px">
      <button type="button" class="btn ghost sm" id="ae-back">${icon('right', 'sm')} رجوع</button>
      <div class="row" style="gap:8px;align-items:center">
        ${statusBadge}
        ${d.user.role !== 'admin' ? (isApprovedActive
          ? '<button type="button" class="btn outline sm" id="ae-deactivate">إيقاف الحساب</button>'
          : '<button type="button" class="btn ok sm" id="ae-activate">✓ اعتماد وتفعيل الحساب</button>') : ''}
      </div>
    </div>

    <section class="hero">
      <div class="row">
        <div class="grow">
          <h1>${esc(d.user.full_name)}</h1>
          <p class="small" style="color:var(--muted)">${esc(d.user.phone || '@' + d.user.username)}</p>
        </div>
        <div class="ring" style="--p:${d.stats.score}"><span>${d.stats.score}</span><small>اليوم</small></div>
      </div>
      <div class="kpis" style="margin-top:14px">
        <div class="kpi"><div class="l">معاملات مقدّمة</div><div class="v num" style="color:var(--ok)">${ds.completed}</div></div>
        <div class="kpi"><div class="l">تحت التجهيز</div><div class="v num" style="color:var(--aqua-700)">${ds.in_progress + ds.pending}</div></div>
        <div class="kpi"><div class="l">إجمالي التمويل</div><div class="v num" style="color:#0f766e">${Number(ds.total_funded_amount || 0).toLocaleString('en-US')} <small>ر.س</small></div></div>
        <div class="kpi"><div class="l">عمولاته</div><div class="v num" style="color:#b45309">${Number(ds.total_commission || 0).toLocaleString('en-US')} <small>ر.س</small></div></div>
        <div class="kpi"><div class="l">خصميات الشهر</div><div class="v num" style="color:${(d.deductionsMonthTotal || 0) > 0 ? '#dc2626' : '#059669'}">${Number(d.deductionsMonthTotal || 0).toLocaleString('en-US')} <small>ر.س</small></div></div>
      </div>
      ${ds.stages ? `<div class="row wrap xs" style="gap:6px;margin-top:12px">
        <span class="badge" style="background:#dbeafe;color:#1d4ed8;font-weight:800">🔵 تقديم: ${ds.stages.submitted || 0}</span>
        <span class="badge" style="background:#ede9fe;color:#6d28d9;font-weight:800">🟣 استلام: ${ds.stages.received || 0}</span>
        <span class="badge" style="background:#fef3c7;color:#b45309;font-weight:800">🟡 نواقص: ${ds.stages.missing_docs || 0}</span>
        <span class="badge" style="background:#dcfce7;color:#15803d;font-weight:800">🟢 موافقة: ${ds.stages.approved || 0}</span>
        <span class="badge" style="background:#ccfbf1;color:#0f766e;font-weight:800">🏦 تمويل: ${(ds.stages.funded || 0) + (ds.stages.disbursed || 0)}</span>
        <span class="badge" style="background:#d1fae5;color:#047857;font-weight:800">💸 تحويل: ${ds.stages.transferred || 0}</span>
        <span class="badge" style="background:#fee2e2;color:#b91c1c;font-weight:800">🔴 مرفوض: ${ds.stages.rejected || 0}</span>
        <span class="badge" style="background:#e2e8f0;color:#334155;font-weight:800">⚫ كنسل: ${ds.stages.cancelled || 0}</span>
      </div>` : ''}
    </section>

    <div class="seg" id="ae-tabs">
      <button data-t="deals" class="on">المعاملات (${ds.total})</button>
      <button data-t="deductions">💸 الخصميات (${(d.deductions || []).length})</button>
      <button data-t="att">الحضور (${d.attendance.length})</button>
      <button data-t="alerts">التنبيهات (${urgent.length})</button>
      <button data-t="inter">التواصل (${d.interactions.length})</button>
      <button data-t="reports">التقارير (${d.reports.length})</button>
      <button data-t="recs">الترشيحات (${d.recommendations.length})</button>
    </div>
    <div id="ae-body"></div>
  </div>`;

  const dealBadge = (dl) => {
    const fs = dl.details?.funding_stage;
    const map = {
      submitted: ['🔵 تم التقديم', '#dbeafe', '#1d4ed8'],
      received: ['🟣 تم الاستلام', '#ede9fe', '#6d28d9'],
      missing_docs: ['🟡 نواقص', '#fef3c7', '#b45309'],
      approved: ['🟢 موافقة', '#dcfce7', '#15803d'],
      funded: ['🏦 تم التمويل', '#0d9488', '#ffffff'],
      disbursed: ['💵 استلم التمويل $', '#059669', '#ffffff'],
      transferred: ['💸 تم التحويل', '#047857', '#ffffff'],
      rejected: ['🔴 مرفوض', '#fee2e2', '#b91c1c'],
      cancelled: ['⚫ كنسل', '#334155', '#ffffff'],
    };
    if (fs && map[fs]) {
      const [lbl, bg, fg] = map[fs];
      const amt = ['approved', 'funded', 'disbursed', 'transferred'].includes(fs) && dl.details?.approved_amount
        ? ` · ${Number(dl.details.approved_amount).toLocaleString('en-US')} ر.س` : '';
      return `<span class="badge" style="background:${bg};color:${fg};font-weight:800">${lbl}${amt}</span>`;
    }
    if (dl.status === 'completed') return '<span class="badge ok">🔵 تم التقديم</span>';
    if (dl.status === 'pending_accept') return '<span class="badge warn">بانتظار الاستلام</span>';
    if (dl.status === 'cancelled') return '<span class="badge" style="background:#334155;color:#fff">⚫ كنسل</span>';
    return `<span class="badge ${dl.days_left <= 2 ? 'danger' : 'aqua'}">تحت التجهيز · باقي ${dl.days_left} يوم</span>`;
  };

  const paint = (tab) => {
    const b = $('#ae-body', el);
    if (tab === 'deals') {
      b.innerHTML = `<div class="stack">
        <div class="kpis">
          <div class="kpi"><div class="l">بانتظار الاستلام</div><div class="v num">${ds.pending}</div></div>
          <div class="kpi"><div class="l">تحت التجهيز</div><div class="v num" style="color:var(--aqua-700)">${ds.in_progress}</div></div>
          <div class="kpi"><div class="l">تم تقديمها</div><div class="v num" style="color:var(--ok)">${ds.completed}</div></div>
          <div class="kpi"><div class="l">إجمالي معاملاته</div><div class="v num">${ds.total}</div></div>
        </div>
        <section class="card">
          <div class="card-h">
            <h3>${icon('briefcase')} بيان معاملات ${esc(d.user.full_name)}</h3>
            <a class="btn ok sm" href="/api/admin/deals?format=csv&employee=${d.user.id}">${icon('download', 'sm')} تصدير Excel</a>
          </div>
          ${deals.length ? `<div class="table-wrap"><table class="t">
            <thead><tr><th>المنشأة / العميل</th><th>الجهة / النوع</th><th>الحالة</th><th>تاريخ الاستلام</th><th>تاريخ تقديم الطلب</th></tr></thead>
            <tbody>${deals.map((dl) => `<tr class="clickable" data-open-deal="${dl.id}">
              <td><b>${esc(dl.company || dl.client_name || dl.phone)}</b><div class="xs muted">${esc(dl.phone || '')}</div></td>
              <td class="small">${esc(dl.financing_type || '—')}</td>
              <td>${dealBadge(dl)}</td>
              <td class="xs">${dl.accepted_at ? fmtDT(dl.accepted_at) : '<span class="muted">لم يستلم بعد</span>'}</td>
              <td class="xs">${dl.completed_at ? `<b style="color:var(--ok)">${fmtDT(dl.completed_at)}</b>` : (dl.status === 'in_progress' ? '<span class="muted">تحت التجهيز</span>' : '—')}</td>
            </tr>`).join('')}</tbody>
          </table></div>` : empty('briefcase', 'لا توجد معاملات مسندة لهذا الموظف بعد')}
        </section>
      </div>`;
      $$('[data-open-deal]', b).forEach((tr) => { tr.onclick = () => go(`#/deal/${tr.dataset.openDeal}`); });
    } else if (tab === 'alerts') {
      b.innerHTML = `<section class="card">${d.alerts.length ? d.alerts.map((a) => `
        <div class="alert-item ${a.level}"><div class="ai">${icon(a.level === 'danger' ? 'alert' : 'clock', 'sm')}</div><div class="tx">${esc(a.text)}</div></div>`).join('') : empty('check', 'لا توجد تنبيهات متأخرة')}</section>`;
    } else if (tab === 'inter') {
      b.innerHTML = `<section class="card">${d.interactions.length ? `<div class="timeline">${d.interactions.map((i) => `
        <div class="tl"><div class="h"><a href="#/contact/${i.contact_id}">${esc(i.contact_name)}</a> · ${INTER[i.type] || i.type}${i.outcome ? ` (${OUTCOMES[i.outcome] || i.outcome})` : ''}</div>
        <div class="m">${fmtDT(i.created_at)}</div>${i.notes ? `<div class="n">${esc(i.notes)}</div>` : ''}</div>`).join('')}</div>` : empty('phone', 'لا يوجد سجل تواصل')}</section>`;
    } else if (tab === 'reports') {
      b.innerHTML = `<div class="stack">${d.reports.length ? d.reports.map((r) => `
        <section class="card">
          <div class="spread" style="margin-bottom:8px"><strong>${fmtDate(r.date)}</strong><span class="xs muted">${fmtTime(r.updated_at || r.created_at)}</span></div>
          ${r.done_text ? `<div class="small"><b>أنجز:</b> ${esc(r.done_text)}</div>` : ''}
          ${r.plan_text ? `<div class="small" style="margin-top:6px"><b>خطة الغد:</b> ${esc(r.plan_text)}</div>` : ''}
          ${r.challenges ? `<div class="small muted" style="margin-top:6px"><b>ملاحظات:</b> ${esc(r.challenges)}</div>` : ''}
        </section>`).join('') : `<div class="card">${empty('file', 'لا توجد تقارير بعد')}</div>`}</div>`;
    } else if (tab === 'att') {
      b.innerHTML = `<section class="card">${d.attendance.length ? `<div class="table-wrap"><table class="t">
        <thead><tr><th>التاريخ</th><th>الحضور</th><th>التأخير</th><th>الانصراف</th><th>انصراف مبكر (خصم)</th><th>الموقع</th></tr></thead>
        <tbody>${d.attendance.map((a) => `<tr>
          <td>${fmtDate(a.date)}</td>
          <td>${fmtTime(a.check_in_at)}</td>
          <td>${a.late_minutes > 0 ? `<span class="badge danger">${formatDurationAr(a.late_minutes)}</span>` : '<span class="badge ok">في الموعد</span>'}</td>
          <td>${fmtTime(a.check_out_at)}</td>
          <td>${a.early_leave_minutes > 0 ? `<span class="badge warn">${formatDurationAr(a.early_leave_minutes)}</span>` : '—'}</td>
          <td>${esc(a.check_in_office || '—')}</td>
        </tr>`).join('')}</tbody>
      </table></div>` : empty('pin', 'لا يوجد سجل حضور')}</section>`;
    } else if (tab === 'deductions') {
      const deds = d.deductions || [];
      b.innerHTML = `<section class="card stack" style="gap:10px">
        <div class="spread wrap" style="gap:8px;align-items:center">
          <h3 style="margin:0">💸 خصميات ${esc(d.user.full_name)} (قيد الخصم لشهر ${esc(d.monthKey || '')}: ${Number(d.deductionsMonthTotal || 0).toLocaleString('en-US')} ر.س)</h3>
          <a href="#/admin/deductions" class="btn outline sm">إدارة جميع الخصميات والرواتب</a>
        </div>
        ${deds.length ? `<div class="list">${deds.map((dd) => `
          <div class="item" style="border-right:4px solid ${dd.status === 'pending' ? '#ef4444' : dd.status === 'settled' ? '#10b981' : '#94a3b8'};padding-right:10px">
            <div class="grow">
              <div class="spread wrap" style="gap:6px">
                <strong style="color:${dd.status === 'pending' ? '#b91c1c' : 'var(--navy-900)'}">💸 ${Number(dd.amount).toLocaleString('en-US')} ريال سعودي</strong>
                <div class="row wrap" style="gap:6px">
                  <span class="badge aqua">شهر ${esc(dd.month_key)}</span>
                  ${dd.status === 'settled' ? '<span class="badge ok">✓ تم الخصم مع الراتب</span>' : dd.status === 'waived' ? '<span class="badge">مُعفى</span>' : '<span class="badge danger">⏳ قيد الخصم</span>'}
                </div>
              </div>
              <div class="small" style="margin-top:4px"><b>السبب:</b> ${esc(dd.reason)}</div>
              <div class="xs muted" style="margin-top:4px">${fmtDT(dd.created_at)}${dd.author_name ? ` · بواسطة ${esc(dd.author_name)}` : ''}</div>
            </div>
          </div>`).join('')}</div>` : empty('check', 'لا توجد خصميات مسجلة على هذا الموظف')}
      </section>`;
    } else if (tab === 'recs') {
      b.innerHTML = `<section class="card">${d.recommendations.length ? `<div class="list">${d.recommendations.map((r) => `
        <div class="item"><div class="body"><div class="t">${esc(r.establishment || r.contact_name || 'منشأة')} — ${esc(r.summary)}</div><div class="s">${fmtDT(r.created_at)} · ${r.eligible_count} جهات مؤهلة</div></div></div>`).join('')}</div>` : empty('compass', 'لا توجد ترشيحات بعد')}</section>`;
    }
  };
  $('#ae-back', el).onclick = () => go('#/admin');
  if ($('#ae-activate', el)) {
    $('#ae-activate', el).onclick = async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        await api(`/admin/users/${d.user.id}/approve`, { method: 'POST' });
        toast('تم اعتماد وتفعيل حساب الموظف بنجاح ✓');
        renderEmployee(el, id);
      } catch (err) { fail(err); btn.disabled = false; }
    };
  }
  if ($('#ae-deactivate', el)) {
    $('#ae-deactivate', el).onclick = async (e) => {
      if (!(await confirmBox(`هل تريد إيقاف حساب ${d.user.full_name} مؤقتاً؟`, 'إيقاف الحساب', true))) return;
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        await api(`/admin/users/${d.user.id}`, { method: 'PUT', body: { active: false } });
        toast('تم إيقاف الحساب');
        renderEmployee(el, id);
      } catch (err) { fail(err); btn.disabled = false; }
    };
  }
  $$('#ae-tabs button', el).forEach((b) => { b.onclick = () => { $$('#ae-tabs button', el).forEach((x) => x.classList.toggle('on', x === b)); paint(b.dataset.t); }; });
  paint('deals');
}

export async function renderUsers(el) {
  const today = localDate(0);
  setTitle('إدارة الموظفين وفريق العمل والتقارير اليومية', `لوحة تحكم الموظفين • اليوم: ${fmtDate(today)}`);
  const [{ rows }, reqs, ov, repRes] = await Promise.all([
    api('/admin/users'),
    api('/admin/requests'),
    api(`/admin/overview?date=${today}`).catch(() => ({ employees: [], totals: {}, activeCount: 0 })),
    api(`/admin/reports?date=${today}`).catch(() => ({ rows: [] })),
  ]);
  const approvedUsers = rows.filter((u) => u.approval_status !== 'pending');
  const empMap = new Map((ov.employees || []).map((e) => [e.user.id, e]));
  const repMap = new Map((repRes.rows || []).map((r) => [r.user_id, r]));
  const presentCount = ov.totals?.present || 0;
  const lateCount = (ov.employees || []).filter((e) => (e.attendance?.late_minutes || 0) > 0).length;
  const absentCount = Math.max(0, (ov.activeCount || 0) - presentCount);
  const activeDeals = (ov.totals?.dealsPending || 0) + (ov.totals?.dealsInProgress || 0);
  let selectedUid = approvedUsers.find((u) => u.role !== 'admin')?.id || approvedUsers[0]?.id || null;
  let searchQ = '';

  el.innerHTML = `<div class="stack adm-exec">
    <div class="usr-kpi-grid">
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-att">${icon('users')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">إجمالي الموظفين</div><div class="adm-kpi-v"><b class="num">${ov.activeCount || approvedUsers.length}</b> موظف نشط</div><div class="adm-kpi-s">معتمدون في النظام</div></div></div>
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-banks">${icon('pin')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">حضور اليوم (8:30 ص)</div><div class="adm-kpi-v"><b class="num">${presentCount}</b> حاضر · ${lateCount} متأخر</div><div class="adm-kpi-s">غياب: ${absentCount}</div></div></div>
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-est">${icon('bell')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">طلبات التسجيل المعلقة</div><div class="adm-kpi-v"><b class="num">${reqs.registrations.length}</b> طلب جديد</div><div class="adm-kpi-s">بانتظار مراجعة الإدارة</div></div></div>
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-deals">${icon('file')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">تقارير اليوم المرفوعة</div><div class="adm-kpi-v"><b class="num">${(repRes.rows || []).length}</b> تقرير منجز</div><div class="adm-kpi-s">ماذا أنجز وماذا سيفعل</div></div></div>
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-deals">${icon('spark')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">إجمالي المعاملات النشطة</div><div class="adm-kpi-v"><b class="num">${activeDeals}</b> معاملة قيد المتابعة</div><div class="adm-kpi-s">موزعة على الفريق</div></div></div>
    </div>

    ${reqs.registrations.length ? `<section class="card" style="box-shadow:inset 0 0 0 1.5px var(--danger), var(--shadow-2)">
      <div class="card-h"><h2>${icon('users')} طلبات تسجيل الموظفين الجدد بانتظار موافقتك (${reqs.registrations.length})</h2></div>
      <div class="list">
        ${reqs.registrations.map((u) => `
          <div class="item">
            <div class="ic danger">${icon('users', 'sm')}</div>
            <div class="body">
              <div class="t">${esc(u.full_name)} <span class="xs muted">@${esc(u.username)}</span></div>
              <div class="s">${u.phone ? 'الجوال: ' + esc(u.phone) + ' · ' : ''}${fmtDT(u.created_at)}</div>
            </div>
            <div class="acts">
              <button type="button" class="btn ok sm" data-approve="${u.id}">✓ اعتماد الحساب</button>
              <button type="button" class="btn outline sm" data-reject="${u.id}">✕ رفض</button>
            </div>
          </div>`).join('')}
      </div>
    </section>` : ''}

    ${reqs.resets.length ? `<section class="card" style="box-shadow:inset 0 0 0 1.5px var(--warn), var(--shadow-2)">
      <div class="card-h"><h2>${icon('key')} طلبات استعادة كلمة المرور (${reqs.resets.length})</h2></div>
      <div class="list">
        ${reqs.resets.map((r) => `
          <div class="item">
            <div class="ic warn">${icon('key', 'sm')}</div>
            <div class="body">
              <div class="t">${esc(r.full_name)} <span class="xs muted">@${esc(r.username)}</span></div>
              <div class="s">${r.note ? esc(r.note) + ' · ' : ''}${fmtDT(r.created_at)}</div>
            </div>
            <div class="acts">
              <button class="btn sm" data-resolve-reset="${r.id}">تعيين كلمة مرور</button>
              <button class="btn ghost sm" data-dismiss-reset="${r.id}">تجاهل</button>
            </div>
          </div>`).join('')}
      </div>
    </section>` : ''}

    <section class="split-layout">
      <div class="split-main card stack" style="gap:12px">
        <div class="spread wrap" style="gap:8px">
          <h3>${icon('users')} دليل الموظفين وسجل الحضور والأداء (${approvedUsers.length})</h3>
          <button class="btn sm" id="us-add">${icon('plus', 'sm')} إضافة موظف جديد</button>
        </div>
        <div class="adm-pop-toolbar">
          <input class="pl-inp adm-pop-search" id="us-search" placeholder="🔍 بحث باسم الموظف أو اسم المستخدم أو الجوال…">
          <a class="adm-op-btn" href="#/admin/attendance">⬇ سجل الحضور Excel</a>
        </div>
        <div class="table-wrap"><table class="t">
          <thead><tr><th>الموظف</th><th>الحضور اليوم</th><th>المعاملات</th><th>التقرير</th><th>إجراء</th></tr></thead>
          <tbody id="us-tb"></tbody>
        </table></div>
      </div>

      <aside class="split-detail stack" style="gap:12px">
        <div class="card stack" style="gap:10px">
          <div class="card-h" style="margin-bottom:0"><h3>طلبات تسجيل الموظفين الجدد (${reqs.registrations.length})</h3></div>
          ${reqs.registrations.length ? reqs.registrations.map((u) => `
            <div class="adm-pop-item stack" style="gap:8px">
              <div>
                <b>${esc(u.full_name)}</b> <span class="xs muted">@${esc(u.username)}</span>
                <div class="xs muted">${u.phone ? 'الهاتف: ' + esc(u.phone) + ' · ' : ''}${fmtDT(u.created_at)}</div>
              </div>
              <div class="row" style="gap:8px">
                <button type="button" class="btn ok sm grow" data-approve="${u.id}">✓ اعتماد الحساب</button>
                <button type="button" class="btn outline sm" data-reject="${u.id}">✕ رفض</button>
              </div>
            </div>`).join('') : '<p class="xs muted">لا توجد طلبات تسجيل معلقة حالياً.</p>'}
        </div>

        <div class="card stack" id="us-preview-pane" style="gap:10px"></div>
      </aside>
    </section>
  </div>`;

  const paintPreview = () => {
    const pane = $('#us-preview-pane', el);
    const u = approvedUsers.find((x) => x.id === selectedUid) || approvedUsers[0];
    if (!u) { pane.innerHTML = empty('users', 'اختر موظفاً لمعاينة تقريره اليومي'); return; }
    const emp = empMap.get(u.id);
    const rep = repMap.get(u.id);
    const att = emp?.attendance;
    pane.innerHTML = `
      <div class="spread">
        <div>
          <h3>معاينة التقرير اليومي: ${esc(u.full_name)}</h3>
          <div class="xs muted">@${esc(u.username)} · ${fmtDate(today)}</div>
        </div>
        <button type="button" class="btn outline sm" id="us-open-profile">ملف الموظف</button>
      </div>
      <div class="adm-pop-item">
        <div class="xs muted" style="font-weight:700">ماذا أنجز اليوم</div>
        <div class="small" style="margin-top:4px;white-space:pre-wrap">${esc(rep?.accomplished || rep?.summary || 'لم يُرفع تقرير اليوم بعد.')}</div>
      </div>
      ${rep?.next_plan ? `<div class="adm-pop-item"><div class="xs muted" style="font-weight:700">ماذا سيفعل غداً</div><div class="small" style="margin-top:4px;white-space:pre-wrap">${esc(rep.next_plan)}</div></div>` : ''}
      <div class="xs muted">ساعات الدوام: ${att?.check_in_at ? `حضور ${fmtTime(att.check_in_at)}${att.check_out_at ? ' — انصراف ' + fmtTime(att.check_out_at) : ''}` : 'لم يسجل حضور بعد'}</div>
      <form class="stack" id="us-note-form" style="gap:8px">
        <input class="pl-inp adm-pop-search" id="us-note-in" required placeholder="اكتب ملاحظة أو توجيه مباشر للموظف…">
        <button type="submit" class="pl-submit-btn" id="us-note-send">✉ إرسال ملاحظة للموظف فوراً</button>
      </form>`;
    $('#us-open-profile', pane).onclick = () => go(`#/admin/emp/${u.id}`);
    $('#us-note-form', pane).onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#us-note-send', pane); btn.disabled = true;
      try {
        await api('/admin/announcements', {
          method: 'POST',
          body: { title: `ملاحظة من المدير — ${u.full_name}`, body: $('#us-note-in', pane).value.trim(), priority: 'normal', target_user_id: u.id },
        });
        toast(`تم إرسال الملاحظة إلى ${u.full_name} ✓`);
        $('#us-note-in', pane).value = '';
      } catch (err) { fail(err); } finally { btn.disabled = false; }
    };
  };

  const paintTable = () => {
    const qv = searchQ.trim().toLowerCase();
    const list = qv ? approvedUsers.filter((u) => `${u.full_name} ${u.username} ${u.phone || ''}`.toLowerCase().includes(qv)) : approvedUsers;
    const tb = $('#us-tb', el);
    tb.innerHTML = list.length ? list.map((u) => {
      const emp = empMap.get(u.id);
      const rep = repMap.get(u.id);
      const att = emp?.attendance;
      const ds = emp?.dealStats || { pending: 0, in_progress: 0, completed: 0 };
      const attBadge = !att?.check_in_at ? '<span class="badge warn">لم يحضر</span>' : att.late_minutes > 0 ? `<span class="badge danger">متأخر (${formatDurationAr(att.late_minutes)})</span>` : `<span class="badge ok">حاضر ${fmtTime(att.check_in_at)}</span>`;
      const statusBadge = u.approval_status === 'rejected'
        ? '<span class="badge danger">مرفوض</span>'
        : !u.active ? '<span class="badge warn">موقوف</span>' : '';
      const extraPerms = u.role === 'admin' ? 0 : ['manage_deals', 'manage_establishments', 'manage_products', 'send_announcements', 'view_attendance', 'manage_users'].filter((k) => u.permissions?.[k]).length;
      return `<tr class="clickable ${u.id === selectedUid ? 'row-selected' : ''}" data-sel-u="${u.id}" data-role="${esc(u.role)}">
        <td><b style="color:var(--navy-900)">${esc(u.full_name)}</b> ${statusBadge}${extraPerms ? ` <span class="badge aqua">${extraPerms} صلاحيات إضافية</span>` : ''}<div class="xs muted">@${esc(u.username)}${u.role === 'admin' ? ' · مدير' : ' · اضغط لفتح صفحته وطلباته وأدائه'}</div></td>
        <td>${attBadge}</td>
        <td class="num"><b>${ds.pending + ds.in_progress + ds.completed}</b></td>
        <td>${rep ? '<span class="badge ok">تم الرفع</span>' : '<span class="badge warn">بانتظار</span>'}</td>
        <td><div class="row wrap" style="gap:4px">${u.approval_status !== 'approved' ? `<button type="button" class="btn ok sm" data-approve="${u.id}">✓ اعتماد</button>` : ''}${u.role !== 'admin' ? `<a class="btn sm" href="#/admin/emp/${u.id}" data-open-emp="${u.id}">📂 صفحته وطلباته</a>` : ''}<button type="button" class="btn outline sm" data-eu="${u.id}">تعديل وصلاحيات</button>${u.role !== 'admin' ? `<button type="button" class="iconbtn" data-du="${u.id}" title="حذف الموظف" style="color:var(--danger)">${icon('trash', 'sm')}</button>` : ''}</div></td>
      </tr>`;
    }).join('') : '<tr><td colspan="5" class="muted">لا توجد نتائج مطابقة</td></tr>';

    $$('[data-sel-u]', tb).forEach((tr) => {
      tr.onclick = (e) => {
        if (e.target.closest('[data-eu],[data-du],[data-approve],[data-open-emp],a,button')) return;
        const uid = Number(tr.dataset.selU);
        if (tr.dataset.role !== 'admin') {
          go(`#/admin/emp/${uid}`);
          return;
        }
        selectedUid = uid;
        $$('[data-sel-u]', tb).forEach((r) => r.classList.toggle('row-selected', Number(r.dataset.selU) === selectedUid));
        paintPreview();
      };
    });
    $$('[data-approve]', tb).forEach((b) => {
      b.onclick = async () => {
        b.disabled = true;
        try { await api(`/admin/users/${b.dataset.approve}/approve`, { method: 'POST' }); toast('تمت الموافقة وتفعيل حساب الموظف'); renderUsers(el); } catch (e) { fail(e); b.disabled = false; }
      };
    });
    $$('[data-eu]', tb).forEach((b) => { b.onclick = () => openUser(rows.find((x) => x.id === Number(b.dataset.eu))); });
    $$('[data-du]', tb).forEach((b) => {
      b.onclick = async () => {
        const target = rows.find((x) => x.id === Number(b.dataset.du));
        if (!target) return;
        if (!(await confirmBox(`هل تريد حذف الموظف «${target.full_name}» نهائياً؟ (ستُنقل معاملاته ومنشآته لحساب المدير ولن تضيع البيانات)`, 'حذف الموظف نهائياً', true))) return;
        try { await api(`/admin/users/${target.id}`, { method: 'DELETE' }); toast(`تم حذف حساب ${target.full_name} بنجاح`); renderUsers(el); } catch (e) { fail(e); }
      };
    });
  };

  $('#us-search', el).oninput = (e) => { searchQ = e.target.value; paintTable(); };

  $$('[data-approve]', el).forEach((b) => {
    b.onclick = async () => {
      b.disabled = true;
      try { await api(`/admin/users/${b.dataset.approve}/approve`, { method: 'POST' }); toast('تمت الموافقة وتفعيل حساب الموظف'); renderUsers(el); } catch (e) { fail(e); b.disabled = false; }
    };
  });
  $$('[data-reject]', el).forEach((b) => {
    b.onclick = async () => {
      b.disabled = true;
      try { await api(`/admin/users/${b.dataset.reject}/reject`, { method: 'POST' }); toast('تم رفض الطلب'); renderUsers(el); } catch (e) { fail(e); b.disabled = false; }
    };
  });
  $$('[data-dismiss-reset]', el).forEach((b) => {
    b.onclick = async () => {
      try { await api(`/admin/reset-requests/${b.dataset.dismissReset}/dismiss`, { method: 'POST' }); renderUsers(el); } catch (e) { fail(e); }
    };
  });
  $$('[data-resolve-reset]', el).forEach((b) => {
    b.onclick = () => {
      const r = reqs.resets.find((x) => x.id === Number(b.dataset.resolveReset));
      const gen = () => 'JP' + Math.floor(100000 + Math.random() * 900000);
      sheet({
        title: `كلمة مرور جديدة — ${esc(r.full_name)}`,
        body: `<form class="stack" id="rr-form">
          <div class="field"><label>كلمة المرور الجديدة (6 أحرف فأكثر)</label>
            <div class="row"><input class="input ltr grow" id="rr-pw" required minlength="6" value="${gen()}"><button type="button" class="btn outline sm" id="rr-gen">توليد</button></div>
          </div>
          <button class="btn lg block" type="submit">${icon('check')} حفظ وتعيين</button>
        </form>
        <div id="rr-done" class="hidden stack" style="margin-top:12px">
          <div class="banner info">${icon('check', 'sm')}<span>تم تعيين كلمة المرور بنجاح — أرسلها للموظف الآن:</span></div>
          <div class="row wrap">
            <button class="btn sm grow" id="rr-copy">${icon('copy', 'sm')} نسخ بيانات الدخول</button>
            ${r.phone ? `<a class="btn ok sm grow" id="rr-wa" target="_blank" rel="noopener">${icon('wa', 'sm')} إرسال عبر واتساب</a>` : ''}
          </div>
        </div>`,
        onMount: (sEl) => {
          $('#rr-gen', sEl).onclick = () => { $('#rr-pw', sEl).value = gen(); };
          $('#rr-form', sEl).onsubmit = async (e) => {
            e.preventDefault();
            const pw = $('#rr-pw', sEl).value.trim();
            try {
              await api(`/admin/reset-requests/${r.id}/resolve`, { method: 'POST', body: { password: pw } });
              toast('تم تعيين كلمة المرور الجديدة');
              const msg = `مرحباً ${r.full_name}، تم إعادة تعيين كلمة مرورك في تطبيق جنان برو:\nاسم المستخدم: ${r.username}\nكلمة المرور الجديدة: ${pw}`;
              $('#rr-form', sEl).classList.add('hidden');
              $('#rr-done', sEl).classList.remove('hidden');
              $('#rr-copy', sEl).onclick = () => copyText(msg);
              if ($('#rr-wa', sEl)) $('#rr-wa', sEl).href = waLink(r.phone, msg);
              renderUsers(el);
            } catch (err) { fail(err); }
          };
        },
      });
    };
  });

  const PERM_LIST = [
    ['manage_deals', 'توزيع وإدارة معاملات الفريق', 'توزيع عشوائي، سحب وتحويل، ومتابعة كل المعاملات'],
    ['manage_establishments', 'عرض وإدارة جميع المنشآت', 'الاطلاع على كل المنشآت المسجلة وتصدير Excel'],
    ['manage_products', 'إدارة جهات التمويل والشروط', 'إضافة أو تعديل فوائد وشروط الجهات التمويلية'],
    ['send_announcements', 'إرسال تعاميم ورسائل للفريق', 'إرسال تعاميم عاجلة ورسائل خاصة ومتابعة من اطلع عليها'],
    ['view_attendance', 'الاطلاع على حضور وتقارير الفريق', 'عرض سجل الحضور والانصراف والتقارير اليومية للفريق'],
    ['manage_users', 'إدارة الموظفين واعتماد الحسابات', 'اعتماد الطلبات المعلقة وإضافة أو تعديل الموظفين'],
    ['use_letters', 'استخدام مولّد الخطابات والـ PDF', 'تجهيز وطباعة خطابات طلب التمويل الرسمية'],
    ['use_recommend', 'استخدام أداة الترشيح والحاسبة', 'اختبار أهلية المنشآت وحساب الأقساط'],
    ['add_deals', 'إضافة منشآت ومعاملات جديدة', 'تسجيل منشآت جديدة بمهلة 10 أيام'],
  ];

  const openUser = (u = null) => {
    const p = u?.permissions || { manage_deals: false, manage_establishments: false, manage_products: false, send_announcements: false, view_attendance: false, manage_users: false, use_letters: true, use_recommend: true, add_deals: true };
    sheet({
      title: u ? `تعديل وصلاحيات: ${esc(u.full_name)}` : 'إضافة موظف جديد وتحديد صلاحياته',
      wide: true,
      body: `<form class="stack" id="uf-form">
        <div class="field"><label>الاسم الكامل *</label><input class="input" id="uf-name" required value="${esc(u?.full_name || '')}" placeholder="مثلاً: أحمد العتيبي"></div>
        ${!u ? `<div class="field"><label>اسم المستخدم (إنجليزي بدون مسافات) *</label><input class="input ltr" id="uf-user" required pattern="[a-zA-Z0-9._\\-]{3,32}" placeholder="ahmed"></div>` : ''}
        <div class="form-grid two">
          <div class="field"><label>رقم الجوال</label><input class="input ltr" id="uf-phone" value="${esc(u?.phone || '')}" placeholder="05xxxxxxxx"></div>
          <div class="field"><label>الدور الرئيسي</label>
            <select class="input" id="uf-role"><option value="employee" ${u?.role !== 'admin' ? 'selected' : ''}>موظف (بصلاحيات مخصصة)</option><option value="admin" ${u?.role === 'admin' ? 'selected' : ''}>مدير (كامل الصلاحيات)</option></select>
          </div>
        </div>
        <div class="field"><label>${u ? 'كلمة مرور جديدة (اتركه فارغاً للإبقاء على الحالية)' : 'كلمة المرور (6 أحرف فأكثر) *'}</label>
          <input class="input ltr" id="uf-pass" type="text" ${u ? '' : 'required'} minlength="6" placeholder="••••••">
        </div>
        ${u ? `<div class="toggle-row"><div><div class="t">الحساب نشط ومعتمد</div><div class="d">إيقاف الحساب يمنع تسجيل الدخول فوراً</div></div><label class="switch"><input type="checkbox" id="uf-act" ${u.active ? 'checked' : ''}><span></span></label></div>` : ''}
        <div id="uf-perms-wrap" class="card flat stack ${u?.role === 'admin' ? 'hidden' : ''}" style="gap:8px;background:var(--aqua-50);border:1px solid var(--aqua-200)">
          <div style="font-weight:700;color:var(--navy-900)">🔐 صلاحيات الموظف المخصصة (اختر ما تريد منحه له)</div>
          <div class="stack" style="gap:6px">
            ${PERM_LIST.map(([k, title, desc]) => `
              <label class="toggle-row" style="cursor:pointer;padding:6px 4px">
                <div><div class="t" style="font-size:.88rem">${esc(title)}</div><div class="d">${esc(desc)}</div></div>
                <span class="switch"><input type="checkbox" data-perm="${k}" ${p[k] ? 'checked' : ''}><span></span></span>
              </label>`).join('')}
          </div>
        </div>
        <div class="row wrap" style="gap:8px">
          <button class="btn lg grow" type="submit">${icon('check')} حفظ البيانات والصلاحيات</button>
          ${u && u.role !== 'admin' ? `<button type="button" class="btn danger lg" id="uf-del">${icon('trash', 'sm')} حذف الموظف</button>` : ''}
        </div>
      </form>`,
      onMount: (sEl, close) => {
        $('#uf-role', sEl).onchange = (e) => {
          $('#uf-perms-wrap', sEl).classList.toggle('hidden', e.target.value === 'admin');
        };
        if ($('#uf-del', sEl)) {
          $('#uf-del', sEl).onclick = async () => {
            if (!(await confirmBox(`هل تريد حذف الموظف «${u.full_name}» نهائياً؟ (ستُنقل معاملاته ومنشآته لحساب المدير)`, 'حذف نهائي', true))) return;
            try { await api(`/admin/users/${u.id}`, { method: 'DELETE' }); toast('تم حذف الموظف بنجاح'); close(); renderUsers(el); } catch (err) { fail(err); }
          };
        }
        $('#uf-form', sEl).onsubmit = async (e) => {
          e.preventDefault();
          try {
            const permissions = {};
            $$('[data-perm]', sEl).forEach((cb) => { permissions[cb.dataset.perm] = cb.checked; });
            const body = { full_name: $('#uf-name', sEl).value, phone: $('#uf-phone', sEl).value, role: $('#uf-role', sEl).value, password: $('#uf-pass', sEl).value || undefined, permissions };
            if (u) { body.active = $('#uf-act', sEl).checked; await api(`/admin/users/${u.id}`, { method: 'PUT', body }); }
            else { body.username = $('#uf-user', sEl).value; await api('/admin/users', { method: 'POST', body }); }
            toast(u ? 'تم حفظ التعديلات والصلاحيات ✓' : 'تم إضافة الموظف وصلاحياته بنجاح ✓');
            close(); renderUsers(el);
          } catch (err) { fail(err); }
        };
      },
    });
  };
  $('#us-add', el).onclick = () => openUser(null);
  paintTable();
  paintPreview();
}

export async function renderAttendance(el) {
  setTitle('سجل الحضور والانصراف', 'متابعة وتصدير حضور الموظفين');
  let from = localDate(-6), to = localDate(0);
  const load = async () => {
    const d = await api(`/admin/attendance?from=${from}&to=${to}`);
    el.innerHTML = `<div class="stack">
      <div class="card row wrap">
        <div class="field grow"><label>من</label><input class="input" type="date" id="at-from" value="${d.from}"></div>
        <div class="field grow"><label>إلى</label><input class="input" type="date" id="at-to" value="${d.to}"></div>
        <a class="btn ok sm" style="align-self:flex-end" href="/api/admin/attendance?from=${d.from}&to=${d.to}&format=csv">${icon('download', 'sm')} تصدير Excel (CSV)</a>
      </div>
      <section class="card">
        ${d.rows.length ? `<div class="table-wrap"><table class="t">
          <thead><tr><th>الموظف</th><th>التاريخ</th><th>الحضور</th><th>التأخير</th><th>الانصراف</th><th>انصراف مبكر (خصم)</th><th>الموقع</th></tr></thead>
          <tbody>${d.rows.map((r) => `<tr>
            <td><b>${esc(r.full_name)}</b></td>
            <td>${fmtDate(r.date)}</td>
            <td>${fmtTime(r.check_in_at)}</td>
            <td>${r.late_minutes > 0 ? `<span class="badge danger">${formatDurationAr(r.late_minutes)}</span>` : '<span class="badge ok">في الموعد</span>'}</td>
            <td>${fmtTime(r.check_out_at)}</td>
            <td>${r.early_leave_minutes > 0 ? `<span class="badge warn">${formatDurationAr(r.early_leave_minutes)}</span>` : '—'}</td>
            <td>${esc(r.check_in_office || '—')}</td>
          </tr>`).join('')}</tbody>
        </table></div>` : empty('pin', 'لا توجد سجلات حضور في هذه الفترة')}
      </section>
    </div>`;
    $('#at-from', el).onchange = (e) => { from = e.target.value; load(); };
    $('#at-to', el).onchange = (e) => { to = e.target.value; load(); };
  };
  await load();
}

export async function renderReports(el) {
  setTitle('التقارير اليومية للموظفين', '');
  let date = localDate(0);
  const load = async () => {
    const d = await api(`/admin/reports?date=${date}`);
    el.innerHTML = `<div class="stack">
      <div class="spread">
        <button class="btn ghost sm" id="rp-back">${icon('right', 'sm')} رجوع</button>
        <input class="input" type="date" id="rp-date" value="${d.date}" style="width:auto">
      </div>
      ${d.rows.length ? d.rows.map((r) => `
        <section class="card stack" style="gap:8px">
          <div class="spread"><h3>${esc(r.full_name)}</h3><span class="xs muted">${fmtTime(r.updated_at || r.created_at)}</span></div>
          ${r.done_text ? `<div class="small"><b>ماذا أنجز:</b><div style="white-space:pre-wrap;margin-top:2px">${esc(r.done_text)}</div></div>` : ''}
          ${r.plan_text ? `<div class="small"><b>خطة الغد:</b><div style="white-space:pre-wrap;margin-top:2px">${esc(r.plan_text)}</div></div>` : ''}
          ${r.challenges ? `<div class="small muted"><b>تحديات:</b> ${esc(r.challenges)}</div>` : ''}
        </section>`).join('') : `<div class="card">${empty('file', 'لم يرسل أي موظف تقريره في هذا اليوم')}</div>`}
    </div>`;
    $('#rp-back', el).onclick = () => go('#/admin');
    $('#rp-date', el).onchange = (e) => { date = e.target.value; load(); };
  };
  await load();
}

export async function renderActivity(el) {
  setTitle('سجل النشاط المباشر', 'آخر 150 حركة في التطبيق');
  const { rows } = await api('/admin/activity');
  el.innerHTML = `<div class="stack">
    <button class="btn ghost sm" style="align-self:flex-start" id="ac-back">${icon('right', 'sm')} رجوع</button>
    <section class="card">
      ${rows.length ? `<div class="timeline">${rows.map((a) => `
        <div class="tl"><div class="h"><b>${esc(a.full_name || 'النظام')}</b> — ${esc(a.details || a.action)}</div><div class="m">${fmtDT(a.created_at)}</div></div>`).join('')}</div>` : empty('activity', 'لا يوجد نشاط بعد')}
    </section>
  </div>`;
  $('#ac-back', el).onclick = () => go('#/admin');
}

export async function renderSettings(el) {
  setTitle('إعدادات الموقع والتنبيهات', 'تخصيص المكتب وفترات المتابعة');
  const { settings: s } = await api('/admin/settings');
  let offices = [...(s.offices || [])];

  const paintOffices = () => {
    $('#st-offices', el).innerHTML = offices.length ? offices.map((o, i) => `
      <div class="item">
        <div class="ic grad-aqua">${icon('pin', 'sm')}</div>
        <div class="body">
          <div class="t">${esc(o.name)}</div>
          <div class="s">${o.address ? `${esc(o.address)} · ` : ''}نطاق ${o.radius} متر</div>
        </div>
        <button type="button" class="iconbtn" data-rm-of="${i}">${icon('trash', 'sm')}</button>
      </div>`).join('') : '<p class="small muted">لا توجد مواقع محددة بعد — اضغط "التقاط موقعي الحالي كمكتب" وأنت داخل مقر العمل.</p>';
    $$('[data-rm-of]', el).forEach((b) => { b.onclick = () => { offices.splice(Number(b.dataset.rmOf), 1); paintOffices(); }; });
  };

  el.innerHTML = `<form class="stack" id="st-form">
    <section class="card stack">
      <div class="card-h"><h2>${icon('pin')} مواقع العمل (للحضور والانصراف)</h2></div>
      <div id="st-offices"></div>
      <div class="row wrap">
        <button type="button" class="btn sm" id="st-cap">${icon('pin', 'sm')} التقاط موقعي الحالي كمكتب</button>
        <button type="button" class="btn outline sm" id="st-manual">${icon('plus', 'sm')} إدخال إحداثيات يدوياً</button>
      </div>
      <div class="toggle-row">
        <div><div class="t">إلزام الموظف بتسجيل الحضور قبل البدء</div><div class="d">تظهر شاشة الحضور قبل دخول التطبيق يومياً</div></div>
        <label class="switch"><input type="checkbox" id="st-req" ${s.require_checkin ? 'checked' : ''}><span></span></label>
      </div>
      <div class="toggle-row">
        <div><div class="t">السماح بالحضور عبر شبكة المكتب المحلية (Wi-Fi)</div><div class="d">للتشغيل المحلي بدون دومين — يثبت وجود الموظف داخل المكتب تلقائياً</div></div>
        <label class="switch"><input type="checkbox" id="st-wifi" ${s.allow_local_wifi_checkin !== false ? 'checked' : ''}><span></span></label>
      </div>
      <div class="toggle-row">
        <div><div class="t">إلزام الموظف بتصوير الشاشة لإثبات التواصل (مكالمة / واتساب)</div><div class="d">تحكم خاص بالمدير فقط — يطلب المرشد من الموظف إرفاق لقطة شاشة لتوثيق تواصله</div></div>
        <label class="switch"><input type="checkbox" id="st-proof" ${s.require_contact_proof ? 'checked' : ''}><span></span></label>
      </div>
    </section>

    <section class="card stack">
      <div class="card-h"><h2>${icon('clock')} مواعيد الدوام الرسمي والتأخير والانصراف</h2></div>
      <div class="form-grid two">
        <div class="field"><label>بداية الدوام الرسمي (التأخير بعدها)</label><input class="input ltr" type="time" id="st-start" value="${esc(s.work_start || '08:30')}"></div>
        <div class="field"><label>نهاية الدوام الرسمي (الانصراف المبكر قبلها)</label><input class="input ltr" type="time" id="st-end" value="${esc(s.work_end || '16:30')}"></div>
        <div class="field"><label>فترة السماح بعد بداية الدوام (بالدقائق)</label><input class="input ltr" type="number" id="st-grace" min="0" max="120" value="${Number(s.grace_minutes) || 0}"></div>
      </div>
    </section>

    <section class="card stack">
      <div class="card-h"><h2>${icon('bell')} قواعد تنبيهات المرشد والأهداف</h2></div>
      <div class="form-grid two">
        <div class="field"><label>تنبيه عدم الاتصال بالوسيط (أيام)</label><input class="input ltr" type="number" id="st-br" min="1" max="30" value="${s.broker_followup_days}"></div>
        <div class="field"><label>تنبيه عدم التواصل مع العميل (أيام)</label><input class="input ltr" type="number" id="st-cl" min="1" max="30" value="${s.client_followup_days}"></div>
        <div class="field"><label>تنبيه متابعة العرض المرسل (أيام)</label><input class="input ltr" type="number" id="st-of" min="1" max="30" value="${s.offer_followup_days}"></div>
        <div class="field"><label>هدف التواصل اليومي للموظف</label><input class="input ltr" type="number" id="st-tg" min="1" max="100" value="${s.daily_call_target}"></div>
        <div class="field"><label>هدف جهات الاتصال الجديدة يومياً</label><input class="input ltr" type="number" id="st-nc" min="1" max="50" value="${s.daily_new_contacts_target}"></div>
        <div class="field"><label>تنبيه عرض تمويل جديد بعد استلام التمويل (أيام)</label><input class="input ltr" type="number" id="st-rep" min="1" max="365" value="${s.repeat_financing_days || 90}"></div>
        <div class="field"><label>إعادة التواصل مع المنشآت غير الممولة / غير المكتملة (أيام)</label><input class="input ltr" type="number" id="st-reeng" min="1" max="365" value="${s.reengage_unfunded_days || 60}"></div>
      </div>
    </section>

    <button class="btn lg block" type="submit">${icon('check')} حفظ الإعدادات</button>
  </form>`;

  paintOffices();
  $('#st-cap', el).onclick = async () => {
    try {
      toast('جارٍ تحديد الحي والشارع لموقعك…');
      const loc = await getLocation({ requireCoords: true });
      if (!Number.isFinite(loc.lat) || !Number.isFinite(loc.lng)) throw new Error('تعذر قراءة موقع GPS — جرب الإدخال اليدوي');
      let address = '';
      try {
        const geo = await api(`/geocode/reverse?lat=${loc.lat}&lng=${loc.lng}`);
        address = geo.address || '';
      } catch { /* ignore */ }
      offices.push({
        name: address ? `مقر العمل — ${address.split('،')[0]}` : `المقر الرئيسي ${offices.length ? offices.length + 1 : ''}`.trim(),
        address: address || `${loc.lat.toFixed(4)}, ${loc.lng.toFixed(4)}`,
        lat: loc.lat,
        lng: loc.lng,
        radius: 150,
      });
      paintOffices();
      toast(address ? `تم تحديد الموقع: ${address} — اضغط "حفظ الإعدادات"` : 'تم التقاط الموقع — اضغط "حفظ الإعدادات" لتفعيله');
    } catch (e) { fail(e); }
  };
  $('#st-manual', el).onclick = () => {
    sheet({
      title: 'إضافة موقع عمل يدوياً',
      body: `<form class="stack" id="mo-f">
        <div class="field"><label>اسم الموقع</label><input class="input" id="mo-n" value="المقر الرئيسي" required></div>
        <div class="form-grid two">
          <div class="field"><label>خط العرض (Latitude)</label><input class="input ltr" id="mo-lat" type="number" step="any" required placeholder="24.7136"></div>
          <div class="field"><label>خط الطول (Longitude)</label><input class="input ltr" id="mo-lng" type="number" step="any" required placeholder="46.6753"></div>
        </div>
        <div class="field"><label>نطاق السماح (بالمتر)</label><input class="input ltr" id="mo-r" type="number" value="150" min="30" max="5000"></div>
        <button class="btn block" type="submit">إضافة</button>
      </form>`,
      onMount: (sEl, close) => {
        $('#mo-f', sEl).onsubmit = (e) => {
          e.preventDefault();
          offices.push({ name: $('#mo-n', sEl).value, lat: Number($('#mo-lat', sEl).value), lng: Number($('#mo-lng', sEl).value), radius: Number($('#mo-r', sEl).value) || 150 });
          paintOffices(); close();
        };
      },
    });
  };
  $('#st-form', el).onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('/admin/settings', {
        method: 'PUT',
        body: {
          offices, require_checkin: $('#st-req', el).checked,
          allow_local_wifi_checkin: $('#st-wifi', el).checked,
          require_contact_proof: $('#st-proof', el).checked,
          work_start: $('#st-start', el).value, work_end: $('#st-end', el).value, grace_minutes: $('#st-grace', el).value,
          broker_followup_days: $('#st-br', el).value, client_followup_days: $('#st-cl', el).value,
          offer_followup_days: $('#st-of', el).value, repeat_financing_days: $('#st-rep', el).value,
          reengage_unfunded_days: $('#st-reeng', el).value,
          daily_call_target: $('#st-tg', el).value, daily_new_contacts_target: $('#st-nc', el).value,
        },
      });
      toast('تم حفظ الإعدادات بنجاح');
    } catch (err) { fail(err); }
  };
}

export async function renderAnnouncements(el) {
  setTitle('التعاميم والرسائل الفورية', 'يظهر التعميم فوراً على شاشة الموظف — مع تسجيل أي خصم تلقائياً بالرواتب');
  const [{ rows }, { rows: users }] = await Promise.all([api('/admin/announcements'), api('/admin/users')]);
  const emps = users.filter((u) => u.role === 'employee' && u.active && u.approval_status === 'approved');
  const curMonth = localDate(0).slice(0, 7);

  el.innerHTML = `<div class="stack">
    <form class="card stack" id="an-form">
      <div class="card-h">
        <h2>${icon('bell')} إرسال تعميم فوري جديد</h2>
        <a href="#/admin/deductions" class="btn outline sm">💸 قسم الخصميات والرواتب</a>
      </div>
      <div class="form-grid two">
        <div class="field"><label>المستهدفون</label>
          <select class="input" id="an-target">
            <option value="">جميع الموظفين (${emps.length})</option>
            ${emps.map((u) => `<option value="${u.id}">موظف محدد: ${esc(u.full_name)}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>الأهمية</label>
          <div class="seg" id="an-pri">
            <button type="button" data-v="normal" class="on">تعميم عادي</button>
            <button type="button" data-v="urgent">عاجل ومهم</button>
          </div>
        </div>
      </div>
      <div class="field"><label>عنوان التعميم *</label>
        <input class="input" id="an-title" required placeholder="مثلاً: توجيه عاجل / إشعار خصم مالي">
      </div>
      <div class="field"><label>نص التعميم *</label>
        <textarea class="input" id="an-body" required placeholder="اكتب التعميم أو التوجيه بوضوح… (مثال: تم إرسال نموذج غير مكتمل لذلك تم خصم 200 ريال من أحمد — وسيتم التقاط الخصم تلقائياً)"></textarea>
      </div>

      <!-- ربط الخصم المالي التلقائي بالتعميم -->
      <div class="card" style="background:#fff7f7;border:1.5px solid #fecaca;padding:12px 14px">
        <div class="spread wrap" style="gap:8px;align-items:center">
          <label class="row" style="gap:8px;cursor:pointer;font-weight:800;color:#991b1b">
            <input type="checkbox" id="an-ded-on">
            <span>💸 تسجيل خصم مالي مرتبط بهذا التعميم (يظهر للموظف وفي قسم الخصميات نهاية الشهر)</span>
          </label>
          <span class="xs" id="an-ded-detect" style="color:#b91c1c;font-weight:700"></span>
        </div>
        <div id="an-ded-box" class="form-grid two hidden" style="margin-top:10px;gap:10px">
          <div class="field"><label>الموظف المخصوم منه *</label>
            <select class="input" id="an-ded-user">
              <option value="">— اختر الموظف —</option>
              ${emps.map((u) => `<option value="${u.id}">${esc(u.full_name)}</option>`).join('')}
            </select>
          </div>
          <div class="field"><label>مبلغ الخصم (ريال سعودي) *</label>
            <input type="number" min="1" step="any" class="input ltr" id="an-ded-amt" placeholder="200">
          </div>
          <div class="field"><label>شهر الراتب</label>
            <input type="month" class="input ltr" id="an-ded-month" value="${curMonth}">
          </div>
          <div class="field"><label>سبب الخصم (اتركه فارغاً لاستخدام نص التعميم)</label>
            <input class="input" id="an-ded-reason" placeholder="مثال: إرسال نموذج طلب غير مكتمل البيانات">
          </div>
        </div>
      </div>

      <button class="btn lg block" type="submit" id="an-send">${icon('send')} إرسال الآن</button>
    </form>

    <div class="section-title">التعاميم المرسلة (${rows.length})</div>
    ${rows.length ? rows.map((a) => `
      <section class="card stack" style="gap:8px">
        <div class="spread">
          <div class="row wrap" style="gap:6px">
            <strong>${esc(a.title)}</strong>
            ${a.priority === 'urgent' ? '<span class="badge danger">عاجل</span>' : '<span class="badge aqua">تعميم</span>'}
            <span class="badge ${a.target_user_id ? 'navy' : ''}">${a.target_user_id ? `خاص بـ: ${esc(a.target_name || 'موظف')}` : 'للجميع'}</span>
          </div>
          <button class="iconbtn" data-del-an="${a.id}" title="حذف">${icon('trash', 'sm')}</button>
        </div>
        <p class="small" style="white-space:pre-wrap">${esc(a.body)}</p>
        <div class="spread xs muted">
          <span>${fmtDT(a.created_at)}</span>
          <span class="badge ${a.readers.length >= a.target_count && a.target_count > 0 ? 'ok' : 'warn'}">اطّلع عليه: ${a.readers.length} / ${a.target_count}</span>
        </div>
        <div class="row wrap" style="gap:6px;padding-top:6px;border-top:1px dashed var(--silver-200)">
          ${a.readers.map((r) => `<span class="badge ok">${icon('check', 'sm')} تم الاطلاع · ${esc(r.full_name)} (${fmtTime(r.read_at)})</span>`).join('')}
          ${(a.unread_users || []).map((u) => `<span class="badge danger">⏳ لم يطّلع بعد · ${esc(u.full_name)}</span>`).join('')}
        </div>
      </section>`).join('') : `<div class="card">${empty('bell', 'لم ترسل أي تعميم بعد', 'أرسل أول تعميم وسيظهر فوراً على شاشة الموظفين')}</div>`}
  </div>`;

  let priority = 'normal';
  $$('#an-pri button', el).forEach((b) => { b.onclick = () => { priority = b.dataset.v; $$('#an-pri button', el).forEach((x) => x.classList.toggle('on', x === b)); }; });

  const dedOn = $('#an-ded-on', el);
  const dedBox = $('#an-ded-box', el);
  const dedDetect = $('#an-ded-detect', el);
  const dedUser = $('#an-ded-user', el);
  const dedAmt = $('#an-ded-amt', el);
  dedOn.onchange = () => { dedBox.classList.toggle('hidden', !dedOn.checked); };

  const normAr = (s) => String(s || '').replace(/[٠-٩]/g, (c) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
  const autoDetect = () => {
    const txt = normAr($('#an-body', el).value);
    const m = /(?:خصم|بخصم|حسم|بحسم|غرامه)\s*(?:مبلغ\s*)?(\d+(?:\.\d{1,2})?)/.exec(txt);
    if (m) {
      const amt = Number(m[1]);
      if (amt > 0) {
        if (!dedAmt.value) dedAmt.value = String(amt);
        if (!dedOn.checked) { dedOn.checked = true; dedBox.classList.remove('hidden'); }
        if (!dedUser.value) {
          const targetSel = $('#an-target', el).value;
          if (targetSel) {
            dedUser.value = targetSel;
          } else {
            const found = emps.find((u) => {
              const fn = normAr(u.full_name);
              const first = fn.split(' ')[0];
              return (fn && txt.includes(fn)) || (first && first.length >= 2 && txt.includes(first));
            });
            if (found) dedUser.value = String(found.id);
          }
        }
        const pickedEmp = emps.find((u) => String(u.id) === String(dedUser.value));
        dedDetect.textContent = pickedEmp
          ? `✓ تم التقاط خصم ${dedAmt.value || amt} ريال على (${pickedEmp.full_name}) تلقائياً`
          : `✓ تم التقاط خصم ${dedAmt.value || amt} ريال — اختر الموظف`;
      }
    } else if (!dedOn.checked) {
      dedDetect.textContent = '';
    }
  };
  $('#an-body', el).addEventListener('input', autoDetect);
  $('#an-target', el).addEventListener('change', () => {
    if ($('#an-target', el).value && !dedUser.value) dedUser.value = $('#an-target', el).value;
  });

  $('#an-form', el).onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('#an-send', el); btn.disabled = true;
    try {
      const payload = {
        title: $('#an-title', el).value,
        body: $('#an-body', el).value,
        priority,
        target_user_id: $('#an-target', el).value || null,
        deduction_enabled: dedOn.checked,
      };
      if (dedOn.checked) {
        payload.deduction_user_id = dedUser.value ? Number(dedUser.value) : null;
        payload.deduction_amount = Number(dedAmt.value) || 0;
        payload.deduction_month = $('#an-ded-month', el).value || curMonth;
        payload.deduction_reason = $('#an-ded-reason', el).value.trim() || $('#an-body', el).value.trim();
      }
      const res = await api('/admin/announcements', { method: 'POST', body: payload });
      if (res.deduction) {
        toast(`تم إرسال التعميم وتسجيل خصم ${res.deduction.amount} ريال على ${res.deduction.employee_name} فوراً ✓`);
      } else {
        toast('تم إرسال التعميم فوراً');
      }
      renderAnnouncements(el);
    } catch (err) { fail(err); btn.disabled = false; }
  };
  $$('[data-del-an]', el).forEach((b) => {
    b.onclick = async () => {
      try { await api(`/admin/announcements/${b.dataset.delAn}`, { method: 'DELETE' }); toast('تم حذف التعميم'); renderAnnouncements(el); } catch (err) { fail(err); }
    };
  });
}

export async function renderEstablishments(el) {
  setTitle('إدارة المنشآت المسجلة والشركات والعملاء', 'قاعدة بيانات المنشآت، بحث متقدم، وتوزيع العملاء على الموظفين');
  let qStr = '';
  let empId = '';
  let srcFilter = 'all';
  let selectedId = null;
  const srcLabel = { contact: 'جهات الاتصال', deal: 'المعاملات', recommend: 'أداة الترشيح' };

  const load = async () => {
    const qs = new URLSearchParams();
    if (qStr.trim()) qs.set('q', qStr.trim());
    if (empId) qs.set('employee', empId);
    const d = await api(`/admin/establishments${qs.toString() ? '?' + qs : ''}`);
    const csvQs = new URLSearchParams(qs); csvQs.set('format', 'csv');
    const allRows = d.rows || [];
    const emps = d.employees || [];
    const monthPrefix = localDate(0).slice(0, 7);
    const withDeal = allRows.filter((r) => r.deal_id || r.source === 'deal').length;
    const thisMonth = allRows.filter((r) => String(r.created_at || '').startsWith(monthPrefix)).length;
    const incompleteCount = allRows.filter((r) => r.incomplete_reason).length;

    const rows = allRows.filter((r) => {
      if (srcFilter === 'incomplete') return Boolean(r.incomplete_reason || r.linked_deal?.funding_stage === 'missing_docs');
      if (srcFilter !== 'all') return r.source === srcFilter;
      return true;
    });
    if (rows.length && !rows.some((x) => x.id === selectedId)) selectedId = rows[0].id;

    el.innerHTML = `<div class="stack adm-exec">
      <div class="usr-kpi-grid">
        <div class="adm-kpi"><div class="adm-kpi-ic kpi-est">${icon('briefcase')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">إجمالي المنشآت المسجلة</div><div class="adm-kpi-v"><b class="num">${allRows.length}</b> منشأة</div><div class="adm-kpi-s">كل منشأة يسجلها الموظفون تلقائياً</div></div></div>
        <div class="adm-kpi"><div class="adm-kpi-ic kpi-deals">${icon('chart')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">المنشآت النشطة تمويلياً</div><div class="adm-kpi-v"><b class="num">${withDeal}</b> منشأة</div><div class="adm-kpi-s">طلبات تمويل جارية ومكتملة</div></div></div>
        <div class="adm-kpi"><div class="adm-kpi-ic kpi-att">${icon('users')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">مضافة هذا الشهر</div><div class="adm-kpi-v"><b class="num">${thisMonth}</b> منشأة جديدة</div><div class="adm-kpi-s">نمو مستمر في قاعدة العملاء</div></div></div>
        <a href="/api/admin/establishments?${csvQs}" class="adm-kpi"><div class="adm-kpi-ic kpi-banks">${icon('download')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">تصدير Excel (CSV)</div><div class="adm-kpi-v"><b>جاهز للتحميل</b></div><div class="adm-kpi-s">تصدير تقارير البيانات متاح</div></div></a>
        <div class="adm-kpi"><div class="adm-kpi-ic kpi-deals">${icon('alert')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">بها نواقص / متابعة</div><div class="adm-kpi-v"><b class="num" style="color:${incompleteCount ? 'var(--warn)' : 'var(--ok)'}">${incompleteCount}</b> منشأة</div><div class="adm-kpi-s">بانتظار الاستكمال أو الإسناد</div></div></div>
      </div>

      <section class="split-layout">
        <div class="split-main card stack" style="gap:12px">
          <div class="spread wrap" style="gap:8px">
            <h3>${icon('briefcase')} دليل المنشآت والشركات المسجلة (${rows.length})</h3>
            <div class="row wrap" style="gap:6px">
              <button class="btn outline sm" id="es-copy">${icon('copy', 'sm')} نسخ الأرقام</button>
              <a class="adm-op-btn" style="width:auto" href="/api/admin/establishments?${csvQs}">⬇ تصدير Excel</a>
            </div>
          </div>
          <div class="seg" id="es-tabs">
            <button data-s="all" class="${srcFilter === 'all' ? 'on' : ''}">الكل (${allRows.length})</button>
            <button data-s="deal" class="${srcFilter === 'deal' ? 'on' : ''}">المعاملات (${allRows.filter((r) => r.source === 'deal').length})</button>
            <button data-s="contact" class="${srcFilter === 'contact' ? 'on' : ''}">جهات الاتصال (${allRows.filter((r) => r.source === 'contact').length})</button>
            <button data-s="recommend" class="${srcFilter === 'recommend' ? 'on' : ''}">الترشيح (${allRows.filter((r) => r.source === 'recommend').length})</button>
            <button data-s="incomplete" class="${srcFilter === 'incomplete' ? 'on' : ''}">نواقص (${allRows.filter((r) => r.incomplete_reason || r.linked_deal?.funding_stage === 'missing_docs').length})</button>
          </div>
          <div class="adm-pop-toolbar">
            <input class="pl-inp adm-pop-search" id="es-q" value="${esc(qStr)}" placeholder="🔍 بحث باسم المنشأة، العميل، الجوال، أو سبب عدم الإكمال…">
            <select class="pl-inp adm-pop-search" id="es-emp" style="width:auto;min-width:165px">
              <option value="">كل الموظفين</option>
              ${emps.map((u) => `<option value="${u.id}" ${String(u.id) === String(empId) ? 'selected' : ''}>${esc(u.full_name)}</option>`).join('')}
            </select>
          </div>
          ${rows.length ? `<div class="table-wrap"><table class="t">
            <thead><tr><th>المنشأة</th><th>رقم الجوال</th><th>الموظف</th><th>الحالة</th></tr></thead>
            <tbody id="es-tb">${rows.map((r) => {
              const ld = r.linked_deal;
              const stMap = {
                submitted: { lbl: '🔵 تم التقديم', bg: '#dbeafe', fg: '#1d4ed8', bd: '#93c5fd' },
                received: { lbl: '🟣 تم الاستلام', bg: '#ede9fe', fg: '#6d28d9', bd: '#c4b5fd' },
                missing_docs: { lbl: '🟡 نواقص', bg: '#fef3c7', fg: '#b45309', bd: '#fcd34d' },
                approved: { lbl: '🟢 موافقة', bg: '#dcfce7', fg: '#15803d', bd: '#86efac' },
                funded: { lbl: '🏦 تم التمويل', bg: '#0d9488', fg: '#ffffff', bd: '#0f766e' },
                disbursed: { lbl: '💵 استلم التمويل $', bg: '#059669', fg: '#ffffff', bd: '#047857' },
                transferred: { lbl: '💸 تم التحويل', bg: '#047857', fg: '#ffffff', bd: '#065f46' },
                rejected: { lbl: '🔴 مرفوض', bg: '#fee2e2', fg: '#b91c1c', bd: '#fca5a5' },
                cancelled: { lbl: '⚫ كنسل', bg: '#334155', fg: '#ffffff', bd: '#1e293b' },
              };
              const sm = ld?.funding_stage ? stMap[ld.funding_stage] : null;
              const amtTxt = sm && ['approved', 'funded', 'disbursed', 'transferred'].includes(ld.funding_stage) && ld.approved_amount ? ` · ${Number(ld.approved_amount).toLocaleString('en-US')} ر.س` : '';
              const badgeHtml = sm
                ? `<span class="badge" style="background:${sm.bg};color:${sm.fg};border:1px solid ${sm.bd};font-weight:800">${sm.lbl}${amtTxt}</span>`
                : r.incomplete_reason
                  ? `<span class="badge warn">${esc(r.incomplete_reason.slice(0, 22))}</span>`
                  : '<span class="badge ok">مسجلة</span>';
              return `<tr class="clickable ${r.id === selectedId ? 'row-selected' : ''}" data-sel-es="${r.id}">
                <td><b>${esc(r.name)}</b><div class="xs muted">${esc(r.city || r.owner_name || srcLabel[r.source] || '')}${ld?.files_count ? ` · 📎 ${ld.files_count} ملف` : ''}</div></td>
                <td class="ltr">${r.phone ? esc(r.phone) : '—'}</td>
                <td class="small">${esc(ld?.assigned_name || r.registered_by_name || '—')}</td>
                <td>${badgeHtml}</td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>` : empty('briefcase', 'لا توجد منشآت مسجلة مطابقة', 'فور تسجيل أي موظف لمنشأة جديدة ستظهر هنا مباشرة بالاسم والجوال')}
        </div>

        <aside class="split-detail stack" id="es-detail-col" style="gap:12px"></aside>
      </section>
    </div>`;

    const ES_STAGES = [
      { key: 'submitted', label: 'تم التقديم', emoji: '🔵', bg: '#dbeafe', fg: '#1d4ed8', bd: '#93c5fd' },
      { key: 'received', label: 'تم الاستلام', emoji: '🟣', bg: '#ede9fe', fg: '#6d28d9', bd: '#c4b5fd' },
      { key: 'missing_docs', label: 'نواقص', emoji: '🟡', bg: '#fef3c7', fg: '#b45309', bd: '#fcd34d' },
      { key: 'approved', label: 'مكتمل / موافقة', emoji: '🟢', bg: '#dcfce7', fg: '#15803d', bd: '#86efac' },
      { key: 'funded', label: 'تم التمويل', emoji: '🏦', bg: '#0d9488', fg: '#ffffff', bd: '#0f766e' },
      { key: 'disbursed', label: 'استلم التمويل $', emoji: '💵', bg: '#059669', fg: '#ffffff', bd: '#047857' },
      { key: 'transferred', label: 'تم التحويل', emoji: '💸', bg: '#047857', fg: '#ffffff', bd: '#065f46' },
      { key: 'rejected', label: 'مرفوض', emoji: '🔴', bg: '#fee2e2', fg: '#b91c1c', bd: '#fca5a5' },
      { key: 'cancelled', label: 'كنسل', emoji: '⚫', bg: '#334155', fg: '#ffffff', bd: '#1e293b' },
    ];
    const ES_AMT_STAGES = ['approved', 'funded', 'disbursed', 'transferred'];
    const QUICK_DOCS = ['السجل التجاري', 'الهوية الوطنية', 'كشف حساب 12 شهر', 'الإقرارات الضريبية', 'شهادة الزكاة', 'شهادة التأمينات', 'عقد الإيجار', 'رخصة بلدي'];

    const paintDetail = () => {
      const col = $('#es-detail-col', el);
      const r = rows.find((x) => x.id === selectedId) || rows[0];
      if (!r) {
        col.innerHTML = `<div class="card">${empty('briefcase', 'اختر منشأة من الجدول', 'ستظهر هنا تفاصيل المنشأة وطلباتها مع أيقونات الموافقة والرفض والنواقص والمستندات.')}</div>`;
        return;
      }
      const ld = r.linked_deal;
      const activeStage = ld?.funding_stage || '';
      const activeStObj = ES_STAGES.find((s) => s.key === activeStage);
      const empName = ld?.assigned_name || r.registered_by_name || '—';
      const filesList = ld?.files || [];
      col.innerHTML = `
        <div class="card stack" style="gap:12px">
          <div class="spread wrap" style="gap:8px">
            <div>
              <div class="xs muted">#EST-${r.id} · ${esc(srcLabel[r.source] || r.source)}${ld ? ` · معاملة #TRX-${ld.id}` : ''}</div>
              <h3 style="margin-top:2px">${esc(r.name)}</h3>
            </div>
            ${activeStObj
              ? `<span class="badge" style="background:${activeStObj.bg};color:${activeStObj.fg};border:1px solid ${activeStObj.bd};font-weight:800">${activeStObj.emoji} ${activeStObj.label}${ES_AMT_STAGES.includes(activeStage) && ld?.approved_amount ? ` · ${Number(ld.approved_amount).toLocaleString('en-US')} ر.س` : ''}</span>`
              : r.incomplete_reason ? '<span class="badge warn">نواقص</span>' : '<span class="badge ok">مسجلة</span>'}
          </div>
          <div class="adm-pop-grid2">
            <div class="adm-pop-stat"><span>المالك / المسؤول</span><b>${esc(r.owner_name || '—')}</b></div>
            <div class="adm-pop-stat"><span>المدينة</span><b>${esc(r.city || '—')}</b></div>
            <div class="adm-pop-stat"><span>رقم الجوال</span><b class="ltr">${esc(r.phone || '—')}</b></div>
            <div class="adm-pop-stat"><span>الموظف المسؤول</span><b>${esc(empName)}</b></div>
          </div>

          <div class="card flat stack" style="gap:8px;background:#f8fafc;border:1.5px solid #cbd5e1;padding:10px" id="es-stage-box">
            <div class="spread wrap" style="gap:6px">
              <strong class="small" style="color:var(--navy-900)">🎯 تسجيل حالة الطلب وإرسالها لـ «${esc(empName)}» فوراً</strong>
              ${activeStage ? `<button type="button" class="btn outline sm" id="es-stage-reset">↩️ إرجاع لقيد التجهيز</button>` : ''}
            </div>
            <div class="row wrap" style="gap:6px">
              ${ES_STAGES.map((s) => {
                const on = activeStage === s.key;
                const onBg = s.fg === '#ffffff' ? s.bg : s.fg;
                return `<button type="button" class="btn sm" data-es-stage="${s.key}" style="background:${on ? onBg : s.bg};color:${on ? '#fff' : s.fg};border:1.5px solid ${s.bd};font-weight:800;box-shadow:${on ? '0 0 0 3px rgba(15,23,42,.35)' : 'none'}">${s.emoji} ${s.label}</button>`;
              }).join('')}
            </div>
            <div>
              <div class="xs muted" style="margin-bottom:4px">📎 اختر المستند المطلوب للنواقص (بضغطة زر):</div>
              <div class="row wrap" style="gap:5px">
                ${QUICK_DOCS.map((doc) => `<button type="button" class="btn outline sm" data-es-doc="${esc(doc)}" style="padding:4px 8px;font-size:.74rem">+ ${esc(doc)}</button>`).join('')}
              </div>
            </div>
            <div class="stack" style="gap:6px">
              <input class="input ltr" type="number" id="es-stage-amt" placeholder="مبلغ التمويل (ر.س) — عند الموافقة / التمويل / التحويل" value="${esc(ld?.approved_amount ?? '')}">
              <input class="input ltr" type="number" id="es-stage-comm" placeholder="عمولة الموظف (ر.س) — اختياري" value="${esc(ld?.commission_amount ?? '')}">
              <input class="input" id="es-stage-note" placeholder="المستند المطلوب أو الملاحظة للموظف (تصل باسم «${esc(r.name)}» فوراً)" value="${esc(ld?.funding_stage_note || r.incomplete_reason || '')}">
              <button type="button" class="btn outline sm" id="es-note-only" style="justify-content:center">📝 إرسال الملاحظة للموظف فقط (بدون تغيير الحالة)</button>
            </div>
          </div>

          <div class="card flat stack" style="gap:8px;background:#fff;border:1px solid #e2e8f0;padding:10px">
            <div class="spread wrap" style="gap:6px">
              <strong class="small">📂 مستندات المنشأة (${filesList.length})</strong>
              <div class="row wrap" style="gap:6px">
                ${ld && filesList.length ? `<a class="btn outline sm" href="/api/deals/${ld.id}/zip" target="_blank" rel="noopener">📦 تحميل ZIP</a>` : ''}
                <label class="btn ok sm" style="cursor:pointer">
                  📤 رفع مستند من هنا
                  <input type="file" id="es-upload-file" class="hidden" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt,.zip">
                </label>
              </div>
            </div>
            ${filesList.length ? `<div class="stack" style="gap:5px;max-height:180px;overflow-y:auto">
              ${filesList.map((f) => `<div class="spread" style="gap:6px;padding:6px 8px;background:#f8fafc;border-radius:8px;font-size:.8rem">
                <a href="/api/deal-files/${f.id}" target="_blank" rel="noopener" style="font-weight:600;color:var(--navy-900);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">📄 ${esc(f.original_name)}</a>
                <span class="xs muted" style="flex-shrink:0">${fmtDT(f.created_at)}</span>
              </div>`).join('')}
            </div>` : `<div class="xs muted">لم تُرفع مستندات بعد — يمكنك أو الموظف رفع المستندات من هنا أو من صفحة المعاملة.</div>`}
          </div>

          <div class="xs muted">تاريخ التسجيل: ${fmtDT(r.created_at)}</div>
          <div class="row wrap" style="gap:6px">
            ${r.phone ? `<a class="btn outline sm grow" href="${telLink(r.phone)}">📞 اتصال</a>` : ''}
            ${r.phone ? `<a class="btn ok sm grow" target="_blank" rel="noopener" href="${waLink(r.phone)}">💬 واتساب</a>` : ''}
            ${r.deal_id ? `<a class="btn sm grow" href="#/deal/${r.deal_id}">📂 فتح صفحة المعاملة</a>` : r.contact_id ? `<a class="btn sm grow" href="#/contact/${r.contact_id}">📂 فتح الملف</a>` : ''}
            <button type="button" class="btn ghost sm" style="color:var(--danger)" id="es-del-one">${icon('trash', 'sm')}</button>
          </div>
        </div>

        <div class="card stack" style="gap:10px">
          <div class="card-h" style="margin-bottom:0"><h3>إسناد وتوزيع المنشأة لموظف مسؤول</h3></div>
          <form class="stack" id="es-assign-form" style="gap:9px">
            <div class="pl-field">
              <label class="pl-flabel">اختر الموظف المسؤول عن المتابعة</label>
              <select class="pl-inp adm-pop-search" id="es-assign-emp" required>
                <option value="">— اختر موظفاً —</option>
                ${emps.map((u) => `<option value="${u.id}" ${String(u.id) === String(ld?.assigned_to || r.registered_by) ? 'selected' : ''}>${esc(u.full_name)}</option>`).join('')}
              </select>
            </div>
            <input class="pl-inp adm-pop-search" id="es-assign-note" placeholder="ملاحظة للموظف (اختياري): مثلاً استكمال الأوراق والتواصل اليوم…">
            <button type="submit" class="pl-submit-btn" id="es-assign-btn">👥 حفظ وإسناد المنشأة للموظف</button>
            <div class="pl-sec-note">💡 سيتم إشعار الموظف فوراً بالمنشأة المسندة إليه عبر حسابه</div>
          </form>
        </div>`;

      const ensureDealId = async () => {
        if (r.deal_id) return r.deal_id;
        const res = await api(`/admin/establishments/${r.id}/ensure-deal`, {
          method: 'POST',
          body: { assigned_to: r.registered_by || null },
        });
        r.deal_id = res.deal_id;
        return res.deal_id;
      };

      $$('[data-es-doc]', col).forEach((b) => {
        b.onclick = () => {
          const inp = $('#es-stage-note', col);
          const doc = b.dataset.esDoc;
          const cur = inp.value.trim();
          if (!cur.includes(doc)) inp.value = cur ? `${cur}، ${doc}` : doc;
          inp.focus();
        };
      });

      $$('[data-es-stage]', col).forEach((btn) => {
        btn.onclick = async () => {
          const stage = btn.dataset.esStage;
          const stObj = ES_STAGES.find((x) => x.key === stage);
          const note = $('#es-stage-note', col)?.value.trim() || '';
          const amount = $('#es-stage-amt', col)?.value.trim() || '';
          const commission = $('#es-stage-comm', col)?.value.trim() || '';
          if (stage === 'missing_docs' && !note) {
            toast('اختر المستند المطلوب أو اكتب النواقص أولاً ثم اضغط «🟡 نواقص»', 'err');
            $('#es-stage-note', col)?.focus();
            return;
          }
          if (!(await confirmBox(`هل تريد تأكيد تسجيل حالة طلب «${r.name}» إلى «${stObj?.emoji} ${stObj?.label}» وإرسال إشعار فوري إلى ${empName}؟`, `تأكيد: ${stObj?.label}`))) return;
          btn.disabled = true;
          try {
            const dealId = await ensureDealId();
            await api(`/admin/deals/${dealId}/funding-stage`, {
              method: 'POST',
              body: {
                stage,
                amount: ES_AMT_STAGES.includes(stage) && amount ? Number(amount) : undefined,
                commission: ES_AMT_STAGES.includes(stage) && commission ? Number(commission) : undefined,
                note,
              },
            });
            toast(`تم تحديث حالة «${r.name}» إلى ${stObj?.emoji} ${stObj?.label} وإشعار ${empName} فوراً ✓`);
            load();
          } catch (err) {
            fail(err);
            btn.disabled = false;
          }
        };
      });

      if ($('#es-note-only', col)) {
        $('#es-note-only', col).onclick = async () => {
          const note = $('#es-stage-note', col)?.value.trim() || '';
          if (!note) { toast('اكتب الملاحظة أو المستند المطلوب أولاً', 'err'); $('#es-stage-note', col)?.focus(); return; }
          const btn = $('#es-note-only', col); btn.disabled = true;
          try {
            const dealId = await ensureDealId();
            await api(`/admin/deals/${dealId}/funding-stage`, { method: 'POST', body: { stage: 'note_only', note } });
            toast(`📝 تم إرسال الملاحظة باسم «${r.name}» إلى ${empName} دون تغيير الحالة ✓`);
            load();
          } catch (err) { fail(err); } finally { btn.disabled = false; }
        };
      }

      if ($('#es-stage-reset', col)) {
        $('#es-stage-reset', col).onclick = async () => {
          if (!(await confirmBox(`إرجاع طلب «${r.name}» إلى قيد التجهيز وإزالة شارة الحالة؟`, 'إرجاع لقيد التجهيز'))) return;
          try {
            const dealId = await ensureDealId();
            await api(`/admin/deals/${dealId}/funding-stage`, { method: 'POST', body: { stage: 'reset' } });
            toast(`↩️ تم إرجاع «${r.name}» إلى قيد التجهيز ✓`);
            load();
          } catch (err) { fail(err); }
        };
      }

      if ($('#es-upload-file', col)) {
        $('#es-upload-file', col).onchange = async (e) => {
          const files = [...(e.target.files || [])];
          if (!files.length) return;
          try {
            const dealId = await ensureDealId();
            let ok = 0;
            for (const f of files) {
              if (f.size > 10 * 1024 * 1024) { toast(`"${f.name}" أكبر من 10 ميجابايت`, 'err'); continue; }
              const dataUrl = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(f); });
              await api(`/deals/${dealId}/files`, { method: 'POST', body: { name: f.name, mime: f.type, data: dataUrl } });
              ok++;
            }
            e.target.value = '';
            if (ok) { toast(`✅ تم رفع (${ok}) مستند لملف «${r.name}» بنجاح`); load(); }
          } catch (err) { fail(err); }
        };
      }

      $('#es-del-one', col).onclick = async () => {
        if (!await confirmBox(`حذف "${r.name}" من كشف المنشآت؟`, 'حذف', true)) return;
        try { await api(`/admin/establishments/${r.id}`, { method: 'DELETE' }); toast('تم حذف المنشأة'); load(); } catch (err) { fail(err); }
      };
      $('#es-assign-form', col).onsubmit = async (e) => {
        e.preventDefault();
        const uid = Number($('#es-assign-emp', col).value);
        if (!uid) return toast('اختر موظفاً أولاً', 'err');
        const empObj = emps.find((x) => x.id === uid);
        const btn = $('#es-assign-btn', col); btn.disabled = true;
        try {
          const note = $('#es-assign-note', col).value.trim();
          await api('/admin/announcements', {
            method: 'POST',
            body: {
              title: `إسناد متابعة منشأة: ${r.name}`,
              body: `📌 اسم الطلب / المنشأة: «${r.name}»\nتم إسناد متابعة المنشأة "${r.name}"${r.phone ? ' (جوال: ' + r.phone + ')' : ''}${r.city ? ' — ' + r.city : ''} إليك.${note ? '\n📣 ملاحظة المدير: ' + note : ''}`,
              priority: 'urgent',
              target_user_id: uid,
            },
          });
          toast(`تم إسناد المنشأة وإشعار ${empObj?.full_name || 'الموظف'} فوراً ✓`);
          $('#es-assign-note', col).value = '';
        } catch (err) { fail(err); } finally { btn.disabled = false; }
      };
    };

    paintDetail();

    $$('[data-sel-es]', el).forEach((tr) => {
      tr.onclick = () => {
        selectedId = Number(tr.dataset.selEs);
        $$('[data-sel-es]', el).forEach((x) => x.classList.toggle('row-selected', Number(x.dataset.selEs) === selectedId));
        paintDetail();
      };
    });
    $$('#es-tabs button', el).forEach((b) => {
      b.onclick = () => { srcFilter = b.dataset.s; load(); };
    });
    $('#es-copy', el).onclick = () => {
      if (!rows.length) return toast('لا توجد بيانات للنسخ', 'err');
      const txt = rows.map((r, i) => `${i + 1}. ${r.name}${r.phone ? ' — ' + r.phone : ''}${r.incomplete_reason ? ' (' + r.incomplete_reason + ')' : ''}`).join('\n');
      copyText(txt);
      toast('تم نسخ الأسماء والأرقام ✓');
    };
    let tmr;
    $('#es-q', el).oninput = (e) => { qStr = e.target.value; clearTimeout(tmr); tmr = setTimeout(load, 260); };
    $('#es-emp', el).onchange = (e) => { empId = e.target.value; load(); };
  };
  await load();
}

// ---------- تزويد الموظفين بأرقام العملاء والوسطاء (من صور / نصوص) ومتابعة التواصل ----------
export async function renderAdminLeads(el) {
  setTitle('تزويد عملاء ووسطاء', 'إرفاق صور أرقام العملاء أو الوسطاء وإرسالها فوراً للموظفين ومتابعة من تواصل ومن لم يتواصل');

  let leadType = 'client'; // 'client' | 'broker'
  let extracted = []; // [{ checked, name, phone, company, notes }]
  let previews = []; // [dataUrl]
  let filterType = 'all';
  let filterStatus = 'all';
  let filterEmp = '';
  let searchQ = '';
  let cached = null;

  const toWestern = (s) => String(s || '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  const normPhone = (raw) => {
    const d = toWestern(raw).replace(/[^\d]/g, '');
    if (!d) return '';
    if (/^9665\d{8}$/.test(d)) return '0' + d.slice(3);
    if (/^009665\d{8}$/.test(d)) return '0' + d.slice(5);
    if (/^5\d{8}$/.test(d)) return '0' + d;
    return d;
  };
  const parseLinesToLeads = (rawText) => {
    const lines = toWestern(rawText).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const out = [];
    const seen = new Set();
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const matches = line.match(/(?:\+?966|00966|0)?\s*5[\d\s\-]{7,10}\d/g) || [];
      if (matches.length) {
        for (const m of matches) {
          const phone = normPhone(m);
          if (!/^05\d{8}$/.test(phone) || seen.has(phone)) continue;
          seen.add(phone);
          let name = line.replace(m, '').replace(/[|\-:،,•●▪︎()\[\]]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
          if (!name && i > 0 && !/(?:\+?966|0)?5\d{8}/.test(lines[i - 1])) {
            name = lines[i - 1].replace(/[|\-:،,•●▪︎]+/g, ' ').trim();
          }
          out.push({ checked: true, name: name || (leadType === 'broker' ? 'وسيط جديد' : 'عميل جديد'), phone, company: '', notes: '' });
        }
      }
    }
    return out;
  };
  const loadTesseract = () => new Promise((resolve, reject) => {
    if (window.Tesseract) return resolve(window.Tesseract);
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    s.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('تعذر تحميل قارئ الصور')));
    s.onerror = () => reject(new Error('تعذر تحميل قارئ الصور'));
    document.head.appendChild(s);
  });

  const paintShell = async () => {
    cached = await api('/admin/leads');
    const { summary: s, byEmployee, employees, rows } = cached;

    el.innerHTML = `<div class="stack" style="gap:14px">
      <div class="grid three" style="grid-template-columns:repeat(auto-fit,minmax(145px,1fr))">
        <div class="kpi"><span class="l">إجمالي المزوّد</span><b class="v num">${s.total}</b><span class="xs muted">${s.clients} عميل · ${s.brokers} وسيط</span></div>
        <div class="kpi"><span class="l">تم التواصل معهم ✓</span><b class="v num" style="color:var(--ok)">${s.contacted}</b><span class="xs muted">نسبة الإنجاز: ${s.contactRate}%</span></div>
        <div class="kpi"><span class="l">لم يُتواصل معهم بعد ⏳</span><b class="v num" style="color:${s.notContacted ? 'var(--danger)' : 'var(--ok)'}">${s.notContacted}</b><span class="xs muted">بانتظار اتصال الموظف</span></div>
      </div>

      <section class="card stack" style="gap:12px">
        <div class="card-h">
          <h2>${icon('phone')} 1. إرفاق صورة أرقام عملاء أو وسطاء وإرسالها للموظف فوراً</h2>
          <span class="badge aqua">تحميل تلقائي للاسم والجوال</span>
        </div>

        <div class="seg" id="ld-kind-seg">
          <button type="button" data-k="client" class="${leadType === 'client' ? 'on' : ''}">👤 خانة أرقام العملاء</button>
          <button type="button" data-k="broker" class="${leadType === 'broker' ? 'on' : ''}">🤝 خانة أرقام الوسطاء</button>
        </div>

        <div class="form-grid two">
          <div class="field">
            <label>إرسال إلى الموظف</label>
            <select class="input" id="ld-target">
              <option value="fair">توزيع عادل تلقائي على جميع الموظفين النشطين (${employees.length})</option>
              ${employees.map((u) => `<option value="${u.id}">${esc(u.full_name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>عنوان الدفعة (اختياري — للتتبع)</label>
            <input class="input" id="ld-title" placeholder="مثلاً: دفعة عملاء الرياض اليوم / وسطاء جدد">
          </div>
        </div>

        <div class="row wrap" style="gap:8px;align-items:center">
          <label class="btn lg" style="cursor:pointer">
            ${icon('spark', 'sm')} 📷 إرفاق صورة (أو عدة صور) تحتوي على الأسماء والأرقام
            <input type="file" id="ld-img-in" class="hidden" accept="image/*" multiple>
          </label>
          <button type="button" class="btn outline" id="ld-toggle-txt">${icon('edit', 'sm')} أو لصق قائمة نصية</button>
          <button type="button" class="btn ghost" id="ld-add-manual">${icon('plus', 'sm')} إضافة رقم يدوياً</button>
        </div>

        <div id="ld-ocr-status" class="small muted"></div>
        <div id="ld-thumbs" class="row wrap" style="gap:8px"></div>

        <div id="ld-txt-box" class="card flat stack hidden" style="gap:8px;background:var(--silver-50)">
          <div class="field"><label>الصق الأسماء والأرقام (كل سطر: الاسم + رقم الجوال)</label>
            <textarea class="input" id="ld-txt-in" style="min-height:100px" placeholder="خالد العتيبي 0551234567&#10;أبو فهد وسيط 0509876543"></textarea>
          </div>
          <button type="button" class="btn sm" id="ld-parse-txt" style="align-self:flex-start">${icon('check', 'sm')} استخراج الأرقام إلى الجدول</button>
        </div>

        <div id="ld-review-wrap" class="stack ${extracted.length ? '' : 'hidden'}" style="gap:10px">
          <div class="spread wrap" style="gap:8px">
            <strong id="ld-review-title">الأرقام الجاهزة للإرسال (${extracted.length})</strong>
            <button type="button" class="btn ghost sm" id="ld-clear-all" style="color:var(--danger)">مسح القائمة</button>
          </div>
          <div class="table-wrap">
            <table class="t">
              <thead><tr><th style="width:36px">✓</th><th>الاسم</th><th>رقم الجوال</th><th>المنشأة / ملاحظة</th><th style="width:42px"></th></tr></thead>
              <tbody id="ld-review-body"></tbody>
            </table>
          </div>
          <button type="button" class="btn ok lg block" id="ld-send-btn">${icon('send', 'sm')} إرسال وحفظ فوري في حساب الموظف الآن</button>
        </div>
      </section>

      <section class="card stack" style="gap:12px">
        <div class="card-h">
          <h2>${icon('chart')} 2. متابعة التواصل — من تواصل معهم الموظف ومن لم يتواصل بعد</h2>
          <button type="button" class="btn ghost sm" id="ld-refresh">تحديث</button>
        </div>

        ${byEmployee.length ? `<div class="row wrap" style="gap:8px">
          ${byEmployee.map((e) => `<button type="button" class="card flat" data-emp-pill="${e.id}" style="padding:8px 12px;cursor:pointer;text-align:right;border:1px solid ${String(filterEmp) === String(e.id) ? 'var(--navy-900)' : 'var(--border)'}">
            <div style="font-weight:700;font-size:.86rem">${esc(e.full_name)}</div>
            <div class="xs muted" style="margin-top:2px">المزوّد: <b>${e.total}</b> · <span style="color:var(--ok)">تواصل: <b>${e.contacted}</b></span> · <span style="color:${e.notContacted ? 'var(--danger)' : 'var(--muted)'}">لم يتواصل: <b>${e.notContacted}</b></span> (${e.rate}%)</div>
          </button>`).join('')}
        </div>` : ''}

        <div class="row wrap" style="gap:8px">
          <div class="seg" id="ld-flt-type">
            <button type="button" data-ft="all" class="${filterType === 'all' ? 'on' : ''}">الكل (${s.total})</button>
            <button type="button" data-ft="client" class="${filterType === 'client' ? 'on' : ''}">عملاء (${s.clients})</button>
            <button type="button" data-ft="broker" class="${filterType === 'broker' ? 'on' : ''}">وسطاء (${s.brokers})</button>
          </div>
          <div class="seg" id="ld-flt-st">
            <button type="button" data-fs="all" class="${filterStatus === 'all' ? 'on' : ''}">الكل</button>
            <button type="button" data-fs="pending" class="${filterStatus === 'pending' ? 'on' : ''}">لم يُتواصل بعد (${s.notContacted})</button>
            <button type="button" data-fs="contacted" class="${filterStatus === 'contacted' ? 'on' : ''}">تم التواصل ✓ (${s.contacted})</button>
          </div>
          <select class="input" id="ld-flt-emp" style="width:auto;min-width:155px">
            <option value="">كل الموظفين</option>
            ${employees.map((u) => `<option value="${u.id}" ${String(filterEmp) === String(u.id) ? 'selected' : ''}>${esc(u.full_name)}</option>`).join('')}
          </select>
          <input class="input grow" id="ld-flt-q" type="search" placeholder="بحث بالاسم أو الجوال…" value="${esc(searchQ)}">
        </div>

        <div id="ld-track-table"></div>
      </section>
    </div>`;

    const paintReview = () => {
      const wrap = $('#ld-review-wrap', el);
      const body = $('#ld-review-body', el);
      const thumbs = $('#ld-thumbs', el);
      thumbs.innerHTML = previews.map((src, i) => `<a href="${src}" target="_blank" rel="noopener" style="display:inline-block;border:1px solid var(--border);border-radius:10px;overflow:hidden;width:82px;height:82px" title="صورة مرفقة #${i + 1}"><img src="${src}" style="width:100%;height:100%;object-fit:cover"></a>`).join('');
      wrap.classList.toggle('hidden', !extracted.length);
      const selectedCnt = extracted.filter((x) => x.checked && (x.name || x.phone)).length;
      $('#ld-review-title', el).textContent = `الأرقام الجاهزة للإرسال (${selectedCnt} من ${extracted.length}) — ${leadType === 'broker' ? 'خانة الوسطاء' : 'خانة العملاء'}`;
      $('#ld-send-btn', el).innerHTML = `${icon('send', 'sm')} إرسال وحفظ (${selectedCnt}) ${leadType === 'broker' ? 'وسيط' : 'عميل'} في حساب الموظف فوراً`;
      body.innerHTML = extracted.map((row, idx) => `<tr>
        <td><input type="checkbox" data-rx-ck="${idx}" ${row.checked ? 'checked' : ''}></td>
        <td><input class="input sm" data-rx-name="${idx}" value="${esc(row.name)}" placeholder="الاسم"></td>
        <td><input class="input sm ltr" data-rx-phone="${idx}" value="${esc(row.phone)}" placeholder="05xxxxxxxx"></td>
        <td><input class="input sm" data-rx-note="${idx}" value="${esc(row.company || row.notes || '')}" placeholder="المنشأة / ملاحظة"></td>
        <td><button type="button" class="iconbtn" data-rx-del="${idx}" style="color:var(--danger)">${icon('trash', 'sm')}</button></td>
      </tr>`).join('');
      $$('[data-rx-ck]', body).forEach((cb) => { cb.onchange = () => { extracted[Number(cb.dataset.rxCk)].checked = cb.checked; paintReview(); }; });
      $$('[data-rx-name]', body).forEach((inp) => { inp.oninput = () => { extracted[Number(inp.dataset.rxName)].name = inp.value; }; });
      $$('[data-rx-phone]', body).forEach((inp) => { inp.oninput = () => { extracted[Number(inp.dataset.rxPhone)].phone = inp.value; }; });
      $$('[data-rx-note]', body).forEach((inp) => { inp.oninput = () => { extracted[Number(inp.dataset.rxNote)].company = inp.value; }; });
      $$('[data-rx-del]', body).forEach((b) => { b.onclick = () => { extracted.splice(Number(b.dataset.rxDel), 1); paintReview(); }; });
    };

    const paintTracking = () => {
      const q = searchQ.trim().toLowerCase();
      const filtered = rows.filter((r) => {
        if (filterType !== 'all' && r.type !== filterType) return false;
        if (filterStatus === 'contacted' && !r.contacted) return false;
        if (filterStatus === 'pending' && r.contacted) return false;
        if (filterEmp && String(r.owner_id) !== String(filterEmp)) return false;
        if (q && ![r.name, r.phone, r.company, r.owner_name].some((v) => String(v || '').toLowerCase().includes(q))) return false;
        return true;
      });
      const box = $('#ld-track-table', el);
      if (!filtered.length) {
        box.innerHTML = empty('phone', 'لا توجد أرقام مزوّدة مطابقة للفلتر', 'ارفق صورة أرقام عملاء أو وسطاء بالأعلى لإرسالها للموظفين ومتابعة تواصلهم.');
        return;
      }
      box.innerHTML = `<div class="table-wrap"><table class="t">
        <thead><tr><th>الاسم والجوال</th><th>التصنيف</th><th>الموظف المسؤول</th><th>حالة التواصل</th><th>تفاصيل آخر تواصل / الإثبات</th><th>إجراء</th></tr></thead>
        <tbody>${filtered.map((r) => `<tr>
          <td>
            <div style="font-weight:700">${esc(r.name)}</div>
            <div class="xs ltr muted">${esc(r.phone || '—')}</div>
            <div class="xs muted">أُرسل: ${fmtDT(r.created_at)}</div>
          </td>
          <td><span class="badge ${r.type === 'broker' ? 'navy' : 'aqua'}">${r.type === 'broker' ? 'وسيط' : 'عميل'}</span></td>
          <td><b>${esc(r.owner_name || '—')}</b></td>
          <td>${r.contacted
            ? `<span class="badge ok">✓ تم التواصل (${r.interaction_count || 1})</span><div class="xs muted" style="margin-top:2px">${r.last_contact_at ? fmtDT(r.last_contact_at) : ''}</div>`
            : `<span class="badge ${r.hours_waiting >= 24 ? 'danger' : 'warn'}">⏳ لم يُتواصل بعد</span><div class="xs muted" style="margin-top:2px">منذ ${r.hours_waiting < 1 ? 'أقل من ساعة' : r.hours_waiting < 24 ? `${r.hours_waiting} ساعة` : `${Math.floor(r.hours_waiting / 24)} يوم`}</div>`}
          </td>
          <td class="xs">
            ${r.contacted ? `
              <div><b>${esc(INTER[r.last_interaction_type] || r.last_interaction_type || 'تواصل')}</b>${r.last_interaction_outcome ? ` · ${esc(OUTCOMES[r.last_interaction_outcome] || r.last_interaction_outcome)}` : ''}</div>
              ${r.last_interaction_notes ? `<div class="muted">${esc(r.last_interaction_notes).slice(0, 80)}</div>` : ''}
              ${r.last_proof_id ? `<a class="badge ok" style="margin-top:4px;display:inline-flex" target="_blank" rel="noopener" href="/api/interactions/${r.last_proof_id}/proof">📷 عرض إثبات الاتصال</a>` : ''}
            ` : '<span class="muted">بانتظار اتصال الموظف</span>'}
          </td>
          <td>
            <div class="row" style="gap:4px">
              ${r.phone ? `<a class="iconbtn wa" target="_blank" rel="noopener" href="${waLink(r.phone)}" title="واتساب">${icon('wa', 'sm')}</a>` : ''}
              <button type="button" class="btn ghost sm" data-reassign="${r.id}" title="تحويل لموظف آخر">تحويل</button>
            </div>
          </td>
        </tr>`).join('')}</tbody>
      </table></div>`;
      $$('[data-reassign]', box).forEach((b) => {
        b.onclick = () => {
          const rec = rows.find((x) => x.id === Number(b.dataset.reassign));
          if (!rec) return;
          sheet({
            title: `تحويل ${rec.type === 'broker' ? 'الوسيط' : 'العميل'}: ${esc(rec.name)}`,
            body: `<form class="stack" id="ra-form">
              <div class="field"><label>اختر الموظف الجديد</label>
                <select class="input" id="ra-emp" required>
                  ${employees.filter((u) => u.id !== rec.owner_id).map((u) => `<option value="${u.id}">${esc(u.full_name)}</option>`).join('')}
                </select>
              </div>
              <button class="btn lg block" type="submit">${icon('check')} تحويل وإشعار الموظف فوراً</button>
            </form>`,
            onMount: (sEl, close) => {
              $('#ra-form', sEl).onsubmit = async (e) => {
                e.preventDefault();
                try {
                  await api(`/admin/leads/${rec.id}/reassign`, { method: 'POST', body: { owner_id: Number($('#ra-emp', sEl).value) } });
                  toast('تم التحويل وإشعار الموظف الجديد بنجاح ✓');
                  close();
                  paintShell();
                } catch (err) { fail(err); }
              };
            },
          });
        };
      });
    };

    $$('#ld-kind-seg button', el).forEach((b) => {
      b.onclick = () => {
        leadType = b.dataset.k;
        $$('#ld-kind-seg button', el).forEach((x) => x.classList.toggle('on', x === b));
        paintReview();
      };
    });
    $('#ld-toggle-txt', el).onclick = () => $('#ld-txt-box', el).classList.toggle('hidden');
    $('#ld-add-manual', el).onclick = () => {
      extracted.push({ checked: true, name: '', phone: '', company: '', notes: '' });
      paintReview();
    };
    $('#ld-clear-all', el).onclick = () => { extracted = []; previews = []; $('#ld-ocr-status', el).textContent = ''; paintReview(); };
    $('#ld-parse-txt', el).onclick = () => {
      const txt = $('#ld-txt-in', el).value.trim();
      if (!txt) return toast('الصق الأسماء والأرقام أولاً', 'err');
      const parsed = parseLinesToLeads(txt);
      if (!parsed.length) return toast('لم يتم العثور على أرقام جوال سعودية واضحة (05xxxxxxxx)', 'err');
      extracted.push(...parsed);
      $('#ld-txt-in', el).value = '';
      paintReview();
      toast(`تم استخراج ${parsed.length} رقم إلى الجدول ✓`);
    };

    $('#ld-img-in', el).onchange = async (e) => {
      const files = Array.from(e.target.files || []);
      e.target.value = '';
      if (!files.length) return;
      const st = $('#ld-ocr-status', el);
      let totalFound = 0;
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        st.textContent = `جارٍ قراءة الصورة ${i + 1} من ${files.length} واستخراج الأسماء والأرقام…`;
        const dataUrl = await new Promise((resolve) => { const rd = new FileReader(); rd.onload = () => resolve(rd.result); rd.readAsDataURL(f); });
        previews.push(dataUrl);
        paintReview();
        try {
          const r = await api('/admin/leads/extract', { method: 'POST', body: { image_data: dataUrl } });
          if (r.ok && Array.isArray(r.items) && r.items.length) {
            r.items.forEach((it) => extracted.push({ checked: true, name: it.name || '', phone: it.phone || '', company: it.company || '', notes: '' }));
            totalFound += r.items.length;
          } else {
            st.textContent = `جارٍ تشغيل القارئ الضوئي المدمج للصورة ${i + 1} من ${files.length} (عربي + إنجليزي)…`;
            const Tess = await loadTesseract();
            const res = await Tess.recognize(dataUrl, 'ara+eng');
            const parsed = parseLinesToLeads(res?.data?.text || '');
            extracted.push(...parsed);
            totalFound += parsed.length;
          }
        } catch (err) {
          console.error(err);
        }
        paintReview();
      }
      if (totalFound > 0) {
        st.textContent = `✓ تم استخراج ${totalFound} رقم تلقائياً من الصور — راجعها ثم اضغط «إرسال وحفظ فوري».`;
        st.style.color = 'var(--ok)';
      } else {
        st.textContent = 'لم تُستخرج أرقام تلقائياً من الصورة (قد يكون الخط غير واضح) — يمكنك إضافتها يدوياً أو لصقها نصياً بالأسفل مع بقاء الصورة أمامك للمراجعة.';
        st.style.color = 'var(--warn)';
        if (!extracted.length) { extracted.push({ checked: true, name: '', phone: '', company: '', notes: '' }); paintReview(); }
      }
    };

    $('#ld-send-btn', el).onclick = async (e) => {
      const btn = e.currentTarget;
      const chosen = extracted.filter((x) => x.checked && (x.name.trim() || x.phone.trim()));
      if (!chosen.length) return toast('حدد اسماً أو رقماً واحداً على الأقل للإرسال', 'err');
      const targetVal = $('#ld-target', el).value;
      btn.disabled = true;
      try {
        const res = await api('/admin/leads/send', {
          method: 'POST',
          body: {
            type: leadType,
            target_mode: targetVal === 'fair' ? 'fair' : 'single',
            target_user_id: targetVal === 'fair' ? null : Number(targetVal),
            title: $('#ld-title', el).value.trim(),
            items: chosen,
          },
        });
        toast(`تم إرسال وحفظ ${res.addedCount} ${leadType === 'broker' ? 'وسيط' : 'عميل'} وإشعار الموظف فوراً ✓${res.skippedCount ? ` (تخطي ${res.skippedCount} مكرر)` : ''}`);
        extracted = [];
        previews = [];
        await paintShell();
      } catch (err) { fail(err); btn.disabled = false; }
    };

    $('#ld-refresh', el).onclick = paintShell;
    $$('#ld-flt-type button', el).forEach((b) => {
      b.onclick = () => { filterType = b.dataset.ft; $$('#ld-flt-type button', el).forEach((x) => x.classList.toggle('on', x === b)); paintTracking(); };
    });
    $$('#ld-flt-st button', el).forEach((b) => {
      b.onclick = () => { filterStatus = b.dataset.fs; $$('#ld-flt-st button', el).forEach((x) => x.classList.toggle('on', x === b)); paintTracking(); };
    });
    $('#ld-flt-emp', el).onchange = (e) => { filterEmp = e.target.value; paintTracking(); };
    $('#ld-flt-q', el).oninput = (e) => { searchQ = e.target.value; paintTracking(); };
    $$('[data-emp-pill]', el).forEach((b) => {
      b.onclick = () => {
        filterEmp = String(filterEmp) === String(b.dataset.empPill) ? '' : b.dataset.empPill;
        $('#ld-flt-emp', el).value = filterEmp;
        paintTracking();
      };
    });

    paintReview();
    paintTracking();
  };

  await paintShell();
}

export async function renderDeductions(el) {
  let monthKey = localDate(0).slice(0, 7);
  let showAll = false;
  setTitle('الخصميات وكشف الرواتب الشهري', 'تسجيل الخصميات تلقائياً من التعاميم أو يدوياً وتصفيتها نهاية الشهر عند تسليم الرواتب');

  const load = async () => {
    const [d, { rows: users }] = await Promise.all([
      api(`/admin/deductions?month=${encodeURIComponent(monthKey)}${showAll ? '&all=1' : ''}`),
      api('/admin/users'),
    ]);
    const emps = users.filter((u) => u.role === 'employee' && u.active && u.approval_status === 'approved');
    const byEmp = d.byEmployee || [];
    const rows = d.rows || [];
    const totals = d.totals || { pendingTotal: 0, settledTotal: 0, waivedTotal: 0, count: 0, pendingCount: 0 };
    const pol = d.policy || { enabled: true, lateRatePerHour: 50, earlyRatePerHour: 50, absenceDayAmount: 200 };

    el.innerHTML = `<div class="stack">
      <section class="card">
        <div class="spread wrap" style="gap:10px;align-items:center">
          <div class="row wrap" style="gap:8px;align-items:center">
            <label class="small" style="font-weight:800">شهر الراتب:</label>
            <input type="month" class="input ltr" id="ded-month" value="${esc(monthKey)}" style="width:170px">
            <button type="button" class="btn ${showAll ? '' : 'outline'} sm" id="ded-all">${showAll ? 'عرض الشهر المحدد' : 'عرض كل الأشهر'}</button>
          </div>
          <div class="row wrap" style="gap:8px">
            <button type="button" class="btn ok sm" id="ded-sync">🔄 فحص التأخير والغياب الآن</button>
            <button type="button" class="btn danger sm" id="ded-add">+ تسجيل خصم جديد</button>
            <a href="#/admin/announcements" class="btn outline sm">📣 إرسال تعميم بخصم</a>
          </div>
        </div>
        <div class="kpis" style="margin-top:14px">
          <div class="kpi"><div class="l">قيد الخصم عند الراتب</div><div class="v num" style="color:#dc2626">${Number(totals.pendingTotal).toLocaleString('en-US')} <small>ر.س</small></div></div>
          <div class="kpi"><div class="l">تم خصمه وتسويته</div><div class="v num" style="color:#059669">${Number(totals.settledTotal).toLocaleString('en-US')} <small>ر.س</small></div></div>
          <div class="kpi"><div class="l">مُعفى / ملغي</div><div class="v num" style="color:#64748b">${Number(totals.waivedTotal).toLocaleString('en-US')} <small>ر.س</small></div></div>
          <div class="kpi"><div class="l">عدد البنود</div><div class="v num">${totals.count} <small>(${totals.pendingCount} معلّق)</small></div></div>
        </div>
      </section>

      <details class="card">
        <summary class="spread wrap" style="list-style:none;cursor:pointer;gap:8px;align-items:center">
          <div>
            <strong style="color:var(--navy-900)">⚙️ قواعد الربط التلقائي للحضور والتأخير والغياب</strong>
            <span class="badge ${pol.enabled ? 'ok' : 'warn'}" style="margin-right:8px">${pol.enabled ? 'مفعّل تلقائياً' : 'متوقف'}</span>
          </div>
          <span class="badge">تعديل القيم ▾</span>
        </summary>
        <form class="stack" id="ded-pol-form" style="margin-top:14px;gap:12px">
          <label class="row" style="gap:8px;cursor:pointer;font-weight:800">
            <input type="checkbox" id="dp-on" ${pol.enabled ? 'checked' : ''}>
            <span>تفعيل الخصم الأوتوماتيكي للتأخير والانصراف المبكر والغياب (يستثني الجمعة والسبت تلقائياً)</span>
          </label>
          <div class="form-grid three">
            <div class="field"><label>خصم ساعة التأخير (ريال/ساعة)</label><input type="number" min="0" class="input ltr" id="dp-late" value="${pol.lateRatePerHour}"></div>
            <div class="field"><label>خصم ساعة الانصراف المبكر (ريال/ساعة)</label><input type="number" min="0" class="input ltr" id="dp-early" value="${pol.earlyRatePerHour}"></div>
            <div class="field"><label>خصم يوم الغياب الكامل (ريال/يوم)</label><input type="number" min="0" class="input ltr" id="dp-absent" value="${pol.absenceDayAmount}"></div>
          </div>
          <div class="row wrap" style="gap:8px">
            <button type="submit" class="btn sm">💾 حفظ قواعد الخصم التلقائي</button>
          </div>
        </form>
      </details>

      <section class="card stack" style="gap:10px">
        <div class="card-h">
          <h2>💰 كشف خصميات الرواتب حسب الموظف (${showAll ? 'كل الأشهر' : `شهر ${esc(monthKey)}`})</h2>
        </div>
        ${byEmp.length ? `<div class="table-wrap"><table class="t">
          <thead><tr><th>الموظف</th><th>عدد الخصميات</th><th>المطلوب خصمه من الراتب</th><th>تم خصمه</th><th>إجراء نهاية الشهر</th></tr></thead>
          <tbody>${byEmp.map((g) => `<tr>
            <td><a href="#/admin/emp/${g.user_id}" style="font-weight:800;color:var(--navy-900)">${esc(g.employee_name)}</a></td>
            <td class="num">${g.count}</td>
            <td><b class="num" style="color:${g.pending_total > 0 ? '#dc2626' : '#059669'}">${Number(g.pending_total).toLocaleString('en-US')} ر.س</b></td>
            <td class="num" style="color:#059669">${Number(g.settled_total).toLocaleString('en-US')} ر.س</td>
            <td>
              ${g.pending_total > 0
                ? `<button type="button" class="btn ok sm" data-settle-emp="${g.user_id}" data-settle-name="${esc(g.employee_name)}" data-settle-amt="${g.pending_total}">✓ تم الخصم مع الراتب</button>`
                : '<span class="badge ok">✓ مسوّى بالكامل</span>'}
            </td>
          </tr>`).join('')}</tbody>
        </table></div>` : empty('check', 'لا توجد خصميات في هذه الفترة', 'كل الموظفين بدون خصميات لهذا الشهر')}
      </section>

      <section class="card stack" style="gap:10px">
        <div class="card-h"><h2>📋 سجل تفاصيل الخصميات (${rows.length})</h2></div>
        ${rows.length ? `<div class="table-wrap"><table class="t">
          <thead><tr><th>الموظف</th><th>المبلغ</th><th>السبب</th><th>الشهر</th><th>الحالة</th><th>إجراءات</th></tr></thead>
          <tbody>${rows.map((r) => `<tr>
            <td><a href="#/admin/emp/${r.user_id}" style="font-weight:800">${esc(r.employee_name)}</a><div class="xs muted">${fmtDT(r.created_at)}</div></td>
            <td><b class="num" style="color:#b91c1c">${Number(r.amount).toLocaleString('en-US')} ر.س</b></td>
            <td style="max-width:320px;line-height:1.5">${esc(r.reason)}</td>
            <td class="ltr">${esc(r.month_key)}</td>
            <td>${r.status === 'settled' ? '<span class="badge ok">✓ تم الخصم</span>' : r.status === 'waived' ? '<span class="badge">مُعفى</span>' : '<span class="badge danger">⏳ قيد الخصم</span>'}</td>
            <td>
              <div class="row wrap" style="gap:5px">
                ${r.status === 'pending' ? `<button type="button" class="btn ok sm" data-ded-st="${r.id}:settled">✓ تسوية</button>` : ''}
                ${r.status === 'pending' ? `<button type="button" class="btn outline sm" data-ded-st="${r.id}:waived">إعفاء</button>` : ''}
                ${r.status !== 'pending' ? `<button type="button" class="btn outline sm" data-ded-st="${r.id}:pending">إرجاع</button>` : ''}
                <button type="button" class="iconbtn" data-ded-del="${r.id}" title="حذف">${icon('trash', 'sm')}</button>
              </div>
            </td>
          </tr>`).join('')}</tbody>
        </table></div>` : empty('file', 'لا توجد تفاصيل مسجلة')}
      </section>
    </div>`;

    $('#ded-month', el).onchange = (e) => { monthKey = e.target.value || localDate(0).slice(0, 7); showAll = false; load(); };
    $('#ded-all', el).onclick = () => { showAll = !showAll; load(); };
    $('#ded-sync', el).onclick = async () => {
      try {
        const r = await api('/admin/deductions/sync-attendance', { method: 'POST', body: { month_key: monthKey } });
        toast(r.created > 0
          ? `تم رصد وتسجيل ${r.created} خصم تلقائي (تأخير: ${r.late} · انصراف مبكر: ${r.early} · غياب: ${r.absent}) ✓`
          : 'تم الفحص — جميع سجلات التأخير والغياب محدثة بالفعل ✓');
        load();
      } catch (err) { fail(err); }
    };
    $('#ded-pol-form', el).onsubmit = async (ev) => {
      ev.preventDefault();
      try {
        await api('/admin/settings', {
          method: 'PUT',
          body: {
            auto_attendance_deductions: $('#dp-on', el).checked,
            late_rate_per_hour: Number($('#dp-late', el).value) || 0,
            early_leave_rate_per_hour: Number($('#dp-early', el).value) || 0,
            absence_day_deduction: Number($('#dp-absent', el).value) || 0,
          },
        });
        toast('تم حفظ قواعد الخصم التلقائي للحضور والغياب ✓');
        load();
      } catch (err) { fail(err); }
    };

    $('#ded-add', el).onclick = () => {
      sheet({
        title: '💸 تسجيل خصم مالي جديد على موظف',
        body: `<form class="stack" id="ded-new-form">
          <div class="field"><label>الموظف *</label>
            <select class="input" id="dn-user" required>
              <option value="">— اختر الموظف —</option>
              ${emps.map((u) => `<option value="${u.id}">${esc(u.full_name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-grid two">
            <div class="field"><label>مبلغ الخصم (ريال سعودي) *</label><input type="number" min="1" step="any" class="input ltr" id="dn-amt" required placeholder="200"></div>
            <div class="field"><label>شهر الراتب</label><input type="month" class="input ltr" id="dn-month" value="${esc(monthKey)}"></div>
          </div>
          <div class="field"><label>سبب الخصم *</label><textarea class="input" id="dn-reason" required placeholder="مثال: إرسال نموذج طلب غير مكتمل البيانات"></textarea></div>
          <label class="row" style="gap:8px;cursor:pointer;font-size:.9rem"><input type="checkbox" id="dn-notify" checked> إرسال إشعار فوري للموظف بالخصم والسبب</label>
          <button class="btn danger lg block" type="submit">💸 اعتماد وتسجيل الخصم</button>
        </form>`,
        onMount: (sEl, close) => {
          $('#ded-new-form', sEl).onsubmit = async (ev) => {
            ev.preventDefault();
            try {
              await api('/admin/deductions', {
                method: 'POST',
                body: {
                  user_id: Number($('#dn-user', sEl).value),
                  amount: Number($('#dn-amt', sEl).value),
                  month_key: $('#dn-month', sEl).value || monthKey,
                  reason: $('#dn-reason', sEl).value,
                  notify: $('#dn-notify', sEl).checked,
                },
              });
              close();
              toast('تم تسجيل الخصم وإظهاره للموظف فوراً ✓');
              load();
            } catch (err) { fail(err); }
          };
        },
      });
    };

    $$('[data-settle-emp]', el).forEach((b) => {
      b.onclick = async () => {
        const name = b.dataset.settleName;
        const amt = Number(b.dataset.settleAmt || 0).toLocaleString('en-US');
        if (!(await confirmBox(`تأكيد خصم وتسوية مبلغ ${amt} ريال من راتب (${name}) لشهر ${monthKey}؟`, 'تأكيد التسوية'))) return;
        try {
          await api('/admin/deductions/settle-month', { method: 'POST', body: { user_id: Number(b.dataset.settleEmp), month_key: monthKey } });
          toast('تمت تسوية خصميات الراتب بنجاح ✓');
          load();
        } catch (err) { fail(err); }
      };
    });

    $$('[data-ded-st]', el).forEach((b) => {
      b.onclick = async () => {
        const [id, st] = b.dataset.dedSt.split(':');
        try { await api(`/admin/deductions/${id}`, { method: 'PATCH', body: { status: st } }); toast('تم تحديث حالة الخصم ✓'); load(); } catch (err) { fail(err); }
      };
    });

    $$('[data-ded-del]', el).forEach((b) => {
      b.onclick = async () => {
        if (!(await confirmBox('حذف هذا الخصم نهائياً؟', 'حذف', true))) return;
        try { await api(`/admin/deductions/${b.dataset.dedDel}`, { method: 'DELETE' }); toast('تم حذف الخصم'); load(); } catch (err) { fail(err); }
      };
    });
  };

  await load();
}

