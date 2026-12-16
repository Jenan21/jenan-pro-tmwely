// ===== شاشة المرشد (الصفحة الرئيسية للموظف) =====
import { state, api, icon, esc, toast, fail, $, $$, firstName, greeting, fmtTime, telLink, waLink, go, copyText, sheet, n } from './core.js';
import { setTitle, setBadge } from './app.js';
import { openLogSheet, openContactForm } from './contacts.js';
import { openQuickGuestSessionModal } from './deals.js';

const ROBOT_SVG = `<svg viewBox="0 0 64 64" fill="none" aria-hidden="true">
  <rect x="29" y="4" width="6" height="8" rx="3" fill="#2fd6ec"/>
  <circle cx="32" cy="5" r="4" fill="#86efac"/>
  <rect x="10" y="14" width="44" height="36" rx="14" fill="#0f344d" stroke="#2fd6ec" stroke-width="2.5"/>
  <rect x="17" y="22" width="30" height="16" rx="8" fill="#071a28"/>
  <circle cx="26" cy="30" r="3.5" fill="#2fd6ec"/>
  <circle cx="38" cy="30" r="3.5" fill="#2fd6ec"/>
  <path d="M25 43c2.2 2.2 11.8 2.2 14 0" stroke="#86efac" stroke-width="2.5" stroke-linecap="round"/>
  <rect x="4" y="26" width="5" height="12" rx="2.5" fill="#2fd6ec"/>
  <rect x="55" y="26" width="5" height="12" rx="2.5" fill="#2fd6ec"/>
</svg>`;

