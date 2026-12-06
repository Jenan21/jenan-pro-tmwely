// ===== شاشة المرشد (الصفحة الرئيسية للموظف) =====
import { state, api, icon, esc, toast, fail, $, $$, firstName, greeting, fmtTime, telLink, waLink, go, copyText, sheet, n } from './core.js';
import { setTitle, setBadge } from './app.js';
import { openLogSheet, openContactForm } from './contacts.js';

export async function renderHome(el) {
  setTitle('المرشد الذكي', state.attendance?.check_in_at ? `حضورك اليوم ${fmtTime(state.attendance.check_in_at)}` : 'جاهز للإنجاز');
  const [d, dealsData] = await Promise.all([api('/assistant'), api('/deals')]);
  const myDeals = (dealsData.rows || []).filter((x) => x.status === 'pending_accept' || x.status === 'in_progress');
  const urgent = d.alerts.filter((a) => a.level === 'danger' || a.level === 'warn');
  setBadge(urgent.length + myDeals.filter((x) => x.status === 'pending_accept').length);

  const s = d.stats;
  const pct = (v, t) => Math.min(100, Math.round((v / (t || 1)) * 100));
  const maxW = Math.max(1, ...d.week.map((w) => w.touches));
  const dayNames = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
  const dayLabel = (iso) => dayNames[new Date(iso + 'T12:00:00Z').getUTCDay()];

  el.innerHTML = `<div class="stack">
    <section class="hero">
      <div class="row" style="align-items:center">
        <div class="grow">
          <h1>${greeting()} يا ${esc(firstName(state.me.full_name))}</h1>
          <p class="lead">${urgent.length
            ? `لديك <b class="aqua">${urgent.length}</b> متابعات تحتاج انتباهك الآن — لا تترك أي عميل أو وسيط يبرد.`
            : 'أداؤك ممتاز اليوم! استمر في التواصل وتوسيع شبكتك.'}</p>
        </div>
        <div class="ring" style="--p:${s.score}"><span>${s.score}</span><small>الإنتاجية</small></div>
      </div>
      <div class="kpis" style="margin-top:16px">
        <div class="kpi"><div class="l">تواصل اليوم</div><div class="v num">${s.touches}<small> / ${s.target}</small></div><div class="bar"><i style="width:${pct(s.touches, s.target)}%"></i></div></div>
        <div class="kpi"><div class="l">عروض مرسلة</div><div class="v num">${s.offers}</div><div class="bar"><i style="width:${pct(s.offers, 3)}%"></i></div></div>
        <div class="kpi"><div class="l">جهات جديدة</div><div class="v num">${s.newContacts}<small> / ${s.newContactsTarget}</small></div><div class="bar"><i style="width:${pct(s.newContacts, s.newContactsTarget)}%"></i></div></div>
        <div class="kpi"><div class="l">مهام منجزة</div><div class="v num">${s.tasksDone}<small> / ${s.tasksTotal}</small></div><div class="bar"><i style="width:${pct(s.tasksDone, s.tasksTotal)}%"></i></div></div>
      </div>
      <div class="row wrap" style="margin-top:14px">
        <button class="btn chrome sm" id="hm-rec">${icon('compass', 'sm')} ترشيح جهة لعميل</button>
        <button class="btn sm" id="hm-calc" style="background:rgba(47,214,236,.18);border:1px solid rgba(47,214,236,.35);box-shadow:none">${icon('calc', 'sm')} حاسبة التمويل</button>
        <button class="btn sm" id="hm-add" style="background:rgba(255,255,255,.12);box-shadow:none">${icon('plus', 'sm')} إضافة عميل / وسيط</button>
        <button class="btn sm" id="hm-daily" style="background:rgba(255,255,255,.12);box-shadow:none">${icon('calendar', 'sm')} خطة وتقرير اليوم</button>
      </div>
    </section>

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
          <a href="#/daily" class="small">إدارة الخطة</a>
        </div>
        <div id="hm-tasks">
          ${d.tasks.length ? d.tasks.map((t) => `
            <div class="task ${t.done ? 'done' : ''}">
              <button class="check ${t.done ? 'on' : ''}" data-tk="${t.id}" data-done="${t.done}">${icon('check', 'sm')}</button>
              <div class="tt">${esc(t.title)}</div>
            </div>`).join('') : '<p class="muted small">لم تكتب خطة يومك بعد — أضف 3 مهام من صفحة <a href="#/daily">يومي</a>.</p>'}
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

  $('#hm-rec', el).onclick = () => go('#/recommend');
  $('#hm-calc', el).onclick = () => go('#/calculator');
  $('#hm-add', el).onclick = () => openContactForm({}, () => renderHome(el));
  $('#hm-daily', el).onclick = () => go('#/daily');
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
