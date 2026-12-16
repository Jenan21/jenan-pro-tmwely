// ===== المزيد: دليل الجهات، الأفكار والإعلانات، سجل الحضور، التعاميم، التثبيت، كلمة المرور =====
import { state, api, icon, esc, toast, fail, $, $$, sheet, confirmBox, money, fmtDate, fmtTime, fmtDT, go, copyText, downloadFile, empty, formatDurationAr } from './core.js';
import { setTitle, logout, deferredInstall, openInteractiveVideoTour } from './app.js';
import { LOGO_SRC } from './brand.js';

export async function renderMore(el) {
  setTitle('المزيد', state.me.full_name);
  const isAdmin = state.me.role === 'admin';
  const rows = [
    ...(isAdmin ? [
      ['#/admin/deals', 'spark', 'توزيع المعاملات العشوائي العادل', 'إسناد تلقائي ومتابعة مهل 10 و7 أيام'],
      ['#/admin/establishments', 'briefcase', 'المنشآت المسجلة (الاسم والجوال)', 'كل منشأة يسجلها الموظفون تلقائياً مع بحث وتصدير Excel'],
      ['#/admin/announcements', 'bell', 'التعاميم والرسائل الفورية', 'إرسال تعميم للجميع أو لموظف محدد'],
      ['#/guide', 'book', 'إدارة جهات التمويل والشروط', 'إضافة جهة أو تعديل الشروط — يتحدث فوراً عند الموظفين والمرشد'],
      ['#/recommend', 'compass', 'أداة ترشيح الجهات التمويلية', 'ترشيح الجهة الأنسب لأي منشأة'],
      ['#/admin/attendance', 'pin', 'سجل الحضور والانصراف', 'متابعة وتصدير حضور الفريق'],
      ['#/admin/reports', 'file', 'التقارير اليومية للموظفين', 'ماذا أنجز كل موظف وماذا سيفعل'],
      ['#/admin/activity', 'activity', 'سجل النشاط المباشر', 'كل الحركات لحظة بلحظة'],
      ['#/admin/settings', 'sliders', 'إعدادات الموقع والدوام والتنبيهات', 'إحداثيات المكتب وساعات الدوام (8:30) وفترات المتابعة'],
    ] : [
      ['#/daily', 'calendar', 'يومي — الحضور والخطة والتقرير', 'تسجيل الحضور والانصراف وخطة وتقرير اليوم'],
      ['#/announcements', 'bell', 'التعاميم والتوجيهات', 'التعاميم المرسلة لك من المدير'],
      ['#/attendance', 'pin', 'سجل حضوري وانصرافي', 'مواعيدك المسجلة'],
      ['#/guide', 'book', 'دليل الجهات التمويلية', 'جدول الشروط والفوائد والمستندات الكامل'],
    ]),
    ['#/calculator', 'calc', 'حاسبة التمويل الاحترافية', 'احسب القسط أو المبلغ الصافي بيد العميل وإجمالي الفائدة'],
    ['#/letters', 'file', 'مولّد الخطابات الذكي', 'تجهيز خطابات عرض التمويل والمستندات حسب قالبك المعتمد (نسخ + طباعة PDF)'],
    ['#/pdf-tools', 'download', '🧰 أدوات PDF وضغط الملفات (صور ← PDF · دمج · ZIP)', 'تحويل صور إلى PDF، دمج عدة PDF، ضغط الملفات الثقيلة، وتجهيز حزمة ZIP'],
    ['#/tips', 'bulb', 'أفكار التسويق والإعلانات الجاهزة', 'نصائح وأفكار لرفع إنتاجيتك + قوالب نسخ'],
    ['#/install', 'phoneDev', 'تثبيت التطبيق على الجوال والكمبيوتر', 'أيقونة مستقلة على آيفون وأندرويد وويندوز وماك'],
    ['#/password', 'key', 'تغيير كلمة المرور', 'حماية حسابك'],
  ];

  el.innerHTML = `<div class="stack">
    <section class="card">
      <div class="row wrap" style="gap:10px">
        <div class="initials company" style="width:52px;height:52px;font-size:1.2rem">${esc(state.me.full_name.trim()[0] || '؟')}</div>
        <div class="grow">
          <h2>${esc(state.me.full_name)}</h2>
          <div class="small muted">@${esc(state.me.username)} · ${isAdmin ? 'مدير النظام' : 'موظف مبيعات وتسويق'}</div>
        </div>
        <button type="button" class="btn sm" id="more-video-tour" style="background:linear-gradient(135deg,#0f344d,#0284c7);color:#fff">🎬 الفيديو التعريفي للتطبيق</button>
      </div>
    </section>

    <section class="card" style="padding:8px 14px">
      <div class="list">
        ${rows.map(([h, ic, t, s], idx) => {
          const tones = ['grad-aqua', 'grad-emerald', 'grad-violet', 'grad-navy', 'grad-amber', 'grad-rose', 'grad-cyan', 'grad-indigo'];
          const tone = tones[idx % tones.length];
          return `
          <a class="item clickable" href="${h}" style="color:inherit">
            <div class="ic ${tone}">${icon(ic, 'sm')}</div>
            <div class="body"><div class="t">${t}</div><div class="s">${s}</div></div>
            ${icon('left', 'sm')}
          </a>`;
        }).join('')}
      </div>
    </section>

    ${isAdmin ? `<button type="button" class="btn ok block" id="mr-dl-zip">${icon('download', 'sm')} تحميل ملفات التطبيق كاملة (jenan-pro-tmwely.zip)</button>` : ''}
    <button class="btn danger block" id="mr-out">${icon('logout', 'sm')} تسجيل الخروج</button>
  </div>`;
  if ($('#more-video-tour', el)) $('#more-video-tour', el).onclick = () => openInteractiveVideoTour();
  if ($('#mr-dl-zip', el)) $('#mr-dl-zip', el).onclick = () => downloadFile('/api/admin/download-code', 'jenan-pro-tmwely.zip');
  $('#mr-out', el).onclick = logout;
}

