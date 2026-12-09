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
  const sla = d.sla_days || 10;
  if (days <= 2) return { cls: 'danger', text: `⏱️ باقي ${days} يوم من ${sla}` };
  if (days <= (sla >= 10 ? 5 : 3)) return { cls: 'warn', text: `⏱️ باقي ${days} أيام من ${sla}` };
  return { cls: 'aqua', text: `⏱️ باقي ${days} أيام من ${sla}` };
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

// ===== شاشة الموظف: معاملاتي النشطة وإدارة طلبات التمويل (عرض مقسّم) =====
export async function renderMyDeals(el) {
  setTitle('معاملاتي النشطة وإدارة طلبات التمويل', 'متابعة مسار المعاملات، رفع النواقص، وإدارة طلبات العملاء');
  const { rows } = await api('/deals');
  const pending = rows.filter((d) => d.status === 'pending_accept');
  const active = rows.filter((d) => d.status === 'in_progress');
  const done = rows.filter((d) => d.status === 'completed');
  let filter = 'all';
  let qStr = '';
  let selectedId = rows[0]?.id || null;

  el.innerHTML = `<div class="stack adm-exec">
    ${pending.length ? `<div class="banner" style="background:var(--danger-50);color:var(--danger)">${icon('bell', 'sm')}<span>لديك <b>${pending.length}</b> معاملة جديدة بانتظار الضغط على «استلام المعاملة» وتسجيل بياناتها.</span></div>` : ''}

    <div class="seg" id="md-tabs">
      <button data-f="all" class="on">الكل (${rows.length})</button>
      <button data-f="pending_accept">⚠️ بانتظار الاستلام (${pending.length})</button>
      <button data-f="in_progress">⏳ تحت التجهيز (${active.length})</button>
      <button data-f="completed">✅ تم تقديمها (${done.length})</button>
    </div>

    <section class="split-layout">
      <div class="split-main card stack" style="gap:10px">
        <div class="adm-pop-toolbar">
          <input class="pl-inp adm-pop-search" id="md-search" placeholder="🔍 بحث برقم المعاملة، اسم المنشأة، أو الجوال…">
          <button type="button" class="btn sm" id="md-add-deal">${icon('plus', 'sm')} إضافة منشأة جديدة (مهلة 10 أيام)</button>
        </div>
        <div class="stack" id="md-list" style="gap:8px"></div>
      </div>

      <aside class="split-detail card stack" id="md-detail" style="gap:12px"></aside>
    </section>
  </div>`;

  const paintDetail = (list) => {
    const pane = $('#md-detail', el);
    const d = list.find((x) => x.id === selectedId) || list[0] || null;
    selectedId = d ? d.id : null;
    if (!d) {
      pane.innerHTML = empty('briefcase', 'لا توجد معاملات مسندة إليك حالياً', 'ستظهر هنا فور توزيع معاملة جديدة عليك من المدير.');
      return;
    }
    const st = statusInfo(d);
    const step = d.status === 'completed' ? 4 : d.status === 'in_progress' ? (d.files_count > 0 ? 3 : 2) : 1;
    const steps = ['استلام الطلب', 'تجهيز المستندات', 'الرفع للجهة', 'تم التقديم'];
    pane.innerHTML = `
      <div class="spread" style="gap:8px">
        <div>
          <div class="xs muted">معاملة #TRX-${d.id}</div>
          <h3 style="margin-top:2px">${esc(d.company || d.client_name || d.phone)}</h3>
        </div>
        <span class="badge ${st.cls}">${st.text}</span>
      </div>
      <div class="adm-pop-grid2">
        <div class="adm-pop-stat"><span>العميل / المسؤول</span><b>${esc(d.client_name || '—')}</b></div>
        <div class="adm-pop-stat"><span>رقم الجوال</span><b class="ltr">${esc(d.phone || '—')}</b></div>
        <div class="adm-pop-stat"><span>نوع التمويل</span><b>${esc(d.financing_type || 'غير محدد')}</b></div>
        <div class="adm-pop-stat"><span>المهلة المتبقية</span><b>${d.status === 'in_progress' ? `${d.days_left} يوم من ${d.sla_days}` : st.text}</b></div>
      </div>
      <div class="md-steps">
        ${steps.map((lbl, i) => `<div class="md-step ${i + 1 <= step ? 'done' : ''}"><i>${i + 1 <= step ? '✓' : i + 1}</i><span>${lbl}</span></div>`).join('')}
      </div>
      ${d.admin_notes ? `<div class="adm-pop-item"><div class="xs muted" style="font-weight:700">ملاحظة مدير النظام:</div><div class="small" style="margin-top:4px">${esc(d.admin_notes)}</div></div>` : ''}
      ${d.status === 'pending_accept'
        ? `<button type="button" class="pl-submit-btn" id="md-accept-btn">✓ استلام المعاملة الآن وبدء التجهيز</button>`
        : `<button type="button" class="pl-submit-btn" id="md-open-btn">📤 فتح مركز رفع المستندات وتحديث الحالة (${d.files_count || 0})</button>`}
      <div class="row wrap" style="gap:8px">
        <button type="button" class="adm-op-btn grow" id="md-full-btn">📂 عرض كافة التفاصيل والمرفقات</button>
      </div>`;

    if ($('#md-accept-btn', pane)) {
      $('#md-accept-btn', pane).onclick = async () => {
        const btn = $('#md-accept-btn', pane); btn.disabled = true;
        try {
          await api(`/deals/${d.id}/accept`, { method: 'POST' });
          toast('تم الاستلام! سجّل بيانات المعاملة الآن — بدأت مهلة 10 أيام');
          go(`#/deal/${d.id}`);
        } catch (err) { fail(err); btn.disabled = false; }
      };
    }
    if ($('#md-open-btn', pane)) $('#md-open-btn', pane).onclick = () => go(`#/deal/${d.id}`);
    $('#md-full-btn', pane).onclick = () => go(`#/deal/${d.id}`);
  };

  const paint = () => {
    const byF = filter === 'all' ? rows : rows.filter((d) => d.status === filter);
    const qv = qStr.trim().toLowerCase();
    const list = qv ? byF.filter((d) => `${d.id} ${d.company || ''} ${d.client_name || ''} ${d.phone || ''} ${d.financing_type || ''}`.toLowerCase().includes(qv)) : byF;
    if (list.length && !list.some((x) => x.id === selectedId)) selectedId = list[0].id;
    const box = $('#md-list', el);
    box.innerHTML = list.length ? list.map((d) => {
      const st = statusInfo(d);
      return `<div class="adm-pop-item clickable ${d.id === selectedId ? 'row-selected' : ''}" data-sel-md="${d.id}">
        <div class="spread" style="gap:8px">
          <b>#TRX-${d.id} · ${esc(d.company || d.client_name || d.phone)}</b>
          <span class="badge ${st.cls}">${st.text}</span>
        </div>
        <div class="xs muted" style="margin-top:4px">${esc(d.financing_type || d.phone || '')}${d.status === 'in_progress' ? ` · المهلة المتبقية: ${d.days_left} يوم` : ''}</div>
      </div>`;
    }).join('') : empty('briefcase', 'لا توجد معاملات مطابقة');

    $$('[data-sel-md]', box).forEach((card) => {
      card.onclick = () => {
        selectedId = Number(card.dataset.selMd);
        $$('[data-sel-md]', box).forEach((c) => c.classList.toggle('row-selected', Number(c.dataset.selMd) === selectedId));
        paintDetail(list);
      };
    });
    paintDetail(list);
  };

  $$('#md-tabs button', el).forEach((b) => {
    b.onclick = () => { filter = b.dataset.f; $$('#md-tabs button', el).forEach((x) => x.classList.toggle('on', x === b)); paint(); };
  });
  $('#md-search', el).oninput = (e) => { qStr = e.target.value; paint(); };
  if ($('#md-add-deal', el)) {
    $('#md-add-deal', el).onclick = () => {
      let addFiles = [];
      sheet({
        title: 'إضافة منشأة جديدة بسجل المعاملات (مهلة 10 أيام)',
        wide: true,
        body: `<form class="stack" id="md-new-form">
          <div class="banner info">${icon('clock', 'sm')}<span>بمجرد إضافة المنشأة يبدأ العد التنازلي <b>(10 أيام)</b> أمامك، وعند انتهاء المهلة دون إكمالها تُحوَّل تلقائياً مع مرفقاتها كاملة لموظف آخر.</span></div>
          <div class="form-grid two">
            <div class="field"><label>اسم المنشأة / الشركة *</label><input class="input" id="mn-comp" required placeholder="مؤسسة أو شركة…"></div>
            <div class="field"><label>رقم التواصل *</label><input class="input ltr" id="mn-phone" type="tel" required placeholder="05xxxxxxxx"></div>
          </div>
          <div class="form-grid two">
            <div class="field"><label>اسم العميل / المسؤول</label><input class="input" id="mn-name" placeholder="الاسم"></div>
            <div class="field"><label>المدينة</label><input class="input" id="mn-city" placeholder="الرياض، جدة…"></div>
          </div>
          <div class="form-grid two">
            <div class="field"><label>نوع التمويل / الجهة المرشحة</label><input class="input" id="mn-type" placeholder="نقاط بيع، إقرارات، تأجير…"></div>
            <div class="field"><label>المبلغ المطلوب (ريال)</label><input class="input ltr" type="number" id="mn-amt" placeholder="500000"></div>
          </div>
          <div class="field"><label>ملاحظات وتفاصيل</label><textarea class="input" id="mn-notes" style="min-height:60px" placeholder="تفاصيل أولية عن المنشأة…"></textarea></div>
          <div class="card flat stack" style="gap:6px;background:var(--aqua-50);border:1px dashed var(--aqua-400)">
            <div class="spread wrap" style="gap:8px">
              <span class="small" style="font-weight:700">📎 مرفقات المنشأة (اختياري)</span>
              <label class="btn outline sm" style="cursor:pointer">${icon('download', 'sm')} اختيار ملفات
                <input type="file" id="mn-files" class="hidden" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt">
              </label>
            </div>
            <div id="mn-files-list" class="row wrap" style="gap:6px"><span class="xs muted">بدون مرفقات</span></div>
          </div>
          <button class="btn ok lg block" type="submit" id="mn-save">${icon('check')} إضافة المنشأة وبدء العد التنازلي (10 أيام)</button>
        </form>`,
        onMount: (sEl, close) => {
          const paintF = () => {
            const box = $('#mn-files-list', sEl);
            box.innerHTML = addFiles.length
              ? addFiles.map((f, i) => `<span class="badge aqua" style="gap:4px">${esc(f.name)} <button type="button" data-rm-mn="${i}" style="border:0;background:none;color:var(--danger);cursor:pointer;font-weight:800">✕</button></span>`).join('')
              : '<span class="xs muted">بدون مرفقات</span>';
            $$('[data-rm-mn]', box).forEach((b) => { b.onclick = () => { addFiles.splice(Number(b.dataset.rmMn), 1); paintF(); }; });
          };
          $('#mn-files', sEl).onchange = (e) => {
            for (const f of [...(e.target.files || [])]) {
              if (f.size > 10 * 1024 * 1024) { toast(`"${f.name}" أكبر من 10 ميجابايت`, 'err'); continue; }
              addFiles.push(f);
            }
            e.target.value = '';
            paintF();
          };
          const toDataUrl = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
          $('#md-new-form', sEl).onsubmit = async (e) => {
            e.preventDefault();
            const btn = $('#mn-save', sEl); btn.disabled = true;
            try {
              const r = await api('/deals', {
                method: 'POST',
                body: {
                  company: $('#mn-comp', sEl).value, phone: $('#mn-phone', sEl).value, client_name: $('#mn-name', sEl).value,
                  city: $('#mn-city', sEl).value, financing_type: $('#mn-type', sEl).value, requested_amount: $('#mn-amt', sEl).value,
                  employee_notes: $('#mn-notes', sEl).value,
                },
              });
              for (const f of addFiles) {
                try {
                  const dataUrl = await toDataUrl(f);
                  await api(`/deals/${r.deal.id}/files`, { method: 'POST', body: { name: f.name, mime: f.type, data: dataUrl } });
                } catch { /* ignore individual file err */ }
              }
              toast('تمت إضافة المنشأة بنجاح — بدأ العد التنازلي (10 أيام) ✓');
              close();
              renderMyDeals(el);
            } catch (err) { fail(err); btn.disabled = false; }
          };
        },
      });
    };
  }
  paint();
}

