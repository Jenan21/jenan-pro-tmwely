// ===== توزيع المعاملات العشوائي العادل + متابعة المهلة والملفات =====
import { state, api, icon, esc, toast, fail, $, $$, sheet, confirmBox, fmtDT, fmtDate, telLink, waLink, go, empty, money, copyText } from './core.js';
import { setTitle } from './app.js';
import { LOGO_SRC } from './brand.js';

function buildLastTwoYearsTaxSlots() {
  const now = new Date();
  const qNames = ['الأول', 'الثاني', 'الثالث', 'الرابع'];
  // آخر 8 أرباع مكتملة (سنتان كاملتان) من الأقدم للأحدث
  let yr = now.getUTCFullYear();
  let qIdx = Math.floor(now.getUTCMonth() / 3) - 1; // آخر ربع مكتمل
  if (qIdx < 0) { qIdx = 3; yr -= 1; }
  const quarters = [];
  for (let i = 0; i < 8; i++) {
    quarters.unshift({ label: `الربع ${qNames[qIdx]} ${yr}` });
    qIdx -= 1;
    if (qIdx < 0) { qIdx = 3; yr -= 1; }
  }
  const slots = [];
  for (const qt of quarters) {
    slots.push(`الإقرار الضريبي — ${qt.label}`);
    slots.push(`إشعار سداد الضريبة — ${qt.label}`);
  }
  return slots;
}

const DOC_PRESETS = {
  general: [
    'صورة السجل التجاري',
    'صورة الهوية الوطنية (المالك / الملاك إذا شركاء)',
    'كشف حساب لآخر 12 شهر (إكسل + PDF)',
    'نماذج وخطاب طلب التمويل',
    'شهادة الزكاة والدخل',
    'شهادة التأمينات الاجتماعية',
    'العنوان الوطني (منشأة وشخصي)',
    'آخر 6 إقرارات ضريبية',
    'شهادة ضريبة القيمة المضافة',
    'شهادة التوطين',
    'عقد الإيجار',
    'رخصة بلدي',
    'ترخيص النشاط (إن وجد)',
    'القوائم المالية (إن وجدت)',
    'دراسة جدوى للمشروع',
    'بروفايل النشاط',
  ],
  rajhi_pos: [
    'السجل التجاري',
    'صورة الهوية الوطنية (المالك / الملاك إذا شركاء)',
    'شهادة التوطين',
    'رخصة البلدية (بلدي)',
    'العنوان الوطني للمنشأة والشخصي',
    'مستخرج تجاري',
    'صور للنشاط (من الداخل والخارج)',
    'الموقع من جوجل ماب (Google Maps)',
  ],
  rajhi_tax: [
    'السجل التجاري',
    'صورة الهوية الوطنية (المالك / الملاك إذا شركاء)',
    'شهادة ضريبة القيمة المضافة',
    ...buildLastTwoYearsTaxSlots(),
    'شهادة التوطين',
    'رخصة البلدية (بلدي)',
    'العنوان الوطني للمنشأة والشخصي',
    'مستخرج تجاري',
    'صور للنشاط (من الداخل والخارج)',
    'الموقع من جوجل ماب (Google Maps)',
  ],
};

function getDocMeta(name) {
  const s = String(name || '');
  if (/السجل التجاري/.test(s)) return { icon: '🏛️', core: true, docType: 'cr', short: 'السجل التجاري' };
  if (/الهوية/.test(s)) return { icon: '🪪', core: true, docType: 'id', short: 'هوية المالك / الملاك' };
  if (/كشف حساب/.test(s)) return { icon: '🏦', core: true, docType: 'bank_statement', short: 'كشف الحساب البنكي' };
  if (/نماذج|خطاب/.test(s)) return { icon: '📝', core: true, docType: 'application_form', short: 'نماذج وخطاب التمويل' };
  if (/الزكاة/.test(s)) return { icon: '🧾', core: true, docType: 'zakat', short: 'شهادة الزكاة' };
  if (/التأمينات/.test(s)) return { icon: '🛡️', core: true, docType: 'gosi', short: 'التأمينات الاجتماعية' };
  if (/العنوان الوطني/.test(s)) return { icon: '📍', core: true, docType: 'national_address', short: 'العنوان الوطني' };
  if (/إشعار سداد|إشعارات السداد/.test(s)) return { icon: '💳', core: true, docType: 'tax_payment', short: s };
  if (/الإقرار الضريبي|إقرارات|الإقرارات/.test(s)) return { icon: '📊', core: true, docType: 'tax_return', short: s };
  if (/القيمة المضافة/.test(s)) return { icon: '📑', core: false, docType: 'vat', short: 'شهادة الضريبة VAT' };
  if (/التوطين/.test(s)) return { icon: '🇸🇦', core: false, docType: 'saudization', short: 'شهادة التوطين' };
  if (/الإيجار/.test(s)) return { icon: '🏢', core: false, docType: 'lease', short: 'عقد الإيجار' };
  if (/بلدي|البلدية/.test(s)) return { icon: '🏪', core: false, docType: 'baladi', short: 'رخصة بلدي' };
  if (/مستخرج/.test(s)) return { icon: '📜', core: true, docType: 'cr', short: 'مستخرج تجاري' };
  if (/صور للنشاط/.test(s)) return { icon: '📸', core: false, docType: 'other', short: 'صور النشاط' };
  if (/جوجل ماب/.test(s)) return { icon: '🗺️', core: false, docType: 'other', short: 'موقع جوجل ماب' };
  if (/القوائم المالية/.test(s)) return { icon: '📈', core: false, docType: 'financials', short: 'القوائم المالية' };
  if (/دراسة جدوى/.test(s)) return { icon: '📐', core: false, docType: 'other', short: 'دراسة جدوى' };
  if (/بروفايل/.test(s)) return { icon: '🗂️', core: false, docType: 'other', short: 'بروفايل النشاط' };
  if (/الاستثماري/.test(s)) return { icon: '🌐', core: true, docType: 'misa', short: 'الترخيص الاستثماري' };
  if (/عقد المشروع/.test(s)) return { icon: '🏗️', core: true, docType: 'other', short: 'عقد المشروع' };
  return { icon: '📄', core: false, docType: 'other', short: s };
}