export async function renderHome(el) {
  setTitle('المرشد الذكي', state.attendance?.check_in_at ? `حضورك اليوم ${fmtTime(state.attendance.check_in_at)}` : 'جاهز للإنجاز');
  const [d, dealsData, rankData] = await Promise.all([
    api('/assistant'),
    api('/deals'),
    api('/me/rank').catch(() => null),
  ]);
  const myDeals = (dealsData.rows || []).filter((x) => x.status === 'pending_accept' || x.status === 'in_progress');
  const urgent = d.alerts.filter((a) => a.level === 'danger' || a.level === 'warn');
  setBadge(urgent.length + myDeals.filter((x) => x.status === 'pending_accept').length);

  const s = d.stats;
  const ev = d.evaluation;
  const br = d.briefing || { greet: greeting(), first: firstName(state.me.full_name), timeNow: fmtTime(new Date().toISOString()), messages: [] };
  const pct = (v, t) => Math.min(100, Math.round((v / (t || 1)) * 100));
  const maxW = Math.max(1, ...d.week.map((w) => w.touches));
  const dayNames = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
  const dayLabel = (iso) => dayNames[new Date(iso + 'T12:00:00Z').getUTCDay()];

  const allMyDeals = dealsData.rows || [];
  const pendingDealsCount = allMyDeals.filter((x) => x.status === 'pending_accept').length;
  const doneDealsCount = allMyDeals.filter((x) => x.status === 'completed').length;
  setTitle('لوحة تحكم مستشار التمويل | الرئيسية', state.attendance?.check_in_at ? `أهلاً بك، ${br.first} 👋 • حضورك اليوم ${fmtTime(state.attendance.check_in_at)}` : `أهلاً بك، ${br.first} 👋 • جاهز للإنجاز`);

  const mt = d.monthlyTarget || null;
  el.innerHTML = `<div class="stack adm-exec">
    ${mt ? (() => {
      const isRisk = mt.riskLevel === 'termination_risk';
      const isWarn = mt.riskLevel === 'warning_2m';
      const isOk = mt.riskLevel === 'achieved';
      const bg = isRisk ? '#fef2f2' : isWarn ? '#fffbeb' : isOk ? '#f0fdf4' : '#eff6ff';
      const bd = isRisk ? '#ef4444' : isWarn ? '#f59e0b' : isOk ? '#22c55e' : '#3b82f6';
      const fg = isRisk ? '#991b1b' : isWarn ? '#92400e' : isOk ? '#166534' : '#1e3a8a';
      const targetPct = Math.min(100, Math.round((mt.currentCount / (mt.goal || 3)) * 100));
      return `<section class="card stack" style="gap:8px;background:${bg};border:2px solid ${bd};color:${fg}">
        <div class="spread wrap" style="gap:8px">
          <div style="font-weight:800;font-size:.98rem">${esc(mt.alertTitle)}</div>
          <span class="badge" style="background:${bd};color:#fff;font-weight:800">هدف الشهر: ${mt.currentCount} / ${mt.goal} طلبات</span>
        </div>
        <div class="small" style="line-height:1.7;font-weight:${isRisk ? '700' : '500'}">${esc(mt.alertBody)}</div>
        <div class="bar" style="background:rgba(15,23,42,.1)"><i style="width:${targetPct}%;background:${bd}"></i></div>
        <div class="row wrap xs" style="gap:10px;opacity:.9">
          ${(mt.pastMonths || []).map((p) => `<span>شهر ${esc(p.month)}: <b>${p.eligible ? `${p.count}/${mt.goal} ${p.met ? '✓' : '✗'}` : 'قبل الانضمام'}</b></span>`).join(' · ')}
        </div>
      </section>`;
    })() : ''}
    <section class="adm-hero-banner">
      <div class="usr-kpi-grid">
        <a href="#/deals" class="adm-kpi"><div class="adm-kpi-ic kpi-deals">${icon('briefcase')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">معاملاتي النشطة</div><div class="adm-kpi-v"><b class="num">${myDeals.length}</b> معاملة جارية</div><div class="adm-kpi-s">مسندة ومتابعة مع البنوك</div></div></a>
        <a href="#/deals" class="adm-kpi"><div class="adm-kpi-ic kpi-est">${icon('check')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">تم التقديم والموافقة</div><div class="adm-kpi-v"><b class="num">${doneDealsCount}</b> معاملة</div><div class="adm-kpi-s">معاملات مكتملة</div></div></a>
        <a href="#/deals" class="adm-kpi"><div class="adm-kpi-ic kpi-att">${icon('alert')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">بانتظار إجراء / استلام</div><div class="adm-kpi-v"><b class="num" style="color:${pendingDealsCount ? 'var(--danger)' : 'var(--ok)'}">${pendingDealsCount}</b> معاملة</div><div class="adm-kpi-s">${pendingDealsCount ? 'تحتاج استلام فوري' : 'كل المعاملات مستلمة'}</div></div></a>
        <div class="adm-kpi"><div class="adm-kpi-ic kpi-banks">${icon('target')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">الإنجاز اليومي</div><div class="adm-kpi-v"><b class="num">${s.score}%</b> ${esc(ev?.grade || '')}</div><div class="adm-kpi-s">تواصل: ${s.touches}/${s.target}</div></div></div>
        <a href="#/daily" class="adm-kpi"><div class="adm-kpi-ic kpi-deals">${icon('calendar')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">الحضور والتقرير اليومي</div><div class="adm-kpi-v"><b>${state.attendance?.check_in_at ? `حاضر ${fmtTime(state.attendance.check_in_at)}` : 'جاهز للعمل'}</b></div><div class="adm-kpi-s">اضغط لرفع التقرير اليومي</div></div></a>
      </div>
    </section>

    ${d.dealBreakdown ? (() => {
      const db = d.dealBreakdown;
      const st = db.stages || {};
      const pills = [
        ['🔵 تم التقديم', st.submitted || 0, '#dbeafe', '#1d4ed8'],
        ['🟣 تم الاستلام', st.received || 0, '#ede9fe', '#6d28d9'],
        ['🟡 نواقص', st.missing_docs || 0, '#fef3c7', '#b45309'],
        ['🟢 موافقة', st.approved || 0, '#dcfce7', '#15803d'],
        ['🏦 تم التمويل', st.funded || 0, '#ccfbf1', '#0f766e'],
        ['💵 استلم التمويل', st.disbursed || 0, '#d1fae5', '#047857'],
        ['💸 تم التحويل', st.transferred || 0, '#dcfce7', '#166534'],
        ['🔴 مرفوض', st.rejected || 0, '#fee2e2', '#b91c1c'],
        ['⚫ كنسل', st.cancelled || 0, '#e2e8f0', '#334155'],
      ];
      return `<section class="card stack" style="gap:10px;border:1.5px solid rgba(14,165,233,.28)">
        <div class="spread wrap" style="gap:8px">
          <h3 style="margin:0;color:var(--navy-900)">📊 ملخص طلباتي وحالاتها وعمولاتي</h3>
          <div class="row wrap" style="gap:8px">
            <span class="badge ok" style="font-size:.82rem;font-weight:800">🏦 إجمالي التمويل: ${Number(db.total_funded_amount || 0).toLocaleString('en-US')} ر.س</span>
            <span class="badge" style="background:#fef3c7;color:#92400e;border:1px solid #fcd34d;font-size:.82rem;font-weight:800">💰 عمولاتي: ${Number(db.total_commission || 0).toLocaleString('en-US')} ر.س</span>
          </div>
        </div>
        <div class="row wrap" style="gap:7px">
          ${pills.map(([lbl, cnt, bg, fg]) => `<a href="#/deals" class="badge" style="background:${bg};color:${fg};font-weight:800;padding:6px 10px;font-size:.8rem;text-decoration:none">${lbl}: <b class="num">${cnt}</b></a>`).join('')}
        </div>
      </section>`;
    })() : ''}

    ${br ? `<section class="robot-card">
      <div class="robot-head">
        <div class="robot-avatar">${ROBOT_SVG}</div>
        <div class="grow" style="min-width:0">
          <div class="robot-status"><i></i><span>المرشد الآلي المباشر · ${esc(br.timeNow)}</span></div>
          <h1 style="color:#fff;font-size:1.25rem;margin-top:2px">${esc(br.greet)} يا ${esc(br.first)}</h1>
          <div class="xs" style="color:var(--silver-300)">معلمك ومشرفك ومراجع معاملاتك لحظة بلحظة</div>
        </div>
        <div class="ring" style="--p:${s.score}"><span>${s.score}</span><small>${esc(ev?.grade || 'الإنتاجية')}</small></div>
      </div>

      <div class="robot-feed">
        ${(br.messages || []).map((m, i) => `
          <div class="robot-msg ${m.tone || 'info'}" style="animation-delay:${i * 0.06}s">
            <div class="rm-ic">${icon(m.icon || 'spark', 'sm')}</div>
            <div class="grow">
              <div>${esc(m.text)}</div>
              ${m.action ? `<div style="margin-top:6px"><a class="btn sm" href="${m.action.href}" style="background:rgba(255,255,255,.16);box-shadow:none">${esc(m.action.label)}</a></div>` : ''}
            </div>
          </div>`).join('')}
      </div>

      <div class="kpis" style="margin-top:14px">
        <div class="kpi"><div class="l">تواصل اليوم</div><div class="v num">${s.touches}<small> / ${s.target}</small></div><div class="bar"><i style="width:${pct(s.touches, s.target)}%"></i></div></div>
        <div class="kpi"><div class="l">عروض مرسلة</div><div class="v num">${s.offers}</div><div class="bar"><i style="width:${pct(s.offers, 3)}%"></i></div></div>
        <div class="kpi"><div class="l">جهات جديدة</div><div class="v num">${s.newContacts}<small> / ${s.newContactsTarget}</small></div><div class="bar"><i style="width:${pct(s.newContacts, s.newContactsTarget)}%"></i></div></div>
        <div class="kpi"><div class="l">مهام منجزة</div><div class="v num">${s.tasksDone}<small> / ${s.tasksTotal}</small></div><div class="bar"><i style="width:${pct(s.tasksDone, s.tasksTotal)}%"></i></div></div>
      </div>
      <div class="row wrap" style="margin-top:14px">
        <button class="btn ok sm" id="hm-next-leads">🎯 ابدأ جلسة التواصل السريع</button>
        <button class="btn sm" id="hm-guest-session" style="background:#0f344d;color:#fff;border:1px solid rgba(47,214,236,.55)">🔐 فتح جلسة رفع لوسيط / عميل</button>
        <button class="btn chrome sm" id="hm-focus-sprint">🔥 جلسة تركيز 25د</button>
        <button class="btn chrome sm" id="hm-ask">${icon('spark', 'sm')} اسأل المرشد (تسويق ومبيعات)</button>
        <button class="btn sm" id="hm-rec" style="background:rgba(47,214,236,.2);border:1px solid rgba(47,214,236,.38);box-shadow:none">${icon('compass', 'sm')} ترشيح جهة لعميل</button>
        <button class="btn sm" id="hm-calc" style="background:rgba(255,255,255,.12);box-shadow:none">${icon('calc', 'sm')} حاسبة التمويل</button>
        <button class="btn sm" id="hm-add" style="background:rgba(255,255,255,.12);box-shadow:none">${icon('plus', 'sm')} إضافة عميل / وسيط</button>
        <button class="btn sm" id="hm-daily" style="background:rgba(255,255,255,.12);box-shadow:none">${icon('calendar', 'sm')} خطة وتقرير اليوم</button>
      </div>
      <div id="hm-focus-bar" class="hidden" style="margin-top:12px;background:rgba(255,255,255,.12);padding:10px 14px;border-radius:12px">
        <div class="spread wrap" style="gap:8px">
          <div><b>🔥 جلسة تركيز نشطة (تحدي 5 مكالمات)</b> · متبقي: <b class="num" id="hm-focus-tm" style="color:#86efac;font-size:1.05rem">25:00</b></div>
          <button type="button" class="btn danger sm" id="hm-focus-stop">إيقاف الجلسة</button>
        </div>
      </div>
    </section>` : ''}

    ${rankData ? `<section class="card" style="background:linear-gradient(135deg,rgba(14,165,233,.08),rgba(16,185,129,.08));border:1px solid var(--aqua-200)">
      <div class="spread wrap" style="gap:10px">
        <div class="row" style="gap:10px;align-items:center">
          <span class="badge ok" style="font-size:.9rem;padding:6px 12px">${esc(rankData.tier)}</span>
          <div>
            <div style="font-weight:800;color:var(--navy-900)">ترتيبك بين الفريق: المركز #${rankData.rank} من ${rankData.total_emps} · تقييم 15 يوم: ${rankData.score_15d}/100</div>
            <div class="xs muted">${rankData.points_to_first === 0 ? '🏆 أنت المتصدر حالياً ولك أولوية توزيع المعاملات الجديدة!' : `تحتاج فقط <b>${rankData.points_to_first}</b> نقطة لتتصدر الفريق وتحصل على أولوية توزيع المعاملات!`} · ${esc(rankData.distribution?.label || '')}</div>
          </div>
        </div>
        <button type="button" class="btn ok sm" id="hm-next-leads-2">🎯 ارفع نقاطك الآن</button>
      </div>
    </section>` : ''}

    ${ev ? `<section class="card stack" style="gap:12px">
      <div class="card-h">
        <h2>${icon('target')} تقييمك اليومي من المشرف الذكي</h2>
        <span class="badge ${ev.tone}">${esc(ev.grade)} · ${ev.score}/100</span>
      </div>
      <p class="small" style="color:var(--ink-2)">${esc(ev.summary)}</p>
      <div class="row wrap xs muted" style="gap:12px">
        <span>تقييم أمس: <b class="num">${ev.yesterdayScore}/100</b> (${ev.diffYesterday >= 0 ? `+${ev.diffYesterday}` : ev.diffYesterday})</span>
        <span>متوسط آخر 7 أيام: <b class="num">${ev.weekAvg}/100</b></span>
      </div>
      <div class="grid two" style="gap:10px">
        ${ev.breakdown.map((b) => `
          <div class="eval-row">
            <div class="spread"><span>${esc(b.label)}</span><b class="num">${b.got}/${b.max} <small class="muted">(${esc(b.detail)})</small></b></div>
            <div class="bar"><i style="width:${pct(b.got, b.max)}%"></i></div>
          </div>`).join('')}
      </div>
      ${ev.improvements.length ? `<div class="banner info" style="align-items:flex-start">
        ${icon('bulb', 'sm')}
        <div class="grow">
          <div style="font-weight:700;margin-bottom:4px">كيف ترفع تقييمك الآن قبل نهاية الدوام:</div>
          ${ev.improvements.slice(0, 3).map((x) => `<div class="xs">• ${esc(x)}</div>`).join('')}
        </div>
      </div>` : ''}
    </section>` : ''}

    ${myDeals.length ? `<section class="card">
      <div class="card-h">
        <h2>${icon('briefcase')} معاملاتك الجارية (${myDeals.length})</h2>
        <a href="#/deals" class="small">عرض الكل</a>
      </div>
      <div class="list">
        ${myDeals.slice(0, 4).map((dl) => `
          <div class="item clickable" data-go-deal="${dl.id}">
            <div class="ic ${dl.status === 'pending_accept' ? 'danger' : (dl.days_left <= 5 ? 'warn' : 'info')}">${icon('briefcase', 'sm')}</div>
            <div class="body">
              <div class="t">${esc(dl.company || dl.client_name || dl.phone)}</div>
              <div class="s">${dl.status === 'pending_accept' ? 'بانتظار الضغط على تم الاستلام' : `باقي ${dl.days_left} أيام من مهلة ${dl.sla_days} أيام${dl.previous_owner_name ? ' · محوّلة إليك' : ''}`}</div>
            </div>
            <span class="badge ${dl.status === 'pending_accept' ? 'danger' : (dl.days_left <= 5 ? 'warn' : 'aqua')}">${dl.status === 'pending_accept' ? 'استلم الآن' : `${dl.days_left} يوم`}</span>
          </div>`).join('')}
      </div>
    </section>` : ''}

    <section class="card">
      <div class="card-h">
        <h2>${icon('bell')} تنبيهات المرشد والمتابعات</h2>
        <span class="badge ${urgent.length ? 'danger' : 'ok'}">${urgent.length ? `${urgent.length} عاجلة` : 'ممتاز'}</span>
      </div>
      <div id="hm-alerts">
        ${d.alerts.length ? d.alerts.slice(0, 8).map((a, idx) => renderAlert(a, idx)).join('') : '<p class="muted small">لا توجد متابعات متأخرة حالياً — ممتاز! ابدأ بالتواصل مع عملاء جدد.</p>'}
      </div>
      ${d.alerts.length > 8 ? `<button class="btn ghost sm block" style="margin-top:10px" id="hm-more-alerts">عرض كل التنبيهات (${d.alerts.length})</button>` : ''}
    </section>

    <section class="card">
      <div class="card-h">
        <h2>${icon('spark')} أفكار لتنتج أكثر وأكثر</h2>
        <a href="#/tips" class="small">كل الأفكار والإعلانات</a>
      </div>
      <div class="stack" style="gap:10px">
        ${[d.idea, d.idea2].filter(Boolean).map((id) => `
          <div class="alert-item info" style="background:var(--aqua-50)">
            <div class="ai">${icon('bulb', 'sm')}</div>
            <div class="tx">
              <div style="font-weight:700;color:var(--navy-800)">${esc(id.title)}</div>
              <div class="small" style="color:var(--ink-2);margin-top:2px">${esc(id.text)}</div>
              <div class="acts">
                <button class="btn sm" data-add-idea="${esc(id.title)}">${icon('plus', 'sm')} أضفها لمهام اليوم</button>
                <button class="btn outline sm" data-open-ads>${icon('copy', 'sm')} إعلان جاهز للنسخ</button>
              </div>
            </div>
          </div>`).join('')}
      </div>
    </section>

    <div class="grid two">
      <section class="card">
        <div class="card-h">
          <h3>${icon('calendar')} مهامك اليوم</h3>
          <div class="row" style="gap:6px">
            <button class="btn outline sm" id="hm-gen-tasks">${icon('spark', 'sm')} توليد مهام</button>
            <a href="#/daily" class="small">إدارة</a>
          </div>
        </div>
        <div id="hm-tasks">
          ${d.tasks.length ? d.tasks.map((t) => `
            <div class="task ${t.done ? 'done' : ''}">
              <button class="check ${t.done ? 'on' : ''}" data-tk="${t.id}" data-done="${t.done}">${icon('check', 'sm')}</button>
              <div class="tt">${esc(t.title)}${t.source === 'mentor' ? ' <span class="badge aqua" style="font-size:.66rem">المرشد</span>' : ''}</div>
            </div>`).join('') : '<p class="muted small">اضغط "توليد مهام" ليجهز لك المرشد خطة عملك اليوم.</p>'}
        </div>
      </section>

      <section class="card">
        <div class="card-h">
          <h3>${icon('chart')} نشاطك آخر 7 أيام</h3>
          <span class="small muted">إجمالي التواصل</span>
        </div>
        <div class="chart">
          ${d.week.map((w, i) => `
            <div class="col ${i === d.week.length - 1 ? 'today' : ''}">
              <b class="num">${w.touches}</b>
              <i style="height:${Math.max(4, Math.round((w.touches / maxW) * 62))}px"></i>
              <span>${dayLabel(w.date)}</span>
            </div>`).join('')}
        </div>
        <hr class="divider">
        <div class="tip">
          <div class="ti">${icon('star', 'sm')}</div>
          <div>
            <span class="badge aqua" style="margin-bottom:4px">نصيحة اليوم · ${esc(d.tip.cat)}</span>
            <p class="small">${esc(d.tip.text)}</p>
          </div>
        </div>
      </section>
    </div>
  </div>`;

  const openRapidQueue = async () => {
    try {
      const { rows } = await api('/next-leads');
      if (!rows || !rows.length) {
        toast('لا توجد جهات اتصال متأخرة حالياً — أضف عملاء أو وسطاء جدد!', 'info');
        return;
      }
      let idx = 0;
      sheet({
        title: `🎯 جلسة التواصل السريع (${rows.length} أولويات الآن)`,
        wide: true,
        body: '<div id="rq-body" class="stack" style="gap:12px"></div>',
        onMount: (sEl, close) => {
          const paintLead = () => {
            const c = rows[idx];
            if (!c) { close(); renderHome(el); return; }
            const box = $('#rq-body', sEl);
            box.innerHTML = `
              <div class="spread">
                <span class="badge aqua">الأولوية ${idx + 1} من ${rows.length}</span>
                <span class="badge danger">${esc(c.reason)}</span>
              </div>
              <div class="card flat stack" style="gap:6px;background:var(--aqua-50)">
                <div style="font-size:1.1rem;font-weight:800;color:var(--navy-900)">${esc(c.company || c.name)} ${c.type === 'broker' ? '<span class="badge navy">وسيط</span>' : ''}</div>
                <div class="small muted">${c.company && c.name ? `المسؤول: ${esc(c.name)} · ` : ''}الجوال: <b class="ltr">${esc(c.phone || 'غير مسجل')}</b></div>
              </div>
              <div class="field">
                <label>💬 رسالة واتساب الذكية الجاهزة (يمكنك تعديلها قبل الإرسال)</label>
                <textarea class="input small" id="rq-wa-txt" rows="3" style="line-height:1.7">${esc(c.suggested_wa)}</textarea>
              </div>
              <div class="row wrap" style="gap:8px">
                ${c.phone ? `<a class="btn chrome grow" href="${telLink(c.phone)}">${icon('phone', 'sm')} اتصال الآن</a>` : ''}
                ${c.phone ? `<button type="button" class="btn ok grow" id="rq-send-wa">${icon('wa', 'sm')} إرسال عبر واتساب</button>` : ''}
                <button type="button" class="btn grow" id="rq-log">${icon('check', 'sm')} توثيق الاتصال (مع الصورة)</button>
                <button type="button" class="btn outline" id="rq-next">⏭️ التالي</button>
              </div>`;
            if ($('#rq-send-wa', box)) {
              $('#rq-send-wa', box).onclick = () => {
                window.open(waLink(c.phone, $('#rq-wa-txt', box).value), '_blank', 'noopener');
              };
            }
            $('#rq-log', box).onclick = () => {
              openLogSheet(c, () => {
                toast('تم توثيق التواصل ✓ — ننتقل للعميل التالي!');
                idx++;
                if (idx >= rows.length) { close(); renderHome(el); }
                else paintLead();
              });
            };
            $('#rq-next', box).onclick = () => {
              idx = (idx + 1) % rows.length;
              paintLead();
            };
          };
          paintLead();
        },
      });
    } catch (err) { fail(err); }
  };

  if ($('#hm-next-leads', el)) $('#hm-next-leads', el).onclick = openRapidQueue;
  if ($('#hm-next-leads-2', el)) $('#hm-next-leads-2', el).onclick = openRapidQueue;
  if ($('#hm-guest-session', el)) {
    $('#hm-guest-session', el).onclick = () => openQuickGuestSessionModal({ deals: myDeals, onCreated: () => renderHome(el) });
  }
  if ($('#hm-focus-sprint', el)) {
    let focusIv = null;
    $('#hm-focus-sprint', el).onclick = () => {
      const bar = $('#hm-focus-bar', el);
      const tm = $('#hm-focus-tm', el);
      if (focusIv) clearInterval(focusIv);
      let secs = 25 * 60;
      bar.classList.remove('hidden');
      const tick = () => {
        if (!document.body.contains(tm)) { clearInterval(focusIv); return; }
        const m = String(Math.floor(secs / 60)).padStart(2, '0');
        const s2 = String(secs % 60).padStart(2, '0');
        tm.textContent = `${m}:${s2}`;
        if (secs <= 0) {
          clearInterval(focusIv);
          bar.classList.add('hidden');
          toast('🎉 كفو! أنهيت جلسة التركيز 25 دقيقة بنجاح — استراحة 5 دقائق ثم جولة جديدة!');
          return;
        }
        secs--;
      };
      tick();
      focusIv = setInterval(tick, 1000);
      toast('🔥 بدأت جلسة تركيز 25 دقيقة — انطلق في 5 مكالمات مركزة!');
    };
    if ($('#hm-focus-stop', el)) {
      $('#hm-focus-stop', el).onclick = () => {
        if (focusIv) clearInterval(focusIv);
        $('#hm-focus-bar', el)?.classList.add('hidden');
        toast('تم إيقاف جلسة التركيز');
      };
    }
  }
  if ($('#hm-ask', el)) $('#hm-ask', el).onclick = () => openAskMentorSheet(d.coachTopics || []);
  $('#hm-rec', el).onclick = () => go('#/recommend');
  $('#hm-calc', el).onclick = () => go('#/calculator');
  $('#hm-add', el).onclick = () => openContactForm({}, () => renderHome(el));
  $('#hm-daily', el).onclick = () => go('#/daily');
  if ($('#hm-gen-tasks', el)) {
    $('#hm-gen-tasks', el).onclick = async (e) => {
      const btn = e.currentTarget; btn.disabled = true;
      try {
        const r = await api('/assistant/generate-tasks', { method: 'POST' });
        toast(r.createdCount ? `أضاف المرشد ${r.createdCount} مهام جديدة ليومك` : 'مهامك اليوم محدثة بالفعل');
        renderHome(el);
      } catch (err) { fail(err); btn.disabled = false; }
    };
  }
  $$('[data-go-deal]', el).forEach((x) => { x.onclick = () => go(`#/deal/${x.dataset.goDeal}`); });

  bindAlertActions(el, d.alerts, () => renderHome(el));
  const moreBtn = $('#hm-more-alerts', el);
  if (moreBtn) {
    moreBtn.onclick = () => {
      $('#hm-alerts', el).innerHTML = d.alerts.map((a, idx) => renderAlert(a, idx)).join('');
      moreBtn.remove();
      bindAlertActions(el, d.alerts, () => renderHome(el));
    };
  }
  $$('[data-add-idea]', el).forEach((b) => {
    b.onclick = async () => {
      try { await api('/tasks', { method: 'POST', body: { title: b.dataset.addIdea, source: 'idea' } }); toast('أُضيفت الفكرة لمهامك اليوم'); renderHome(el); } catch (e) { fail(e); }
    };
  });
  $$('[data-open-ads]', el).forEach((b) => { b.onclick = () => openAdsSheet(d.adTemplates || []); });
  $$('[data-tk]', el).forEach((b) => {
    b.onclick = async () => {
      const done = b.dataset.done !== '1';
      try { await api(`/tasks/${b.dataset.tk}`, { method: 'PUT', body: { done } }); renderHome(el); } catch (e) { fail(e); }
    };
  });
}