export async function renderGuide(el) {
  const isAdmin = state.me.role === 'admin';
  setTitle(
    isAdmin ? 'إدارة جهات التمويل والشروط وسياسات الائتمان' : 'دليل الجهات التمويلية',
    isAdmin ? 'تحديث الشروط والنسب فورياً للموظفين والمرشد الذكي' : 'المرجع السريع للشروط والمستندات'
  );
  const { products, docTemplates } = await api(isAdmin ? '/products?all=1' : '/products');

  const ruleBadges = (p) => {
    const r = p.rules || {};
    const out = [];
    if (r.requirePOS) out.push('نقاط بيع');
    if (r.require24mReturns) out.push('إقرارات 24 شهراً');
    if (r.minTaxReturns > 0) out.push(`${r.minTaxReturns}+ إقرارات`);
    if (r.minRevenue > 0) out.push(`إيرادات ${(r.minRevenue / 1e6).toFixed(r.minRevenue % 1e6 ? 1 : 0)}M+`);
    if (r.rejectMultiPartner) out.push('مؤسسة فردية');
    if (r.requireRajhiAccount) out.push('حساب الراجحي');
    if (r.maxDebtRatio > 0) out.push(`مديونية ≤ ${r.maxDebtRatio}%`);
    if (r.requireDeferredInvoices) out.push('فواتير آجل/مقاولات');
    if (r.requireProperty) out.push('رهن عقاري');
    return out;
  };

  const activeProds = products.filter((p) => p.active !== false);
  const rated = activeProds.filter((p) => p.annualRate != null && Number(p.annualRate) > 0);
  const avgRate = rated.length ? ((rated.reduce((s, p) => s + Number(p.annualRate) * 100, 0)) / rated.length).toFixed(2) : '—';
  const maxAmt = activeProds.reduce((m, p) => Math.max(m, Number(p.maxAmount) || 0), 0);
  const isBank = (p) => /بنك|مصرف|الأهلي|الراجحي|الرياض|الإنماء|البلاد|الجزيرة|ساب|الفرنسي|العربي/.test(`${p.entity} ${p.product}`);

  let filterCat = 'all';
  let searchQ = '';
  let selectedId = products[0]?.id || null;

  el.innerHTML = `<div class="stack adm-exec">
    <div class="usr-kpi-grid">
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-banks">${icon('compass')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">إجمالي جهات التمويل</div><div class="adm-kpi-v"><b class="num">${activeProds.length}</b> جهة مفعلة</div><div class="adm-kpi-s">بنوك تجارية، شركات تمويل، وصناديق</div></div></div>
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-deals">${icon('chart')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">متوسط النسبة السنوية</div><div class="adm-kpi-v"><b class="num">${avgRate}${avgRate !== '—' ? '%' : ''}</b></div><div class="adm-kpi-s">معدلات الفائدة المسجلة</div></div></div>
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-est">${icon('briefcase')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">أعلى سقف تمويل</div><div class="adm-kpi-v"><b class="num">${maxAmt ? money(maxAmt) : 'مرن'}</b></div><div class="adm-kpi-s">حسب تقييم كل منشأة</div></div></div>
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-att">${icon('spark')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">تحديثات الشروط الفورية</div><div class="adm-kpi-v"><b>جميع الجهات محدثة</b></div><div class="adm-kpi-s">يتحدث فوراً لدى الموظفين والمرشد</div></div></div>
      <div class="adm-kpi"><div class="adm-kpi-ic kpi-deals">${icon('file')}</div><div class="adm-kpi-body"><div class="adm-kpi-l">إجمالي المنتجات</div><div class="adm-kpi-v"><b class="num">${products.length}</b> منتج</div><div class="adm-kpi-s">موقوفة: ${products.length - activeProds.length}</div></div></div>
    </div>

    <section class="split-layout">
      <div class="split-main card stack" style="gap:12px">
        <div class="spread wrap" style="gap:8px">
          <h3>${icon('compass')} قائمة جهات التمويل الشريكة والشروط النشطة</h3>
          ${isAdmin ? `<button class="btn sm" id="gd-add">${icon('plus', 'sm')} إضافة جهة تمويل جديدة</button>` : `<button class="btn ghost sm" id="gd-back">${icon('right', 'sm')} رجوع</button>`}
        </div>
        <div class="seg" id="gd-cats">
          <button data-c="all" class="on">الكل (${products.length})</button>
          <button data-c="bank">بنوك ومصارف (${products.filter(isBank).length})</button>
          <button data-c="fin">شركات وصناديق (${products.filter((p) => !isBank(p)).length})</button>
          ${isAdmin ? `<button data-c="active">المفعّلة (${activeProds.length})</button>` : ''}
        </div>
        <div class="adm-pop-toolbar">
          <input class="pl-inp adm-pop-search" id="gd-search" placeholder="🔍 بحث باسم البنك، جهة التمويل، المنتج، أو الشروط…">
        </div>
        <div class="stack" id="gd-list" style="gap:10px"></div>
      </div>

      <aside class="split-detail stack" style="gap:12px">
        <div class="card stack" id="gd-editor-pane" style="gap:12px"></div>
        <div class="card stack" style="gap:10px">
          <div class="card-h" style="margin-bottom:0"><h3>أداة ترشيح الجهات التمويلية (معايير المطابقة)</h3></div>
          <div class="xs muted">معايير الترشيح التلقائي المفعّلة للمنشآت:</div>
          <div class="row wrap" style="gap:6px">
            <span class="badge aqua">حجم المبيعات السنوية</span>
            <span class="badge aqua">عمر المنشأة</span>
            <span class="badge aqua">الإقرارات الضريبية</span>
            <span class="badge aqua">نقاط البيع</span>
            <span class="badge ok">★ الأقل نسبة فائدة</span>
          </div>
          <button type="button" class="adm-op-btn" id="gd-go-rec">🧭 اختبار وتحديث معايير الترشيح للمرشد</button>
        </div>
      </aside>
    </section>
  </div>`;

  $('#gd-go-rec', el).onclick = () => go('#/recommend');
  if ($('#gd-back', el)) $('#gd-back', el).onclick = () => go(isAdmin ? '#/admin' : '#/more');

  const paintDetail = () => {
    const pane = $('#gd-editor-pane', el);
    const p = products.find((x) => x.id === selectedId) || products[0];
    if (!p) { pane.innerHTML = empty('compass', 'لا توجد جهات تمويل بعد'); return; }

    if (!isAdmin) {
      pane.innerHTML = `
        <div class="spread"><div><h3>${esc(p.entity)}</h3><div class="xs" style="color:var(--aqua-700);font-weight:700">${esc(p.product)}</div></div><span class="badge navy">${esc(p.rateText)}</span></div>
        <div class="adm-pop-grid2">
          <div class="adm-pop-stat"><span>المدة</span><b>${p.termMonths ? p.termMonths + ' شهراً' : 'حسب الجهة'}</b></div>
          <div class="adm-pop-stat"><span>عمر المنشأة</span><b>${esc(p.age)}</b></div>
          <div class="adm-pop-stat"><span>السقف الأعلى</span><b>${p.maxAmount ? money(p.maxAmount) : 'حسب التقييم'}</b></div>
          <div class="adm-pop-stat"><span>الرسوم الإدارية</span><b>${p.adminFee > 0 ? +(p.adminFee * 100).toFixed(2) + '%' : '—'}</b></div>
        </div>
        ${p.conditions?.length ? `<div class="adm-pop-item"><div class="xs muted" style="font-weight:700">الشروط الأساسية</div><div class="small" style="margin-top:4px">${p.conditions.map(esc).join(' · ')}</div></div>` : ''}
        <div class="adm-pop-item">
          <div class="xs muted" style="font-weight:700">المستندات المطلوبة (${p.docs.length})</div>
          <ol class="small" style="margin:6px 0 0;padding-inline-start:18px;line-height:1.8">${p.docs.map((d) => `<li>${esc(d)}</li>`).join('')}</ol>
        </div>
        <button type="button" class="pl-submit-btn" id="gd-cp-one">📋 نسخ قائمة المستندات للعميل</button>`;
      $('#gd-cp-one', pane).onclick = () => {
        copyText(`المستندات المطلوبة — ${p.entity} (${p.product}):\n` + p.docs.map((d, i) => `${i + 1}. ${d}`).join('\n'));
        toast('تم نسخ قائمة المستندات ✓');
      };
      return;
    }

    pane.innerHTML = `
      <div class="spread" style="gap:8px">
        <div>
          <h3>تعديل شروط التمويل لـ ${esc(p.entity)}</h3>
          <div class="xs muted">${esc(p.product)} · تحديث فوري</div>
        </div>
        <span class="badge ${p.active !== false ? 'ok' : 'danger'}">${p.active !== false ? 'نشط' : 'موقوف'}</span>
      </div>
      <form class="stack" id="gd-quick-form" style="gap:10px">
        <div class="adm-pop-grid2">
          <div class="pl-field"><label class="pl-flabel">النسبة السنوية (%)</label><input class="pl-inp adm-pop-search ltr" type="number" step="0.1" id="gq-rate" value="${p.annualRate != null ? +(p.annualRate * 100).toFixed(2) : ''}"></div>
          <div class="pl-field"><label class="pl-flabel">مدة التمويل (أشهر)</label><input class="pl-inp adm-pop-search ltr" type="number" id="gq-term" value="${p.termMonths || ''}"></div>
          <div class="pl-field"><label class="pl-flabel">الرسوم الإدارية (%)</label><input class="pl-inp adm-pop-search ltr" type="number" step="0.1" id="gq-fee" value="${p.adminFee ? +(p.adminFee * 100).toFixed(2) : 0}"></div>
          <div class="pl-field"><label class="pl-flabel">السقف الأعلى (ريال)</label><input class="pl-inp adm-pop-search ltr" type="number" step="50000" id="gq-max" value="${p.maxAmount || ''}" placeholder="مرن"></div>
        </div>
        <div class="pl-field"><label class="pl-flabel">نص الفائدة المعروض للموظف</label><input class="pl-inp adm-pop-search" id="gq-rtxt" value="${esc(p.rateText || '')}"></div>
        <div class="adm-pop-docs"><b>المستندات (${p.docs.length}):</b> ${p.docs.slice(0, 4).map((d) => `<span class="badge ok">✓ ${esc(d.slice(0, 28))}</span>`).join('')}</div>
        <button type="submit" class="pl-submit-btn" id="gq-save">💾 حفظ وتحديث الشروط فوراً للموظفين والمرشد الذكي</button>
        <div class="pl-sec-note">💡 التحديثات تنعكس فوراً في حاسبة التمويل والمرشد وتطبيقات الموظفين</div>
      </form>
      <div class="row wrap" style="gap:6px;padding-top:6px;border-top:1px solid var(--silver-100)">
        <button type="button" class="adm-op-btn grow" id="gq-adv">✏️ المحرر المتقدم (القواعد والمستندات)</button>
        <button type="button" class="btn outline sm" id="gq-tog">${p.active !== false ? 'إيقاف مؤقت' : 'إعادة تفعيل'}</button>
        <button type="button" class="btn ghost sm" style="color:var(--danger)" id="gq-del">${icon('trash', 'sm')}</button>
      </div>`;

    $('#gd-quick-form', pane).onsubmit = async (e) => {
      e.preventDefault();
      const btn = $('#gq-save', pane); btn.disabled = true;
      const rateVal = $('#gq-rate', pane).value;
      const feeVal = $('#gq-fee', pane).value;
      const termVal = $('#gq-term', pane).value;
      const maxVal = $('#gq-max', pane).value;
      try {
        await api(`/admin/products/${encodeURIComponent(p.id)}`, {
          method: 'PUT',
          body: {
            annualRate: rateVal !== '' ? Number(rateVal) / 100 : p.annualRate,
            adminFee: feeVal !== '' ? Number(feeVal) / 100 : p.adminFee,
            termMonths: termVal !== '' ? Number(termVal) : p.termMonths,
            maxAmount: maxVal !== '' ? Number(maxVal) : null,
            rateText: $('#gq-rtxt', pane).value.trim() || p.rateText,
            notify: true,
          },
        });
        toast(`تم حفظ وتحديث شروط "${p.entity}" فوراً للموظفين والمرشد ✓`);
        renderGuide(el);
      } catch (err) { fail(err); btn.disabled = false; }
    };
    $('#gq-adv', pane).onclick = () => openEditor(p);
    $('#gq-tog', pane).onclick = async () => {
      try {
        const nextActive = p.active === false;
        await api(`/admin/products/${encodeURIComponent(p.id)}`, { method: 'PUT', body: { active: nextActive, notify: true } });
        toast(nextActive ? 'تمت إعادة تفعيل الجهة ✓' : 'تم إيقاف الجهة مؤقتاً');
        renderGuide(el);
      } catch (err) { fail(err); }
    };
    $('#gq-del', pane).onclick = async () => {
      if (!await confirmBox(`حذف "${p.entity} — ${p.product}" نهائياً من الدليل والمرشد الإلكتروني؟`, 'حذف نهائي', true)) return;
      try { await api(`/admin/products/${encodeURIComponent(p.id)}?notify=1`, { method: 'DELETE' }); toast('تم حذف الجهة وتحديث المرشد الإلكتروني'); renderGuide(el); } catch (err) { fail(err); }
    };
  };

  const paintList = () => {
    const qv = searchQ.trim().toLowerCase();
    const list = products.filter((p) => {
      if (filterCat === 'bank' && !isBank(p)) return false;
      if (filterCat === 'fin' && isBank(p)) return false;
      if (filterCat === 'active' && p.active === false) return false;
      if (qv && !`${p.entity} ${p.product} ${p.rateText} ${(p.conditions || []).join(' ')}`.toLowerCase().includes(qv)) return false;
      return true;
    });
    if (list.length && !list.some((x) => x.id === selectedId)) selectedId = list[0].id;
    const box = $('#gd-list', el);
    box.innerHTML = list.length ? list.map((p) => {
      const sel = p.id === selectedId;
      return `<div class="adm-pop-item clickable ${sel ? 'row-selected' : ''}" data-sel-p="${esc(p.id)}" style="${p.active === false ? 'opacity:.65' : ''}">
        <div class="spread" style="align-items:flex-start;gap:8px">
          <div>
            <div class="row wrap" style="gap:6px">
              <b>${esc(p.entity)}</b>
              <span class="badge ${p.active !== false ? 'ok' : 'danger'}">${p.active !== false ? 'نشط' : 'موقوف'}</span>
            </div>
            <div class="xs" style="color:var(--aqua-700);font-weight:700;margin-top:2px">${esc(p.product)}</div>
            <div class="xs muted" style="margin-top:4px">النسبة: <b>${esc(p.rateText)}</b> · المدة: <b>${p.termMonths ? p.termMonths + ' شهراً' : 'حسب الجهة'}</b>${p.maxAmount ? ` · السقف: <b>${money(p.maxAmount)}</b>` : ''}</div>
          </div>
          <span class="btn outline sm">${isAdmin ? '✏️ تعديل الشروط' : 'عرض التفاصيل'}</span>
        </div>
        ${ruleBadges(p).length ? `<div class="row wrap" style="gap:5px;margin-top:8px">${ruleBadges(p).map((b) => `<span class="badge aqua">${esc(b)}</span>`).join('')}</div>` : ''}
      </div>`;
    }).join('') : empty('compass', 'لا توجد جهات مطابقة للبحث');

    $$('[data-sel-p]', box).forEach((card) => {
      card.onclick = () => {
        selectedId = card.dataset.selP;
        $$('[data-sel-p]', box).forEach((c) => c.classList.toggle('row-selected', c.dataset.selP === selectedId));
        paintDetail();
      };
    });
    paintDetail();
  };

  $$('#gd-cats button', el).forEach((b) => {
    b.onclick = () => { filterCat = b.dataset.c; $$('#gd-cats button', el).forEach((x) => x.classList.toggle('on', x === b)); paintList(); };
  });
  $('#gd-search', el).oninput = (e) => { searchQ = e.target.value; paintList(); };

  if (!isAdmin) { paintList(); return; }

  const openEditor = (p) => {
    const r = p?.rules || {};
    const defDocs = (p?.docs?.length ? p.docs : (docTemplates?.general || [])).join('\n');
    const defConds = (p?.conditions || []).join('\n');
    sheet({
      wide: true,
      title: p ? `تعديل جهة: ${p.entity}` : 'إضافة جهة تمويلية جديدة',
      body: `<form class="stack" id="pe-form">
        <div class="section-title" style="margin:0">1. البيانات الأساسية والفائدة</div>
        <div class="form-grid two">
          <div class="field"><label>اسم الجهة التمويلية *</label><input class="input" id="pe-ent" required value="${esc(p?.entity || '')}" placeholder="مثلاً: بنك البلاد / شركة التيسير"></div>
          <div class="field"><label>اسم المنتج التمويلي *</label><input class="input" id="pe-prod" required value="${esc(p?.product || '')}" placeholder="مثلاً: تمويل نقاط البيع / تمويل المنشآت"></div>
        </div>
        <div class="form-grid two">
          <div class="field"><label>نص الفائدة المعروض للموظف</label><input class="input" id="pe-rtxt" value="${esc(p?.rateText || '')}" placeholder="مثلاً: 11% سنوياً أو 14% + 2% رسوم"></div>
          <div class="field"><label>نسبة الفائدة السنوية (%) للحاسبة والترتيب</label><input class="input ltr" type="number" step="0.1" id="pe-rate" value="${p?.annualRate != null ? +(p.annualRate * 100).toFixed(2) : ''}" placeholder="مثلاً: 11"></div>
        </div>
        <div class="form-grid two">
          <div class="field"><label>الرسوم الإدارية (%)</label><input class="input ltr" type="number" step="0.1" id="pe-fee" value="${p?.adminFee ? +(p.adminFee * 100).toFixed(2) : 0}"></div>
          <div class="field"><label>مدة التمويل (بالأشهر)</label><input class="input ltr" type="number" id="pe-term" value="${p?.termMonths || ''}" placeholder="مثلاً: 36"></div>
        </div>
        <div class="form-grid two">
          <div class="field"><label>السقف الأعلى للتمويل (ريال — اختياري)</label><input class="input ltr" type="number" step="50000" id="pe-max" value="${p?.maxAmount || ''}" placeholder="اتركه فارغاً لغير محدود"></div>
          <div class="field"><label>نص عمر المنشأة المعروض في الدليل</label><input class="input" id="pe-age" value="${esc(p?.age || '')}" placeholder="يُولّد تلقائياً إن تُرك فارغاً"></div>
        </div>

        <hr class="divider">
        <div class="section-title" style="margin:0">2. قواعد المرشد الإلكتروني (أداة الترشيح التلقائي)</div>
        <div class="form-grid two">
          <div class="field"><label>أقل عمر للمنشأة السعودية (أشهر)</label><input class="input ltr" type="number" min="0" id="pe-ages" value="${r.minAgeSaudi ?? 24}"></div>
          <div class="field"><label>أقل عمر للاستثمار الأجنبي (أشهر)</label><input class="input ltr" type="number" min="0" id="pe-agef" value="${r.minAgeForeign ?? 24}"></div>
        </div>
        <div class="form-grid two">
          <div class="field"><label>الحد الأدنى للإيرادات السنوية (ريال)</label><input class="input ltr" type="number" min="0" step="100000" id="pe-rev" value="${r.minRevenue || 0}" placeholder="0 = لا يشترط"></div>
          <div class="field"><label>أقل عدد إقرارات ضريبية مطلوبة</label><input class="input ltr" type="number" min="0" id="pe-taxc" value="${r.minTaxReturns || 0}" placeholder="0 = لا يشترط"></div>
        </div>
        <div class="form-grid two">
          <div class="field"><label>أقصى نسبة مديونية من الإيرادات (%)</label><input class="input ltr" type="number" min="0" max="100" id="pe-debt" value="${r.maxDebtRatio || ''}" placeholder="مثلاً: 20 (فارغ = غير محدد)"></div>
          <div class="field"><label>سياسة وجود تمويل نقاط بيع قائم</label>
            <select class="input" id="pe-pospol">
              <option value="any" ${(r.posFinancingPolicy || 'any') === 'any' ? 'selected' : ''}>غير مؤثر / يقبل</option>
              <option value="none" ${r.posFinancingPolicy === 'none' ? 'selected' : ''}>يشترط عدم وجود تمويل نقاط بيع قائم</option>
              <option value="rajhi_settlement" ${r.posFinancingPolicy === 'rajhi_settlement' ? 'selected' : ''}>لا يقبل قائماً إلا سداد مديونية الراجحي</option>
              <option value="rajhi_extra" ${r.posFinancingPolicy === 'rajhi_extra' ? 'selected' : ''}>يقبل عميل نقاط الراجحي كتمويل إضافي</option>
              <option value="sub_cr_ok" ${r.posFinancingPolicy === 'sub_cr_ok' ? 'selected' : ''}>يقبل عند توفر سجل فرعي غير مموّل</option>
            </select>
          </div>
        </div>

        <div class="grid two" style="gap:8px;background:var(--silver-50);padding:10px 12px;border-radius:12px">
          <label class="row small" style="cursor:pointer;gap:6px"><input type="checkbox" id="pe-rpos" ${r.requirePOS ? 'checked' : ''}><span>يشترط وجود نقاط بيع (POS)</span></label>
          <label class="row small" style="cursor:pointer;gap:6px"><input type="checkbox" id="pe-r24" ${r.require24mReturns ? 'checked' : ''}><span>يشترط إقرارات وسداد 24 شهراً</span></label>
          <label class="row small" style="cursor:pointer;gap:6px"><input type="checkbox" id="pe-nmp" ${r.rejectMultiPartner ? 'checked' : ''}><span>مؤسسات وشركة شخص واحد فقط</span></label>
          <label class="row small" style="cursor:pointer;gap:6px"><input type="checkbox" id="pe-rraj" ${r.requireRajhiAccount ? 'checked' : ''}><span>يشترط حساب بنكي بالراجحي</span></label>
          <label class="row small" style="cursor:pointer;gap:6px"><input type="checkbox" id="pe-rinv" ${r.requireDeferredInvoices ? 'checked' : ''}><span>منتج فواتير آجل / مقاولات</span></label>
          <label class="row small" style="cursor:pointer;gap:6px"><input type="checkbox" id="pe-rcon" ${r.requireContractAssignment ? 'checked' : ''}><span>يشترط التنازل عن العقد</span></label>
          <label class="row small" style="cursor:pointer;gap:6px"><input type="checkbox" id="pe-rprop" ${r.requireProperty ? 'checked' : ''}><span>منتج رهن عقاري (يشترط عقار)</span></label>
          <label class="row small" style="cursor:pointer;gap:6px"><input type="checkbox" id="pe-fdoc" ${r.autoForeignDoc !== false ? 'checked' : ''}><span>إضافة الترخيص الاستثماري للأجنبي تلقائياً</span></label>
        </div>

        <hr class="divider">
        <div class="section-title" style="margin:0">3. الشروط والمستندات المطلوبة</div>
        <div class="field"><label>الشروط الأساسية المعروضة للموظف (سطر لكل شرط)</label>
          <textarea class="input" id="pe-conds" style="min-height:76px" placeholder="اكتب كل شرط في سطر مستقل…">${esc(defConds)}</textarea>
        </div>
        <div class="field">
          <div class="spread">
            <label>المستندات المطلوبة (سطر لكل مستند)</label>
            <div class="row" style="gap:4px">
              <button type="button" class="chip" data-tpl="general">قالب عام</button>
              <button type="button" class="chip" data-tpl="rajhi_pos">قالب نقاط بيع</button>
              <button type="button" class="chip" data-tpl="rajhi_tax">قالب إقرارات</button>
            </div>
          </div>
          <textarea class="input" id="pe-docs" style="min-height:115px">${esc(defDocs)}</textarea>
        </div>

        <div class="toggle-row" style="padding:6px 0">
          <div><div class="t">إرسال إشعار فوري لجميع الموظفين بهذا التحديث</div><div class="d">تظهر نافذة التحديث على شاشات الموظفين ويتحدث المرشد الإلكتروني فوراً</div></div>
          <label class="switch"><input type="checkbox" id="pe-notify" checked><span></span></label>
        </div>

        <button class="btn lg block" type="submit" id="pe-save">${icon('check')} ${p ? 'حفظ التعديلات وتحديث المرشد الإلكتروني' : 'إضافة الجهة وتحديث المرشد الإلكتروني'}</button>
      </form>`,
      onMount: (sEl, close) => {
        $$('[data-tpl]', sEl).forEach((b) => {
          b.onclick = () => {
            const list = docTemplates?.[b.dataset.tpl] || [];
            if (list.length) $('#pe-docs', sEl).value = list.join('\n');
          };
        });
        $('#pe-form', sEl).onsubmit = async (e) => {
          e.preventDefault();
          const btn = $('#pe-save', sEl); btn.disabled = true;
          try {
            const payload = {
              entity: $('#pe-ent', sEl).value,
              product: $('#pe-prod', sEl).value,
              rateText: $('#pe-rtxt', sEl).value,
              annualRate: $('#pe-rate', sEl).value === '' ? null : Number($('#pe-rate', sEl).value),
              adminFee: $('#pe-fee', sEl).value === '' ? 0 : Number($('#pe-fee', sEl).value),
              termMonths: $('#pe-term', sEl).value === '' ? null : Number($('#pe-term', sEl).value),
              maxAmount: $('#pe-max', sEl).value === '' ? null : Number($('#pe-max', sEl).value),
              age: $('#pe-age', sEl).value,
              conditions: $('#pe-conds', sEl).value,
              docs: $('#pe-docs', sEl).value,
              notify: $('#pe-notify', sEl).checked,
              rules: {
                ...(p?.rules || {}),
                minAgeSaudi: Number($('#pe-ages', sEl).value) || 0,
                minAgeForeign: Number($('#pe-agef', sEl).value) || 0,
                minRevenue: Number($('#pe-rev', sEl).value) || 0,
                minTaxReturns: Number($('#pe-taxc', sEl).value) || 0,
                maxDebtRatio: $('#pe-debt', sEl).value === '' ? null : Number($('#pe-debt', sEl).value),
                posFinancingPolicy: $('#pe-pospol', sEl).value,
                requirePOS: $('#pe-rpos', sEl).checked,
                require24mReturns: $('#pe-r24', sEl).checked,
                rejectMultiPartner: $('#pe-nmp', sEl).checked,
                requireRajhiAccount: $('#pe-rraj', sEl).checked,
                requireDeferredInvoices: $('#pe-rinv', sEl).checked,
                requireContractAssignment: $('#pe-rcon', sEl).checked,
                requireProperty: $('#pe-rprop', sEl).checked,
                autoForeignDoc: $('#pe-fdoc', sEl).checked,
              },
            };
            if (p) await api(`/admin/products/${encodeURIComponent(p.id)}`, { method: 'PUT', body: payload });
            else await api('/admin/products', { method: 'POST', body: payload });
            toast(p ? 'تم حفظ التعديلات وتحديث الدليل والمرشد الإلكتروني!' : 'تمت إضافة الجهة وتحديث الدليل والمرشد الإلكتروني!');
            close();
            renderGuide(el);
          } catch (err) { fail(err); btn.disabled = false; }
        };
      },
    });
  };

  $('#gd-add', el).onclick = () => openEditor(null);
  paintList();
}