// ===== شاشة المدير: توزيع المعاملات العشوائي العادل + بيان معاملات كل موظف =====
export async function renderAdminDeals(el) {
  setTitle('توزيع المعاملات وإدارة الإسناد ومتابعة المهل', 'إدارة التوزيع التلقائي العادل، إسناد المعاملات للموظفين، ومتابعة المهل');
  const data = await api('/admin/deals');
  const rows = data.rows;
  const fairness = data.fairness || [];
  const dist = data.distribution || { mode: 'fair_random', days_until_merit: 15, label: 'توزيع عشوائي عادل' };
  let filter = 'all';
  let empFilter = 0;
  let dealQ = '';

  const totPending = rows.filter((x) => x.status === 'pending_accept').length;
  const totProg = rows.filter((x) => x.status === 'in_progress').length;
  const totDone = rows.filter((x) => x.status === 'completed').length;
  const activeEmps = fairness.filter((f) => f.active).length || 1;
  const avgLoad = ((totPending + totProg) / activeEmps).toFixed(1);
  const nearDue = rows.filter((x) => x.status === 'in_progress' && Number(x.days_left) <= 3 && Number(x.days_left) > 0).length;
  const overdueDeals = rows.filter((x) => x.status === 'in_progress' && Number(x.days_left) <= 0).length;
  const MAX_CAP = 15;

  el.innerHTML = `<div class="stack adm-exec">
    <div class="usr-kpi-grid">
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-deals">${icon('briefcase')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">إجمالي المعاملات الموزعة</div><div class="adm-kpi-v"><b class="num">${rows.length}</b> معاملة</div><div class="adm-kpi-s">إسناد عادل ومتوازن بين الفريق</div></div></div>
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-banks">${icon('spark')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">بانتظار الاستلام الفوري</div><div class="adm-kpi-v"><b class="num">${totPending}</b> معاملة</div><div class="adm-kpi-s">تحت التجهيز: ${totProg} · مقدّمة: ${totDone}</div></div></div>
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-att">${icon('users')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">متوسط حمولة الموظف</div><div class="adm-kpi-v"><b class="num">${avgLoad}</b> معاملة / موظف</div><div class="adm-kpi-s">معدل توزيع عادل متكافئ</div></div></div>
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-est">${icon('bell')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">تقترب من المهلة</div><div class="adm-kpi-v"><b class="num">${nearDue}</b> معاملة</div><div class="adm-kpi-s">تنبيهات المتابعة للموظفين</div></div></div>
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-deals">${icon('alert')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">تجاوز المهلة (10 أيام)</div><div class="adm-kpi-v"><b class="num" style="color:${overdueDeals ? 'var(--danger)' : 'var(--ok)'}">${overdueDeals}</b> معاملة متأخرة</div><div class="adm-kpi-s">${overdueDeals ? 'يتطلب سحب وإعادة إسناد' : 'الالتزام الكامل بمهل الإنجاز'}</div></div></div>
    </div>

    <form class="card stack" id="ad-dl-form">
      <div class="card-h">
        <h2>${icon('spark')} توزيع معاملة جديدة (عشوائي + عادل)</h2>
        <span class="badge aqua">إسناد تلقائي فوري</span>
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
      <div class="field"><label>معلومات إضافية للموظف</label><textarea class="input" id="dl-notes" style="min-height:60px" placeholder="أي تفاصيل أولية عن المنشأة أو طلب العميل…"></textarea></div>
      <div class="card flat stack" style="gap:8px;background:var(--aqua-50);border:1px dashed var(--aqua-400)">
        <div class="spread wrap" style="gap:8px">
          <div style="font-weight:700;font-size:.88rem;color:var(--navy-900)">📎 مرفقات المعاملة (إن وجدت — تذهب مباشرة مع الطلب للموظف)</div>
          <label class="btn outline sm" style="cursor:pointer">
            ${icon('download', 'sm')} اختيار ملفات (PDF / صور / Word / Excel)
            <input type="file" id="dl-files" class="hidden" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt">
          </label>
        </div>
        <div id="dl-files-list" class="row wrap" style="gap:6px"><span class="xs muted">لم يتم إرفاق ملفات بعد (اختياري).</span></div>
      </div>
      <button class="pl-submit-btn" type="submit" id="dl-submit">⚡ اختيار موظف عشوائياً وعادلاً وإرسال المعاملة</button>
    </form>

    <section class="split-layout">
      <div class="split-main card stack" style="gap:10px">
        <div class="spread wrap" style="gap:8px">
          <h3>${icon('list')} كشف المعاملات (اختر معاملة لعرض تفاصيلها وإرسال تعليمات يساراً)</h3>
          <a class="adm-op-btn" style="width:auto" id="dl-csv" href="/api/admin/deals?format=csv">⬇ تصدير Excel</a>
        </div>
        <div class="adm-pop-toolbar">
          <input class="pl-inp adm-pop-search" id="dl-search" placeholder="🔍 بحث باسم المنشأة، العميل، الجوال، أو الموظف…">
          <select class="pl-inp adm-pop-search" id="dl-emp-sel" style="width:auto;min-width:170px">
            <option value="0">كل الموظفين (${rows.length})</option>
            ${fairness.map((f) => `<option value="${f.id}">${esc(f.full_name)} (${f.total_count})</option>`).join('')}
          </select>
        </div>
        <div class="seg" id="dl-tabs">
          <button data-f="all" class="on">الكل (${rows.length})</button>
          <button data-f="pending_accept">بانتظار الاستلام (${totPending})</button>
          <button data-f="in_progress">تحت التجهيز (${totProg})</button>
          <button data-f="completed">تم تقديمها (${totDone})</button>
        </div>
        <div id="dl-table-wrap"></div>
      </div>

      <aside class="split-detail stack" style="gap:12px">
        <div class="card stack" id="dl-detail-pane" style="gap:12px"></div>

        <div class="card stack" style="gap:10px">
          <div class="card-h" style="margin-bottom:0"><h3>حمولة الموظفين الحالية والقدرة الاستيعابية</h3></div>
          ${fairness.length ? fairness.map((f) => {
            const load = (f.pending_count || 0) + (f.in_progress_count || 0);
            const pct = Math.min(100, Math.round((load / MAX_CAP) * 100));
            const pill = !f.active ? '<span class="badge danger">موقوف</span>' : pct >= 85 ? '<span class="badge warn">نشط</span>' : '<span class="badge ok">متاح</span>';
            return `<div class="adm-pop-item spread clickable" data-emp-row="${f.id}">
              <div>
                <b>${esc(f.full_name)}</b> <span class="badge aqua" style="font-size:.72rem">تقييم 15 يوم: ${f.score_15d ?? 0}/100</span>
                <div class="xs muted">الحمولة: ${load} / ${MAX_CAP} معاملة (${pct}%) · مقدّمة: ${f.completed_count || 0} · ${esc(f.grade_15d || '')}</div>
              </div>
              ${pill}
            </div>`;
          }).join('') : '<p class="xs muted">لا يوجد موظفون نشطون حالياً.</p>'}
        </div>

        <div class="card stack" style="gap:8px">
          <div class="card-h" style="margin-bottom:0"><h3>محرك وقواعد التوزيع التلقائي (SLA)</h3></div>
          <div class="adm-pop-item spread"><span>وضع التوزيع الحالي</span><span class="badge ${dist.mode === 'merit_15d' ? 'ok' : 'aqua'}">${esc(dist.label)}</span></div>
          <div class="adm-pop-item spread"><span>معيار الإسناد</span><b>${dist.mode === 'merit_15d' ? 'الأفضل تقييماً (15 يوم)' : 'تساوي الحمولات (أول 15 يوم)'}</b></div>
          <div class="adm-pop-item"><div class="xs muted"><b>القاعدة الذكية:</b> أول 15 يوماً توزيع عشوائي عادل لإتاحة الفرصة للجميع، وبعد مرور 15 يوماً ينتقل تلقائياً لإعطاء الأولوية للأفضل تقييماً من جميع الجوانب (الإنجاز، سرعة الرد خلال ساعة، الحضور، التواصل، التقارير، والمهام) • مهلة الإنجاز 10 أيام • سحب وتحويل تلقائي بمهلة 7 أيام.</div></div>
        </div>
      </aside>
    </section>
  </div>`;

  let selectedDealId = rows[0]?.id || null;

  const paintDetail = (list) => {
    const pane = $('#dl-detail-pane', el);
    const deal = list.find((x) => x.id === selectedDealId) || list[0] || null;
    selectedDealId = deal ? deal.id : null;
    if (!deal) {
      pane.innerHTML = empty('briefcase', 'اختر معاملة من الجدول', 'ستظهر هنا تفاصيل المعاملة كاملة لإرسال التعليمات أو النواقص أو الموافقات للموظف فوراً.');
      return;
    }
    const st = statusInfo(deal);
    pane.innerHTML = `
      <div class="spread" style="gap:8px">
        <div>
          <div class="xs muted">معاملة #${deal.id}</div>
          <h3 style="margin-top:2px">${esc(deal.company || deal.client_name || deal.phone)}</h3>
        </div>
        <span class="badge ${st.cls}">${st.text}</span>
      </div>
      <div class="adm-pop-grid2">
        <div class="adm-pop-stat"><span>الموظف المسؤول</span><b>${esc(deal.assigned_name || 'غير محدد')}</b></div>
        <div class="adm-pop-stat"><span>رقم التواصل</span><b class="ltr">${esc(deal.phone || '—')}</b></div>
        <div class="adm-pop-stat"><span>نوع التمويل</span><b>${esc(deal.financing_type || 'غير محدد')}</b></div>
        <div class="adm-pop-stat"><span>تاريخ الاستلام</span><b>${deal.accepted_at ? fmtDT(deal.accepted_at) : 'بانتظار الاستلام'}</b></div>
      </div>
      ${deal.admin_notes ? `<div class="adm-pop-item"><div class="xs muted">ملاحظات سابقة:</div><div class="small" style="margin-top:3px">${esc(deal.admin_notes)}</div></div>` : ''}
      <hr class="divider" style="margin:2px 0">
      <form class="stack" id="dl-inst-form" style="gap:9px">
        <div class="spread">
          <strong class="small" style="color:var(--navy-900)">📣 إرسال تعليمات للموظف حول هذه المعاملة</strong>
          <select class="input" id="dl-inst-prio" style="width:auto;padding:4px 8px;font-size:.78rem">
            <option value="urgent">🚨 عاجل</option>
            <option value="normal">عادي</option>
          </select>
        </div>
        <div class="row wrap" style="gap:6px">
          <button type="button" class="btn outline sm" data-preset="نواقص مستندات مطلوبة: يرجى استكمال السجل التجاري وكشف الحساب لآخر 6 أشهر ورفعها في ملف المعاملة.">⚠️ نواقص مستندات</button>
          <button type="button" class="btn outline sm" data-preset="تمت الموافقة المبدئية على المعاملة — يرجى استكمال إجراءات الرفع للجهة التمويلية وتحديث الحالة.">✅ موافقة واستكمال</button>
          <button type="button" class="btn outline sm" data-preset="يرجى سرعة التواصل مع العميل اليوم وتحديث حالة المعاملة قبل انتهاء المهلة.">🔄 استعجال متابعة</button>
        </div>
        <textarea class="input" id="dl-inst-body" rows="3" required placeholder="اكتب تعليماتك للموظف (نواقص، موافقة، تعديل بيانات، ملاحظة عاجلة)…"></textarea>
        <button type="submit" class="pl-submit-btn" id="dl-inst-send" ${!deal.assigned_to ? 'disabled' : ''}>📣 إرسال التعليمات لـ ${esc(deal.assigned_name || 'الموظف')} فوراً</button>
      </form>
      <div class="row wrap" style="gap:8px">
        <label class="btn outline sm grow" style="cursor:pointer;justify-content:center">
          ${icon('download', 'sm')} 📎 رفع مرفقات (${deal.files_count || 0})
          <input type="file" id="dl-pane-upload" class="hidden" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt">
        </label>
        <button type="button" class="adm-op-btn grow" id="dl-open-full">📂 فتح ملف المعاملة</button>
        <button type="button" class="btn danger sm" id="dl-pane-del">${icon('trash', 'sm')} حذف</button>
      </div>`;

    $$('[data-preset]', pane).forEach((b) => {
      b.onclick = () => { $('#dl-inst-body', pane).value = b.dataset.preset; $('#dl-inst-body', pane).focus(); };
    });
    $('#dl-open-full', pane).onclick = () => go(`#/deal/${deal.id}`);
    $('#dl-pane-del', pane).onclick = async () => {
      if (!(await confirmBox(`هل تريد حذف معاملة «${deal.company || deal.client_name || deal.phone}» وجميع مرفقاتها نهائياً؟`, 'حذف المعاملة', true))) return;
      try { await api(`/admin/deals/${deal.id}`, { method: 'DELETE' }); toast('تم حذف المعاملة بنجاح'); renderAdminDeals(el); } catch (err) { fail(err); }
    };
    $('#dl-pane-upload', pane).onchange = async (e) => {
      const files = [...(e.target.files || [])];
      if (!files.length) return;
      let ok = 0;
      for (const f of files) {
        if (f.size > 10 * 1024 * 1024) { toast(`"${f.name}" أكبر من 10 ميجابايت`, 'err'); continue; }
        try {
          const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
          await api(`/deals/${deal.id}/files`, { method: 'POST', body: { name: f.name, mime: f.type, data: dataUrl } });
          ok++;
        } catch (err) { fail(err); }
      }
      e.target.value = '';
      if (ok) { toast(`تم رفع (${ok}) مرفق للمعاملة بنجاح ✓`); renderAdminDeals(el); }
    };
    $('#dl-inst-form', pane).onsubmit = async (e) => {
      e.preventDefault();
      if (!deal.assigned_to) return toast('لا يوجد موظف مسند لهذه المعاملة', 'err');
      const btn = $('#dl-inst-send', pane); btn.disabled = true;
      try {
        await api('/admin/announcements', {
          method: 'POST',
          body: {
            title: `تعليمات معاملة #${deal.id} — ${deal.company || deal.client_name || deal.phone}`,
            body: $('#dl-inst-body', pane).value.trim(),
            priority: $('#dl-inst-prio', pane).value,
            target_user_id: deal.assigned_to,
          },
        });
        toast(`تم إرسال التعليمات إلى ${deal.assigned_name} فوراً ✓`);
        $('#dl-inst-body', pane).value = '';
      } catch (err) { fail(err); } finally { btn.disabled = false; }
    };
  };

  const paint = () => {
    const byEmp = empFilter ? rows.filter((x) => Number(x.assigned_to) === empFilter) : rows;
    const bySt = filter === 'all' ? byEmp : byEmp.filter((x) => x.status === filter);
    const qv = dealQ.trim().toLowerCase();
    const list = qv ? bySt.filter((x) => `${x.id} ${x.company || ''} ${x.client_name || ''} ${x.phone || ''} ${x.assigned_name || ''} ${x.financing_type || ''}`.toLowerCase().includes(qv)) : bySt;
    $('#dl-csv', el)?.setAttribute('href', empFilter ? `/api/admin/deals?format=csv&employee=${empFilter}` : '/api/admin/deals?format=csv');
    $$('[data-emp-row]', el).forEach((tr) => { tr.style.borderColor = Number(tr.dataset.empRow) === empFilter ? '#0ea5e9' : ''; });

    if (list.length && !list.some((x) => x.id === selectedDealId)) selectedDealId = list[0].id;

    const tw = $('#dl-table-wrap', el);
    tw.innerHTML = list.length ? `<div class="table-wrap"><table class="t">
      <thead><tr><th>المنشأة / العميل</th><th>الموظف</th><th>الحالة</th><th>الاستلام</th><th>المرفقات</th><th>إجراءات</th></tr></thead>
      <tbody>${list.map((d) => {
        const st = statusInfo(d);
        const sel = d.id === selectedDealId;
        return `<tr class="clickable ${sel ? 'row-selected' : ''}" data-deal="${d.id}">
          <td><b>${esc(d.company || d.client_name || d.phone)}</b><div class="xs muted">${esc(d.financing_type || d.phone || '')}</div></td>
          <td>${esc(d.assigned_name || '—')}</td>
          <td><span class="badge ${st.cls}">${st.text}</span></td>
          <td class="xs">${d.accepted_at ? fmtDT(d.accepted_at) : '<span class="muted">بانتظار</span>'}</td>
          <td class="num">${d.files_count || 0}</td>
          <td><div class="row" style="gap:4px">
            <label class="iconbtn" style="cursor:pointer;color:var(--aqua-700)" title="رفع مرفقات للمعاملة" data-row-up-wrap="${d.id}">${icon('download', 'sm')}<input type="file" class="hidden" multiple data-row-up="${d.id}" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt"></label>
            <button type="button" class="iconbtn" data-row-del="${d.id}" title="حذف المعاملة" style="color:var(--danger)">${icon('trash', 'sm')}</button>
          </div></td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>` : empty('briefcase', 'لا توجد معاملات مطابقة للتصفية الحالية');

    paintDetail(list);
    $$('[data-deal]', tw).forEach((c) => {
      c.onclick = (e) => {
        if (e.target.closest('[data-row-del],[data-row-up-wrap],[data-row-up]')) return;
        selectedDealId = Number(c.dataset.deal);
        $$('[data-deal]', tw).forEach((r) => r.classList.toggle('row-selected', Number(r.dataset.deal) === selectedDealId));
        paintDetail(list);
      };
    });
    $$('[data-row-del]', tw).forEach((b) => {
      b.onclick = async () => {
        const did = Number(b.dataset.rowDel);
        const target = list.find((x) => x.id === did);
        if (!(await confirmBox(`هل تريد حذف معاملة «${target?.company || target?.client_name || target?.phone || did}» نهائياً؟`, 'حذف المعاملة', true))) return;
        try { await api(`/admin/deals/${did}`, { method: 'DELETE' }); toast('تم حذف المعاملة بنجاح'); renderAdminDeals(el); } catch (err) { fail(err); }
      };
    });
    $$('[data-row-up]', tw).forEach((inp) => {
      inp.onchange = async (e) => {
        const did = Number(inp.dataset.rowUp);
        const files = [...(e.target.files || [])];
        if (!files.length) return;
        let ok = 0;
        for (const f of files) {
          if (f.size > 10 * 1024 * 1024) { toast(`"${f.name}" أكبر من 10 ميجابايت`, 'err'); continue; }
          try {
            const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });
            await api(`/deals/${did}/files`, { method: 'POST', body: { name: f.name, mime: f.type, data: dataUrl } });
            ok++;
          } catch (err) { fail(err); }
        }
        e.target.value = '';
        if (ok) { toast(`تم رفع (${ok}) مرفق للمعاملة بنجاح ✓`); renderAdminDeals(el); }
      };
    });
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
  $('#dl-search', el).oninput = (e) => { dealQ = e.target.value; paint(); };
  $$('#dl-tabs button', el).forEach((b) => {
    b.onclick = () => { filter = b.dataset.f; $$('#dl-tabs button', el).forEach((x) => x.classList.toggle('on', x === b)); paint(); };
  });
  let pendingFiles = [];
  const paintPendingFiles = () => {
    const box = $('#dl-files-list', el);
    if (!box) return;
    if (!pendingFiles.length) {
      box.innerHTML = '<span class="xs muted">لم يتم إرفاق ملفات بعد (اختياري).</span>';
      return;
    }
    box.innerHTML = pendingFiles.map((f, i) => `
      <span class="badge aqua" style="gap:6px;padding:5px 10px">
        ${icon('file', 'sm')} ${esc(f.name)} (${Math.max(1, Math.round(f.size / 1024))} KB)
        <button type="button" data-rm-pf="${i}" style="border:0;background:none;color:var(--danger);cursor:pointer;font-weight:800;padding:0 2px">✕</button>
      </span>`).join('');
    $$('[data-rm-pf]', box).forEach((b) => {
      b.onclick = () => { pendingFiles.splice(Number(b.dataset.rmPf), 1); paintPendingFiles(); };
    });
  };
  if ($('#dl-files', el)) {
    $('#dl-files', el).onchange = (e) => {
      const picked = [...(e.target.files || [])];
      for (const f of picked) {
        if (f.size > 10 * 1024 * 1024) { toast(`الملف "${f.name}" أكبر من 10 ميجابايت`, 'err'); continue; }
        pendingFiles.push(f);
      }
      e.target.value = '';
      paintPendingFiles();
    };
  }
  const readFileAsDataUrl = (file) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('تعذر قراءة الملف'));
    r.readAsDataURL(file);
  });
  $('#ad-dl-form', el).onsubmit = async (e) => {
    e.preventDefault();
    const btn = $('#dl-submit', el); btn.disabled = true;
    const origTxt = btn.textContent;
    try {
      const r = await api('/admin/deals', {
        method: 'POST',
        body: {
          phone: $('#dl-phone', el).value, company: $('#dl-comp', el).value, client_name: $('#dl-name', el).value,
          financing_type: $('#dl-type', el).value, admin_notes: $('#dl-notes', el).value, files_count: pendingFiles.length,
        },
      });
      let uploaded = 0;
      for (let i = 0; i < pendingFiles.length; i++) {
        const f = pendingFiles[i];
        btn.textContent = `جارٍ رفع المرفق ${i + 1} من ${pendingFiles.length}…`;
        try {
          const dataUrl = await readFileAsDataUrl(f);
          await api(`/deals/${r.deal.id}/files`, { method: 'POST', body: { name: f.name, mime: f.type, data: dataUrl } });
          uploaded++;
        } catch (upErr) { toast(`تعذر رفع ${f.name}: ${upErr.message}`, 'err'); }
      }
      pendingFiles = [];
      toast(`تم اختيار "${r.chosen.full_name}" عشوائياً وإرسال المعاملة${uploaded ? ` مع (${uploaded}) مرفق` : ''} له فوراً!`);
      renderAdminDeals(el);
    } catch (err) { fail(err); btn.disabled = false; btn.textContent = origTxt; }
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
      <div class="row wrap" style="gap:6px">
        ${isAdmin && d.status !== 'completed' ? `<button class="btn sm" id="dd-req-missing">${icon('alert', 'sm')} إرسال طلب نواقص للموظف</button>` : ''}
        ${isAdmin && d.status !== 'completed' ? `<button class="btn outline sm" id="dd-reassign">${icon('refresh', 'sm')} سحب وتحويل لموظف آخر</button>` : ''}
        ${isAdmin ? `<button class="btn ghost sm" id="dd-del" style="color:var(--danger)">${icon('trash', 'sm')}</button>` : ''}
      </div>
    </div>

    ${d.status === 'in_progress' && !d.details?.eval_result && d.details?.eval_deadline_at ? `
      <div class="banner" id="dd-eval-banner" style="background:var(--warn-50,#fffbeb);border:1.5px solid var(--warn,#f59e0b);color:#92400e;align-items:center;flex-wrap:wrap;gap:10px">
        ${icon('clock', 'sm')}
        <div class="grow" style="min-width:220px">
          <b>⏱️ مهلة التقييم الأولي (ساعة واحدة):</b> يجب الرد الآن — هل المنشأة مناسبة ومؤهلة للتمويل أم لا؟
          <div class="xs" style="margin-top:3px">العد التنازلي: <b class="num" id="dd-eval-timer" style="font-size:.95rem">--:--</b></div>
        </div>
        <div class="row wrap" style="gap:6px">
          <button type="button" class="btn ok sm" id="dd-eval-yes">${icon('check', 'sm')} مناسبة ومؤهلة</button>
          <button type="button" class="btn danger sm" id="dd-eval-no">${icon('x', 'sm')} غير مؤهلة</button>
        </div>
      </div>` : ''}

    ${d.details?.eval_result ? `
      <div class="banner" style="background:${d.details.eval_result === 'eligible' ? 'var(--ok-50,#ecfdf5)' : 'var(--danger-50)'};color:${d.details.eval_result === 'eligible' ? '#065f46' : 'var(--danger)'};align-items:flex-start">
        ${icon(d.details.eval_result === 'eligible' ? 'check' : 'alert', 'sm')}
        <div class="grow">
          <b>تقييم الأهلية الأولي (${d.details.eval_within_hour ? 'خلال الساعة ✓' : 'بعد انتهاء الساعة ⚠️'}):</b>
          ${d.details.eval_result === 'eligible' ? 'المنشأة مناسبة ومؤهلة للتمويل ✓' : `غير مؤهلة — ${esc(d.details.eval_reason || '')}`}
          <div class="xs muted" style="margin-top:3px">${esc(d.details.eval_by || '')} · ${fmtDT(d.details.eval_at)}</div>
        </div>
      </div>` : ''}

    ${d.details?.admin_missing_docs && (d.details.admin_missing_docs.docs?.length || d.details.admin_missing_docs.note) ? `
      <div class="banner" style="background:var(--danger-50);color:var(--danger);align-items:flex-start">
        ${icon('alert', 'sm')}
        <div class="grow">
          <b>طلب نواقص من المدير:</b> معاملة <b>${esc(d.company || d.client_name || d.phone)}</b> تحتاج المستندات التالية:
          <div style="margin-top:4px;font-weight:700">• ${esc((d.details.admin_missing_docs.docs || []).join(' · ') || d.details.admin_missing_docs.note)}</div>
          ${d.details.admin_missing_docs.docs?.length && d.details.admin_missing_docs.note ? `<div class="xs" style="margin-top:3px">ملاحظة: ${esc(d.details.admin_missing_docs.note)}</div>` : ''}
        </div>
      </div>` : ''}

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
        ${d.phone && d.phone !== '—' ? `<button type="button" class="btn chrome sm" id="dd-smart-wa">${icon('spark', 'sm')} رسائل واتساب جاهزة</button>` : ''}
        ${d.contact_id ? `<a class="btn sm" href="#/recommend/${d.contact_id}" style="background:rgba(255,255,255,.15);box-shadow:none">${icon('compass', 'sm')} ترشيح جهة</a>` : ''}
        ${!isAdmin && d.status === 'pending_accept' ? `<button class="btn ok sm" id="dd-accept">${icon('check', 'sm')} تم الاستلام (ابدأ العد 10 أيام)</button>` : ''}
        ${d.status === 'in_progress' ? `<button class="btn ok sm" id="dd-complete">${icon('shield', 'sm')} مراجعة ورفع الطلب (المراجع الذكي)</button>` : ''}
        ${d.status === 'completed' && d.details?.pre_submit_audit?.passed ? `<span class="badge ok">${icon('shield', 'sm')} تمت مراجعة المراجع الذكي قبل الرفع</span>` : ''}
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

    <section class="card stack" id="dd-inspect-card">
      <div class="card-h">
        <h2>${icon('shield')} فحص نموذج الطلب والمستندات وتواريخ الانتهاء</h2>
        <span class="badge aqua">فحص آلي</span>
      </div>
      <p class="xs muted">ارفع <b>نموذج طلب التمويل</b> أو أي <b>مستند رسمي</b> (السجل التجاري، الهوية، رخصة بلدي، الزكاة، التوطين، التأمينات…) مع تحديد تاريخ الانتهاء للتحقق الفوري من صلاحيته واكتماله قبل الرفع.</p>
      <div class="form-grid two">
        <div class="field"><label>نوع الملف المراد فحصه</label>
          <select class="input" id="ins-type">
            <option value="application_form|نموذج طلب التمويل">نموذج طلب التمويل (فحص الحقول والتوقيع)</option>
            <option value="cr|السجل التجاري">السجل التجاري (فحص تاريخ الانتهاء)</option>
            <option value="id|الهوية الوطنية / الإقامة">الهوية الوطنية / الإقامة (فحص تاريخ الانتهاء)</option>
            <option value="baladi|رخصة بلدي">رخصة بلدي (فحص تاريخ الانتهاء)</option>
            <option value="zakat|شهادة الزكاة والدخل">شهادة الزكاة والدخل (فحص تاريخ الانتهاء)</option>
            <option value="gosi|شهادة التأمينات الاجتماعية">شهادة التأمينات الاجتماعية (فحص تاريخ الانتهاء)</option>
            <option value="saudization|شهادة التوطين">شهادة التوطين (فحص تاريخ الانتهاء)</option>
            <option value="lease|عقد الإيجار">عقد الإيجار (فحص تاريخ الانتهاء)</option>
            <option value="misa|الترخيص الاستثماري">الترخيص الاستثماري (فحص تاريخ الانتهاء)</option>
            <option value="offer_letter|خطاب عرض التمويل">خطاب عرض التمويل</option>
          </select>
        </div>
        <div class="field"><label>تاريخ انتهاء المستند (اختياري — يُقرأ تلقائياً إن وُجد)</label>
          <input class="input ltr" type="date" id="ins-exp">
        </div>
      </div>
      <label class="btn block" style="cursor:pointer" id="ins-btn">${icon('shield', 'sm')} رفع وفحص الملف الآن (PDF / صورة / Word)
        <input type="file" id="ins-file" class="hidden" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt">
      </label>
      <div id="ins-results" class="stack" style="gap:8px">
        ${(d.details?.inspected_docs || []).map((x) => {
          const bCls = x.expiry_status === 'expired' ? 'danger' : x.expiry_status === 'expiring_soon' ? 'warn' : x.expiry_status === 'valid' ? 'ok' : 'aqua';
          const bTxt = x.expiry_status === 'expired' ? 'منتهي الصلاحية ⚠️' : x.expiry_status === 'expiring_soon' ? `ينتهي خلال ${x.days_remaining} يوم` : x.expiry_status === 'valid' ? `ساري (${x.expiry_date})` : 'تم الفحص';
          return `<div class="card flat" style="background:var(--silver-50)">
            <div class="spread wrap" style="gap:6px">
              <div><b>${esc(x.doc_label)}</b> <span class="xs muted">(${esc(x.file_name)})</span></div>
              <div class="row" style="gap:6px">
                <span class="badge ${bCls}">${bTxt}</span>
                ${x.file_id ? `<a class="btn outline sm" href="/api/deals/${d.id}/files/${x.file_id}" target="_blank" rel="noopener">معاينة</a>` : ''}
              </div>
            </div>
            ${x.expiry_message ? `<div class="xs" style="margin-top:6px;color:${x.expiry_status === 'expired' ? 'var(--danger)' : x.expiry_status === 'expiring_soon' ? 'var(--warn)' : 'var(--ink-2)'}">${esc(x.expiry_message)}</div>` : ''}
            ${(x.checks || []).length ? `<div class="stack" style="gap:2px;margin-top:6px">${x.checks.map((c) => `<div class="xs" style="color:${c.ok ? 'var(--ok)' : 'var(--warn)'}">${c.ok ? '✓' : '⚠'} <b>${esc(c.label)}:</b> ${esc(c.detail)}</div>`).join('')}</div>` : ''}
            ${(x.warnings || []).length ? `<div class="xs" style="color:var(--danger);margin-top:4px">${x.warnings.map((w) => `• ${esc(w)}`).join('<br>')}</div>` : ''}
          </div>`;
        }).join('')}
      </div>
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
      try {
        await api(`/deals/${d.id}/accept`, { method: 'POST' });
        sheet({
          title: '⏱️ تنبيه مهم: الرد خلال ساعة واحدة!',
          body: `<div class="stack" style="gap:12px;text-align:center">
            <div class="badge danger" style="align-self:center;font-size:.95rem;padding:6px 14px">بدأ العد التنازلي الآن (ساعة واحدة للتقييم + 10 أيام للإنجاز)</div>
            <p style="font-size:1.05rem;line-height:1.85;font-weight:600;color:var(--navy-900)">تم استلام المعاملة بنجاح! يجب عليك فحص بيانات المنشأة ومرفقاتها والرد خلال <b>ساعة واحدة فقط</b>: هل المنشأة مناسبة ومؤهلة للتمويل أم لا؟</p>
            <button type="button" class="btn lg block" id="acc-ok">${icon('check')} فهمت — ابدأ الفحص الآن</button>
          </div>`,
          onMount: (sEl, close) => { $('#acc-ok', sEl).onclick = () => { close(); renderDealDetail(el, id); }; },
        });
      } catch (e) { fail(e); }
    };
  }
  if ($('#dd-eval-timer', el) && d.details?.eval_deadline_at) {
    const endMs = new Date(d.details.eval_deadline_at).getTime();
    const timerEl = $('#dd-eval-timer', el);
    const bannerEl = $('#dd-eval-banner', el);
    const tick = () => {
      if (!document.body.contains(timerEl)) return clearInterval(iv);
      const left = Math.floor((endMs - Date.now()) / 1000);
      if (left <= 0) {
        timerEl.textContent = 'انتهت الساعة — يرجى الرد فوراً!';
        if (bannerEl) { bannerEl.style.background = 'var(--danger-50)'; bannerEl.style.color = 'var(--danger)'; bannerEl.style.borderColor = 'var(--danger)'; }
        return;
      }
      const m = String(Math.floor(left / 60)).padStart(2, '0');
      const s = String(left % 60).padStart(2, '0');
      timerEl.textContent = `${m}:${s} دقيقة`;
    };
    tick();
    const iv = setInterval(tick, 1000);
  }
  if ($('#dd-eval-yes', el)) {
    $('#dd-eval-yes', el).onclick = async (e) => {
      e.currentTarget.disabled = true;
      try {
        await api(`/deals/${d.id}/evaluate`, { method: 'POST', body: { eligible: true, reason: 'المنشأة مناسبة ومؤهلة للتمويل' } });
        toast('تم توثيق الرد: المنشأة مناسبة ومؤهلة ✓');
        renderDealDetail(el, id);
      } catch (err) { fail(err); e.currentTarget.disabled = false; }
    };
  }
  if ($('#dd-eval-no', el)) {
    $('#dd-eval-no', el).onclick = () => {
      sheet({
        title: 'توضيح سبب عدم الأهلية',
        body: `<form class="stack" id="ev-no-form">
          <div class="field"><label>اذكر سبب عدم أهلية المنشأة *</label>
            <textarea class="input" id="ev-no-reason" required placeholder="مثلاً: عمر السجل أقل من المطلوب، تعثرات قائمة، لا توجد نقاط بيع أو إيرادات كافية…"></textarea>
          </div>
          <button class="btn danger lg block" type="submit">${icon('check')} حفظ وإرسال التقييم للمدير</button>
        </form>`,
        onMount: (sEl, close) => {
          $('#ev-no-form', sEl).onsubmit = async (e) => {
            e.preventDefault();
            try {
              await api(`/deals/${d.id}/evaluate`, { method: 'POST', body: { eligible: false, reason: $('#ev-no-reason', sEl).value.trim() } });
              toast('تم تسجيل عدم الأهلية وإبلاغ الإدارة');
              close();
              renderDealDetail(el, id);
            } catch (err) { fail(err); }
          };
        },
      });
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
  if ($('#dd-smart-wa', el)) {
    $('#dd-smart-wa', el).onclick = () => {
      const missing = currentDocsList().filter((x) => !checkedDocs.has(x));
      const est = d.company || d.client_name || 'منشأتكم';
      const cname = d.client_name || 'الكريم';
      const scripts = [
        {
          title: '👋 ترحيب وتأكيد استلام الطلب',
          body: `السلام عليكم أستاذ ${cname}، معك ${state.me.full_name} من شركة جنان برو للاستشارات التمويلية.\nتم استلام طلب التمويل الخاص بـ «${est}» وبدأنا فوراً بدراسة الأهلية لترشيح أفضل جهة تمويلية لكم.`,
        },
        {
          title: `📎 طلب المستندات الناقصة (${missing.length})`,
          body: missing.length
            ? `السلام عليكم أستاذ ${cname}، لاستكمال رفع ملف تمويل «${est}» نرجو تزويدنا بالمستندات التالية:\n${missing.map((x, i) => `${i + 1}. ${x}`).join('\n')}\nبمجرد وصولها نرفع الطلب فوراً بإذن الله.`
            : `السلام عليكم أستاذ ${cname}، نود إفادتكم بأن جميع مستندات ملف «${est}» مكتملة وجاهزة للرفع للجهة التمويلية.`,
        },
        {
          title: '🔄 متابعة سريعة بعد إرسال العرض',
          body: `السلام عليكم أستاذ ${cname}، حبيت أتابع معك بخصوص عرض التمويل لـ «${est}» — هل عندك أي استفسار أو نعتمد ونبدأ إجراءات الرفع اليوم؟`,
        },
        {
          title: '✅ تبشير برفع الطلب للجهة',
          body: `السلام عليكم أستاذ ${cname}، نبشّركم بأنه تم رفع ملف التمويل الخاص بـ «${est}» إلى الجهة التمويلية بنجاح، وسنتابع معهم أولاً بأول ونوافيكم فور صدور الموافقة.`,
        },
      ];
      sheet({
        title: `💬 رسائل واتساب الذكية — ${esc(est)}`,
        body: `<div class="stack" style="gap:10px">
          ${scripts.map((sc, i) => `
            <div class="card flat stack" style="gap:6px;background:var(--aqua-50)">
              <div class="spread"><b>${esc(sc.title)}</b>
                <div class="row" style="gap:6px">
                  <button type="button" class="btn outline sm" data-sw-copy="${i}">${icon('copy', 'sm')} نسخ</button>
                  <a class="btn ok sm" target="_blank" rel="noopener" href="${waLink(d.phone, sc.body)}">${icon('wa', 'sm')} إرسال</a>
                </div>
              </div>
              <div class="xs muted" style="white-space:pre-wrap;line-height:1.7">${esc(sc.body)}</div>
            </div>`).join('')}
        </div>`,
        onMount: (sEl) => {
          $$('[data-sw-copy]', sEl).forEach((b) => { b.onclick = () => copyText(scripts[Number(b.dataset.swCopy)].body); });
        },
      });
    };
  }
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
  if ($('#ins-file', el)) {
    $('#ins-file', el).onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) return toast('حجم الملف أكبر من 10 ميجابايت', 'err');
      const [docType, docLabel] = String($('#ins-type', el).value || 'other|مستند').split('|');
      const expiryDate = $('#ins-exp', el).value || '';
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          toast('جارٍ رفع وفحص الملف…');
          const r = await api(`/deals/${d.id}/inspect-file`, {
            method: 'POST',
            body: { name: file.name, mime: file.type, data: reader.result, doc_type: docType, doc_label: docLabel, expiry_date: expiryDate },
          });
          if (r.inspection?.expiry_status === 'expired') toast('تنبيه: المستند منتهي الصلاحية! يجب تجديده قبل الرفع', 'err');
          else toast(`تم فحص وحفظ "${docLabel}" بنجاح`);
          renderDealDetail(el, id);
        } catch (err) { fail(err); }
      };
      reader.readAsDataURL(file);
    };
  }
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
    $('#dd-complete', el).onclick = () => {
      const missingDocs = currentDocsList().filter((x) => !checkedDocs.has(x));
      const AUDIT_QUESTIONS = [
        { id: 'docs_valid', title: '1. اكتمال ووضوح المستندات', q: 'هل جميع المستندات المطلوبة سارية المفعول، واضحة (PDF أو صور عالية الدقة) ومرفقة بالمعاملة؟' },
        { id: 'app_form', title: '2. نموذج طلب التمويل', q: 'هل تم تعبئة نموذج طلب التمويل بالكامل بدقة ومطابقة بيانات السجل التجاري والهوية الوطنية؟' },
        { id: 'signatures', title: '3. التواقيع والأختام', q: 'هل تم التوقيع والختم من المخوّل بالتوقيع (المالك/الشريك) في جميع الصفحات المطلوبة بدون نقص؟' },
        { id: 'offer_letter', title: '4. خطاب عرض التمويل', q: 'هل تم تجهيز ومراجعة خطاب عرض التمويل مع العميل وتأكيد موافقته على المبلغ والقسط والمدة؟' },
        { id: 'statements', title: '5. كشوفات الحساب والإقرارات / نقاط البيع', q: 'هل كشف الحساب البنكي والإقرارات الضريبية أو نقاط البيع محدثة لآخر فترة ومطابقة لشروط الجهة؟' },
        { id: 'contact_info', title: '6. بيانات التواصل والعنوان الوطني', q: 'هل تم التحقق من صحة رقم جوال العميل، البريد الإلكتروني، والعنوان الوطني للمنشأة والمالك؟' },
      ];
      const answers = {};
      sheet({
        title: 'المراجع الذكي — فحص الطلب قبل الرفع',
        wide: true,
        body: `<div class="stack" style="gap:12px">
          <div class="banner info" style="align-items:flex-start">
            ${icon('shield', 'sm')}
            <div class="grow">
              <b>مراجعة إلزامية قبل رفع المعاملة:</b> أجب على أسئلة المراجع الذكي للتأكد أن كل المستندات والنماذج والتواقيع وخطاب العرض مكتملة 100%.
            </div>
          </div>
          ${missingDocs.length ? `<div class="banner" style="background:var(--warn-50);color:#7a5208;align-items:flex-start">
            ${icon('alert', 'sm')}
            <div class="grow">
              <b>تنبيه من المراجع:</b> يوجد <b>${missingDocs.length}</b> مستند غير مؤشّر عليه في قائمة المستندات (${esc(missingDocs.slice(0, 3).join('، '))}${missingDocs.length > 3 ? '…' : ''}).
            </div>
          </div>` : `<div class="banner" style="background:var(--ok-50);color:var(--ok)">${icon('check', 'sm')}<span>ممتاز! جميع مستندات القائمة (${currentDocsList().length}) مؤشّر عليها كمكتملة.</span></div>`}
          ${!data.files.length ? `<div class="banner" style="background:var(--danger-50);color:var(--danger)">${icon('alert', 'sm')}<span>تنبيه: لم يتم رفع أي ملفات مرفقة داخل المعاملة بعد!</span></div>` : ''}

          <div class="spread">
            <span class="small" style="font-weight:700">أسئلة التحقق النهائي</span>
            <span class="badge aqua" id="aud-prog">0 / ${AUDIT_QUESTIONS.length} مكتمل</span>
          </div>
          <div class="stack" style="gap:8px" id="aud-list">
            ${AUDIT_QUESTIONS.map((q) => `
              <div class="audit-q" data-aq="${q.id}">
                <div style="font-weight:700;font-size:.9rem;color:var(--navy-900)">${esc(q.title)}</div>
                <div class="small" style="color:var(--ink-2);margin:4px 0 8px">${esc(q.q)}</div>
                <div class="row" style="gap:8px">
                  <button type="button" class="btn outline sm grow" data-ans="${q.id}" data-val="yes">${icon('check', 'sm')} نعم، مكتمل</button>
                  <button type="button" class="btn ghost sm grow" data-ans="${q.id}" data-val="no">${icon('x', 'sm')} غير مكتمل</button>
                </div>
              </div>`).join('')}
          </div>
          <div class="field"><label>ملاحظة ختامية عند الرفع (اختياري)</label><input class="input" id="aud-note" placeholder="مثلاً: تم رفع الملف عبر بوابة الجهة بنجاح"></div>
          <button type="button" class="btn ok lg block" id="aud-submit" disabled>${icon('check')} تأكيد إكمال ورفع الطلب (أكمل جميع الأسئلة أولاً)</button>
        </div>`,
        onMount: (sEl, close) => {
          const updateState = () => {
            const yesCount = AUDIT_QUESTIONS.filter((q) => answers[q.id] === 'yes').length;
            const allYes = yesCount === AUDIT_QUESTIONS.length;
            $('#aud-prog', sEl).textContent = `${yesCount} / ${AUDIT_QUESTIONS.length} مكتمل`;
            $('#aud-prog', sEl).className = `badge ${allYes ? 'ok' : 'aqua'}`;
            const sub = $('#aud-submit', sEl);
            sub.disabled = !allYes;
            sub.innerHTML = allYes
              ? `${icon('check')} كل شيء تمام — تأكيد رفع وتقديم الطلب 🎉`
              : `${icon('shield')} أكمل التحقق من جميع البنود (${yesCount}/${AUDIT_QUESTIONS.length})`;
          };
          $$('[data-ans]', sEl).forEach((btn) => {
            btn.onclick = () => {
              const qid = btn.dataset.ans;
              const val = btn.dataset.val;
              answers[qid] = val;
              const box = sEl.querySelector(`[data-aq="${qid}"]`);
              box.classList.toggle('ok', val === 'yes');
              box.classList.toggle('no', val === 'no');
              if (val === 'no') toast('يرجى استكمال هذا البند أولاً قبل رفع الطلب', 'err');
              updateState();
            };
          });
          $('#aud-submit', sEl).onclick = async () => {
            const sub = $('#aud-submit', sEl); sub.disabled = true;
            try {
              await api(`/deals/${d.id}/complete`, {
                method: 'POST',
                body: {
                  note: $('#aud-note', sEl).value,
                  audit: { passed: true, total: AUDIT_QUESTIONS.length, missing_docs_count: missingDocs.length, files_count: data.files.length, answers },
                },
              });
              close();
              toast('مبارك! تمت المراجعة وتسجيل المعاملة كمكتملة ومرفوعة 🎉');
              renderDealDetail(el, id);
            } catch (err) { fail(err); sub.disabled = false; }
          };
        },
      });
    };
  }
  if ($('#dd-req-missing', el)) {
    $('#dd-req-missing', el).onclick = () => {
      const missingList = currentDocsList().filter((x) => !checkedDocs.has(x));
      sheet({
        title: 'إرسال طلب نواقص للموظف',
        body: `<form class="stack" id="rm-form">
          <p class="small muted">سيصل تنبيه فوري للموظف <b>${esc(d.assigned_name || '')}</b> ويظهر له في <b>المرشد الآلي</b> وداخل المعاملة:</p>
          <div class="field"><label>المستندات الناقصة (افصل بينها بفاصلة أو سطر جديد) *</label>
            <textarea class="input" id="rm-docs" required placeholder="مثلاً: كشف حساب آخر 12 شهر، شهادة التوطين، نموذج الطلب موقّع">${esc(missingList.slice(0, 3).join('\n'))}</textarea>
          </div>
          <div class="field"><label>ملاحظة إضافية للموظف (اختياري)</label>
            <input class="input" id="rm-note" placeholder="مثلاً: يرجى إرفاقها اليوم قبل الساعة 3 عصراً">
          </div>
          <button class="btn danger lg block" type="submit">${icon('send', 'sm')} إرسال طلب النواقص للموظف فوراً</button>
        </form>`,
        onMount: (sEl, close) => {
          $('#rm-form', sEl).onsubmit = async (e) => {
            e.preventDefault();
            try {
              await api(`/admin/deals/${d.id}/missing-docs`, {
                method: 'POST',
                body: { docs: $('#rm-docs', sEl).value, note: $('#rm-note', sEl).value },
              });
              close();
              toast('تم إرسال طلب النواقص للموظف فوراً');
              renderDealDetail(el, id);
            } catch (err) { fail(err); }
          };
        },
      });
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