function openAskMentorSheet(topics) {
  sheet({
    title: 'اسأل المرشد الآلي (تسويق ومبيعات)',
    body: `<div class="stack">
      <p class="small muted">اختر موقفاً يواجهك الآن مع عميل، أو اكتب سؤالك في التسويق والمبيعات ليعطيك المرشد الخطوات والرد الجاهز:</p>
      <div class="row wrap" style="gap:6px">
        ${topics.map((t) => `<button type="button" class="btn outline sm" data-topic="${esc(t.id)}">${esc(t.title)}</button>`).join('')}
      </div>
      <form class="row" id="ask-form" style="gap:8px">
        <input class="input grow" id="ask-in" placeholder="اكتب سؤالك (مثلاً: العميل يقول الفائدة عالية)…" required>
        <button class="btn" type="submit">${icon('send', 'sm')} اسأل</button>
      </form>
      <div id="ask-out"></div>
    </div>`,
    onMount: (sEl) => {
      const ask = async (q) => {
        const out = $('#ask-out', sEl);
        out.innerHTML = '<div class="small muted">يفكر المرشد…</div>';
        try {
          const { answer: a } = await api('/assistant/ask', { method: 'POST', body: { question: q } });
          out.innerHTML = `<div class="card flat stack" style="background:var(--aqua-50);gap:10px">
            <div style="font-weight:700;color:var(--navy-900)">${esc(a.title)}</div>
            <p class="small" style="color:var(--ink-2)">${esc(a.advice)}</p>
            <div class="stack" style="gap:4px">
              <div class="xs" style="font-weight:700;color:var(--navy-800)">الخطوات العملية:</div>
              ${(a.steps || []).map((st, i) => `<div class="xs">${i + 1}. ${esc(st)}</div>`).join('')}
            </div>
            ${a.script ? `<div class="card flat" style="background:#fff">
              <div class="spread" style="margin-bottom:6px">
                <span class="badge aqua">رد جاهز للنسخ والإرسال</span>
                <button type="button" class="btn sm" id="ask-copy">${icon('copy', 'sm')} نسخ</button>
              </div>
              <p class="small" style="line-height:1.7">${esc(a.script)}</p>
            </div>` : ''}
          </div>`;
          if ($('#ask-copy', out)) $('#ask-copy', out).onclick = () => copyText(a.script);
        } catch (err) { fail(err); }
      };
      $$('[data-topic]', sEl).forEach((b) => { b.onclick = () => ask(b.dataset.topic); });
      $('#ask-form', sEl).onsubmit = (e) => { e.preventDefault(); ask($('#ask-in', sEl).value); };
    },
  });
}

