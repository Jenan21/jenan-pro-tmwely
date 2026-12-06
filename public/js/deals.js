// ===== توزيع المعاملات العشوائي العادل + متابعة المهلة والملفات =====
import { state, api, icon, esc, toast, fail, $, $$, sheet, confirmBox, fmtDT, fmtDate, telLink, waLink, go, empty, money, copyText } from './core.js';
import { setTitle } from './app.js';

const DOC_PRESETS = {
  general: [
    'صورة السجل التجاري', 'صورة الهوية الوطنية', 'شهادة التأمينات الاجتماعية', 'شهادة التوطين',
    'شهادة الزكاة والدخل', 'شهادة ضريبة القيمة المضافة', 'آخر 6 إقرارات ضريبية',
    'العنوان الوطني (منشأة وشخصي)', 'عقد الإيجار', 'كشف حساب لآخر 12 شهر (إكسل + PDF)',
    'رخصة بلدي', 'ترخيص النشاط (إن وجد)', 'القوائم المالية (إن وجدت)', 'دراسة جدوى للمشروع', 'بروفايل النشاط',
  ],
  rajhi_pos: [
    'السجل التجاري', 'شهادة التوطين', 'رخصة البلدية (بلدي)', 'العنوان الوطني للمنشأة والشخصي',
    'مستخرج تجاري', 'صور للنشاط (من الداخل والخارج)', 'الموقع من جوجل ماب (Google Maps)',
  ],
  rajhi_tax: [
    'السجل التجاري', 'شهادة التوطين', 'رخصة البلدية (بلدي)', 'العنوان الوطني للمنشأة والشخصي',
    'مستخرج تجاري', 'صور للنشاط (من الداخل والخارج)', 'الموقع من جوجل ماب (Google Maps)',
    'الإقرارات الضريبية لآخر 24 شهراً', 'إشعارات السداد الضريبي لآخر 24 شهراً', 'شهادة ضريبة القيمة المضافة',
  ],
};

function statusInfo(d) {
  if (d.status === 'pending_accept') return { cls: 'warn', text: 'بانتظار الاستلام' };
  if (d.status === 'completed') return { cls: 'ok', text: 'تم تقديم الطلب' };
  if (d.status === 'cancelled') return { cls: '', text: 'ملغاة' };
  const days = d.days_left ?? 0;
  if (days <= 2) return { cls: 'danger', text: `تحت التجهيز · باقي ${days} يوم` };
  if (days <= (d.sla_days >= 10 ? 5 : 3)) return { cls: 'warn', text: `تحت التجهيز · باقي ${days} أيام` };
  return { cls: 'aqua', text: `تحت التجهيز · باقي ${days} أيام` };
}