export async function renderTips(el) {
  setTitle('استوديو النشر التسويقي والإعلانات', 'اربط منصات التواصل وانشر إعلاناتك فوراً بضغطة واحدة');
  const { tips, ideas, adTemplates, recentAds = [], social = {} } = await api('/tips');
  const mePhone = state.me?.phone ? `\nللتواصل واتساب أو اتصال: ${state.me.phone} (${state.me.full_name})` : '';
  const defaultAdText = (adTemplates?.[0]?.text || 'تمويل سريع للمنشآت والمؤسسات عبر جنان برو — تواصل معنا الآن لدراسة أهليتك مجاناً!') + mePhone;

  el.innerHTML = `<div class="stack">
    <button class="btn ghost sm" style="align-self:flex-start" id="tp-back">${icon('right', 'sm')} رجوع</button>

    <section class="card stack" style="gap:12px;border:1.5px solid var(--aqua-300)">
      <div class="card-h">
        <h2>${icon('share')} استوديو النشر الفوري على منصات التواصل</h2>
        <span class="badge ok">يوثّق النشر في تقييمك تلقائياً ✓</span>
      </div>

      <details style="background:var(--aqua-50);padding:10px 12px;border-radius:12px">
        <summary class="small" style="cursor:pointer;font-weight:700;color:var(--navy-900)">🔗 ربط حسابات التواصل الاجتماعي الخاصة بك (فيسبوك · إنستغرام · تويتر X · لينكدإن · تيك توك · سناب)</summary>
        <form class="stack" id="tp-soc-form" style="gap:8px;margin-top:10px">
          <div class="form-grid three">
            <div class="field"><label>حساب X (تويتر)</label><input class="input ltr" id="sc-x" value="${esc(social.x || '')}" placeholder="@username أو الرابط"></div>
            <div class="field"><label>صفحة فيسبوك</label><input class="input ltr" id="sc-fb" value="${esc(social.facebook || '')}" placeholder="facebook.com/..."></div>
            <div class="field"><label>حساب إنستغرام</label><input class="input ltr" id="sc-ig" value="${esc(social.instagram || '')}" placeholder="@username أو الرابط"></div>
          </div>
          <div class="form-grid three">
            <div class="field"><label>حساب لينكدإن</label><input class="input ltr" id="sc-li" value="${esc(social.linkedin || '')}" placeholder="linkedin.com/in/..."></div>
            <div class="field"><label>حساب تيك توك</label><input class="input ltr" id="sc-tt" value="${esc(social.tiktok || '')}" placeholder="@username"></div>
            <div class="field"><label>حساب سناب شات</label><input class="input ltr" id="sc-sn" value="${esc(social.snapchat || '')}" placeholder="@username"></div>
          </div>
          <button type="submit" class="btn sm" style="align-self:flex-start">${icon('check', 'sm')} حفظ حساباتي المربوطة</button>
        </form>
      </details>

      <div class="card flat stack" style="gap:10px;background:linear-gradient(135deg,rgba(14,165,233,.07),rgba(7,26,40,.04));border:1px solid var(--aqua-200)">
        <div class="spread wrap" style="gap:6px">
          <div style="font-weight:800;color:var(--navy-900)">✨ مؤلّف الإعلانات الذكي (بدون ذكر أي جهة تمويلية)</div>
          <span class="badge aqua">صياغة + تصميم بوستر فوري</span>
        </div>
        <div class="form-grid three">
          <div class="field"><label>نوع الحل التمويلي</label>
            <select class="input" id="ad-cat">
              <option value="general">حلول تمويلية شاملة للمنشآت</option>
              <option value="pos">تمويل نقاط البيع (POS)</option>
              <option value="tax">تمويل الإقرارات الضريبية</option>
              <option value="sme">تمويل المؤسسات والشركات</option>
              <option value="contracting">تمويل المقاولات والمستخلصات</option>
              <option value="mortgage">التمويل بالرهن العقاري</option>
            </select>
          </div>
          <div class="field"><label>المنصة المستهدفة</label>
            <select class="input" id="ad-plat">
              <option value="whatsapp">واتساب (حالة / رسائل)</option>
              <option value="instagram">إنستغرام</option>
              <option value="x">تويتر (X)</option>
              <option value="facebook">فيسبوك</option>
              <option value="tiktok">تيك توك / سناب شات</option>
              <option value="linkedin">لينكدإن</option>
            </select>
          </div>
          <div class="field"><label>أسلوب الإعلان</label>
            <select class="input" id="ad-tone">
              <option value="catchy">جذاب ومباشر</option>
              <option value="pro">رسمي احترافي</option>
              <option value="urgent">عرض سريع ومحفّز</option>
            </select>
          </div>
        </div>
        <div class="row wrap" style="gap:8px">
          <input class="input grow" id="ad-hi" placeholder="ميزة إضافية تريد إبرازها (اختياري — مثلاً: دراسة أهلية خلال 15 دقيقة، بدون ذكر جهات)…">
          <button type="button" class="btn ok sm" id="ad-gen-btn">${icon('spark', 'sm')} صياغة الإعلان وتجهيز البوستر</button>
        </div>
      </div>

      <div class="field">
        <label>نص الإعلان الجاهز للنشر (اختر من القوالب أدناه أو عدّل النص مباشرة)</label>
        <textarea class="input" id="tp-pub-text" rows="5" style="line-height:1.8">${esc(defaultAdText)}</textarea>
      </div>

      <div class="row wrap" style="gap:8px">
        <button type="button" class="btn sm" style="background:#0f172a;color:#fff" data-pub="x">𝕏 نشر على تويتر (X)</button>
        <button type="button" class="btn sm" style="background:#1877f2;color:#fff" data-pub="facebook">📘 نشر على فيسبوك</button>
        <button type="button" class="btn sm" style="background:linear-gradient(45deg,#f09433,#dc2743,#bc1888);color:#fff" data-pub="instagram">📸 نشر على إنستغرام</button>
        <button type="button" class="btn sm" style="background:#0a66c2;color:#fff" data-pub="linkedin">💼 نشر على لينكدإن</button>
        <button type="button" class="btn ok sm" data-pub="whatsapp">💬 نشر على واتساب</button>
        <button type="button" class="btn outline sm" data-pub="tiktok">🎵 تيك توك / 👻 سناب</button>
        <button type="button" class="btn outline sm" id="tp-pub-copy">${icon('copy', 'sm')} نسخ الإعلان</button>
      </div>
      <div class="xs muted">عند الضغط على أي منصة يتم نسخ النص تلقائياً وفتح نافذة النشر الرسمية (أو مشاركة الجهاز على الجوال) وتوثيق النشر في سجل نشاطك وتقييمك فوراً.</div>

      ${recentAds.length ? `<details style="background:var(--silver-50);padding:8px 12px;border-radius:10px">
        <summary class="xs" style="cursor:pointer;font-weight:700">سجل إعلاناتك المنشورة مؤخراً (${recentAds.length})</summary>
        <div class="stack" style="gap:4px;margin-top:6px">
          ${recentAds.map((r) => `<div class="xs muted">• ${esc(r.details)} — ${fmtDT(r.created_at)}</div>`).join('')}
        </div>
      </details>` : ''}
    </section>

    <section class="card stack" style="gap:12px;border:1.5px solid var(--aqua-300)">
      <div class="card-h">
        <h2>🎨 استوديو التصميم الاحترافي (بوسترات إعلانية + ورق جنان برو الرسمي)</h2>
        <div class="row wrap" style="gap:6px">
          <button type="button" class="btn ok sm" id="ps-download">${icon('download', 'sm')} تحميل صورة PNG</button>
          <button type="button" class="btn outline sm" id="ps-print">${icon('file', 'sm')} طباعة / PDF</button>
        </div>
      </div>

      <div class="row wrap" style="gap:6px">
        <button type="button" class="btn outline sm" id="ps-preset-docs">📄 نموذج المستندات المطلوبة (الورقة الرسمية 16 بند)</button>
        <button type="button" class="btn outline sm" id="ps-preset-ad">📢 نموذج بوستر إعلاني فاخر</button>
        <button type="button" class="btn outline sm" id="ps-preset-story">📱 نموذج ستوري سناب / إنستغرام</button>
      </div>

      <div class="grid two" style="gap:16px;align-items:start">
        <div class="stack" style="gap:9px">
          <div class="form-grid two">
            <div class="field"><label>قالب التصميم (Layout)</label>
              <select class="input" id="ps-layout">
                <option value="official_docs">ورق جنان برو الرسمي (موجة زرقاء وفضية + عمودين)</option>
                <option value="luxury_wave">بوستر إعلاني فاخر (موجات + بطاقة زجاجية)</option>
                <option value="diagonal_split">تصميم قطري عصري (Diagonal Split)</option>
                <option value="grid_cards">بطاقات مزايا شبكية (Grid Cards)</option>
                <option value="minimal_exec">تصميم تنفيذي فاتح وأنيق</option>
              </select>
            </div>
            <div class="field"><label>مقاس التصميم</label>
              <select class="input" id="ps-size">
                <option value="1240x1754">ورقة رسمية A4 (1240×1754)</option>
                <option value="1080x1080">مربع سوشيال ميديا (1080×1080)</option>
                <option value="1080x1920">ستوري / ريلز / سناب (1080×1920)</option>
              </select>
            </div>
          </div>

          <div class="form-grid two">
            <div class="field"><label>الأشكال والزخارف الخلفية</label>
              <select class="input" id="ps-shape">
                <option value="wave">موجة جنان برو الرسمية</option>
                <option value="glow">دوائر وإضاءة متوهجة</option>
                <option value="geo">خطوط وأشكال هندسية</option>
                <option value="grid">شبكة تقنية عصرية</option>
                <option value="clean">خلفية نظيفة بدون زخارف</option>
              </select>
            </div>
            <div class="field"><label>دمج الألوان (اختر ألوانك بحرية)</label>
              <div class="row" style="gap:8px;align-items:center">
                <input type="color" id="ps-c1" value="#0d478a" title="اللون الأساسي" style="width:42px;height:36px;border:1px solid var(--silver-300);border-radius:8px;cursor:pointer">
                <input type="color" id="ps-c2" value="#8c96a0" title="اللون الثانوي" style="width:42px;height:36px;border:1px solid var(--silver-300);border-radius:8px;cursor:pointer">
                <input type="color" id="ps-c3" value="#0ea5e9" title="لون التمييز" style="width:42px;height:36px;border:1px solid var(--silver-300);border-radius:8px;cursor:pointer">
                <select class="input grow" id="ps-pal" style="font-size:.8rem">
                  <option value="">لوحات ألوان جاهزة…</option>
                  <option value="#0d478a,#8c96a0,#0ea5e9">أزرق جنان الرسمي</option>
                  <option value="#071a28,#0f344d,#2fd6ec">كحلي ملكي وأكوا</option>
                  <option value="#052e2b,#0f5132,#34d399">أخضر تمويلي فاخر</option>
                  <option value="#1c1917,#44403c,#fbbf24">أسود وذهبي تنفيذي</option>
                  <option value="#1e1b4b,#312e81,#38bdf8">نيلي وبنفسجي عصري</option>
                </select>
              </div>
            </div>
          </div>

          <div class="row wrap" style="gap:10px;align-items:center;background:var(--aqua-50);padding:8px 12px;border-radius:10px">
            <label class="row small" style="cursor:pointer;gap:6px;font-weight:700">
              <input type="checkbox" id="ps-wm" checked>
              <span>إضافة شعار جنان برو كعلامة مائية في المنتصف</span>
            </label>
            <label class="row xs muted" style="gap:6px;align-items:center">
              <span>الشفافية:</span>
              <input type="range" id="ps-wm-op" min="5" max="30" value="11" style="width:90px">
            </label>
          </div>

          <div class="field"><label>العنوان الرئيسي</label><input class="input" id="ps-head" value="المستندات المطلوبة للتقديم على التمويل"></div>
          <div class="field"><label>العنوان الفرعي / الشارة (أو الملاحظة الختامية)</label><input class="input" id="ps-badge" value="يرجى تجهيز كافة المستندات لضمان سرعة معالجة الطلب"></div>
          <div class="field"><label>البنود / المزايا (كل بند في سطر — تُرتّب تلقائياً)</label><textarea class="input small" id="ps-bullets" rows="7" style="line-height:1.65">السجل التجاري للمنشأة
الهوية الوطنية (مع تاريخ الانتهاء للمستثمر)
عقد التأسيس للشركات
الترخيص الاستثماري للمستثمر
عقد التأسيس والسجل التجاري للشركة الأجنبية
شهادة البلدية
شهادة التأمينات الاجتماعية
شهادة التوطين
شهادة ضريبة القيمة المضافة (VAT)
العنوان الوطني للمنشأة
العنوان الوطني الشخصي للمالك
عقد الإيجار للمنشأة
آخر 7 إقرارات ضريبية
شهادة الآيبان البنكي (IBAN)
القوائم المالية لآخر سنتين المعتمدة (إن وجدت)
كشف حساب بنكي لآخر 12 شهر (صيغة Excel و PDF)</textarea></div>
          <div class="field"><label>سطر التذييل / التواصل الرسمي</label><input class="input" id="ps-cta" value="${esc(state.me?.phone ? `جنان برو | الرقم الوطني الموحد: 7055290048 | العنوان: الرياض، طريق عمر بن الخطاب | الجوال: ${state.me.phone}` : 'جنان برو | الرقم الوطني الموحد: 7055290048 | العنوان: الرياض، طريق عمر بن الخطاب | الجوال: 0569202920')}"></div>
        </div>
        <div style="text-align:center">
          <canvas id="ps-canvas" width="1240" height="1754" style="width:100%;max-width:440px;border-radius:14px;box-shadow:var(--shadow-2);border:1px solid var(--silver-200);background:#fff"></canvas>
        </div>
      </div>
    </section>

    <section class="card">
      <div class="card-h"><h2>${icon('copy')} إعلانات ورسائل جاهزة (اضغط «استخدام في الاستوديو» للنشر فوراً)</h2></div>
      <div class="stack" style="gap:10px">
        ${(adTemplates || []).map((a, i) => `
          <div class="card flat" style="background:var(--silver-50)">
            <div class="spread wrap" style="margin-bottom:8px;gap:6px">
              <span class="badge aqua">${esc(a.channel)}</span>
              <div class="row" style="gap:6px">
                <button type="button" class="btn outline sm" data-use-ad="${i}">📢 استخدام في الاستوديو</button>
                <button type="button" class="btn sm" data-cp-ad="${i}">${icon('copy', 'sm')} نسخ</button>
              </div>
            </div>
            <pre style="margin:0;white-space:pre-wrap;font-family:inherit;font-size:.88rem;line-height:1.7">${esc(a.text)}</pre>
          </div>`).join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-h"><h2>${icon('spark')} أفكار لتنتج أكثر وأكثر</h2></div>
      <div class="list">
        ${ideas.map((id) => `
          <div class="item">
            <div class="ic info">${icon('bulb', 'sm')}</div>
            <div class="body"><div class="t">${esc(id.title)}</div><div class="s">${esc(id.text)}</div></div>
            <button class="btn outline sm" data-add-t="${esc(id.title)}">+ مهمة</button>
          </div>`).join('')}
      </div>
    </section>

    <section class="card">
      <div class="card-h"><h2>${icon('star')} نصائح ذهبية في المبيعات والمتابعة</h2></div>
      <div class="list">
        ${tips.map((t) => `<div class="item"><span class="badge aqua">${esc(t.cat)}</span><div class="body"><div class="s" style="color:var(--ink)">${esc(t.text)}</div></div></div>`).join('')}
      </div>
    </section>
  </div>`;
  $('#tp-back', el).onclick = () => go('#/more');
  $('#tp-soc-form', el).onsubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        x: $('#sc-x', el).value, facebook: $('#sc-fb', el).value, instagram: $('#sc-ig', el).value,
        linkedin: $('#sc-li', el).value, tiktok: $('#sc-tt', el).value, snapchat: $('#sc-sn', el).value,
      };
      await api('/me/social', { method: 'PUT', body: payload });
      state.me.social = payload;
      toast('تم حفظ حسابات التواصل الاجتماعي بنجاح ✓');
    } catch (err) { fail(err); }
  };
  $('#tp-pub-copy', el).onclick = () => copyText($('#tp-pub-text', el).value);

  // محرك استوديو التصميم الاحترافي (5 قوالب + دمج ألوان + أشكال + علامة مائية + ورق جنان الرسمي)
  const psCanvas = $('#ps-canvas', el);
  const logoImg = new Image();
  logoImg.crossOrigin = 'anonymous';
  logoImg.src = LOGO_SRC;
  const wrapLines = (ctx, text, maxW) => {
    const words = String(text || '').trim().split(/\s+/);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; }
      else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  };
  const drawWatermark = (ctx, W, H) => {
    if (!$('#ps-wm', el)?.checked || !logoImg.complete || !logoImg.naturalWidth) return;
    const op = Math.max(0.04, Math.min(0.35, Number($('#ps-wm-op', el).value || 11) / 100));
    ctx.save();
    ctx.globalAlpha = op;
    const wmW = Math.min(W, H) * 0.56;
    const wmH = (logoImg.naturalHeight / logoImg.naturalWidth) * wmW;
    ctx.drawImage(logoImg, (W - wmW) / 2, (H - wmH) / 2, wmW, wmH);
    ctx.restore();
  };
  const drawDecorShapes = (ctx, W, H, shape, c1, c2, c3, isLight) => {
    ctx.save();
    if (shape === 'wave') {
      // موجة جنان برو الرسمية العلوية (زرقاء وفضية)
      ctx.fillStyle = c2;
      ctx.beginPath();
      ctx.moveTo(0, H * 0.145);
      ctx.bezierCurveTo(W * 0.30, H * 0.21, W * 0.62, H * 0.01, W, H * 0.04);
      ctx.lineTo(W, H * 0.065);
      ctx.bezierCurveTo(W * 0.62, H * 0.035, W * 0.30, H * 0.225, 0, H * 0.155);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = c1;
      ctx.beginPath();
      ctx.moveTo(0, H * 0.155);
      ctx.bezierCurveTo(W * 0.32, H * 0.22, W * 0.64, H * 0.04, W, H * 0.065);
      ctx.lineTo(W, H * 0.095);
      ctx.bezierCurveTo(W * 0.64, H * 0.068, W * 0.32, H * 0.23, 0, H * 0.16);
      ctx.closePath();
      ctx.fill();
    } else if (shape === 'glow') {
      const g1 = ctx.createRadialGradient(W * 0.15, H * 0.15, 20, W * 0.15, H * 0.15, W * 0.45);
      g1.addColorStop(0, isLight ? 'rgba(14,165,233,0.16)' : 'rgba(255,255,255,0.14)');
      g1.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g1; ctx.fillRect(0, 0, W, H);
      const g2 = ctx.createRadialGradient(W * 0.88, H * 0.85, 20, W * 0.88, H * 0.85, W * 0.5);
      g2.addColorStop(0, isLight ? 'rgba(13,71,138,0.14)' : 'rgba(47,214,236,0.22)');
      g2.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g2; ctx.fillRect(0, 0, W, H);
    } else if (shape === 'geo') {
      ctx.strokeStyle = isLight ? 'rgba(13,71,138,0.12)' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath(); ctx.arc(W - 60, 80, 140 + i * 70, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(60, H - 80, 120 + i * 65, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = c3; ctx.globalAlpha = 0.12;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W * 0.35, 0); ctx.lineTo(0, H * 0.22); ctx.closePath(); ctx.fill();
    } else if (shape === 'grid') {
      ctx.strokeStyle = isLight ? 'rgba(13,71,138,0.06)' : 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1.5;
      for (let x = 0; x < W; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    }
    ctx.restore();
  };

  const drawPoster = () => {
    if (!psCanvas) return;
    const [W, H] = ($('#ps-size', el).value || '1240x1754').split('x').map(Number);
    if (psCanvas.width !== W || psCanvas.height !== H) { psCanvas.width = W; psCanvas.height = H; }
    const ctx = psCanvas.getContext('2d');
    const layout = $('#ps-layout', el).value || 'official_docs';
    const shape = $('#ps-shape', el).value || 'wave';
    const c1 = $('#ps-c1', el).value || '#0d478a';
    const c2 = $('#ps-c2', el).value || '#8c96a0';
    const c3 = $('#ps-c3', el).value || '#0ea5e9';
    const headTxt = $('#ps-head', el).value.trim();
    const badgeTxt = $('#ps-badge', el).value.trim();
    const bullets = $('#ps-bullets', el).value.split('\n').map((x) => x.trim()).filter(Boolean);
    const ctaTxt = $('#ps-cta', el).value.trim() || 'جنان برو للاستشارات التمويلية';

    ctx.direction = 'rtl';

    if (layout === 'official_docs') {
      // ===== القالب 1: ورق جنان برو الرسمي (مطابق للتصميم المرفق) =====
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#f8fafc');
      bg.addColorStop(0.25, '#ffffff');
      bg.addColorStop(1, '#f8fafc');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      drawDecorShapes(ctx, W, H, shape === 'clean' ? 'wave' : shape, c1, c2, c3, true);
      drawWatermark(ctx, W, H);

      // شعار جنان برو أعلى اليسار
      if (logoImg.complete && logoImg.naturalWidth) {
        const lh = Math.round(H * 0.11);
        const lw = (logoImg.naturalWidth / logoImg.naturalHeight) * lh;
        ctx.drawImage(logoImg, W * 0.04, H * 0.025, lw, lh);
      }

      // العنوان الرئيسي
      ctx.textAlign = 'center';
      ctx.fillStyle = c1;
      ctx.font = `800 ${Math.round(W * 0.048)}px "IBM Plex Sans Arabic", Tahoma, sans-serif`;
      const hLines = wrapLines(ctx, headTxt, W - 120).slice(0, 2);
      let curY = H * 0.235;
      for (const ln of hLines) { ctx.fillText(ln, W / 2, curY); curY += Math.round(W * 0.062); }

      // شبكة البنود المرقمة بعمودين (أو عمود واحد إذا كانت أقل من 6)
      const list = bullets.slice(0, 20);
      const twoCols = list.length >= 6;
      const topY = curY + 14;
      const footReserve = H * 0.14;
      const availH = H - topY - footReserve;
      const perCol = twoCols ? Math.ceil(list.length / 2) : list.length;
      const gapY = Math.max(10, Math.min(20, Math.floor(availH * 0.02)));
      const pillH = Math.max(54, Math.min(106, Math.floor((availH - gapY * (perCol - 1)) / Math.max(1, perCol))));
      const padX = Math.round(W * 0.045);
      const colGap = Math.round(W * 0.03);
      const colW = twoCols ? (W - padX * 2 - colGap) / 2 : (W - padX * 2);

      list.forEach((item, idx) => {
        const isRightCol = !twoCols || idx < perCol;
        const rowIdx = twoCols ? (isRightCol ? idx : idx - perCol) : idx;
        const x = isRightCol ? (twoCols ? padX + colW + colGap : padX) : padX;
        const y = topY + rowIdx * (pillH + gapY);

        ctx.fillStyle = '#dde5ee';
        ctx.strokeStyle = '#b6c5d6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x, y, colW, pillH, 12);
        ctx.fill();
        ctx.stroke();

        // دائرة الرقم يمين البطاقة
        const r = Math.min(28, Math.round(pillH * 0.34));
        const cx = x + colW - r - 16;
        const cy = y + pillH / 2;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = c1;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        ctx.textAlign = 'center';
        ctx.fillStyle = c1;
        ctx.font = `800 ${Math.round(r * 1.15)}px "IBM Plex Sans Arabic", Tahoma, sans-serif`;
        ctx.fillText(String(idx + 1), cx, cy + Math.round(r * 0.4));

        // نص البند
        ctx.textAlign = 'right';
        ctx.fillStyle = '#0f172a';
        const fz = Math.max(22, Math.min(31, Math.round(pillH * 0.34)));
        ctx.font = `700 ${fz}px "IBM Plex Sans Arabic", Tahoma, sans-serif`;
        const maxTxtW = colW - (r * 2 + 44);
        const lines = wrapLines(ctx, item, maxTxtW).slice(0, 2);
        if (lines.length === 1) {
          ctx.fillText(lines[0], cx - r - 14, cy + Math.round(fz * 0.34));
        } else {
          ctx.fillText(lines[0], cx - r - 14, cy - Math.round(fz * 0.16));
          ctx.fillText(lines[1], cx - r - 14, cy + Math.round(fz * 0.92));
        }
      });

      // ملاحظة ختامية فوق التذييل
      if (badgeTxt) {
        ctx.textAlign = 'center';
        ctx.fillStyle = c1;
        ctx.font = `700 ${Math.round(W * 0.03)}px "IBM Plex Sans Arabic", Tahoma, sans-serif`;
        ctx.fillText(badgeTxt, W / 2, H - H * 0.085);
      }

      // خط التذييل الرسمي + بيانات جنان برو
      ctx.strokeStyle = c1;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(padX, H - H * 0.058); ctx.lineTo(W - padX, H - H * 0.058); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = c1;
      ctx.font = `700 ${Math.round(W * 0.022)}px "IBM Plex Sans Arabic", Tahoma, sans-serif`;
      ctx.fillText(ctaTxt, W / 2, H - H * 0.028);
      return;
    }

    // ===== القوالب الإعلانية الاحترافية الأخرى (4 قوالب) =====
    const isLight = layout === 'minimal_exec';
    if (isLight) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, W, H);
    } else if (layout === 'diagonal_split') {
      ctx.fillStyle = c1;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = c2;
      ctx.beginPath(); ctx.moveTo(0, H * 0.62); ctx.lineTo(W, H * 0.38); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = c3; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(0, H * 0.62); ctx.lineTo(W, H * 0.38); ctx.stroke();
    } else {
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, c1);
      grad.addColorStop(1, c2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }

    drawDecorShapes(ctx, W, H, shape, c1, c2, c3, isLight);
    drawWatermark(ctx, W, H);

    // إطار أنيق
    ctx.strokeStyle = isLight ? c1 : c3;
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 32, W - 64, H - 64);

    ctx.textAlign = 'center';
    // الشعار
    if (logoImg.complete && logoImg.naturalWidth) {
      const lh = Math.round(H * 0.105);
      const lw = (logoImg.naturalWidth / logoImg.naturalHeight) * lh;
      ctx.drawImage(logoImg, (W - lw) / 2, H * 0.065, lw, lh);
    }

    // الشارة البارزة
    if (badgeTxt) {
      ctx.font = `700 ${Math.round(W * 0.027)}px "IBM Plex Sans Arabic", Tahoma, sans-serif`;
      const bw = Math.min(W - 120, ctx.measureText(badgeTxt).width + 64);
      ctx.fillStyle = isLight ? `${c1}18` : 'rgba(255,255,255,0.14)';
      ctx.beginPath(); ctx.roundRect((W - bw) / 2, H * 0.195, bw, 58, 29); ctx.fill();
      ctx.fillStyle = isLight ? c1 : c3;
      ctx.fillText(badgeTxt, W / 2, H * 0.195 + 40);
    }

    // العنوان الرئيسي
    ctx.fillStyle = isLight ? '#0f172a' : '#ffffff';
    ctx.font = `800 ${Math.round(W * 0.05)}px "IBM Plex Sans Arabic", Tahoma, sans-serif`;
    const headLines = wrapLines(ctx, headTxt, W - 140).slice(0, 3);
    let y = H * 0.31;
    for (const ln of headLines) { ctx.fillText(ln, W / 2, y); y += Math.round(W * 0.068); }

    // بطاقات المزايا
    const items = bullets.slice(0, layout === 'grid_cards' ? 4 : 6);
    const boxTop = Math.max(H * 0.48, y + 20);
    if (layout === 'grid_cards') {
      const pad = 74, gap = 24;
      const cw = (W - pad * 2 - gap) / 2;
      const ch = Math.min(180, Math.floor((H - boxTop - 210) / 2));
      items.forEach((it, i) => {
        const col = i % 2, row = Math.floor(i / 2);
        const x = col === 0 ? pad + cw + gap : pad;
        const cy = boxTop + row * (ch + gap);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.strokeStyle = c3; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.roundRect(x, cy, cw, ch, 22); ctx.fill(); ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = c3;
        ctx.font = '800 34px "IBM Plex Sans Arabic", Tahoma, sans-serif';
        ctx.fillText(`0${i + 1}`, x + cw / 2, cy + 48);
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 28px "IBM Plex Sans Arabic", Tahoma, sans-serif';
        const ls = wrapLines(ctx, it, cw - 36).slice(0, 2);
        ls.forEach((l, li) => ctx.fillText(l, x + cw / 2, cy + 96 + li * 38));
      });
    } else {
      const bh = Math.min(H - boxTop - 200, items.length * 70 + 48);
      ctx.fillStyle = isLight ? '#ffffff' : 'rgba(255,255,255,0.10)';
      ctx.strokeStyle = isLight ? '#cbd5e1' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(80, boxTop, W - 160, Math.max(180, bh), 26); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'right';
      ctx.font = `600 ${Math.round(W * 0.029)}px "IBM Plex Sans Arabic", Tahoma, sans-serif`;
      let by = boxTop + 62;
      for (const bl of items) {
        ctx.fillStyle = isLight ? c1 : c3;
        ctx.fillText('✓', W - 116, by);
        ctx.fillStyle = isLight ? '#0f172a' : '#f8fafc';
        ctx.fillText(bl.slice(0, 56), W - 154, by);
        by += 66;
      }
    }

    // شريط التواصل السفلي
    ctx.textAlign = 'center';
    ctx.fillStyle = c3;
    ctx.beginPath(); ctx.roundRect(96, H - 154, W - 192, 84, 42); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(W * 0.028)}px "IBM Plex Sans Arabic", Tahoma, sans-serif`;
    ctx.fillText(ctaTxt, W / 2, H - 102);
  };

  logoImg.onload = drawPoster;
  $('#ps-pal', el).onchange = (e) => {
    if (!e.target.value) return;
    const [a, b, c] = e.target.value.split(',');
    $('#ps-c1', el).value = a; $('#ps-c2', el).value = b; $('#ps-c3', el).value = c;
    drawPoster();
  };
  $('#ps-preset-docs', el).onclick = () => {
    $('#ps-layout', el).value = 'official_docs';
    $('#ps-size', el).value = '1240x1754';
    $('#ps-shape', el).value = 'wave';
    $('#ps-c1', el).value = '#0d478a'; $('#ps-c2', el).value = '#8c96a0'; $('#ps-c3', el).value = '#0ea5e9';
    $('#ps-head', el).value = 'المستندات المطلوبة للتقديم على التمويل';
    $('#ps-badge', el).value = 'يرجى تجهيز كافة المستندات لضمان سرعة معالجة الطلب';
    $('#ps-bullets', el).value = [
      'السجل التجاري للمنشأة', 'الهوية الوطنية (مع تاريخ الانتهاء للمستثمر)', 'عقد التأسيس للشركات', 'الترخيص الاستثماري للمستثمر',
      'عقد التأسيس والسجل التجاري للشركة الأجنبية', 'شهادة البلدية', 'شهادة التأمينات الاجتماعية', 'شهادة التوطين',
      'شهادة ضريبة القيمة المضافة (VAT)', 'العنوان الوطني للمنشأة', 'العنوان الوطني الشخصي للمالك', 'عقد الإيجار للمنشأة',
      'آخر 7 إقرارات ضريبية', 'شهادة الآيبان البنكي (IBAN)', 'القوائم المالية لآخر سنتين المعتمدة (إن وجدت)', 'كشف حساب بنكي لآخر 12 شهر (صيغة Excel و PDF)',
    ].join('\n');
    drawPoster();
    toast('تم تحميل نموذج ورقة المستندات الرسمية ✓');
  };
  $('#ps-preset-ad', el).onclick = () => {
    $('#ps-layout', el).value = 'luxury_wave';
    $('#ps-size', el).value = '1080x1080';
    $('#ps-shape', el).value = 'glow';
    $('#ps-c1', el).value = '#071a28'; $('#ps-c2', el).value = '#0f344d'; $('#ps-c3', el).value = '#2fd6ec';
    $('#ps-head', el).value = 'حلول تمويلية متكاملة تدعم نمو منشأتك بثقة';
    $('#ps-badge', el).value = 'جنان برو للاستشارات التمويلية · دراسة أهلية مجانية';
    $('#ps-bullets', el).value = 'تمويل نقاط البيع والإقرارات الضريبية والمؤسسات\nنرشّح لك الخيار الأنسب بأقل تكلفة وأطول مدة سداد\nفريق متخصص يجهّز ملفك ويتابعه خطوة بخطوة';
    drawPoster();
  };
  $('#ps-preset-story', el).onclick = () => {
    $('#ps-layout', el).value = 'diagonal_split';
    $('#ps-size', el).value = '1080x1920';
    $('#ps-shape', el).value = 'geo';
    $('#ps-c1', el).value = '#071a28'; $('#ps-c2', el).value = '#0d478a'; $('#ps-c3', el).value = '#38bdf8';
    $('#ps-head', el).value = 'وسّع منشأتك الآن بسيولة تمويلية مرنة';
    $('#ps-badge', el).value = 'دراسة أهلية مجانية خلال دقائق';
    $('#ps-bullets', el).value = 'نقاط بيع وإقرارات ضريبية وتمويل مؤسسات\nإجراءات سريعة وسرية تامة لبياناتك\nمتابعة كاملة حتى إيداع التمويل';
    drawPoster();
  };
  ['#ps-layout', '#ps-size', '#ps-shape', '#ps-c1', '#ps-c2', '#ps-c3', '#ps-wm', '#ps-wm-op', '#ps-head', '#ps-badge', '#ps-bullets', '#ps-cta'].forEach((id) => {
    $(id, el).oninput = drawPoster;
    $(id, el).onchange = drawPoster;
  });
  drawPoster();

  $('#ps-download', el).onclick = () => {
    drawPoster();
    const a = document.createElement('a');
    a.download = `تصميم-جنان-برو-${Date.now()}.png`;
    a.href = psCanvas.toDataURL('image/png');
    a.click();
    toast('تم تحميل التصميم بجودة عالية (PNG) ✓');
  };
  $('#ps-print', el).onclick = () => {
    drawPoster();
    const imgUrl = psCanvas.toDataURL('image/png');
    const w = window.open('', '_blank', 'width=900,height=1000');
    if (!w) return toast('اسمح بالنوافذ المنبثقة للطباعة', 'err');
    w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تصميم — جنان برو</title>
      <style>body{margin:0;text-align:center;background:#fff}img{max-width:100%;height:auto}@media print{@page{margin:0}}</style></head>
      <body><img src="${imgUrl}"><script>window.onload=()=>setTimeout(()=>window.print(),250);</script></body></html>`);
    w.document.close();
  };

  $('#ad-gen-btn', el).onclick = async (e) => {
    const btn = e.currentTarget; btn.disabled = true;
    const orig = btn.innerHTML;
    btn.textContent = 'جارٍ الصياغة والتصميم…';
    try {
      const r = await api('/marketing/generate-ad', {
        method: 'POST',
        body: {
          category: $('#ad-cat', el).value,
          platform: $('#ad-plat', el).value,
          tone: $('#ad-tone', el).value,
          highlight: $('#ad-hi', el).value,
        },
      });
      $('#tp-pub-text', el).value = r.ad_text || '';
      if (r.poster) {
        $('#ps-head', el).value = r.poster.headline || '';
        $('#ps-badge', el).value = r.poster.badge || '';
        $('#ps-bullets', el).value = (r.poster.bullets || []).join('\n');
        if (r.poster.cta) $('#ps-cta', el).value = r.poster.cta;
        drawPoster();
      }
      toast('تمت صياغة الإعلان وتجهيز البوستر بدون ذكر أي جهات تمويلية ✓');
    } catch (err) { fail(err); } finally { btn.disabled = false; btn.innerHTML = orig; }
  };
  $$('[data-use-ad]', el).forEach((b) => {
    b.onclick = () => {
      const ad = adTemplates[Number(b.dataset.useAd)];
      $('#tp-pub-text', el).value = (ad?.text || '') + mePhone;
      $('#tp-pub-text', el).scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast('تم تحميل الإعلان في الاستوديو — اختر المنصة للنشر فوراً!');
    };
  });
  const normalizeUrl = (val, base) => {
    const v = String(val || '').trim();
    if (!v) return base;
    if (/^https?:\/\//i.test(v)) return v;
    return base + v.replace(/^@/, '');
  };
  $$('[data-pub]', el).forEach((b) => {
    b.onclick = async () => {
      const plat = b.dataset.pub;
      const text = $('#tp-pub-text', el).value.trim();
      if (!text) return toast('اكتب نص الإعلان أولاً', 'err');
      try { await navigator.clipboard?.writeText(text); } catch { /* ignore */ }
      const names = { x: 'تويتر X', facebook: 'فيسبوك', instagram: 'إنستغرام', linkedin: 'لينكدإن', whatsapp: 'واتساب', tiktok: 'تيك توك / سناب' };
      const titleSnip = text.split('\n')[0].slice(0, 80);
      api('/marketing/publish-log', { method: 'POST', body: { platform: names[plat] || plat, title: titleSnip } }).catch(() => {});

      if (plat === 'x') {
        window.open(`https://x.com/intent/tweet?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      } else if (plat === 'whatsapp') {
        window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      } else if (plat === 'facebook') {
        const fbUrl = social.facebook ? normalizeUrl(social.facebook, 'https://www.facebook.com/') : `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(location.origin)}&quote=${encodeURIComponent(text)}`;
        window.open(fbUrl, '_blank', 'noopener');
      } else if (plat === 'linkedin') {
        window.open(`https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`, '_blank', 'noopener');
      } else if (navigator.share) {
        try { await navigator.share({ title: 'إعلان جنان برو', text }); } catch { /* cancelled */ }
      } else if (plat === 'instagram') {
        window.open(normalizeUrl(social.instagram, 'https://www.instagram.com/'), '_blank', 'noopener');
      } else {
        window.open(normalizeUrl(social.tiktok || social.snapchat, 'https://www.tiktok.com/@'), '_blank', 'noopener');
      }
      toast(`تم نسخ الإعلان وفتح ${names[plat] || plat} وتوثيق النشر في تقييمك ✓`);
    };
  });
  $$('[data-cp-ad]', el).forEach((b) => { b.onclick = () => copyText(adTemplates[Number(b.dataset.cpAd)].text + mePhone); });
  $$('[data-add-t]', el).forEach((b) => {
    b.onclick = async () => {
      try { await api('/tasks', { method: 'POST', body: { title: b.dataset.addT, source: 'idea' } }); toast('أُضيفت الفكرة إلى مهامك اليوم'); } catch (e) { fail(e); }
    };
  });
}

export async function renderMyAttendance(el) {
  setTitle('سجل حضوري', 'آخر 60 يوماً');
  const { rows } = await api('/attendance/mine');
  el.innerHTML = `<div class="stack">
    <button class="btn ghost sm" style="align-self:flex-start" id="ma-back">${icon('right', 'sm')} رجوع</button>
    <section class="card">
      ${rows.length ? `<div class="table-wrap"><table class="t">
        <thead><tr><th>التاريخ</th><th>الحضور</th><th>التأخير</th><th>الانصراف</th><th>انصراف مبكر</th><th>الموقع</th></tr></thead>
        <tbody>${rows.map((r) => `<tr>
          <td>${fmtDate(r.date)}</td>
          <td>${fmtTime(r.check_in_at)}</td>
          <td>${r.late_minutes > 0 ? `<span class="badge danger">${formatDurationAr(r.late_minutes)}</span>` : '<span class="badge ok">في الموعد</span>'}</td>
          <td>${fmtTime(r.check_out_at)}</td>
          <td>${r.early_leave_minutes > 0 ? `<span class="badge warn">${formatDurationAr(r.early_leave_minutes)}</span>` : '—'}</td>
          <td>${esc(r.check_in_office || '—')}</td>
        </tr>`).join('')}</tbody>
      </table></div>` : empty('pin', 'لا يوجد سجل حضور بعد')}
    </section>
  </div>`;
  $('#ma-back', el).onclick = () => go('#/more');
}

export async function renderPassword(el) {
  setTitle('تغيير كلمة المرور', '');
  el.innerHTML = `<div class="stack">
    <button class="btn ghost sm" style="align-self:flex-start" id="pw-back">${icon('right', 'sm')} رجوع</button>
    <form class="card stack" id="pw-form" style="max-width:460px">
      <div class="field"><label>كلمة المرور الحالية</label><input class="input ltr" id="pw-cur" type="password" required></div>
      <div class="field"><label>كلمة المرور الجديدة (6 أحرف فأكثر)</label><input class="input ltr" id="pw-new" type="password" minlength="6" required></div>
      <div class="field"><label>تأكيد كلمة المرور الجديدة</label><input class="input ltr" id="pw-cfm" type="password" minlength="6" required></div>
      <button class="btn lg block" type="submit">${icon('key', 'sm')} حفظ كلمة المرور</button>
    </form>
  </div>`;
  $('#pw-back', el).onclick = () => go('#/more');
  $('#pw-form', el).onsubmit = async (e) => {
    e.preventDefault();
    if ($('#pw-new', el).value !== $('#pw-cfm', el).value) return toast('كلمة المرور الجديدة غير متطابقة', 'err');
    try {
      await api('/me/password', { method: 'POST', body: { current: $('#pw-cur', el).value, next: $('#pw-new', el).value } });
      state.me.must_change_password = false;
      toast('تم تغيير كلمة المرور بنجاح');
      go('#/more');
    } catch (err) { fail(err); }
  };
}

export async function renderInstall(el) {
  setTitle('تثبيت تطبيق جنان برو', 'أيقونة مستقلة لفريق العمل على جميع الأجهزة');
  const installed = window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const appUrl = location.origin;
  el.innerHTML = `<div class="stack">
    <button class="btn ghost sm" style="align-self:flex-start" id="in-back">${icon('right', 'sm')} رجوع</button>
    <section class="card stack" style="text-align:center">
      <img src="/icons/icon-192.png" id="in-icon" alt="جنان برو" style="width:84px;height:84px;border-radius:20px;margin:0 auto;box-shadow:var(--shadow-2);object-fit:contain;background:#071a28">
      <div>
        <span class="badge ${installed ? 'ok' : 'aqua'}">${installed ? 'مُثبّت حالياً كتطبيق مستقل ✓' : 'تطبيق خاص بفريق جنان برو — يعمل في كل مكان'}</span>
      </div>
      <h2>تثبيت تطبيق جنان برو</h2>
      <p class="small muted">يُثبّت مباشرة كأيقونة مستقلة بشعار جنان برو على الآيفون والأندرويد والكمبيوتر ويعمل لفريقك داخل وخارج المكتب 24/7 بدون متجر تطبيقات.</p>
      <div class="row wrap" style="justify-content:center;gap:8px">
        ${deferredInstall ? `<button class="btn lg" id="in-now">${icon('download')} تثبيت التطبيق الآن بضغطة واحدة</button>` : ''}
        <button class="btn outline" id="in-copy">${icon('copy', 'sm')} نسخ رابط التطبيق لفريق العمل</button>
      </div>
    </section>

    <div class="grid three">
      <section class="card stack">
        <h3>على الكمبيوتر (Windows / Mac)</h3>
        <div class="small">1. افتح رابط التطبيق في متصفح <b>Chrome</b> أو <b>Edge</b>.</div>
        <div class="small">2. اضغط أيقونة <b>التثبيت</b> (شاشة بسهم ⬇) في شريط العنوان أعلى المتصفح.</div>
        <div class="small">3. اضغط <b>تثبيت (Install)</b> — ستظهر أيقونة جنان برو على سطح المكتب وشريط المهام كبرنامج مستقل.</div>
      </section>
      <section class="card stack">
        <h3>على الآيفون (iPhone / Safari)</h3>
        <div class="small">1. افتح رابط التطبيق في متصفح <b>Safari</b>.</div>
        <div class="small">2. اضغط زر <b>المشاركة</b> ${icon('share', 'sm')} أسفل الشاشة.</div>
        <div class="small">3. اختر <b>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</b> ثم <b>إضافة</b>.</div>
      </section>
      <section class="card stack">
        <h3>على الأندرويد (Android / Chrome)</h3>
        <div class="small">1. افتح رابط التطبيق في متصفح <b>Chrome</b>.</div>
        <div class="small">2. اضغط القائمة (⋮) أعلى الشاشة أو شريط التثبيت أسفلها.</div>
        <div class="small">3. اختر <b>تثبيت التطبيق (Install App)</b> ثم <b>تثبيت</b>.</div>
      </section>
    </div>
  </div>`;
  $('#in-icon', el).onerror = (e) => { e.target.onerror = null; e.target.src = LOGO_SRC; };
  $('#in-back', el).onclick = () => go('#/more');
  $('#in-copy', el).onclick = () => copyText(appUrl);
  if ($('#in-now', el)) $('#in-now', el).onclick = async () => { deferredInstall.prompt(); await deferredInstall.userChoice; };
}

export async function renderMyAnnouncements(el) {
  setTitle('التعاميم والتوجيهات', 'الرسائل المرسلة لك من الإدارة وسجل الاطلاع');
  const { rows } = await api('/announcements');
  el.innerHTML = `<div class="stack">
    <button class="btn ghost sm" style="align-self:flex-start" id="ma2-back">${icon('right', 'sm')} رجوع</button>
    ${rows.length ? rows.map((a) => `
      <section class="card stack" style="gap:8px">
        <div class="spread wrap" style="gap:6px">
          <div class="row wrap" style="gap:6px">
            <strong>${esc(a.title)}</strong>
            ${a.priority === 'urgent' ? '<span class="badge danger">عاجل</span>' : '<span class="badge aqua">تعميم</span>'}
            ${a.target_user_id ? '<span class="badge navy">خاص بك</span>' : ''}
          </div>
          ${a.read_at
            ? `<span class="badge ok">${icon('check', 'sm')} تم الاطلاع (${fmtDT(a.read_at)})</span>`
            : `<button type="button" class="btn ok sm" data-ack-an="${a.id}">${icon('check', 'sm')} تأكيد: تم الاطلاع</button>`}
        </div>
        <p class="small" style="white-space:pre-wrap">${esc(a.body)}</p>
        <div class="xs muted">${esc(a.author_name || 'المدير')} · ${fmtDT(a.created_at)}</div>
      </section>`).join('') : `<div class="card">${empty('bell', 'لا توجد تعاميم حالياً')}</div>`}
  </div>`;
  $('#ma2-back', el).onclick = () => go('#/more');
  $$('[data-ack-an]', el).forEach((b) => {
    b.onclick = async () => {
      b.disabled = true;
      try {
        await api(`/announcements/${b.dataset.ackAn}/read`, { method: 'POST' });
        toast('تم توثيق اطلاعك على التعميم بنجاح ✓');
        renderMyAnnouncements(el);
      } catch (err) { fail(err); b.disabled = false; }
    };
  });
}

export async function renderLetters(el) {
  setTitle('مولّد الخطابات الذكي', 'جهّز خطابات طلب التمويل والعروض والمستندات فوراً للنسخ والطباعة PDF');
  const isAdmin = state.me.role === 'admin';
  const { rows: templates } = await api('/letters/templates');
  let activeId = templates[0]?.id || 0;
  const todayStr = new Date().toLocaleDateString('ar-SA-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });
  const parseMoney = (v) => {
    const n = Number(String(v || '').replace(/[,\s٬،]/g, '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const fmtMoney = (n) => (n > 0 ? Math.round(n).toLocaleString('en-US') : '');

  let purposeRows = [
    { reason: 'شراء بضاعة ومواد تشغيلية', amount: '' },
    { reason: 'توسعة النشاط وتجهيز الفروع / المعدات', amount: '' },
    { reason: 'تغطية رأس المال العامل والالتزامات التشغيلية', amount: '' },
  ];

  el.innerHTML = `<div class="stack">
    <div class="spread wrap" style="gap:8px">
      <button class="btn ghost sm" id="lt-back">${icon('right', 'sm')} رجوع</button>
      <div class="row wrap" style="gap:6px">
        <button type="button" class="btn ok sm" id="lt-official-docs">${icon('file', 'sm')} المستندات المطلوبة (الورق الرسمي)</button>
        <a class="btn outline sm" href="/letterhead.png" download="ورق-جنان-برو-الرسمي.png">${icon('download', 'sm')} تحميل الورق الرسمي الفارغ</a>
        <button class="btn sm" id="lt-new-tpl">${icon('plus', 'sm')} حفظ قالب خطاب جديد</button>
      </div>
    </div>

    <section class="card stack" style="gap:12px">
      <div class="card-h">
        <h2>${icon('file')} 1. اختر قالب الخطاب وعبّئ البيانات</h2>
        <span class="badge aqua">${templates.length} قوالب</span>
      </div>
      <div class="field">
        <label>القالب المعتمد</label>
        <div class="row" style="gap:8px">
          <select class="input grow" id="lt-sel">
            ${templates.map((t) => `<option value="${t.id}" ${t.id === activeId ? 'selected' : ''}>${esc(t.title)} (${esc(t.category)})</option>`).join('')}
          </select>
          ${isAdmin && templates.length > 1 ? `<button type="button" class="iconbtn" id="lt-del-tpl" title="حذف القالب" style="color:var(--danger)">${icon('trash', 'sm')}</button>` : ''}
        </div>
      </div>

      <div class="form-grid three">
        <div class="field"><label>توجيه الخطاب إلى (نوع الجهة)</label>
          <select class="input" id="lt-ent-type">
            <option value="شركة">شركة</option>
            <option value="مصرف">مصرف</option>
            <option value="بنك">بنك</option>
          </select>
        </div>
        <div class="field"><label>اسم الجهة التمويلية</label><input class="input" id="lt-ent" placeholder="مثلاً: الراجحي / تأجير / إمكان"></div>
        <div class="field"><label>نوع المنشأة</label>
          <select class="input" id="lt-est-type">
            <option value="مؤسسة">مؤسسة</option>
            <option value="شركة">شركة</option>
          </select>
        </div>
      </div>

      <div class="form-grid three">
        <div class="field"><label>اسم المنشأة / الشركة</label><input class="input" id="lt-est" placeholder="مثلاً: النخيل للتجارة والمقاولات"></div>
        <div class="field"><label>الرقم الموحد / السجل التجاري</label><input class="input ltr" id="lt-cr" placeholder="70xxxxxxxx"></div>
        <div class="field"><label>اسم المالك / المسؤول</label><input class="input" id="lt-owner" placeholder="مثلاً: أ. خالد السبيعي"></div>
      </div>

      <div class="form-grid two">
        <div class="field"><label>مبلغ التمويل المطلوب (ريال)</label><input class="input ltr" id="lt-amt" placeholder="1,000,000"></div>
        <div class="field"><label>الغرض العام من التمويل</label><input class="input" id="lt-purpose" value="شراء بضاعة وتوسعة نشاط المنشأة" placeholder="مثلاً: شراء بضاعة / توسعة / معدات"></div>
      </div>

      <div class="card flat stack" style="gap:10px;background:var(--aqua-50);border:1px solid var(--aqua-200)">
        <div class="spread wrap" style="gap:8px">
          <div style="font-weight:700;color:var(--navy-900)">جدول تفصيل الأسباب والأغراض (بحيث يصل الإجمالي لمبلغ التمويل)</div>
          <button type="button" class="btn sm outline" id="lt-add-row">${icon('plus', 'sm')} إضافة بند</button>
        </div>
        <div id="lt-rows" class="stack" style="gap:8px"></div>
        <div class="spread wrap" style="gap:8px;padding-top:6px;border-top:1px dashed var(--aqua-300)">
          <div class="small" id="lt-sum-box">الإجمالي: <b>0</b> ريال</div>
          <button type="button" class="btn ghost sm" id="lt-sync-amt">اعتماد الإجمالي كمبلغ التمويل</button>
        </div>
      </div>

      <div class="form-grid three">
        <div class="field"><label>عدد الموظفين</label><input class="input ltr" id="lt-emp-cnt" placeholder="مثلاً: 12"></div>
        <div class="field"><label>إجمالي رواتب الموظفين شهرياً (ريال)</label><input class="input ltr" id="lt-emp-sal" placeholder="مثلاً: 45,000"></div>
        <div class="field"><label>راتب المالك الشهري (ريال)</label><input class="input ltr" id="lt-own-sal" placeholder="مثلاً: 15,000"></div>
      </div>

      <div class="form-grid three">
        <div class="field"><label>نسبة الربح السنوي التقريبية (%)</label><input class="input ltr" id="lt-profit-pct" placeholder="مثلاً: 25"></div>
        <div class="field"><label>نسبة نقاط البيع من الحساب البنكي (%)</label><input class="input ltr" id="lt-pos-pct" placeholder="مثلاً: 70"></div>
        <div class="field"><label>مدة السداد / القسط (لقوالب العروض)</label>
          <div class="row" style="gap:6px">
            <input class="input grow" id="lt-term" placeholder="36 شهراً">
            <input class="input ltr grow" id="lt-inst" placeholder="القسط">
          </div>
        </div>
      </div>

      <div class="field"><label>ملاحظات / مستندات إضافية (اختياري)</label>
        <textarea class="input" id="lt-notes" style="min-height:60px" placeholder="أي تفاصيل إضافية…"></textarea>
      </div>
    </section>

    <section class="card stack" style="gap:12px">
      <div class="card-h">
        <h2>${icon('spark')} 2. معاينة الخطاب على الورق الرسمي</h2>
        <div class="row wrap" style="gap:6px">
          <button type="button" class="btn sm" id="lt-copy">${icon('copy', 'sm')} نسخ النص</button>
          <button type="button" class="btn ok sm" id="lt-save-pdf">${icon('download', 'sm')} حفظ ملف PDF</button>
          <button type="button" class="btn outline sm" id="lt-print">${icon('file', 'sm')} طباعة</button>
        </div>
      </div>
      <div class="seg" style="align-self:flex-start">
        <button type="button" class="active" id="lt-tab-paper">معاينة الورق الرسمي (PDF / طباعة)</button>
        <button type="button" id="lt-tab-text">تعديل نص الخطاب</button>
      </div>
      <div id="lt-paper-wrap" style="background:#e2e8f0;padding:14px;border-radius:14px;overflow:auto;max-height:760px">
        <div id="lt-paper-preview" style="max-width:794px;margin:0 auto;box-shadow:0 10px 30px rgba(15,23,42,.18);border-radius:6px;overflow:hidden;background:#fff"></div>
      </div>
      <textarea class="input" id="lt-preview" style="display:none;min-height:320px;line-height:1.95;font-size:.94rem;background:var(--silver-50)"></textarea>
    </section>
  </div>`;

  const computePurposeStats = () => {
    const sum = purposeRows.reduce((acc, r) => acc + parseMoney(r.amount), 0);
    const reqAmt = parseMoney($('#lt-amt', el).value);
    const box = $('#lt-sum-box', el);
    if (box) {
      let status = '';
      if (reqAmt > 0 && sum > 0) {
        const diff = reqAmt - sum;
        if (diff === 0) status = ' <span class="badge ok">✓ مطابق للمبلغ المطلوب</span>';
        else if (diff > 0) status = ` <span class="badge warn">متبقي ${fmtMoney(diff)} ريال للوصول للمبلغ المطلوب</span>`;
        else status = ` <span class="badge danger">يزيد بمقدار ${fmtMoney(Math.abs(diff))} ريال عن المبلغ المطلوب</span>`;
      }
      box.innerHTML = `إجمالي بنود الصرف: <b class="num">${fmtMoney(sum) || '0'}</b> ريال${status}`;
    }
    return { sum, reqAmt };
  };

  const buildPurposeTextTable = () => {
    const { sum } = computePurposeStats();
    const lines = purposeRows.map((r, i) => {
      const reason = r.reason.trim() || '..............................';
      const amtNum = parseMoney(r.amount);
      const amtTxt = amtNum > 0 ? `${fmtMoney(amtNum)} ريال` : (r.amount.trim() || '................ ريال');
      return `${i + 1}/ ${reason} — بمبلغ: ${amtTxt}`;
    });
    const totalNum = sum || parseMoney($('#lt-amt', el).value);
    lines.push(`الإجمالي الكلي: ${totalNum > 0 ? `${fmtMoney(totalNum)} ريال سعودي` : '................ ريال سعودي'}`);
    return lines.join('\n');
  };

  const buildPurposeHtmlTable = () => {
    const { sum } = computePurposeStats();
    const totalNum = sum || parseMoney($('#lt-amt', el).value);
    return `<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px">
      <thead>
        <tr style="background:#0d478a;color:#fff">
          <th style="border:1px solid #cbd5e1;padding:9px 10px;width:46px;text-align:center">#</th>
          <th style="border:1px solid #cbd5e1;padding:9px 12px;text-align:right">الغرض / سبب التمويل</th>
          <th style="border:1px solid #cbd5e1;padding:9px 12px;width:190px;text-align:center">المبلغ (ريال سعودي)</th>
        </tr>
      </thead>
      <tbody>
        ${purposeRows.map((r, i) => {
          const amtNum = parseMoney(r.amount);
          return `<tr style="background:${i % 2 === 1 ? '#f8fafc' : '#ffffff'}">
            <td style="border:1px solid #cbd5e1;padding:8px 10px;text-align:center;font-weight:700;color:#0d478a">${i + 1}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 12px">${esc(r.reason.trim() || '..............................')}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 12px;text-align:center;font-weight:600">${esc(amtNum > 0 ? fmtMoney(amtNum) + ' ريال' : (r.amount.trim() || '................'))}</td>
          </tr>`;
        }).join('')}
      </tbody>
      <tfoot>
        <tr style="background:#eff6ff;font-weight:800">
          <td colspan="2" style="border:1px solid #cbd5e1;padding:9px 12px;text-align:right;color:#0d478a">الإجمالي الكلي</td>
          <td style="border:1px solid #cbd5e1;padding:9px 12px;text-align:center;color:#0d478a">${esc(totalNum > 0 ? fmtMoney(totalNum) + ' ريال' : '................')}</td>
        </tr>
      </tfoot>
    </table>`;
  };

  const renderPreview = () => {
    const tpl = templates.find((t) => String(t.id) === String($('#lt-sel', el).value)) || templates[0];
    if (!tpl) return;
    const rawAmt = $('#lt-amt', el).value.trim();
    const amtFormatted = parseMoney(rawAmt) > 0 ? fmtMoney(parseMoney(rawAmt)) : (rawAmt || '....................');
    const rawEmpSal = $('#lt-emp-sal', el).value.trim();
    const rawOwnSal = $('#lt-own-sal', el).value.trim();
    const map = {
      '{{نوع_الجهة}}': $('#lt-ent-type', el).value || 'شركة',
      '{{الجهة_التمويلية}}': $('#lt-ent', el).value.trim() || '....................',
      '{{نوع_المنشأة}}': $('#lt-est-type', el).value || 'مؤسسة',
      '{{اسم_المنشأة}}': $('#lt-est', el).value.trim() || '....................',
      '{{اسم_المالك}}': $('#lt-owner', el).value.trim() || '....................',
      '{{السجل_التجاري}}': $('#lt-cr', el).value.trim() || '....................',
      '{{الرقم_الموحد}}': $('#lt-cr', el).value.trim() || '....................',
      '{{المبلغ}}': amtFormatted,
      '{{الغرض_العام}}': $('#lt-purpose', el).value.trim() || 'توسعة نشاط المنشأة وشراء بضاعة',
      '{{جدول_الأغراض}}': buildPurposeTextTable(),
      '{{عدد_الموظفين}}': $('#lt-emp-cnt', el).value.trim() || '......',
      '{{إجمالي_الرواتب}}': parseMoney(rawEmpSal) > 0 ? fmtMoney(parseMoney(rawEmpSal)) : (rawEmpSal || '............'),
      '{{راتب_المالك}}': parseMoney(rawOwnSal) > 0 ? fmtMoney(parseMoney(rawOwnSal)) : (rawOwnSal || '............'),
      '{{نسبة_الربح_السنوي}}': $('#lt-profit-pct', el).value.trim() || '....',
      '{{نسبة_نقاط_البيع}}': $('#lt-pos-pct', el).value.trim() || '....',
      '{{المدة}}': $('#lt-term', el).value.trim() || '....................',
      '{{القسط}}': $('#lt-inst', el).value.trim() || '....................',
      '{{ملاحظات}}': $('#lt-notes', el).value.trim() || '',
      '{{التاريخ}}': todayStr,
      '{{اسم_الموظف}}': state.me.full_name,
    };
    let out = tpl.body;
    for (const [k, v] of Object.entries(map)) out = out.split(k).join(v);
    $('#lt-preview', el).value = out.replace(/\n{3,}/g, '\n\n').trim();
    const paper = $('#lt-paper-preview', el);
    if (paper) paper.innerHTML = buildLetterHtmlFragment(true);
  };

  const paintPurposeRows = () => {
    const wrap = $('#lt-rows', el);
    wrap.innerHTML = purposeRows.map((r, idx) => `
      <div class="row wrap" style="gap:8px;align-items:center">
        <span class="badge aqua" style="min-width:28px;text-align:center">${idx + 1}</span>
        <input class="input grow" data-pr-reason="${idx}" value="${esc(r.reason)}" placeholder="السبب / الغرض رقم ${idx + 1}…">
        <input class="input ltr" style="width:165px" data-pr-amt="${idx}" value="${esc(r.amount)}" placeholder="المبلغ (ريال)">
        ${purposeRows.length > 1 ? `<button type="button" class="iconbtn" data-pr-del="${idx}" title="حذف البند" style="color:var(--danger)">${icon('trash', 'sm')}</button>` : ''}
      </div>`).join('');
    $$('[data-pr-reason]', wrap).forEach((inp) => {
      inp.oninput = () => { purposeRows[Number(inp.dataset.prReason)].reason = inp.value; renderPreview(); };
    });
    $$('[data-pr-amt]', wrap).forEach((inp) => {
      inp.oninput = () => { purposeRows[Number(inp.dataset.prAmt)].amount = inp.value; renderPreview(); };
    });
    $$('[data-pr-del]', wrap).forEach((b) => {
      b.onclick = () => { purposeRows.splice(Number(b.dataset.prDel), 1); paintPurposeRows(); renderPreview(); };
    });
    computePurposeStats();
  };

  $('#lt-add-row', el).onclick = () => {
    purposeRows.push({ reason: '', amount: '' });
    paintPurposeRows();
    renderPreview();
  };
  $('#lt-sync-amt', el).onclick = () => {
    const { sum } = computePurposeStats();
    if (!sum) return toast('أدخل مبالغ البنود أولاً', 'err');
    $('#lt-amt', el).value = fmtMoney(sum);
    renderPreview();
    toast('تم اعتماد الإجمالي كمبلغ التمويل ✓');
  };

  $('#lt-back', el).onclick = () => go('#/more');
  ['#lt-sel', '#lt-ent-type', '#lt-ent', '#lt-est-type', '#lt-est', '#lt-owner', '#lt-cr', '#lt-amt', '#lt-purpose', '#lt-emp-cnt', '#lt-emp-sal', '#lt-own-sal', '#lt-profit-pct', '#lt-pos-pct', '#lt-term', '#lt-inst', '#lt-notes'].forEach((id) => {
    $(id, el).oninput = renderPreview;
    $(id, el).onchange = renderPreview;
  });
  $('#lt-copy', el).onclick = () => copyText($('#lt-preview', el).value);
  $('#lt-official-docs', el).onclick = () => {
    sheet({
      title: 'المستندات المطلوبة للتقديم على التمويل — ورق جنان برو الرسمي',
      wide: true,
      body: `<div class="stack" style="gap:12px">
        <div class="row wrap" style="gap:8px">
          <a class="btn ok sm" href="/docs-official.jpg" download="المستندات-المطلوبة-جنان-برو.jpg">${icon('download', 'sm')} تحميل الصورة للعميل</a>
          <button type="button" class="btn sm" id="od-print">${icon('file', 'sm')} طباعة / حفظ PDF</button>
          <a class="btn outline sm" href="/letterhead.png" download="ورق-جنان-برو-الرسمي.png">${icon('download', 'sm')} تحميل الورق الرسمي الفارغ</a>
        </div>
        <div style="background:#e2e8f0;padding:12px;border-radius:12px;text-align:center">
          <img src="/docs-official.jpg" alt="المستندات المطلوبة للتمويل" style="max-width:100%;max-height:70vh;border-radius:8px;box-shadow:0 8px 24px rgba(15,23,42,.18)">
        </div>
      </div>`,
      onMount: (sEl) => {
        $('#od-print', sEl).onclick = () => {
          const w = window.open('', '_blank', 'width=850,height=980');
          if (!w) return toast('اسمح بالنوافذ المنبثقة للطباعة', 'err');
          w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>المستندات المطلوبة للتمويل — جنان برو</title>
            <style>*{margin:0;padding:0;box-sizing:border-box;-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important}@page{size:A4 portrait;margin:0}body{background:#fff;display:flex;justify-content:center;align-items:center}img{width:210mm;height:297mm;object-fit:contain;display:block}</style></head>
            <body><img src="${location.origin}/docs-official.jpg" alt="المستندات المطلوبة للتمويل"><script>window.onload=()=>setTimeout(()=>window.print(),300);</script></body></html>`);
          w.document.close();
        };
      },
    });
  };
  const OFFICIAL_LH_SRC = `${location.origin}/letterhead.png`;
  const buildLetterHtmlFragment = (compactPreview = false) => {
    const txt = $('#lt-preview', el).value;
    const purposeText = buildPurposeTextTable();
    const htmlBody = txt.includes(purposeText)
      ? txt.split(purposeText).map((part) => `<div style="white-space:pre-wrap">${esc(part)}</div>`).join(buildPurposeHtmlTable())
      : `<div style="white-space:pre-wrap">${esc(txt)}</div>`;
    return `<div dir="rtl" style="position:relative;font-family:'IBM Plex Sans Arabic',Tahoma,sans-serif;color:#0f172a;line-height:1.95;font-size:14.5px;background:#fff;width:${compactPreview ? '100%' : '794px'};min-height:${compactPreview ? '1060px' : '1122px'};display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box">
      <img src="${OFFICIAL_LH_SRC}" alt="ورق جنان برو الرسمي" style="position:absolute;inset:0;width:100%;height:100%;object-fit:fill;z-index:0;pointer-events:none">
      <div style="position:relative;z-index:1;padding:215px 46px 108px;flex:1">${htmlBody}</div>
    </div>`;
  };
  const syncPaperPreview = () => {
    const paper = $('#lt-paper-preview', el);
    if (paper) paper.innerHTML = buildLetterHtmlFragment(true);
  };
  $('#lt-preview', el).oninput = syncPaperPreview;
  $('#lt-tab-paper', el).onclick = () => {
    $('#lt-tab-paper', el).classList.add('active');
    $('#lt-tab-text', el).classList.remove('active');
    $('#lt-paper-wrap', el).style.display = 'block';
    $('#lt-preview', el).style.display = 'none';
    syncPaperPreview();
  };
  $('#lt-tab-text', el).onclick = () => {
    $('#lt-tab-text', el).classList.add('active');
    $('#lt-tab-paper', el).classList.remove('active');
    $('#lt-paper-wrap', el).style.display = 'none';
    $('#lt-preview', el).style.display = 'block';
  };
  const openPrintWindow = () => {
    const w = window.open('', '_blank', 'width=850,height=980');
    if (!w) return toast('اسمح بالنوافذ المنبثقة للطباعة', 'err');
    w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>خطاب رسمي — جنان برو</title>
      <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap" rel="stylesheet">
      <style>
        *{box-sizing:border-box;-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important}
        html,body{margin:0;padding:0;background:#fff}
        @page{size:A4 portrait;margin:0}
        @media print{html,body{width:210mm;height:297mm;margin:0;padding:0}}
      </style></head>
      <body>${buildLetterHtmlFragment(false)}<script>
        window.onload=()=>{
          const imgs=Array.from(document.images);
          Promise.all(imgs.map(im=>im.complete?Promise.resolve():new Promise(r=>{im.onload=r;im.onerror=r;})))
            .then(()=>setTimeout(()=>window.print(),350));
        };
      </script></body></html>`);
    w.document.close();
  };
  const loadHtml2Pdf = () => new Promise((resolve, reject) => {
    if (window.html2pdf) return resolve(window.html2pdf);
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
    s.onload = () => (window.html2pdf ? resolve(window.html2pdf) : reject(new Error('تعذر تحميل مكتبة PDF')));
    s.onerror = () => reject(new Error('تعذر تحميل مكتبة PDF'));
    document.head.appendChild(s);
  });
  $('#lt-save-pdf', el).onclick = async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    const orig = btn.innerHTML;
    btn.textContent = 'جارٍ تجهيز ملف PDF على الورق الرسمي…';
    const estName = ($('#lt-est', el).value.trim() || 'منشأة').replace(/[\\/:*?"<>|]+/g, '-');
    const filename = `خطاب-جنان-برو-${estName}.pdf`;
    let overlay = null;
    try {
      const h2p = await loadHtml2Pdf();
      overlay = document.createElement('div');
      overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:99999;display:flex;justify-content:center;align-items:flex-start;overflow:auto;padding:0';
      overlay.innerHTML = buildLetterHtmlFragment(false);
      document.body.appendChild(overlay);
      const target = overlay.firstElementChild;
      await Promise.all(Array.from(target.querySelectorAll('img')).map((im) => (im.complete ? Promise.resolve() : new Promise((r) => { im.onload = r; im.onerror = r; }))));
      await new Promise((r) => setTimeout(r, 120));
      await h2p().set({
        margin: [0, 0, 0, 0],
        filename,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, scrollX: 0, scrollY: 0, windowWidth: 794, windowHeight: 1122, backgroundColor: '#ffffff' },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      }).from(target).save();
      toast('تم حفظ ملف PDF على ورق جنان برو الرسمي بنجاح ✓');
    } catch {
      toast('تعذر التحميل المباشر — سيتم فتح نافذة الطباعة لحفظ PDF', 'info');
      openPrintWindow();
    } finally {
      if (overlay) overlay.remove();
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  };
  $('#lt-print', el).onclick = openPrintWindow;
  if ($('#lt-del-tpl', el)) {
    $('#lt-del-tpl', el).onclick = async () => {
      if (!(await confirmBox('حذف هذا القالب نهائياً؟', 'حذف', true))) return;
      try { await api(`/letters/templates/${$('#lt-sel', el).value}`, { method: 'DELETE' }); toast('تم حذف القالب'); renderLetters(el); } catch (e) { fail(e); }
    };
  }
  $('#lt-new-tpl', el).onclick = () => {
    sheet({
      title: 'حفظ قالب خطاب جديد (يُستخدم تلقائياً دائماً)',
      wide: true,
      body: `<form class="stack" id="nt-form">
        <p class="xs muted">استخدم المتغيرات الذكية: <code>{{نوع_الجهة}}</code>، <code>{{الجهة_التمويلية}}</code>، <code>{{نوع_المنشأة}}</code>، <code>{{اسم_المنشأة}}</code>، <code>{{الرقم_الموحد}}</code>، <code>{{اسم_المالك}}</code>، <code>{{المبلغ}}</code>، <code>{{الغرض_العام}}</code>، <code>{{جدول_الأغراض}}</code>، <code>{{عدد_الموظفين}}</code>، <code>{{إجمالي_الرواتب}}</code>، <code>{{راتب_المالك}}</code>، <code>{{نسبة_الربح_السنوي}}</code>، <code>{{نسبة_نقاط_البيع}}</code>، <code>{{التاريخ}}</code>.</p>
        <div class="form-grid two">
          <div class="field"><label>اسم القالب *</label><input class="input" id="nt-title" required placeholder="مثلاً: خطاب طلب تمويل الراجحي"></div>
          <div class="field"><label>التصنيف</label><input class="input" id="nt-cat" value="طلب تمويل"></div>
        </div>
        <div class="field"><label>نص الخطاب *</label>
          <textarea class="input" id="nt-body" style="min-height:190px" required placeholder="الصق خطابك هنا…"></textarea>
        </div>
        <button class="btn lg block" type="submit">${icon('check')} حفظ القالب في المكتبة</button>
      </form>`,
      onMount: (sEl, close) => {
        $('#nt-form', sEl).onsubmit = async (e) => {
          e.preventDefault();
          try {
            await api('/letters/templates', { method: 'POST', body: { title: $('#nt-title', sEl).value, category: $('#nt-cat', sEl).value, body: $('#nt-body', sEl).value } });
            close(); toast('تم حفظ القالب الجديد بنجاح!'); renderLetters(el);
          } catch (err) { fail(err); }
        };
      },
    });
  };
  paintPurposeRows();
  renderPreview();
}

export async function renderMyDeductions(el) {
  setTitle('الخصميات والمستحقات', 'عرض جميع الخصميات المسجلة والمبلغ والسبب لشهر الراتب');
  const d = await api('/me/deductions');
  const rows = d.rows || [];
  const statusBadge = (st) => {
    if (st === 'settled') return '<span class="badge ok">✓ تم الخصم مع الراتب</span>';
    if (st === 'waived') return '<span class="badge">مُعفى / ملغي</span>';
    return '<span class="badge danger">⏳ سيُخصم من راتب الشهر</span>';
  };
  el.innerHTML = `<div class="stack">
    <section class="card" style="background:linear-gradient(135deg,#fff5f5,#ffffff);border:1.5px solid #fecaca">
      <div class="spread wrap" style="gap:12px;align-items:center">
        <div>
          <div class="xs" style="color:#991b1b;font-weight:800">💸 خصميات شهر ${esc(d.monthKey)} (قيد الخصم عند الراتب)</div>
          <div style="font-size:1.75rem;font-weight:900;color:#b91c1c;margin-top:4px" class="num">${Number(d.currentMonthPending || 0).toLocaleString('en-US')} <span style="font-size:1rem">ريال</span></div>
        </div>
        <div class="row wrap" style="gap:10px">
          <div class="badge danger" style="padding:8px 12px">قيد الخصم: ${d.pendingCount || 0} بند</div>
          <div class="badge ok" style="padding:8px 12px">تم خصمه هذا الشهر: ${Number(d.currentMonthSettled || 0).toLocaleString('en-US')} ريال</div>
        </div>
      </div>
    </section>

    <section class="card stack" style="gap:12px">
      <div class="card-h"><h2>📋 سجل الخصميات (${rows.length})</h2></div>
      ${rows.length ? rows.map((r) => `
        <div class="item" style="align-items:flex-start;border-right:4px solid ${r.status === 'pending' ? '#ef4444' : r.status === 'settled' ? '#10b981' : '#94a3b8'};padding-right:12px">
          <div class="grow">
            <div class="spread wrap" style="gap:8px;margin-bottom:6px">
              <div style="font-weight:900;font-size:1.05rem;color:${r.status === 'pending' ? '#b91c1c' : 'var(--navy-900)'}">
                💸 خصم <span class="num">${Number(r.amount).toLocaleString('en-US')}</span> ريال سعودي
              </div>
              <div class="row wrap" style="gap:6px">
                <span class="badge aqua">شهر ${esc(r.month_key)}</span>
                ${statusBadge(r.status)}
              </div>
            </div>
            <div style="font-weight:600;color:var(--ink-1);line-height:1.7;margin-bottom:6px"><b>السبب:</b> ${esc(r.reason)}</div>
            <div class="xs muted">تاريخ التسجيل: ${fmtDT(r.created_at)}${r.author_name ? ` · بواسطة: ${esc(r.author_name)}` : ''}${r.settled_at ? ` · تمت التسوية: ${fmtDT(r.settled_at)}` : ''}</div>
          </div>
        </div>`).join('') : empty('check', 'لا توجد أي خصميات مسجلة عليك', 'سجلّك نظيف بالكامل — استمر في التميز!')}
    </section>
  </div>`;
}