function renderAlert(a, idx) {
  const ic = (a.kind === 'repeat_financing' || a.kind === 'reengage_unfunded') ? 'spark' : a.level === 'danger' ? 'alert' : a.level === 'warn' ? 'clock' : 'info';
  const greetingMsg = a.kind === 'repeat_financing'
    ? `السلام عليكم ${a.contactName}، أتمنى لكم التوفيق والبركة — مرّ أكثر من 90 يوماً على التمويل السابق لـ ${a.company || a.contactName}، وحبيت أتواصل معك وأعرض عليك خيارات تمويل جديد/إضافي بشروط مميزة، هل يناسبك نتواصل اليوم؟`
    : a.kind === 'reengage_unfunded'
      ? `السلام عليكم ${a.contactName}، حبيت أسلم عليك وأطمئن على وضع ${a.company || 'المنشأة'} — مرّت فترة على تواصلنا السابق وحبيت أتأكد إذا تحسّنت الأمور أو زال العائق السابق لنرفع لكم طلب تمويل جديد بشروط ممتازة، هل يناسبك نتواصل اليوم؟`
      : a.contactType === 'broker'
        ? `السلام عليكم ${a.contactName}، حبيت أسلم عليك وأسأل عن أخبارك، هل فيه معاملات جديدة نقدر نخدمك فيها؟`
        : `السلام عليكم ${a.contactName}، نتابع معك بخصوص طلب التمويل — هل يناسبك نتواصل اليوم؟`;
  return `<div class="alert-item ${a.level}" style="animation-delay:${Math.min(idx, 6) * 0.04}s">
    <div class="ai">${icon(ic, 'sm')}</div>
    <div class="tx">
      <div>${esc(a.text)}</div>
      <div class="acts">
        ${a.phone ? `<a class="btn sm" href="${telLink(a.phone)}" data-call-id="${a.contactId}">${icon('phone', 'sm')} اتصال</a>` : ''}
        ${a.phone ? `<a class="btn ok sm" target="_blank" rel="noopener" href="${waLink(a.phone, greetingMsg)}">${icon('wa', 'sm')} واتساب</a>` : ''}
        ${a.contactId ? `<button class="btn outline sm" data-log-id="${a.contactId}" data-log-name="${esc(a.contactName)}" data-log-type="${a.contactType}">${icon('check', 'sm')} سجّل التواصل</button>` : ''}
        ${a.contactId ? `<button class="btn ghost sm" data-open-id="${a.contactId}">الملف</button>` : ''}
        ${a.action ? `<button class="btn sm" data-go="#/${a.action}">افتح الآن</button>` : ''}
      </div>
    </div>
  </div>`;
}