function dealCardHtml(d, isAdmin) {
  const st = statusInfo(d);
  const title = d.company || d.client_name || d.phone;
  const pct = d.status === 'in_progress' && d.sla_days
    ? Math.max(4, Math.min(100, Math.round(((d.sla_days - (d.days_left ?? 0)) / d.sla_days) * 100)))
    : (d.status === 'completed' ? 100 : 0);
  return `<div class="card flat" style="cursor:pointer" data-deal="${d.id}">
    <div class="spread" style="align-items:flex-start">
      <div class="grow" style="min-width:0">
        <div class="row wrap" style="gap:6px">
          <strong style="font-size:1rem">${esc(title)}</strong>
          <span class="badge ${st.cls}">${st.text}</span>
          ${d.reassigned_count ? `<span class="badge navy">محوّلة (مهلة ${d.sla_days} أيام)</span>` : ''}
        </div>
        <div class="small muted" style="margin-top:3px">
          ${[d.client_name && d.company ? d.client_name : null, d.phone, d.financing_type, isAdmin ? `الموظف: ${d.assigned_name}` : null].filter(Boolean).map(esc).join(' · ')}
        </div>
        ${d.previous_owner_name ? `<div class="xs" style="color:var(--warn);margin-top:3px">محوّلة من: ${esc(d.previous_owner_name)} (انتهت مهلته)</div>` : ''}
      </div>
      <div class="row" style="gap:6px" onclick="event.stopPropagation()">
        ${d.phone && d.phone !== '—' ? `<a class="iconbtn call" href="${telLink(d.phone)}" title="اتصال">${icon('phone', 'sm')}</a>` : ''}
        ${d.phone && d.phone !== '—' ? `<a class="iconbtn wa" target="_blank" rel="noopener" href="${waLink(d.phone)}" title="واتساب">${icon('wa', 'sm')}</a>` : ''}
      </div>
    </div>
    ${d.status === 'in_progress' ? `<div class="bar" style="margin-top:10px"><i style="width:${pct}%;background:${st.cls === 'danger' ? 'var(--danger)' : st.cls === 'warn' ? 'var(--warn)' : 'var(--aqua-grad)'}"></i></div>` : ''}
    <div class="row wrap xs muted" style="margin-top:8px;gap:10px">
      <span>الاستلام: <b>${d.accepted_at ? fmtDT(d.accepted_at) : 'لم يُستلم بعد'}</b></span>
      <span>التقديم: <b>${d.completed_at ? fmtDT(d.completed_at) : (d.status === 'in_progress' ? 'تحت التجهيز' : '—')}</b></span>
      <span>${d.files_count ? `📎 ${d.files_count} ملفات` : 'بدون مرفقات'}</span>
    </div>
    ${!isAdmin && d.status === 'pending_accept' ? `<div style="margin-top:10px" onclick="event.stopPropagation()">
      <button class="btn ok block" data-accept="${d.id}">${icon('check', 'sm')} تم الاستلام — ابدأ تسجيل البيانات والعد التنازلي (10 أيام)</button>
    </div>` : ''}
  </div>`;
}

// ===== شاشة الموظف: معاملاتي المسندة =====
export async function renderMyDeals(el) {
  setTitle('معاملاتي', 'المعاملات المسندة إليك والعد التنازلي');
  const { rows } = await api('/deals');
  const pending = rows.filter((d) => d.status === 'pending_accept');
  const active = rows.filter((d) => d.status === 'in_progress');
  const done = rows.filter((d) => d.status === 'completed');

  el.innerHTML = `<div class="stack">
    ${pending.length ? `<div class="banner" style="background:var(--danger-50);color:var(--danger)">${icon('bell', 'sm')}<span>لديك <b>${pending.length}</b> معاملة جديدة بانتظار الضغط على "تم الاستلام" وتسجيل بياناتها.</span></div>` : ''}
    <div class="kpis">
      <div class="kpi"><div class="l">بانتظار الاستلام</div><div class="v num">${pending.length}</div></div>
      <div class="kpi"><div class="l">تحت التجهيز</div><div class="v num">${active.length}</div></div>
      <div class="kpi"><div class="l">تم تقديمها</div><div class="v num">${done.length}</div></div>
      <div class="kpi"><div class="l">الإجمالي</div><div class="v num">${rows.length}</div></div>
    </div>
    ${rows.length ? rows.map((d) => dealCardHtml(d, false)).join('') : `<div class="card">${empty('briefcase', 'لا توجد معاملات مسندة إليك حالياً', 'ستظهر هنا فور توزيع معاملة جديدة عليك من المدير')}</div>`}
  </div>`;

  $$('[data-deal]', el).forEach((c) => { c.onclick = () => go(`#/deal/${c.dataset.deal}`); });
  $$('[data-accept]', el).forEach((b) => {
    b.onclick = async () => {
      b.disabled = true;
      try {
        await api(`/deals/${b.dataset.accept}/accept`, { method: 'POST' });
        toast('تم الاستلام! سجّل بيانات المعاملة الآن — بدأت مهلة 10 أيام');
        go(`#/deal/${b.dataset.accept}`);
      } catch (e) { fail(e); b.disabled = false; }
    };
  });
}