const FUNDING_STAGES = [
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
const AMOUNT_STAGE_KEYS = ['approved', 'funded', 'disbursed', 'transferred'];

function getFundingStage(d) {
  const key = d?.details?.funding_stage;
  return FUNDING_STAGES.find((s) => s.key === key) || null;
}

function fundingStageBadgeHtml(d) {
  const fs = getFundingStage(d);
  if (!fs) return '';
  const showAmt = AMOUNT_STAGE_KEYS.includes(fs.key) && d?.details?.approved_amount;
  const amt = showAmt ? ` · ${money(d.details.approved_amount)}` : '';
  return `<span class="badge" style="background:${fs.bg};color:${fs.fg};border:1px solid ${fs.bd};font-weight:800">${fs.emoji} ${fs.label}${amt}</span>`;
}

function adminFundingStageBarHtml(d) {
  const activeKey = d?.details?.funding_stage || '';
  const curAmt = d?.details?.approved_amount ?? '';
  const curComm = d?.details?.commission_amount ?? '';
  return `<div class="card flat stack" style="gap:8px;background:#f8fafc;border:1.5px solid #cbd5e1;padding:10px" data-stage-bar="${d.id}">
    <div class="spread wrap" style="gap:6px">
      <strong class="small" style="color:var(--navy-900)">🎯 تحديث حالة الطلب للموظف بضغطة زر</strong>
      <div class="row wrap" style="gap:6px">
        ${activeKey ? `<button type="button" class="btn outline sm" data-reset-stage title="إرجاع الطلب إلى قيد التجهيز وإزالة شارة الحالة">↩️ إرجاع لقيد التجهيز</button>` : ''}
        ${d.files_count ? `<a class="btn outline sm" href="/api/deals/${d.id}/zip" target="_blank" rel="noopener">📦 تحميل ZIP (${d.files_count})</a>` : ''}
      </div>
    </div>
    <div class="row wrap" style="gap:6px">
      ${FUNDING_STAGES.map((s) => {
        const on = activeKey === s.key;
        const onBg = s.fg === '#ffffff' ? s.bg : s.fg;
        return `<button type="button" class="btn sm" data-set-stage="${s.key}" style="background:${on ? onBg : s.bg};color:${on ? '#fff' : s.fg};border:1.5px solid ${s.bd};font-weight:800;box-shadow:${on ? '0 0 0 3px rgba(15,23,42,.35)' : 'none'}">${s.emoji} ${s.label}</button>`;
      }).join('')}
    </div>
    <div class="form-grid two" style="gap:6px">
      <input class="input ltr" type="number" data-stage-amount placeholder="مبلغ التمويل (ر.س) — عند الموافقة / التمويل / التحويل" value="${esc(curAmt)}">
      <input class="input ltr" type="number" data-stage-commission placeholder="عمولة الموظف (ر.س) — اختياري" value="${esc(curComm)}">
      <input class="input" data-stage-note placeholder="ملاحظة سريعة / النواقص (تظهر للموظف فوراً)" value="${esc(d?.details?.funding_stage_note || '')}">
    </div>
    <button type="button" class="btn outline sm" data-send-note-only style="justify-content:center">📝 إرسال الملاحظة للموظف فقط (بدون تغيير حالة الطلب)</button>
  </div>`;
}

function bindAdminFundingStageBar(rootEl, deal, onUpdated) {
  const bar = rootEl.querySelector(`[data-stage-bar="${deal.id}"]`);
  if (!bar) return;
  const dealName = deal.company || deal.client_name || deal.phone;

  const noteOnlyBtn = bar.querySelector('[data-send-note-only]');
  if (noteOnlyBtn) {
    noteOnlyBtn.onclick = async () => {
      const note = bar.querySelector('[data-stage-note]')?.value?.trim() || '';
      if (!note) {
        toast('اكتب الملاحظة أولاً ثم اضغط إرسال الملاحظة', 'err');
        bar.querySelector('[data-stage-note]')?.focus();
        return;
      }
      noteOnlyBtn.disabled = true;
      try {
        const res = await api(`/admin/deals/${deal.id}/funding-stage`, {
          method: 'POST',
          body: { stage: 'note_only', note },
        });
        toast(`📝 تم إرسال الملاحظة على طلب «${dealName}» دون تغيير حالته ✓`);
        if (onUpdated) onUpdated(res.deal);
      } catch (err) {
        fail(err);
      } finally {
        noteOnlyBtn.disabled = false;
      }
    };
  }

  const resetBtn = bar.querySelector('[data-reset-stage]');
  if (resetBtn) {
    resetBtn.onclick = async () => {
      if (!(await confirmBox(`هل تريد إرجاع طلب «${dealName}» إلى حالة «قيد التجهيز» وإزالة شارة الحالة الحالية؟`, 'إرجاع لقيد التجهيز'))) return;
      resetBtn.disabled = true;
      try {
        const res = await api(`/admin/deals/${deal.id}/funding-stage`, {
          method: 'POST',
          body: { stage: 'reset' },
        });
        toast(`↩️ تم إرجاع طلب «${dealName}» إلى قيد التجهيز ✓`);
        if (onUpdated) onUpdated(res.deal);
      } catch (err) {
        fail(err);
        resetBtn.disabled = false;
      }
    };
  }

  bar.querySelectorAll('[data-set-stage]').forEach((btn) => {
    btn.onclick = async () => {
      const stage = btn.dataset.setStage;
      const stObj = FUNDING_STAGES.find((x) => x.key === stage);
      const amount = bar.querySelector('[data-stage-amount]')?.value?.trim() || '';
      const commission = bar.querySelector('[data-stage-commission]')?.value?.trim() || '';
      const note = bar.querySelector('[data-stage-note]')?.value?.trim() || '';
      if (stage === 'missing_docs' && !note) {
        toast('اكتب النواقص في خانة الملاحظة السريعة ثم اضغط «نواقص»', 'err');
        bar.querySelector('[data-stage-note]')?.focus();
        return;
      }
      if (!(await confirmBox(`هل تريد تأكيد تغيير حالة طلب «${dealName}» إلى «${stObj?.emoji || ''} ${stObj?.label || stage}» وإشعار الموظف؟`, `تأكيد: ${stObj?.label || stage}`))) return;
      btn.disabled = true;
      try {
        const res = await api(`/admin/deals/${deal.id}/funding-stage`, {
          method: 'POST',
          body: {
            stage,
            amount: AMOUNT_STAGE_KEYS.includes(stage) && amount ? Number(amount) : undefined,
            commission: AMOUNT_STAGE_KEYS.includes(stage) && commission ? Number(commission) : undefined,
            note,
          },
        });
        toast(`تم تحديث حالة طلب «${dealName}» إلى ${stObj?.emoji || ''} ${stObj?.label || stage} وإشعار الموظف ✓`);
        if (onUpdated) onUpdated(res.deal);
      } catch (err) {
        fail(err);
        btn.disabled = false;
      }
    };
  });
}

function statusInfo(d) {
  const fs = getFundingStage(d);
  if (fs) {
    const showAmt = AMOUNT_STAGE_KEYS.includes(fs.key) && d?.details?.approved_amount;
    const amt = showAmt ? ` · ${money(d.details.approved_amount)}` : '';
    return {
      cls: (fs.key === 'rejected' || fs.key === 'cancelled') ? 'danger' : fs.key === 'missing_docs' ? 'warn' : AMOUNT_STAGE_KEYS.includes(fs.key) ? 'ok' : 'aqua',
      text: `${fs.emoji} ${fs.label}${amt}`,
      style: `background:${fs.bg};color:${fs.fg};border:1px solid ${fs.bd};font-weight:800`,
    };
  }
  if (d.status === 'pending_accept') return { cls: 'warn', text: 'بانتظار الاستلام', style: '' };
  if (d.status === 'completed') return { cls: 'ok', text: '🔵 تم التقديم', style: '' };
  if (d.status === 'cancelled') return { cls: '', text: 'ملغاة', style: '' };
  const days = d.days_left ?? 0;
  const sla = d.sla_days || 10;
  if (days <= 2) return { cls: 'danger', text: `⏱️ باقي ${days} يوم من ${sla}`, style: '' };
  if (days <= (sla >= 10 ? 5 : 3)) return { cls: 'warn', text: `⏱️ باقي ${days} أيام من ${sla}`, style: '' };
  return { cls: 'aqua', text: `⏱️ باقي ${days} أيام من ${sla}`, style: '' };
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
        <span class="badge ${st.cls}" style="${st.style || ''}">${st.text}</span>
      </div>
      ${d.details?.funding_stage_note ? `<div class="adm-pop-item" style="border-right:3px solid ${d.details.funding_stage === 'missing_docs' ? '#f59e0b' : d.details.funding_stage === 'rejected' ? '#ef4444' : '#10b981'}"><div class="xs muted" style="font-weight:700">تحديث الإدارة (${st.text}):</div><div class="small" style="margin-top:4px;font-weight:600">${esc(d.details.funding_stage_note)}</div></div>` : ''}
      <div class="adm-pop-grid2">
        <div class="adm-pop-stat"><span>العميل / المسؤول</span><b>${esc(d.client_name || '—')}</b></div>
        <div class="adm-pop-stat"><span>رقم الجوال</span><b class="ltr">${esc(d.phone || '—')}</b></div>
        <div class="adm-pop-stat"><span>نوع التمويل</span><b>${esc(d.financing_type || 'غير محدد')}</b></div>
        <div class="adm-pop-stat"><span>${d.details?.approved_amount ? 'مبلغ التمويل' : 'المهلة المتبقية'}</span><b>${d.details?.approved_amount ? money(d.details.approved_amount) : (d.status === 'in_progress' ? `${d.days_left} يوم من ${d.sla_days}` : st.text)}</b></div>
      </div>
      <div class="md-steps">
        ${steps.map((lbl, i) => `<div class="md-step ${i + 1 <= step ? 'done' : ''}"><i>${i + 1 <= step ? '✓' : i + 1}</i><span>${lbl}</span></div>`).join('')}
      </div>
      ${d.admin_notes ? `<div class="adm-pop-item"><div class="xs muted" style="font-weight:700">📣 تعليمات مدير النظام لطلب «${esc(d.company || d.client_name || d.phone)}» (#TRX-${d.id}):</div><div class="small" style="margin-top:4px">${esc(d.admin_notes)}</div></div>` : ''}
      ${d.status === 'pending_accept'
        ? `<button type="button" class="pl-submit-btn" id="md-accept-btn">✓ استلام المعاملة الآن وبدء التجهيز</button>`
        : `<button type="button" class="pl-submit-btn" id="md-open-btn">📤 فتح أيقونات المستندات والفحص والرفع ZIP (${d.files_count || 0})</button>`}
      <div class="row wrap" style="gap:8px">
        ${d.files_count ? `<a class="btn outline sm grow" href="/api/deals/${d.id}/zip" target="_blank" rel="noopener" style="justify-content:center">📦 تحميل ZIP (${d.files_count})</a>` : ''}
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
          <span class="badge ${st.cls}" style="${st.style || ''}">${st.text}</span>
        </div>
        <div class="xs muted" style="margin-top:4px">${esc(d.financing_type || d.phone || '')}${d.status === 'in_progress' && !d.details?.funding_stage ? ` · المهلة المتبقية: ${d.days_left} يوم` : ''}${d.files_count ? ` · 📎 ${d.files_count} ملف` : ''}</div>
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
        title: 'إضافة منشأة جديدة — وتجهيز أيقونات المستندات (مهلة 10 أيام)',
        wide: true,
        body: `<form class="stack" id="md-new-form">
          <div class="banner info">${icon('clock', 'sm')}<span>أدخل <b>اسم المنشأة + اسم المالك + رقم الجوال</b> لتفتح لك فوراً <b>أيقونات جميع المستندات المطلوبة</b> مع الفحص الذكي والرفع المضغوط ZIP (مهلة 10 أيام).</span></div>
          <div class="form-grid two">
            <div class="field"><label>اسم المنشأة / الشركة *</label><input class="input" id="mn-comp" required placeholder="مؤسسة أو شركة…"></div>
            <div class="field"><label>رقم جوال المالك *</label><input class="input ltr" id="mn-phone" type="tel" required placeholder="05xxxxxxxx"></div>
          </div>
          <div class="form-grid two">
            <div class="field"><label>اسم المالك / المسؤول *</label><input class="input" id="mn-name" required placeholder="اسم المالك"></div>
            <div class="field"><label>المدينة</label><input class="input" id="mn-city" placeholder="الرياض، جدة…"></div>
          </div>
          <div class="form-grid two">
            <div class="field"><label>نوع التمويل / الجهة المرشحة</label><input class="input" id="mn-type" placeholder="نقاط بيع، إقرارات، تأجير…"></div>
            <div class="field"><label>المبلغ المطلوب (ريال)</label><input class="input ltr" type="number" id="mn-amt" placeholder="500000"></div>
          </div>
          <div class="field"><label>ملاحظات وتفاصيل</label><textarea class="input" id="mn-notes" style="min-height:60px" placeholder="تفاصيل أولية عن المنشأة…"></textarea></div>
          <div class="card flat stack" style="gap:6px;background:var(--aqua-50);border:1px dashed var(--aqua-400)">
            <div class="spread wrap" style="gap:8px">
              <span class="small" style="font-weight:700">📎 مرفقات سريعة (أو ارفعها بالأيقونات في الخطوة التالية فوراً)</span>
              <label class="btn outline sm" style="cursor:pointer">${icon('download', 'sm')} اختيار ملفات
                <input type="file" id="mn-files" class="hidden" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt,.zip">
              </label>
            </div>
            <div id="mn-files-list" class="row wrap" style="gap:6px"><span class="xs muted">بدون مرفقات</span></div>
          </div>
          <button class="btn ok lg block" type="submit" id="mn-save">${icon('check')} متابعة إلى أيقونات المستندات وبدء العد (10 أيام)</button>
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
              toast('تم تسجيل المنشأة — اختر أيقونة كل مستند لرفعه وفحصه ✓');
              close();
              go(`#/deal/${r.deal.id}`);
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
        <span class="badge ${st.cls}" style="${st.style || ''}">${st.text}</span>
      </div>
      ${adminFundingStageBarHtml(deal)}
      <div class="adm-pop-grid2">
        <div class="adm-pop-stat"><span>الموظف المسؤول</span><b>${esc(deal.assigned_name || 'غير محدد')}</b></div>
        <div class="adm-pop-stat"><span>رقم التواصل</span><b class="ltr">${esc(deal.phone || '—')}</b></div>
        <div class="adm-pop-stat"><span>نوع التمويل</span><b>${esc(deal.financing_type || 'غير محدد')}</b></div>
        <div class="adm-pop-stat"><span>${deal.details?.approved_amount ? 'مبلغ التمويل' : 'تاريخ الاستلام'}</span><b>${deal.details?.approved_amount ? money(deal.details.approved_amount) : (deal.accepted_at ? fmtDT(deal.accepted_at) : 'بانتظار الاستلام')}</b></div>
      </div>
      ${deal.admin_notes ? `<div class="adm-pop-item"><div class="xs muted">ملاحظات سابقة:</div><div class="small" style="margin-top:3px">${esc(deal.admin_notes)}</div></div>` : ''}
      <hr class="divider" style="margin:2px 0">
      <form class="stack" id="dl-inst-form" style="gap:9px">
        <div class="spread wrap" style="gap:6px">
          <strong class="small" style="color:var(--navy-900)">📣 إرسال تعليمات للموظف لطلب: «${esc(deal.company || deal.client_name || deal.phone)}» (#TRX-${deal.id})</strong>
          <select class="input" id="dl-inst-prio" style="width:auto;padding:4px 8px;font-size:.78rem">
            <option value="urgent">🚨 عاجل</option>
            <option value="normal">عادي</option>
          </select>
        </div>
        <div class="row wrap" style="gap:6px">
          <button type="button" class="btn outline sm" data-preset="نواقص مستندات مطلوبة لطلب «${esc(deal.company || deal.client_name || deal.phone)}»: يرجى استكمال السجل التجاري وكشف الحساب لآخر 6 أشهر ورفعها في ملف المعاملة.">⚠️ نواقص مستندات</button>
          <button type="button" class="btn outline sm" data-preset="تمت الموافقة المبدئية على طلب «${esc(deal.company || deal.client_name || deal.phone)}» — يرجى استكمال إجراءات الرفع للجهة التمويلية وتحديث الحالة.">✅ موافقة واستكمال</button>
          <button type="button" class="btn outline sm" data-preset="يرجى سرعة التواصل مع عميل طلب «${esc(deal.company || deal.client_name || deal.phone)}» اليوم وتحديث حالة المعاملة قبل انتهاء المهلة.">🔄 استعجال متابعة</button>
        </div>
        <textarea class="input" id="dl-inst-body" rows="3" required placeholder="اكتب تعليماتك للموظف حول طلب «${esc(deal.company || deal.client_name || deal.phone)}» (نواقص، موافقة، تعديل بيانات، ملاحظة عاجلة)…"></textarea>
        <button type="submit" class="pl-submit-btn" id="dl-inst-send" ${!deal.assigned_to ? 'disabled' : ''}>📣 إرسال تعليمات طلب «${esc(deal.company || deal.client_name || deal.phone)}» إلى ${esc(deal.assigned_name || 'الموظف')}</button>
      </form>
      <div class="row wrap" style="gap:8px">
        <label class="btn outline sm grow" style="cursor:pointer;justify-content:center">
          ${icon('download', 'sm')} 📎 رفع مرفقات (${deal.files_count || 0})
          <input type="file" id="dl-pane-upload" class="hidden" multiple accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt,.zip">
        </label>
        <button type="button" class="adm-op-btn grow" id="dl-open-full">📂 فتح ملف المعاملة</button>
        <button type="button" class="btn danger sm" id="dl-pane-del">${icon('trash', 'sm')} حذف</button>
      </div>`;

    bindAdminFundingStageBar(pane, deal, (updatedDeal) => {
      const idx = rows.findIndex((x) => x.id === updatedDeal.id);
      if (idx >= 0) rows[idx] = updatedDeal;
      paint();
    });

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
      const dealName = deal.company || deal.client_name || deal.phone;
      const rawBody = $('#dl-inst-body', pane).value.trim();
      const formattedBody = rawBody.includes(dealName)
        ? `📌 اسم الطلب: «${dealName}» (#TRX-${deal.id})\n${rawBody}`
        : `📌 اسم الطلب: «${dealName}» (#TRX-${deal.id})\n📣 التعليمات: ${rawBody}`;
      try {
        await api('/admin/announcements', {
          method: 'POST',
          body: {
            title: `📣 تعليمات طلب «${dealName}» (#TRX-${deal.id})`,
            body: formattedBody,
            priority: $('#dl-inst-prio', pane).value,
            target_user_id: deal.assigned_to,
          },
        });
        toast(`تم إرسال تعليمات طلب «${dealName}» إلى ${deal.assigned_name} فوراً ✓`);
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
          <td><span class="badge ${st.cls}" style="${st.style || ''}">${st.text}</span></td>
          <td class="xs">${d.accepted_at ? fmtDT(d.accepted_at) : '<span class="muted">بانتظار</span>'}</td>
          <td class="num">${d.files_count || 0}</td>
          <td><div class="row" style="gap:4px">
            ${d.files_count ? `<a class="iconbtn" href="/api/deals/${d.id}/zip" target="_blank" rel="noopener" title="تحميل الملفات مضغوطة ZIP" data-row-zip="${d.id}" style="color:#059669">📦</a>` : ''}
            <label class="iconbtn" style="cursor:pointer;color:var(--aqua-700)" title="رفع مرفقات للمعاملة" data-row-up-wrap="${d.id}">${icon('download', 'sm')}<input type="file" class="hidden" multiple data-row-up="${d.id}" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt,.zip"></label>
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
          <p class="small" style="color:var(--muted);margin-top:4px;font-weight:500">
            ${[d.client_name, d.phone, d.city, isAdmin ? `الموظف الحالي: ${d.assigned_name}` : null].filter(Boolean).map(esc).join(' · ')}
          </p>
        </div>
        ${d.status === 'in_progress' ? `<div style="text-align:center;background:rgba(14,165,233,.1);border:1px solid rgba(14,165,233,.22);padding:10px 14px;border-radius:14px">
          <div class="num" style="font-size:1.6rem;font-weight:700;color:${st.cls === 'danger' ? 'var(--danger)' : 'var(--aqua-700)'}">${d.days_left}</div>
          <div class="xs" style="color:var(--muted);font-weight:600">أيام متبقية</div>
        </div>` : ''}
      </div>
      <div class="kpis" style="margin-top:12px">
        <div class="kpi"><div class="l">تاريخ الإسناد</div><div class="xs" style="color:var(--ink);font-weight:600;margin-top:4px">${fmtDT(d.assigned_at || d.created_at)}</div></div>
        <div class="kpi"><div class="l">تاريخ الاستلام</div><div class="xs" style="color:${d.accepted_at ? 'var(--aqua-700)' : 'var(--muted)'};font-weight:600;margin-top:4px">${d.accepted_at ? fmtDT(d.accepted_at) : 'لم يُستلم بعد'}</div></div>
        <div class="kpi"><div class="l">تاريخ تقديم الطلب</div><div class="xs" style="color:${d.completed_at ? 'var(--ok)' : 'var(--muted)'};font-weight:600;margin-top:4px">${d.completed_at ? fmtDT(d.completed_at) : (d.status === 'in_progress' ? 'تحت التجهيز' : '—')}</div></div>
        <div class="kpi"><div class="l">الموعد النهائي للمهلة</div><div class="xs" style="color:var(--ink);font-weight:600;margin-top:4px">${d.deadline_at ? fmtDate(d.deadline_at) : '—'}</div></div>
      </div>
      ${d.admin_notes ? `<p class="small" style="margin-top:10px;background:rgba(14,165,233,.08);color:var(--ink);padding:10px 12px;border-radius:12px"><b>📣 تعليمات المدير لطلب «${esc(d.company || d.client_name || d.phone)}» (#TRX-${d.id}):</b> ${esc(d.admin_notes)}</p>` : ''}
      <div class="row wrap" style="margin-top:14px">
        ${d.phone && d.phone !== '—' ? `<a class="btn chrome sm" href="${telLink(d.phone)}">${icon('phone', 'sm')} اتصال</a>` : ''}
        ${d.phone && d.phone !== '—' ? `<a class="btn ok sm" target="_blank" rel="noopener" href="${waLink(d.phone)}">${icon('wa', 'sm')} واتساب</a>` : ''}
        ${d.phone && d.phone !== '—' ? `<button type="button" class="btn chrome sm" id="dd-smart-wa">${icon('spark', 'sm')} رسائل واتساب جاهزة</button>` : ''}
        ${d.contact_id ? `<a class="btn outline sm" href="#/recommend/${d.contact_id}">${icon('compass', 'sm')} ترشيح جهة</a>` : ''}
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

    ${isAdmin ? adminFundingStageBarHtml(d) : ''}

    <section class="card stack" id="dd-docs-card">
      <div class="card-h">
        <h2>${icon('check')} مركز أيقونات المستندات والفحص الذكي</h2>
        <div class="row wrap" style="gap:6px">
          <button type="button" class="btn outline sm" id="dd-add-custom-doc">➕ إضافة أيقونة مستند</button>
          <a class="btn outline sm" href="#/pdf-tools" title="تحويل صور إلى PDF أو دمج ملفات PDF أو ضغطها">🧰 دمج/تحويل PDF</a>
          <button type="button" class="btn sm" id="dd-guest-invite" style="background:#0f344d;color:#fff">🔐 كود رفع للوسيط / العميل</button>
          <button type="button" class="btn outline sm" id="dd-copy-missing">${icon('copy', 'sm')} نسخ الناقص للعميل</button>
          <a class="btn outline sm" id="dd-zip-dl" href="/api/deals/${d.id}/zip" target="_blank" rel="noopener" style="${data.files.length ? '' : 'display:none'}">📦 تحميل ZIP (${data.files.length})</a>
        </div>
      </div>
      ${d.details?.guest_portal?.active ? `<div class="banner" style="background:#eff6ff;border:1.5px solid #3b82f6;color:#1e3a8a;flex-wrap:wrap;gap:8px">
        <span class="grow">🔐 <b>بوابة الوسيط / العميل مفتوحة حالياً</b>${d.details.guest_portal.guest_name ? ` (${esc(d.details.guest_portal.guest_name)})` : ''}${d.details.guest_portal.submitted_at ? ` · ✅ أنهى الرفع ${fmtDT(d.details.guest_portal.submitted_at)}` : ' · بانتظار رفع المستندات'}</span>
        <button type="button" class="btn danger sm" id="dd-guest-revoke">🔒 إغلاق وحرق الجلسة الآن</button>
      </div>` : ''}
      <div class="form-grid two">
        <div class="field"><label>نوع القائمة حسب الجهة المرشحة</label>
          ${(() => {
            const ft = String(d.financing_type || '');
            const inferredPreset = d.details?.doc_preset || (/إقرار|اقرار|ضريب|إمكان|امكان/.test(ft) ? 'rajhi_tax' : /نقاط بيع|pos/i.test(ft) ? 'rajhi_pos' : 'general');
            return `<select class="input" id="dd-doc-preset">
              <option value="general" ${inferredPreset === 'general' ? 'selected' : ''}>شركات التمويل (التنمية / الأولى / تأجير / عام)</option>
              <option value="rajhi_pos" ${inferredPreset === 'rajhi_pos' ? 'selected' : ''}>الراجحي أو إمكان — تمويل نقاط بيع (POS)</option>
              <option value="rajhi_tax" ${inferredPreset === 'rajhi_tax' ? 'selected' : ''}>الراجحي أو إمكان — تمويل إقرارات ضريبية (آخر سنتين ربع سنوي + إشعارات السداد)</option>
            </select>`;
          })()}
        </div>
        <div class="row wrap" style="align-self:end;gap:12px">
          <label class="row small" style="cursor:pointer;gap:6px"><input type="checkbox" id="dd-foreign" ${d.details?.is_foreign ? 'checked' : ''}><span>شركة أجنبية (ترخيص استثماري)</span></label>
          <label class="row small" style="cursor:pointer;gap:6px"><input type="checkbox" id="dd-contract" ${d.details?.is_contracting ? 'checked' : ''}><span>مقاولات (عقد المشروع)</span></label>
        </div>
      </div>
      <div id="dd-readiness-box"></div>
      <div id="dd-doc-list" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px"></div>
      <div class="row wrap" style="gap:8px;padding-top:6px;border-top:1px solid var(--border)">
        <button type="button" class="btn ok lg grow" id="dd-submit-zip">📦 ضغط المستندات ZIP ورفع المعاملة للإدارة (تم التقديم 🔵)</button>
      </div>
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
  if (isAdmin) {
    bindAdminFundingStageBar(el, d, () => renderDealDetail(el, id));
  }

  // مركز أيقونات المستندات + قاعدة الجاهزية 70%–75% للمستندات الأساسية + الفحص الذكي والضغط ZIP + الأيقونات الإضافية وبوابة الوسيط
  const docDetails = { ...(d.details || {}) };
  let checkedDocs = new Set(Array.isArray(docDetails.docs_checked) ? docDetails.docs_checked : []);
  let slotFiles = docDetails.slot_files && typeof docDetails.slot_files === 'object' ? { ...docDetails.slot_files } : {};
  let inspectedDocs = Array.isArray(docDetails.inspected_docs) ? [...docDetails.inspected_docs] : [];
  let customDocs = Array.isArray(docDetails.custom_docs) ? [...docDetails.custom_docs] : [];

  const currentDocsList = () => {
    const preset = $('#dd-doc-preset', el).value;
    const list = [...(DOC_PRESETS[preset] || DOC_PRESETS.general)];
    if ($('#dd-foreign', el).checked) list.push('شهادة الترخيص الاستثماري (شركة أجنبية)');
    if ($('#dd-contract', el).checked && preset === 'general') list.push('عقد المشروع (نشاط مقاولات)');
    for (const cd of customDocs) {
      if (cd?.name && !list.includes(cd.name)) list.push(cd.name);
    }
    return list;
  };
  const resolveDocMeta = (name) => {
    const cd = customDocs.find((x) => x?.name === name);
    if (cd) return { icon: cd.icon || '📄', core: !!cd.core, docType: 'other', short: cd.name };
    return getDocMeta(name);
  };
  const saveDocMeta = async () => {
    docDetails.doc_preset = $('#dd-doc-preset', el).value;
    docDetails.is_foreign = $('#dd-foreign', el).checked;
    docDetails.is_contracting = $('#dd-contract', el).checked;
    docDetails.docs_checked = [...checkedDocs];
    docDetails.slot_files = slotFiles;
    docDetails.custom_docs = customDocs;
    try { await api(`/deals/${d.id}`, { method: 'PUT', body: { details: docDetails } }); } catch { /* ignore */ }
  };
  const computeReadiness = (list) => {
    const items = list.map((name) => {
      const meta = resolveDocMeta(name);
      const uploaded = Array.isArray(slotFiles[name]) ? slotFiles[name] : [];
      const done = checkedDocs.has(name) || uploaded.length > 0;
      return { name, meta, uploaded, done };
    });
    const total = items.length || 1;
    const doneCount = items.filter((x) => x.done).length;
    const overallPct = Math.round((doneCount / total) * 100);
    const coreItems = items.filter((x) => x.meta.core);
    const coreTotal = coreItems.length || 1;
    const coreDone = coreItems.filter((x) => x.done).length;
    const corePct = Math.round((coreDone / coreTotal) * 100);
    const missingCore = coreItems.filter((x) => !x.done).map((x) => x.meta.short);
    const canSubmit = missingCore.length === 0 && (corePct >= 70 || overallPct >= 75);
    return { items, total, doneCount, overallPct, coreTotal, coreDone, corePct, missingCore, canSubmit };
  };

  if ($('#dd-add-custom-doc', el)) {
    $('#dd-add-custom-doc', el).onclick = () => {
      const presets = [
        { name: 'فواتير مبيعات / مشتريات', icon: '🧾', core: false },
        { name: 'خطاب تعريف / عرض تمويل', icon: '✉️', core: false },
        { name: 'عقد تأسيس / ملحق تعديل', icon: '📜', core: false },
        { name: 'عقود مشاريع / أوامر شراء (PO)', icon: '🏗️', core: false },
        { name: 'هوية شريك إضافي', icon: '🪪', core: true },
      ];
      sheet({
        title: '➕ إضافة أيقونة مستند إضافي لهذه المعاملة',
        body: `<form class="stack" id="cd-form" style="gap:10px">
          <div class="xs muted">اختر من القوالب السريعة أو اكتب اسم أي مستند جديد (تظهر فوراً في الشبكة وتظهر أيضاً للوسيط/العميل):</div>
          <div class="row wrap" style="gap:6px">
            ${presets.map((p, i) => `<button type="button" class="btn outline sm" data-cd-pre="${i}">${p.icon} ${esc(p.name)}</button>`).join('')}
          </div>
          <div class="form-grid two">
            <div class="field"><label>اسم المستند الإضافي *</label><input class="input" id="cd-name" required placeholder="مثلاً: فواتير الربع الأول، خطاب الضمان…"></div>
            <div class="field"><label>الأيقونة</label>
              <select class="input" id="cd-icon">
                <option value="🧾">🧾 فاتورة / سند</option>
                <option value="✉️">✉️ خطاب رسمي</option>
                <option value="📜">📜 عقد / اتفاقية</option>
                <option value="🏗️">🏗️ عقد مشروع / PO</option>
                <option value="🪪">🪪 هوية شريك</option>
                <option value="📄">📄 مستند عام</option>
              </select>
            </div>
          </div>
          <label class="row small" style="cursor:pointer;gap:6px"><input type="checkbox" id="cd-core"><span>اعتباره مستنداً أساسياً مطلوباً قبل الرفع</span></label>
          <button type="submit" class="btn ok lg block">✓ إضافة الأيقونة الآن</button>
        </form>`,
        onMount: (sEl, close) => {
          $$('[data-cd-pre]', sEl).forEach((b) => {
            b.onclick = () => {
              const p = presets[Number(b.dataset.cdPre)];
              $('#cd-name', sEl).value = p.name;
              $('#cd-icon', sEl).value = p.icon;
              $('#cd-core', sEl).checked = p.core;
            };
          });
          $('#cd-form', sEl).onsubmit = async (e) => {
            e.preventDefault();
            const nm = $('#cd-name', sEl).value.trim();
            if (!nm) return;
            if (!customDocs.some((x) => x.name === nm)) {
              customDocs.push({ name: nm, icon: $('#cd-icon', sEl).value || '📄', core: $('#cd-core', sEl).checked });
              await saveDocMeta();
              paintDocs();
              toast(`تمت إضافة أيقونة «${nm}» بنجاح ✓`);
            }
            close();
          };
        },
      });
    };
  }

  if ($('#dd-guest-invite', el)) {
    $('#dd-guest-invite', el).onclick = () => {
      sheet({
        title: '🔐 توليد رابط وكود رفع مؤقت للوسيط / العميل',
        body: `<form class="stack" id="gi-form" style="gap:10px">
          <div class="banner info"><span>سيرى الوسيط أو العميل <b>شعار جنان برو وأيقونات مستندات هذه المعاملة فقط</b> لرفع الملفات بأمان — وتُغلق الجلسة وتُحرق تلقائياً فور استلامك ورفعك للملف أو عند ضغطك «إغلاق الجلسة».</span></div>
          <div class="field"><label>اسم الوسيط أو العميل (اختياري)</label><input class="input" id="gi-name" placeholder="مثلاً: الوسيط أبو عبدالله" value="${esc(d.client_name || '')}"></div>
          <button type="submit" class="btn ok lg block" id="gi-gen">🔐 توليد الرابط وكود الدخول (6 أرقام)</button>
          <div id="gi-out"></div>
        </form>`,
        onMount: (sEl) => {
          $('#gi-form', sEl).onsubmit = async (e) => {
            e.preventDefault();
            const btn = $('#gi-gen', sEl); btn.disabled = true;
            try {
              const res = await api(`/deals/${d.id}/guest-invite`, { method: 'POST', body: { guest_name: $('#gi-name', sEl).value.trim() } });
              const fullUrl = `${location.origin}${res.url_path}`;
              const msg = `مرحباً، إليك بوابة رفع المستندات الآمنة الخاصة بمنشأة «${d.company || d.client_name || ''}» عبر منصة جنان برو:\n\n🔗 الرابط: ${fullUrl}\n🔑 كود الدخول السري (6 أرقام): ${res.pin}\n\nيرجى رفع كل مستند في أيقونته المخصّصة والضغط على «إرسال المستندات»، وستُغلق الجلسة تلقائياً بعد الاستلام حفاظاً على سرية بياناتكم.`;
              $('#gi-out', sEl).innerHTML = `<div class="card flat stack" style="gap:10px;background:#f0fdf4;border:1.5px solid #22c55e;margin-top:8px">
                <div style="text-align:center">
                  <div class="xs muted">كود الدخول السري (يُعرض مرة واحدة فقط)</div>
                  <div class="num" style="font-size:2rem;font-weight:900;letter-spacing:6px;color:#0f344d">${esc(res.pin)}</div>
                  <div class="xs ltr muted" style="word-break:break-all;margin-top:4px">${esc(fullUrl)}</div>
                </div>
                <div class="row wrap" style="gap:8px">
                  <button type="button" class="btn outline sm grow" id="gi-copy">📋 نسخ الرابط والكود</button>
                  <a class="btn ok sm grow" target="_blank" rel="noopener" href="${waLink(d.phone || '', msg)}" style="justify-content:center">💬 إرسال عبر واتساب</a>
                </div>
              </div>`;
              $('#gi-copy', sEl).onclick = () => copyText(msg);
              toast('تم توليد الرابط وكود الرفع المؤقت بنجاح ✓');
            } catch (err) { fail(err); btn.disabled = false; }
          };
        },
      });
    };
  }

  if ($('#dd-guest-revoke', el)) {
    $('#dd-guest-revoke', el).onclick = async () => {
      if (!(await confirmBox('هل تريد إغلاق وحرق جلسة الوسيط/العميل الآن؟ لن يستطيع الدخول مجدداً إلا بكود جديد.', 'إغلاق الجلسة', true))) return;
      try {
        await api(`/deals/${d.id}/guest-revoke`, { method: 'POST', body: {} });
        toast('🔒 تم إغلاق وحرق جلسة الوسيط/العميل بأمان ✓');
        renderDealDetail(el, id);
      } catch (err) { fail(err); }
    };
  }
  const fileToDataUrl = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });

  const paintDocs = () => {
    const list = currentDocsList();
    const rd = computeReadiness(list);

    // شريط الجاهزية الذكي (70% أساسي / 75% إجمالي)
    const rBox = $('#dd-readiness-box', el);
    if (rd.canSubmit) {
      rBox.innerHTML = `<div class="banner" style="background:#dcfce7;border:1.5px solid #22c55e;color:#14532d">
        <span>✅ <b>ممتاز! اكتملت المستندات الأساسية (${rd.coreDone}/${rd.coreTotal}) — الإجمالي ${rd.overallPct}% (${rd.doneCount}/${rd.total})</b>. يمكنك الآن <b>ضغط الملفات ZIP ورفع المعاملة وتقديمها</b>، واستكمال النواقص الثانوية لاحقاً.</span>
      </div>`;
    } else if (rd.corePct >= 70 && rd.missingCore.length > 0) {
      rBox.innerHTML = `<div class="banner" style="background:#fef3c7;border:1.5px solid #f59e0b;color:#78350f">
        <span>⚡ <b>وصلت إلى ${rd.corePct}% من المستندات الأساسية (${rd.overallPct}% إجمالي)</b> — متبقي مستند أساسي فقط لإتاحة الرفع: <b>${esc(rd.missingCore.join(' · '))}</b>. أكمله ليتم الرفع فوراً واستكمل باقي النواقص لاحقاً.</span>
      </div>`;
    } else {
      rBox.innerHTML = `<div class="card flat stack" style="gap:6px;background:var(--silver-50);padding:10px">
        <div class="spread wrap xs">
          <b>جاهزية الرفع: الأساسية ${rd.coreDone}/${rd.coreTotal} (${rd.corePct}%) · الإجمالي ${rd.doneCount}/${rd.total} (${rd.overallPct}%)</b>
          <span class="muted">يُتاح الرفع عند اكتمال 70%+ من الأساسيات</span>
        </div>
        <div class="bar"><i style="width:${rd.overallPct}%;background:${rd.corePct >= 70 ? '#22c55e' : 'var(--aqua-grad)'}"></i></div>
        ${rd.missingCore.length ? `<div class="xs" style="color:#b45309">⚠️ <b>المستندات الأساسية المتبقية:</b> ${esc(rd.missingCore.join(' · '))}</div>` : ''}
      </div>`;
    }

    // شبكة أيقونات المستندات التفاعلية
    $('#dd-doc-list', el).innerHTML = rd.items.map(({ name, meta, uploaded, done }, idx) => {
      const slotInsp = inspectedDocs.filter((x) => x.slot_key === name || x.doc_label === name);
      const warns = slotInsp.flatMap((x) => x.warnings || []);
      const hasWarn = warns.length > 0;
      const borderCol = hasWarn ? '#ef4444' : done ? '#22c55e' : meta.core ? '#cbd5e1' : '#e2e8f0';
      const bgCol = hasWarn ? '#fef2f2' : done ? '#f0fdf4' : '#ffffff';
      return `<div class="card flat stack" style="gap:8px;padding:11px;border:1.5px solid ${borderCol};background:${bgCol};border-radius:14px">
        <div class="spread" style="align-items:flex-start;gap:6px">
          <div class="row" style="gap:8px;align-items:center">
            <span style="font-size:1.55rem;line-height:1">${meta.icon}</span>
            <div>
              <div class="small" style="font-weight:800;color:var(--navy-900);line-height:1.35">${esc(name)}</div>
              <div class="row wrap" style="gap:4px;margin-top:3px">
                <span class="badge ${meta.core ? 'navy' : ''}" style="font-size:.66rem;padding:1px 6px">${meta.core ? 'أساسي' : 'مكمّل'}</span>
                ${hasWarn ? `<span class="badge danger" style="font-size:.66rem;padding:1px 6px">⚠️ ${warns.length} تنبيه</span>` : done ? `<span class="badge ok" style="font-size:.66rem;padding:1px 6px">✓ جاهز</span>` : `<span class="badge" style="font-size:.66rem;padding:1px 6px">لم يُرفع</span>`}
              </div>
            </div>
          </div>
          <button type="button" class="check ${done ? 'on' : ''}" data-doc-i="${idx}" title="تحديد يدوي">${icon('check', 'sm')}</button>
        </div>
        ${uploaded.length ? `<div class="stack" style="gap:3px">${uploaded.map((u) => `<a class="xs" style="color:var(--aqua-700);text-decoration:underline;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" href="/api/deals/${d.id}/files/${u.file_id}" target="_blank" rel="noopener">📎 ${esc(u.file_name)}</a>`).join('')}</div>` : ''}
        ${hasWarn ? `<div class="xs" style="color:#b91c1c;line-height:1.5">⚠️ ${esc(warns[0])}</div>` : ''}
        <label class="btn ${done ? 'outline' : ''} sm block" style="cursor:pointer;justify-content:center;margin-top:auto">
          📤 ${uploaded.length ? 'إضافة ملف آخر (فحص آلي)' : 'رفع في هذه الأيقونة'}
          <input type="file" class="hidden" multiple data-slot-up="${idx}" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt,.zip">
        </label>
      </div>`;
    }).join('');

    $$('[data-doc-i]', el).forEach((b) => {
      b.onclick = () => {
        const name = list[Number(b.dataset.docI)];
        if (checkedDocs.has(name)) checkedDocs.delete(name); else checkedDocs.add(name);
        paintDocs(); saveDocMeta();
      };
    });

    $$('[data-slot-up]', el).forEach((inp) => {
      inp.onchange = async (e) => {
        const idx = Number(inp.dataset.slotUp);
        const name = list[idx];
        const meta = getDocMeta(name);
        const files = [...(e.target.files || [])];
        if (!files.length) return;
        for (const f of files) {
          if (f.size > 10 * 1024 * 1024) { toast(`"${f.name}" أكبر من 10 ميجابايت`, 'err'); continue; }
          try {
            toast(`جاري رفع وفحص «${meta.short}»…`);
            const dataUrl = await fileToDataUrl(f);
            const res = await api(`/deals/${d.id}/inspect-file`, {
              method: 'POST',
              body: { name: f.name, mime: f.type, data: dataUrl, doc_type: meta.docType, doc_label: name, slot_key: name },
            });
            checkedDocs.add(name);
            if (res.details?.slot_files) slotFiles = res.details.slot_files;
            if (res.details?.inspected_docs) inspectedDocs = res.details.inspected_docs;
            if (res.inspection?.warnings?.length) {
              toast(`⚠️ تنبيه في ${meta.short}: ${res.inspection.warnings[0]}`, 'err');
            } else {
              toast(`✓ تم رفع وفحص «${meta.short}» بنجاح`);
            }
          } catch (err) { fail(err); }
        }
        e.target.value = '';
        const dlBtn = $('#dd-zip-dl', el);
        if (dlBtn) { dlBtn.style.display = ''; dlBtn.textContent = '📦 تحميل ZIP'; }
        paintDocs();
      };
    });
  };

  $('#dd-submit-zip', el).onclick = async () => {
    const list = currentDocsList();
    const rd = computeReadiness(list);
    if (rd.missingCore.length > 0) {
      const proceed = await confirmBox(
        `تنبيه: متبقي مستندات أساسية لم تُرفع بعد (${rd.missingCore.join('، ')}) — نسبة الأساسيات ${rd.corePct}%. هل تريد الرفع رغم ذلك أم استكمالها أولاً؟`,
        'متابعة الرفع رغم النقص',
      );
      if (!proceed) return;
    }
    const btn = $('#dd-submit-zip', el);
    btn.disabled = true;
    try {
      await api(`/deals/${d.id}/submit-package`, {
        method: 'POST',
        body: { readiness: { overallPct: rd.overallPct, corePct: rd.corePct, missingCore: rd.missingCore } },
      });
      toast('📦 تم ضغط الملفات ZIP ورفع المعاملة للإدارة بحالة «🔵 تم التقديم» بنجاح ✓');
      renderDealDetail(el, id);
    } catch (err) {
      fail(err);
      btn.disabled = false;
    }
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

// ===== بوابة رفع المستندات المعزولة للوسيط / العميل (Zero-Trust One-Time Portal) =====
export function renderGuestUploadPortal(rootEl, token) {
  let verifiedPin = '';
  let portal = null;
  let finished = false;

  const postGuest = async (path, body) => {
    const r = await fetch(`/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const e = new Error(j.error || 'تعذر تنفيذ الطلب');
      e.closed = !!j.closed;
      throw e;
    }
    return j;
  };

  const fileToDataUrl = (file) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });

  const wipeGuestTrace = () => {
    try { sessionStorage.clear(); } catch { /* ignore */ }
    try { localStorage.clear(); } catch { /* ignore */ }
    try {
      if ('caches' in window) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {});
      if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
    } catch { /* ignore */ }
    try { history.replaceState(null, '', '/'); } catch { /* ignore */ }
    document.title = 'انتهت الجلسة';
  };

  const paintPinGate = (errMsg = '', isClosed = false) => {
    if (isClosed) {
      wipeGuestTrace();
      rootEl.innerHTML = `<main style="min-height:100vh;display:grid;place-items:center;padding:24px;background:#f8fafc;color:#475569;text-align:center">
        <div style="max-width:380px">
          <div style="font-size:2.2rem;margin-bottom:8px">🔒</div>
          <div style="font-weight:700;font-size:1.05rem;color:#0f172a">انتهت الجلسة المؤقتة</div>
          <p style="font-size:.88rem;line-height:1.7;margin-top:6px">تم إغلاق هذه الجلسة ومسح جميع بياناتها تلقائياً — لا يمكن الوصول إليها مرة أخرى إلا بكود جديد.</p>
        </div>
      </main>`;
      return;
    }
    rootEl.innerHTML = `
    <main class="auth" style="padding:20px;max-width:460px;margin:0 auto;width:100%">
      <div class="card stack" style="gap:14px;background:linear-gradient(160deg,#0b2538,#071826);color:#fff;border:1.5px solid rgba(47,214,236,.35);border-radius:22px;padding:24px;text-align:center">
        <img src="${LOGO_SRC}" alt="جنان برو" style="height:44px;width:auto;margin:0 auto">
        <h2 style="margin:0;color:#fff;font-size:1.25rem">🔐 بوابة رفع المستندات الآمنة</h2>
        <p class="small" style="color:#cbd5e1;margin:0;line-height:1.7">أدخل كود الدخول السري المكوّن من <b>6 أرقام</b> المرسل إليك من مستشار التمويل في <b>جنان برو</b> لرفع مستندات طلبك بأمان وسرية تامة.</p>
        ${errMsg ? `<div class="banner" style="background:rgba(239,68,68,.18);border:1.5px solid #ef4444;color:#fecaca;text-align:right">${esc(errMsg)}</div>` : ''}
        <form class="stack" id="gp-pin-form" style="gap:10px">
          <input class="input ltr" id="gp-pin" inputmode="numeric" maxlength="6" pattern="\\d{6}" required placeholder="• • • • • •" style="text-align:center;font-size:1.8rem;letter-spacing:8px;font-weight:900;background:#fff;color:#0f172a">
          <button type="submit" class="btn ok lg block" id="gp-enter">✓ فتح بوابة رفع المستندات</button>
        </form>
        <div class="xs" style="color:#94a3b8">🔒 جلسة مؤقتة مشفّرة لمعاملة واحدة فقط — تُغلق وتُمسح تلقائياً فور الاستلام.</div>
      </div>
    </main>`;
    const form = $('#gp-pin-form', rootEl);
    if (form) {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const pin = $('#gp-pin', rootEl).value.trim();
        const btn = $('#gp-enter', rootEl); btn.disabled = true;
        try {
          const res = await postGuest('/guest/verify', { token, pin });
          verifiedPin = pin;
          portal = res.portal;
          paintPortal();
        } catch (err) {
          paintPinGate(err.message, !!err.closed);
        }
      };
    }
  };

  const paintPortal = () => {
    const customDocs = Array.isArray(portal.custom_docs) ? portal.custom_docs : [];
    const list = [...(DOC_PRESETS[portal.doc_preset] || DOC_PRESETS.general)];
    if (portal.is_foreign) list.push('شهادة الترخيص الاستثماري (شركة أجنبية)');
    if (portal.is_contracting && portal.doc_preset === 'general') list.push('عقد المشروع (نشاط مقاولات)');
    for (const cd of customDocs) { if (cd?.name && !list.includes(cd.name)) list.push(cd.name); }

    const resolveMeta = (name) => {
      const cd = customDocs.find((x) => x?.name === name);
      if (cd) return { icon: cd.icon || '📄', core: !!cd.core, docType: 'other', short: cd.name };
      return getDocMeta(name);
    };

    const slotFiles = portal.slot_files || {};
    const inspected = portal.inspected_docs || [];
    const uploadedCount = list.filter((nm) => (slotFiles[nm] || []).length > 0 || (portal.docs_checked || []).includes(nm)).length;
    const pct = Math.round((uploadedCount / (list.length || 1)) * 100);

    rootEl.innerHTML = `
    <main style="max-width:960px;margin:0 auto;padding:18px" class="stack">
      <section class="card stack" style="gap:10px;background:linear-gradient(145deg,#0b2538,#0f344d);color:#fff;border-radius:18px;padding:18px">
        <div class="spread wrap" style="gap:10px">
          <div class="row" style="gap:10px;align-items:center">
            <img src="${LOGO_SRC}" alt="جنان برو" style="height:36px;width:auto">
            <div>
              <div class="xs" style="color:#67e8f9">بوابة رفع المستندات الآمنة — جنان برو</div>
              <h2 style="margin:0;color:#fff;font-size:1.2rem">${esc(portal.company)}${portal.client_name ? ` · ${esc(portal.client_name)}` : ''}</h2>
            </div>
          </div>
          <span class="badge" style="background:rgba(16,185,129,.22);color:#a7f3d0;border:1px solid #34d399;font-weight:800">اكتمال الملف: ${uploadedCount}/${list.length} (${pct}%)</span>
        </div>
        <div class="bar" style="background:rgba(255,255,255,.15)"><i style="width:${pct}%;background:#22c55e"></i></div>
        ${finished ? `<div class="banner" style="background:#dcfce7;color:#14532d;border:1.5px solid #22c55e">✅ <b>تم إرسال مستنداتك بنجاح إلى الموظف المختص في جنان برو!</b> سيقوم الموظف بمراجعتها وإغلاق هذه الجلسة المؤقتة تلقائياً حفاظاً على سرية بياناتك.</div>` : ''}
      </section>

      <section class="card stack" style="gap:12px">
        <div class="xs muted">ارفع كل مستند داخل أيقونته الصحيحة (PDF أو صورة أو Excel) وسيتم فحصه تلقائياً فور الرفع:</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(225px,1fr));gap:10px">
          ${list.map((name, idx) => {
            const meta = resolveMeta(name);
            const up = Array.isArray(slotFiles[name]) ? slotFiles[name] : [];
            const done = up.length > 0 || (portal.docs_checked || []).includes(name);
            const warns = inspected.filter((x) => x.slot_key === name || x.doc_label === name).flatMap((x) => x.warnings || []);
            const hasWarn = warns.length > 0;
            return `<div class="card flat stack" style="gap:8px;padding:12px;border-radius:14px;border:1.5px solid ${hasWarn ? '#ef4444' : done ? '#22c55e' : '#cbd5e1'};background:${hasWarn ? '#fef2f2' : done ? '#f0fdf4' : '#fff'}">
              <div class="row" style="gap:8px;align-items:center">
                <span style="font-size:1.5rem">${meta.icon}</span>
                <div>
                  <div class="small" style="font-weight:800;color:var(--navy-900)">${esc(name)}</div>
                  <div class="row wrap" style="gap:4px;margin-top:3px">
                    <span class="badge ${meta.core ? 'navy' : ''}" style="font-size:.66rem;padding:1px 6px">${meta.core ? 'أساسي' : 'مكمّل'}</span>
                    ${hasWarn ? `<span class="badge danger" style="font-size:.66rem;padding:1px 6px">⚠️ تنبيه</span>` : done ? `<span class="badge ok" style="font-size:.66rem;padding:1px 6px">✓ تم الرفع</span>` : `<span class="badge" style="font-size:.66rem;padding:1px 6px">مطلوب</span>`}
                  </div>
                </div>
              </div>
              ${up.length ? `<div class="xs muted">${up.map((u) => `📎 ${esc(u.file_name)}`).join('<br>')}</div>` : ''}
              ${hasWarn ? `<div class="xs" style="color:#b91c1c">⚠️ ${esc(warns[0])}</div>` : ''}
              <label class="btn ${done ? 'outline' : ''} sm block" style="cursor:pointer;justify-content:center;margin-top:auto">
                📤 ${up.length ? 'إضافة ملف آخر' : 'رفع المستند هنا'}
                <input type="file" class="hidden" multiple data-gp-up="${idx}" accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.txt,.zip">
              </label>
            </div>`;
          }).join('')}
        </div>
        <div class="stack" style="gap:8px;padding-top:10px;border-top:1px solid var(--border)">
          <input class="input" id="gp-note" placeholder="ملاحظة اختيارية للموظف المختص (إن وجدت)…">
          <button type="button" class="btn ok lg block" id="gp-finish">📤 إنهاء الرفع وإرسال إشعار فوري للموظف المختص</button>
        </div>
      </section>
    </main>`;

    $$('[data-gp-up]', rootEl).forEach((inp) => {
      inp.onchange = async (e) => {
        const idx = Number(inp.dataset.gpUp);
        const name = list[idx];
        const meta = resolveMeta(name);
        for (const f of [...(e.target.files || [])]) {
          if (f.size > 10 * 1024 * 1024) { toast(`"${f.name}" أكبر من 10 ميجابايت`, 'err'); continue; }
          try {
            toast(`جاري رفع وفحص «${meta.short}»…`);
            const dataUrl = await fileToDataUrl(f);
            const res = await postGuest('/guest/upload', {
              token, pin: verifiedPin, name: f.name, mime: f.type, data: dataUrl,
              doc_type: meta.docType, doc_label: name, slot_key: name,
            });
            portal = res.portal;
            if (res.inspection?.warnings?.length) toast(`⚠️ تنبيه: ${res.inspection.warnings[0]}`, 'err');
            else toast(`✓ تم رفع «${meta.short}» بنجاح`);
          } catch (err) {
            if (err.closed) return paintPinGate(err.message, true);
            toast(err.message, 'err');
          }
        }
        e.target.value = '';
        paintPortal();
      };
    });

    $('#gp-finish', rootEl).onclick = async () => {
      const btn = $('#gp-finish', rootEl); btn.disabled = true;
      try {
        await postGuest('/guest/finish', { token, pin: verifiedPin, note: $('#gp-note', rootEl).value.trim() });
        finished = true;
        toast('✅ تم إرسال مستنداتك وإشعار الموظف المختص بنجاح!');
        paintPortal();
      } catch (err) {
        if (err.closed) return paintPinGate(err.message, true);
        toast(err.message, 'err');
        btn.disabled = false;
      }
    };
  };

  paintPinGate();
}

// ===== نافذة فتح جلسة رفع سريعة للوسيط / العميل (لأي موظف أو للأدمن) =====
export async function openQuickGuestSessionModal({ deals = null, onCreated = null } = {}) {
  let activeDeals = Array.isArray(deals) ? deals : [];
  if (!deals) {
    try {
      const r = await api(state.me?.role === 'admin' ? '/admin/deals' : '/deals');
      activeDeals = (r.rows || []).filter((x) => x.status === 'in_progress' || x.status === 'pending_accept');
    } catch { activeDeals = []; }
  }
  const close = sheet({
    title: '🔐 فتح جلسة رفع مؤقتة للوسيط / العميل',
    wide: true,
    body: `<div class="stack" style="gap:12px" id="qgs-box">
      <div class="banner info" style="line-height:1.7">
        <span>🛡️ <b>جلسة آمنة معزولة (Zero-Trust):</b> يفتح الوسيط أو العميل الرابط ويدخل <b>كود الدخول (6 أرقام)</b> لرفع المستندات فقط بدون رؤية النظام. وتبقى الجلسة مفتوحة حتى تراجع المستندات وتضغطها <b>ZIP</b> وترسلها للإدارة — عندها <b>تنتهي وتُحرق وتختفي تلقائياً</b>، ويصل إشعار فوري للإدارة بكل جلسة تُفتح.</span>
      </div>

      ${activeDeals.length ? `<div class="field">
        <label>اختر معاملة حالية (أو اتركه «معاملة جديدة سريعة»)</label>
        <select class="input" id="qgs-deal">
          <option value="">+ إنشاء معاملة جديدة سريعة تلقائياً</option>
          ${activeDeals.map((d) => `<option value="${d.id}">#TRX-${d.id} · ${esc(d.company || d.client_name || d.phone)}${d.assigned_name ? ` (${esc(d.assigned_name)})` : ''}</option>`).join('')}
        </select>
      </div>` : ''}

      <div id="qgs-new-fields" class="stack" style="gap:10px">
        <div class="form-grid two">
          <div class="field"><label>اسم المنشأة / المؤسسة *</label><input class="input" id="qgs-company" placeholder="مثلاً: مؤسسة النجاح للتجارة"></div>
          <div class="field"><label>رقم جوال العميل أو الوسيط</label><input class="input ltr" id="qgs-phone" placeholder="05xxxxxxxx"></div>
        </div>
        <div class="field">
          <label>قائمة المستندات المطلوبة في الجلسة</label>
          <select class="input" id="qgs-preset">
            <option value="general">التمويل العام (المستندات الأساسية الشاملة)</option>
            <option value="rajhi_pos">تمويل نقاط البيع (POS — الراجحي / إمكان)</option>
            <option value="rajhi_tax">تمويل الإقرارات الضريبية (آخر سنتين ربع سنوي + السداد)</option>
          </select>
        </div>
      </div>

      <div class="field">
        <label>اسم الوسيط أو العميل الذي سيستلم الرابط (اختياري)</label>
        <input class="input" id="qgs-guest" placeholder="مثلاً: الوسيط أبو فهد / العميل خالد">
      </div>

      <button type="button" class="btn ok lg block" id="qgs-gen">🔐 توليد رابط الدخول وكود 6 أرقام الآن</button>
      <div id="qgs-result"></div>
    </div>`,
    onMount: (sEl) => {
      const dealSel = $('#qgs-deal', sEl);
      const newFields = $('#qgs-new-fields', sEl);
      if (dealSel && newFields) {
        dealSel.onchange = () => { newFields.style.display = dealSel.value ? 'none' : ''; };
      }
      $('#qgs-gen', sEl).onclick = async () => {
        const dealId = dealSel?.value ? Number(dealSel.value) : null;
        const company = $('#qgs-company', sEl)?.value.trim() || '';
        const phone = $('#qgs-phone', sEl)?.value.trim() || '';
        const guestName = $('#qgs-guest', sEl)?.value.trim() || '';
        const preset = $('#qgs-preset', sEl)?.value || 'general';
        if (!dealId && !company && !guestName) {
          return toast('أدخل اسم المنشأة أو اختر معاملة حالية', 'err');
        }
        const btn = $('#qgs-gen', sEl);
        btn.disabled = true;
        try {
          const res = await api('/guest-sessions/quick-open', {
            method: 'POST',
            body: { deal_id: dealId, company, client_name: guestName || company, phone, guest_name: guestName, doc_preset: preset },
          });
          const fullUrl = `${window.location.origin}${res.url_path}`;
          const waMsg = `السلام عليكم${guestName ? ` أستاذ ${guestName}` : ''} 👋\nتم فتح جلسة رفع مستندات آمنة ومؤقتة لملف (${res.company || 'التمويل'}) عبر منصة «تمويلي — جنان برو»:\n\n🔗 رابط البوابة:\n${fullUrl}\n\n🔑 كود الدخول (6 أرقام):\n${res.pin}\n\n📌 ملاحظة: البوابة مخصصة لرفع المستندات فقط وتنتهي وتُغلق تلقائياً فور مراجعة الملفات ورفعها للإدارة.`;
          const waHref = phone && phone !== '—' ? waLink(phone, waMsg) : `https://wa.me/?text=${encodeURIComponent(waMsg)}`;
          $('#qgs-result', sEl).innerHTML = `
            <div class="card flat stack" style="gap:10px;background:#f0fdf4;border:2px solid #22c55e;margin-top:6px">
              <div style="text-align:center">
                <div class="xs muted">🔑 كود الدخول المؤقت للوسيط / العميل (6 أرقام)</div>
                <div class="num" style="font-size:2.1rem;font-weight:900;letter-spacing:7px;color:#0f344d;margin:4px 0">${esc(res.pin)}</div>
                <div class="xs" style="color:#166534;font-weight:700">معاملة #TRX-${res.deal_id} · تم إشعار الإدارة تلقائياً ✓</div>
              </div>
              <div class="xs ltr" style="background:#fff;padding:9px 10px;border-radius:10px;border:1px solid #bbf7d0;word-break:break-all;font-weight:600">${esc(fullUrl)}</div>
              <div class="row wrap" style="gap:6px">
                <button type="button" class="btn ok sm grow" id="qgs-copy">📋 نسخ الرسالة والرابط والكود</button>
                <a class="btn chrome sm grow" target="_blank" rel="noopener" href="${waHref}">💬 إرسال عبر واتساب</a>
                <button type="button" class="btn outline sm" id="qgs-open-deal">📂 فتح المعاملة</button>
              </div>
            </div>`;
          $('#qgs-copy', sEl).onclick = () => copyText(waMsg, 'تم نسخ الرابط وكود الدخول الجاهز للإرسال ✓');
          $('#qgs-open-deal', sEl).onclick = () => { close(); go(`#/deal/${res.deal_id}`); };
          toast('✅ تم فتح الجلسة وتوليد كود الدخول وإشعار الإدارة');
          if (typeof onCreated === 'function') onCreated(res);
        } catch (err) {
          fail(err);
        } finally {
          btn.disabled = false;
        }
      };
    },
  });
}