function bindAlertActions(el, alerts, reload) {
  $$('[data-log-id]', el).forEach((b) => {
    b.onclick = () => openLogSheet({ id: Number(b.dataset.logId), name: b.dataset.logName, type: b.dataset.logType }, reload);
  });
  $$('[data-open-id]', el).forEach((b) => { b.onclick = () => go(`#/contact/${b.dataset.openId}`); });
  $$('[data-go]', el).forEach((b) => { b.onclick = () => go(b.dataset.go); });
}

export function openAdsSheet(templates) {
  sheet({
    title: 'إعلانات ورسائل جاهزة للنسخ والنشر',
    body: `<div class="stack">
      <p class="small muted">انسخ أي إعلان وانشره على فيسبوك، حالة الواتساب، سناب شات، أو أرسله لقائمة عملائك ووسطائك:</p>
      ${templates.map((t, i) => `
        <div class="card flat" style="background:var(--silver-50)">
          <div class="spread" style="margin-bottom:8px">
            <span class="badge aqua">${esc(t.channel)}</span>
            <button class="btn sm" data-copy-ad="${i}">${icon('copy', 'sm')} نسخ النص</button>
          </div>
          <pre style="margin:0;white-space:pre-wrap;font-family:inherit;font-size:.88rem;line-height:1.7">${esc(t.text)}</pre>
        </div>`).join('')}
    </div>`,
    onMount: (sEl) => {
      $$('[data-copy-ad]', sEl).forEach((b) => { b.onclick = () => copyText(templates[Number(b.dataset.copyAd)].text); });
    },
  });
}