// ===== شاشة المدير: توزيع المعاملات العشوائي العادل + بيان معاملات كل موظف =====
export async function renderAdminDeals(el) {
  setTitle('توزيع المعاملات وبيان الموظفين', 'إسناد عادل ومتابعة ما قُدّم وتحت التجهيز وتواريخها');
  const data = await api('/admin/deals');
  const rows = data.rows;
  const fairness = data.fairness || [];
  let filter = 'all';
  let empFilter = 0;

  const totPending = rows.filter((x) => x.status === 'pending_accept').length;
  const totProg = rows.filter((x) => x.status === 'in_progress').length;
  const totDone = rows.filter((x) => x.status === 'completed').length;

  el.innerHTML = `<div class="stack">
    <form class="card stack" id="ad-dl-form">
      <div class="card-h">
        <h2>${icon('spark')} توزيع معاملة جديدة (عشوائي + عادل)</h2>
        <span class="badge aqua">تلقائي</span>
      </div>
      <p class="xs muted">أدخل رقم التواصل أو معلومات المنشأة — سيختار النظام تلقائياً وبشكل عشوائي وعادل الموظف الأقل عبئاً، ويرسلها له فوراً (مهلة 10 أيام، تنبيه عند 5 أيام، وسحب وتحويل تلقائي بمهلة 7 أيام عند عدم الإكمال).</p>
      <div class="form-grid two">
        <div class="field"><label>رقم التواصل *</label><input class="input ltr" id="dl-phone" type="tel" required placeholder="05xxxxxxxx"></div>
        <div class="field"><label>اسم المنشأة / الشركة</label><input class="input" id="dl-comp" placeholder="مؤسسة أو شركة…"></div>
      </div>
      <div class="form-grid two">
        <div class="field"><label>اسم العميل / المسؤول</label><input class="input" id="dl-name" placeholder="الاسم"></div>
        <div class="field"><label>نوع التمويل / النشاط</label><input class="input" id="dl-type" placeholder="نقاط بيع، إقرارات، مؤسسات، مقاولات…"></div>
      </div>
      <div class="field"><label>معلومات إضافية للموظف</label><textarea class="input" id="dl-notes" style="min-height:68px" placeholder="أي تفاصيل أولية عن المنشأة أو طلب العميل…"></textarea></div>
      <button class="btn lg block" type="submit" id="dl-submit">${icon('spark')} اختيار موظف عشوائياً وعادلاً وإرسال المعاملة</button>
    </form>

    <div class="kpis">
      <div class="kpi"><div class="l">بانتظار الاستلام</div><div class="v num">${totPending}</div></div>
      <div class="kpi"><div class="l">تحت التجهيز</div><div class="v num" style="color:var(--aqua-700)">${totProg}</div></div>
      <div class="kpi"><div class="l">تم تقديمها</div><div class="v num" style="color:var(--ok)">${totDone}</div></div>
      <div class="kpi"><div class="l">إجمالي المعاملات</div><div class="v num">${rows.length}</div></div>
    </div>

    ${fairness.length ? `<section class="card">
      <div class="card-h">
        <h3>${icon('chart')} بيان عدد المعاملات لكل موظف (اضغط على الموظف للتصفية)</h3>
        <a class="btn ok sm" id="dl-csv" href="/api/admin/deals?format=csv">${icon('download', 'sm')} تصدير Excel</a>
      </div>
      <div class="table-wrap"><table class="t">
        <thead><tr>
          <th>الموظف</th>
          <th>بانتظار الاستلام</th>
          <th>تحت التجهيز</th>
          <th>تم تقديمها</th>
          <th>الإجمالي</th>
          <th>آخر تاريخ استلام</th>
          <th>آخر تاريخ تقديم</th>
        </tr></thead>
        <tbody>
          ${fairness.map((f) => `<tr class="clickable" data-emp-row="${f.id}">
            <td><b>${esc(f.full_name)}</b>${!f.active ? ' <span class="badge danger">موقوف</span>' : ''}</td>
            <td class="num">${f.pending_count ? `<span class="badge warn">${f.pending_count}</span>` : '0'}</td>
            <td class="num"><span class="badge ${f.in_progress_count ? 'aqua' : ''}">${f.in_progress_count}</span></td>
            <td class="num"><span class="badge ${f.completed_count ? 'ok' : ''}">${f.completed_count}</span></td>
            <td class="num"><b>${f.total_count}</b></td>
            <td class="xs">${f.last_accepted_at ? fmtDT(f.last_accepted_at) : '—'}</td>
            <td class="xs">${f.last_submitted_at ? fmtDT(f.last_submitted_at) : '—'}</td>
          </tr>`).join('')}
        </tbody>
      </table></div>
    </section>` : `<div class="banner">${icon('users', 'sm')}<span>لا يوجد موظفون نشطون حالياً — اعتمد أو أضف موظفين من قسم الموظفين أولاً.</span></div>`}

    <section class="card stack" style="gap:10px">
      <div class="spread wrap" style="gap:8px">
        <h3>${icon('list')} كشف المعاملات التفصيلي (تواريخ الاستلام والتقديم)</h3>
        <div class="row" style="gap:8px">
          <select class="input" id="dl-emp-sel" style="width:auto;min-width:170px">
            <option value="0">كل الموظفين (${rows.length})</option>
            ${fairness.map((f) => `<option value="${f.id}">${esc(f.full_name)} (${f.total_count})</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="seg" id="dl-tabs">
        <button data-f="all" class="on">الكل (${rows.length})</button>
        <button data-f="pending_accept">بانتظار الاستلام (${totPending})</button>
        <button data-f="in_progress">تحت التجهيز (${totProg})</button>
        <button data-f="completed">تم تقديمها (${totDone})</button>
      </div>
      <div id="dl-table-wrap"></div>
    </section>

    <div class="stack" id="dl-list" style="gap:10px"></div>
  </div>`;

  const paint = () => {
    const byEmp = empFilter ? rows.filter((x) => Number(x.assigned_to) === empFilter) : rows;
    const list = filter === 'all' ? byEmp : byEmp.filter((x) => x.status === filter);
    $('#dl-csv', el)?.setAttribute('href', empFilter ? `/api/admin/deals?format=csv&employee=${empFilter}` : '/api/admin/deals?format=csv');
    $$('[data-emp-row]', el).forEach((tr) => { tr.style.background = Number(tr.dataset.empRow) === empFilter ? 'var(--aqua-50)' : ''; });

    const tw = $('#dl-table-wrap', el);
    tw.innerHTML = list.length ? `<div class="table-wrap"><table class="t">
      <thead><tr><th>المنشأة / العميل</th><th>الموظف</th><th>الحالة</th><th>تاريخ الاستلام</th><th>تاريخ تقديم الطلب</th><th>المرفقات</th></tr></thead>
      <tbody>${list.map((d) => {
        const st = statusInfo(d);
        return `<tr class="clickable" data-deal="${d.id}">
          <td><b>${esc(d.company || d.client_name || d.phone)}</b><div class="xs muted">${esc(d.financing_type || d.phone || '')}</div></td>
          <td>${esc(d.assigned_name || '—')}</td>
          <td><span class="badge ${st.cls}">${st.text}</span></td>
          <td class="xs">${d.accepted_at ? fmtDT(d.accepted_at) : '<span class="muted">لم يستلم بعد</span>'}</td>
          <td class="xs">${d.completed_at ? `<b style="color:var(--ok)">${fmtDT(d.completed_at)}</b>` : (d.status === 'in_progress' ? '<span class="muted">تحت التجهيز</span>' : '—')}</td>
          <td class="num">${d.files_count || 0}</td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>` : empty('briefcase', 'لا توجد معاملات مطابقة للتصفية الحالية');

    const box = $('#dl-list', el);
    box.innerHTML = list.map((d) => dealCardHtml(d, true)).join('');
    $$('[data-deal]', el).forEach((c) => { c.onclick = () => go(`#/deal/${c.dataset.deal}`); });
  };

  $$('[data-emp-row]', el).forEach((tr) => {
    tr.onclick = () => {
      const id = Number(tr.dataset.empRow);
      empFilter = empFilter === id ? 0 : id;
      $('#dl-emp-sel', el).value = String(empFilter);
      paint();
    };
  });
  $('#dl-emp-sel', el).onchange = (e) => { empFilter = Number(e.target.value) || 0; paint(); };
  $$('#dl-tabs button', el).forEach((b) => {
    b.onclick = () => { filter = b.dataset.f; $$('#dl-tabs button', el).forEach((x) => x.classList.toggle('on', x === b)); paint(); };
  });
  $('#ad-dl-form', el).onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('#dl-submit', el); btn.disabled = true;
    try {
      const r = await api('/admin/deals', {
        method: 'POST',
        body: { phone: $('#dl-phone', el).value, company: $('#dl-comp', el).value, client_name: $('#dl-name', el).value, financing_type: $('#dl-type', el).value, admin_notes: $('#dl-notes', el).value },
      });
      toast(`تم اختيار "${r.chosen.full_name}" عشوائياً وبشكل عادل وإرسال المعاملة له فوراً!`);
      renderAdminDeals(el);
    } catch (err) { fail(err); btn.disabled = false; }
  };
  paint();
}

// ===== تفاصيل المعاملة (تسجيل البيانات + رفع الملفات + العد التنازلي + الإكمال / التحويل) =====
export async function renderDealDetail(el, id) {
  const isAdmin = state.me.role === 'admin';
  const data = await api(`/deals/${id}`);
  const d = data.deal;
  const st = statusInfo(d);
  setTitle(d.company || d.client_name || `معاملة #${d.id}`, st.text);

  el.innerHTML = `<div class="stack">
    <div class="spread">
      <button class="btn ghost sm" id="dd-back">${icon('right', 'sm')} رجوع</button>
      <div class="row" style="gap:6px">
        ${isAdmin && d.status !== 'completed' ? `<button class="btn outline sm" id="dd-reassign">${icon('refresh', 'sm')} سحب وتحويل لموظف آخر</button>` : ''}
        ${isAdmin ? `<button class="btn ghost sm" id="dd-del" style="color:var(--danger)">${icon('trash', 'sm')}</button>` : ''}
      </div>
    </div>

    ${d.previous_owner_name && !isAdmin && d.status === 'in_progress' ? `
      <div class="banner" style="background:var(--danger-50);color:var(--danger)">
        ${icon('alert', 'sm')}
        <span>هذه المعاملة لم يستطع الموظف <b>${esc(d.previous_owner_name)}</b> إكمالها وقد انتهت مهلته — تم اختيارك لتستكملها خلال <b>${d.sla_days} أيام</b> مع كافة بياناتها وملفاتها أدناه.</span>
      </div>` : ''}

    <section class="hero">
      <div class="spread" style="align-items:flex-start">
        <div>
          <span class="badge ${st.cls}" style="margin-bottom:6px">${st.text}</span>
          <h1>${esc(d.company || d.client_name || d.phone)}</h1>
          <p class="small" style="color:var(--silver-200);margin-top:4px">
            ${[d.client_name, d.phone, d.city, isAdmin ? `الموظف الحالي: ${d.assigned_name}` : null].filter(Boolean).map(esc).join(' · ')}
          </p>
        </div>
        ${d.status === 'in_progress' ? `<div style="text-align:center;background:rgba(255,255,255,.1);padding:10px 14px;border-radius:14px">
          <div class="num" style="font-size:1.6rem;font-weight:700;color:${st.cls === 'danger' ? '#ff9aa5' : 'var(--aqua-300)'}">${d.days_left}</div>
          <div class="xs" style="color:var(--silver-200)">أيام متبقية</div>
        </div>` : ''}
      </div>
      <div class="kpis" style="margin-top:12px">
        <div class="kpi"><div class="l">تاريخ الإسناد</div><div class="xs" style="color:#fff;margin-top:4px">${fmtDT(d.assigned_at || d.created_at)}</div></div>
        <div class="kpi"><div class="l">تاريخ الاستلام</div><div class="xs" style="color:${d.accepted_at ? 'var(--aqua-300)' : 'var(--silver-300)'};margin-top:4px">${d.accepted_at ? fmtDT(d.accepted_at) : 'لم يُستلم بعد'}</div></div>
        <div class="kpi"><div class="l">تاريخ تقديم الطلب</div><div class="xs" style="color:${d.completed_at ? '#86efac' : 'var(--silver-300)'};margin-top:4px">${d.completed_at ? fmtDT(d.completed_at) : (d.status === 'in_progress' ? 'تحت التجهيز' : '—')}</div></div>
        <div class="kpi"><div class="l">الموعد النهائي للمهلة</div><div class="xs" style="color:#fff;margin-top:4px">${d.deadline_at ? fmtDate(d.deadline_at) : '—'}</div></div>
      </div>
      ${d.admin_notes ? `<p class="small" style="margin-top:10px;background:rgba(255,255,255,.08);padding:10px 12px;border-radius:12px"><b>ملاحظة المدير:</b> ${esc(d.admin_notes)}</p>` : ''}
      <div class="row wrap" style="margin-top:14px">
        ${d.phone && d.phone !== '—' ? `<a class="btn chrome sm" href="${telLink(d.phone)}">${icon('phone', 'sm')} اتصال</a>` : ''}
        ${d.phone && d.phone !== '—' ? `<a class="btn ok sm" target="_blank" rel="noopener" href="${waLink(d.phone)}">${icon('wa', 'sm')} واتساب</a>` : ''}
        ${d.contact_id ? `<a class="btn sm" href="#/recommend/${d.contact_id}" style="background:rgba(255,255,255,.15);box-shadow:none">${icon('compass', 'sm')} ترشيح جهة</a>` : ''}
        ${!isAdmin && d.status === 'pending_accept' ? `<button class="btn ok sm" id="dd-accept">${icon('check', 'sm')} تم الاستلام (ابدأ العد 10 أيام)</button>` : ''}
        ${d.status === 'in_progress' ? `<button class="btn ok sm" id="dd-complete">${icon('check', 'sm')} تم إكمال وتقديم المعاملة</button>` : ''}
      </div>
    </section>

    <form class="card stack" id="dd-form">
      <div class="card-h">
        <h2>${icon('edit')} بيانات المعاملة</h2>
        <span class="xs muted">تُحفظ وتنتقل كاملة في حال التحويل</span>
      </div>
      <div class="form-grid two">
        <div class="field"><label>اسم العميل</label><input class="input" id="f-name" value="${esc(d.client_name || '')}"></div>
        <div class="field"><label>اسم المنشأة</label><input class="input" id="f-comp" value="${esc(d.company || '')}"></div>
      </div>
      <div class="form-grid two">
        <div class="field"><label>المدينة</label><input class="input" id="f-city" value="${esc(d.city || '')}"></div>
        <div class="field"><label>نوع التمويل / الجهة المرشحة</label><input class="input" id="f-type" value="${esc(d.financing_type || '')}" placeholder="مثلاً: الراجحي نقاط بيع"></div>
      </div>
      <div class="form-grid two">
        <div class="field"><label>المبلغ المطلوب (ريال)</label><input class="input ltr" type="number" id="f-amt" value="${d.requested_amount || ''}"></div>
        <div class="field"><label>رقم السجل التجاري / النشاط</label><input class="input" id="f-cr" value="${esc(d.details?.cr || '')}"></div>
      </div>
      <div class="field"><label>ملاحظات وتفاصيل المعاملة</label>
        <textarea class="input" id="f-notes" placeholder="سجّل تفاصيل المنشأة، الإيرادات، المستندات الجاهزة والناقصة، وآخر ما وصلت إليه…">${esc(d.employee_notes || '')}</textarea>
      </div>
      <button class="btn block" type="submit">${icon('check', 'sm')} حفظ بيانات المعاملة</button>
    </form>

    <section class="card stack" id="dd-docs-card">
      <div class="card-h">
        <h2>${icon('check')} قائمة التحقق من المستندات المطلوبة</h2>
        <button type="button" class="btn outline sm" id="dd-copy-missing">${icon('copy', 'sm')} نسخ الناقص للعميل</button>
      </div>
      <div class="form-grid two">
        <div class="field"><label>نوع القائمة حسب الجهة المرشحة</label>
          <select class="input" id="dd-doc-preset">
            <option value="general" ${(d.details?.doc_preset || 'general') === 'general' ? 'selected' : ''}>شركات التمويل (التنمية / الأولى / تأجير / عام)</option>
            <option value="rajhi_pos" ${d.details?.doc_preset === 'rajhi_pos' ? 'selected' : ''}>الراجحي أو إمكان — تمويل نقاط بيع (POS)</option>
            <option value="rajhi_tax" ${d.details?.doc_preset === 'rajhi_tax' ? 'selected' : ''}>الراجحي أو إمكان — تمويل إقرارات ضريبية</option>
          </select>
        </div>
        <div class="row wrap" style="align-self:end;gap:12px">
          <label class="row small" style="cursor:pointer;gap:6px"><input type="checkbox" id="dd-foreign" ${d.details?.is_foreign ? 'checked' : ''}><span>شركة أجنبية (ترخيص استثماري)</span></label>
          <label class="row small" style="cursor:pointer;gap:6px"><input type="checkbox" id="dd-contract" ${d.details?.is_contracting ? 'checked' : ''}><span>مقاولات (عقد المشروع)</span></label>
        </div>
      </div>
      <div id="dd-doc-list" class="stack" style="gap:4px"></div>
    </section>

    <section class="card stack">
      <div class="card-h">
        <h2>${icon('file')} ملفات ومستندات المعاملة (${data.files.length})</h2>
        <label class="btn sm" style="cursor:pointer">${icon('plus', 'sm')} رفع ملف
          <input type="file" id="dd-file" class="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt">
        </label>
      </div>
      <p class="xs muted">ارفع السجل التجاري، الإقرارات، كشف نقاط البيع أو أي مستند (حتى 10 ميجا). جميع الملفات تُحفظ وتنتقل تلقائياً إذا حُوّلت المعاملة.</p>
      ${data.files.length ? `<div class="list">
        ${data.files.map((f) => `
          <div class="item">
            <div class="ic info">${icon('file', 'sm')}</div>
            <div class="body">
              <div class="t">${esc(f.original_name)}</div>
              <div class="s">${Math.round((f.size_bytes || 0) / 1024)} ك.ب · ${esc(f.uploader_name || '')} · ${fmtDT(f.created_at)}</div>
            </div>
            <div class="acts">
              <a class="btn outline sm" href="/api/deals/${d.id}/files/${f.id}" target="_blank" rel="noopener">فتح</a>
              <button class="iconbtn" data-rm-file="${f.id}" title="حذف">${icon('trash', 'sm')}</button>
            </div>
          </div>`).join('')}
      </div>` : empty('file', 'لا توجد ملفات مرفقة بعد', 'اضغط "رفع ملف" لإرفاق مستندات المنشأة')}
    </section>

    <section class="card">
      <div class="card-h"><h3>${icon('activity')} سجل حركة المعاملة</h3></div>
      <div class="timeline">
        ${data.history.map((h) => `<div class="tl"><div class="h">${esc(h.details || h.action)}</div><div class="m">${fmtDT(h.created_at)}${h.user_name ? ' · ' + esc(h.user_name) : ''}</div></div>`).join('')}
      </div>
    </section>
  </div>`;

  $('#dd-back', el).onclick = () => go(isAdmin ? '#/admin/deals' : '#/deals');
  if ($('#dd-accept', el)) {
    $('#dd-accept', el).onclick = async () => {
      try { await api(`/deals/${d.id}/accept`, { method: 'POST' }); toast('تم الاستلام — بدأت مهلة 10 أيام! سجّل بيانات المعاملة الآن'); renderDealDetail(el, id); } catch (e) { fail(e); }
    };
  }
  // قائمة التحقق من المستندات (تُحفظ تلقائياً مع المعاملة وتنتقل عند التحويل)
  const docDetails = { ...(d.details || {}) };
  let checkedDocs = new Set(Array.isArray(docDetails.docs_checked) ? docDetails.docs_checked : []);
  const currentDocsList = () => {
    const preset = $('#dd-doc-preset', el).value;
    const list = [...(DOC_PRESETS[preset] || DOC_PRESETS.general)];
    if ($('#dd-foreign', el).checked) list.push('شهادة الترخيص الاستثماري (شركة أجنبية)');
    if ($('#dd-contract', el).checked && preset === 'general') list.push('عقد المشروع (نشاط مقاولات)');
    return list;
  };
  const saveDocMeta = async () => {
    docDetails.doc_preset = $('#dd-doc-preset', el).value;
    docDetails.is_foreign = $('#dd-foreign', el).checked;
    docDetails.is_contracting = $('#dd-contract', el).checked;
    docDetails.docs_checked = [...checkedDocs];
    try { await api(`/deals/${d.id}`, { method: 'PUT', body: { details: docDetails } }); } catch { /* ignore */ }
  };
  const paintDocs = () => {
    const list = currentDocsList();
    $('#dd-doc-list', el).innerHTML = list.map((name, idx) => {
      const on = checkedDocs.has(name);
      return `<div class="task ${on ? 'done' : ''}" style="padding:7px 2px">
        <button type="button" class="check ${on ? 'on' : ''}" data-doc-i="${idx}">${icon('check', 'sm')}</button>
        <div class="tt small">${idx + 1}. ${esc(name)}</div>
      </div>`;
    }).join('');
    $$('[data-doc-i]', el).forEach((b) => {
      b.onclick = () => {
        const name = list[Number(b.dataset.docI)];
        if (checkedDocs.has(name)) checkedDocs.delete(name); else checkedDocs.add(name);
        paintDocs(); saveDocMeta();
      };
    });
  };
  $('#dd-doc-preset', el).onchange = () => { paintDocs(); saveDocMeta(); };
  $('#dd-foreign', el).onchange = () => { paintDocs(); saveDocMeta(); };
  $('#dd-contract', el).onchange = () => { paintDocs(); saveDocMeta(); };
  $('#dd-copy-missing', el).onclick = () => {
    const missing = currentDocsList().filter((x) => !checkedDocs.has(x));
    if (!missing.length) return toast('جميع المستندات مكتملة 🎉');
    copyText(`المستندات المطلوبة لاستكمال طلب التمويل:\n` + missing.map((x, i) => `${i + 1}. ${x}`).join('\n'));
  };
  paintDocs();

  $('#dd-form', el).onsubmit = async (e) => {
    e.preventDefault();
    try {
      docDetails.cr = $('#f-cr', el).value;
      await api(`/deals/${d.id}`, {
        method: 'PUT',
        body: {
          client_name: $('#f-name', el).value, company: $('#f-comp', el).value, city: $('#f-city', el).value,
          financing_type: $('#f-type', el).value, requested_amount: $('#f-amt', el).value,
          employee_notes: $('#f-notes', el).value, details: docDetails,
        },
      });
      toast('تم حفظ بيانات المعاملة');
      renderDealDetail(el, id);
    } catch (err) { fail(err); }
  };
  $('#dd-file', el).onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast('حجم الملف أكبر من 10 ميجابايت', 'err');
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        toast('جارٍ رفع الملف…');
        await api(`/deals/${d.id}/files`, { method: 'POST', body: { name: file.name, mime: file.type, data: reader.result } });
        toast('تم رفع الملف بنجاح');
        renderDealDetail(el, id);
      } catch (err) { fail(err); }
    };
    reader.readAsDataURL(file);
  };
  $$('[data-rm-file]', el).forEach((b) => {
    b.onclick = async () => {
      if (!(await confirmBox('حذف هذا الملف؟', 'حذف', true))) return;
      try { await api(`/deals/${d.id}/files/${b.dataset.rmFile}`, { method: 'DELETE' }); renderDealDetail(el, id); } catch (err) { fail(err); }
    };
  });
  if ($('#dd-complete', el)) {
    $('#dd-complete', el).onclick = async () => {
      if (!(await confirmBox('هل اكتملت المعاملة وتم تقديمها؟ سيتوقف العد التنازلي.'))) return;
      try { await api(`/deals/${d.id}/complete`, { method: 'POST', body: {} }); toast('مبارك! تم تسجيل المعاملة كمكتملة 🎉'); renderDealDetail(el, id); } catch (err) { fail(err); }
    };
  }
  if ($('#dd-reassign', el)) {
    $('#dd-reassign', el).onclick = async () => {
      if (!(await confirmBox('سحب المعاملة مع جميع ملفاتها وتحويلها عشوائياً وعادلاً لموظف آخر بمهلة 7 أيام؟', 'نعم، اسحب وحوّل'))) return;
      try { const r = await api(`/admin/deals/${d.id}/reassign`, { method: 'POST', body: {} }); toast(`تم التحويل إلى ${r.next.full_name} بمهلة 7 أيام`); renderDealDetail(el, id); } catch (err) { fail(err); }
    };
  }
  if ($('#dd-del', el)) {
    $('#dd-del', el).onclick = async () => {
      if (!(await confirmBox('حذف هذه المعاملة نهائياً؟', 'حذف', true))) return;
      try { await api(`/admin/deals/${d.id}`, { method: 'DELETE' }); toast('تم الحذف'); go('#/admin/deals'); } catch (err) { fail(err); }
    };
  }
}
