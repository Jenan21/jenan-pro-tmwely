// ===== أداة ترشيح الجهة التمويلية المناسبة =====
import { api, icon, esc, toast, fail, $, $$, money, n, waLink, copyText, go } from './core.js';
import { setTitle } from './app.js';

export async function renderRecommend(el, preContactId) {
  setTitle('مرشد الترشيح التمويلي', 'أدخل بيانات المنشأة للترشيح الفوري');
  let clients = [];
  try { clients = (await api('/contacts?type=client')).rows; } catch { /* ignore */ }
  const pre = preContactId ? clients.find((c) => String(c.id) === String(preContactId)) : null;

  el.innerHTML = `<div class="stack">
    <form class="card stack" id="rec-form">
      <div class="card-h">
        <h2>${icon('compass')} بيانات المنشأة</h2>
        <div class="row" style="gap:6px">
          <a href="#/calculator" class="btn outline sm">${icon('calc', 'sm')} حاسبة التمويل</a>
          <button type="button" class="btn ghost sm" id="rec-reset">مسح</button>
        </div>
      </div>

      <div class="form-grid two">
        <div class="field"><label>ربط بعميل مسجل (اختياري)</label>
          <select class="input" id="r-contact">
            <option value="">— بدون ربط —</option>
            ${clients.map((c) => `<option value="${c.id}" data-name="${esc(c.company || c.name)}" data-phone="${esc(c.phone || '')}" ${pre && pre.id === c.id ? 'selected' : ''}>${esc(c.name)}${c.company ? ' · ' + esc(c.company) : ''}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>اسم المنشأة</label><input class="input" id="r-name" value="${esc(pre ? (pre.company || pre.name) : '')}" placeholder="مؤسسة / شركة…"></div>
      </div>

      <div class="field"><label>الكيان القانوني للمنشأة</label>
        <div class="seg" id="r-etype">
          <button type="button" data-v="establishment" class="on">مؤسسة فردية</button>
          <button type="button" data-v="single_person_company">شركة شخص واحد</button>
          <button type="button" data-v="multi_partner_company">شركة (أكثر من شريك)</button>
        </div>
      </div>

      <div class="form-grid two">
        <div class="field"><label>ملكية المنشأة</label>
          <div class="seg" id="r-own">
            <button type="button" data-v="saudi" class="on">سعودية</button>
            <button type="button" data-v="foreign">استثمار أجنبي</button>
          </div>
        </div>
        <div class="field"><label>عمر المنشأة (بالأشهر)</label>
          <input class="input ltr" id="r-age" type="number" min="0" max="600" placeholder="مثلاً: 24" value="24">
          <div class="chips" style="margin-top:4px">
            <button type="button" class="chip" data-age="12">سنة (12)</button>
            <button type="button" class="chip" data-age="24">سنتان (24)</button>
            <button type="button" class="chip" data-age="36">3 سنوات (36)</button>
          </div>
        </div>
      </div>

      <div class="form-grid two">
        <div class="field"><label>الإيرادات السنوية (ريال)</label>
          <input class="input ltr" id="r-rev" type="number" min="0" step="100000" placeholder="مثلاً: 3000000">
          <div class="chips" style="margin-top:4px">
            <button type="button" class="chip" data-rev="2000000">2 مليون</button>
            <button type="button" class="chip" data-rev="3000000">3 مليون</button>
            <button type="button" class="chip" data-rev="6000000">6 مليون</button>
            <button type="button" class="chip" data-rev="15000000">15 مليون</button>
          </div>
        </div>
        <div class="field"><label>مبلغ التمويل المطلوب (اختياري لحساب القسط)</label>
          <input class="input ltr" id="r-amt" type="number" min="0" step="50000" placeholder="مثلاً: 500000">
        </div>
      </div>

      <hr class="divider">
      <div class="toggle-row">
        <div><div class="t">تمتلك نقاط بيع (POS)؟</div><div class="d">أجهزة مدى / مبيعات شبكة</div></div>
        <label class="switch"><input type="checkbox" id="r-pos" checked><span></span></label>
      </div>
      <div id="r-pos-extra" class="stack" style="gap:10px;padding:8px 12px;background:var(--silver-50);border-radius:12px">
        <div class="field"><label>هل يوجد تمويل نقاط بيع قائم؟</label>
          <div class="seg" id="r-posf">
            <button type="button" data-v="none" class="on">لا يوجد</button>
            <button type="button" data-v="rajhi">نعم — من الراجحي</button>
            <button type="button" data-v="other">نعم — جهة أخرى</button>
          </div>
        </div>
        <div class="toggle-row hidden" id="r-subcr-wrap" style="padding:4px 0">
          <div><div class="t">هل يوجد سجل فرعي لم يُموَّل؟</div><div class="d">يفتح أهلية شركة التنمية رغم وجود تمويل نقاط قائم</div></div>
          <label class="switch"><input type="checkbox" id="r-subcr"><span></span></label>
        </div>
      </div>

      <div class="form-grid two">
        <div class="field"><label>عدد الإقرارات الضريبية المتوفرة</label>
          <input class="input ltr" id="r-tax" type="number" min="0" max="40" value="4" placeholder="مثلاً: 4 أو 8">
        </div>
        <div class="field"><label>المديونية القائمة حالياً (ريال)</label>
          <input class="input ltr" id="r-debt" type="number" min="0" step="50000" placeholder="0 إذا لا يوجد">
        </div>
      </div>

      <div>
        <div class="toggle-row">
          <div><div class="t">تتوفر إقرارات + إشعارات سداد آخر 24 شهراً؟</div><div class="d">مطلوبة لتمويل الإقرارات (الراجحي وإمكان)</div></div>
          <label class="switch"><input type="checkbox" id="r-24m"><span></span></label>
        </div>
        <div class="toggle-row">
          <div><div class="t">حساب المنشأة البنكي لدى مصرف الراجحي؟</div><div class="d">شرط تمويل الإقرارات لدى الراجحي</div></div>
          <label class="switch"><input type="checkbox" id="r-rajhi"><span></span></label>
        </div>
        <div class="toggle-row">
          <div><div class="t">تتوفر قوائم مالية (معتمدة أو داخلية)؟</div><div class="d">تلزم لدى التنمية فقط إذا تجاوزت الإيرادات 12 مليون</div></div>
          <label class="switch"><input type="checkbox" id="r-fs"><span></span></label>
        </div>
        <div class="toggle-row">
          <div><div class="t">لديها فواتير مبيعات بالآجل أو مستخلصات مقاولات؟</div></div>
          <label class="switch"><input type="checkbox" id="r-inv"><span></span></label>
        </div>
        <div class="toggle-row hidden" id="r-assign-wrap" style="background:var(--silver-50);padding:10px 12px;border-radius:12px;margin:4px 0">
          <div><div class="t">يوافق على التنازل عن العقد لصالح التنمية؟</div><div class="d">الضمان المطلوب لتمويل الفواتير والمستخلصات</div></div>
          <label class="switch"><input type="checkbox" id="r-assign" checked><span></span></label>
        </div>
        <div class="toggle-row">
          <div><div class="t">هل يوجد عقار للرهن العقاري؟</div></div>
          <label class="switch"><input type="checkbox" id="r-prop"><span></span></label>
        </div>
        <div class="field hidden" id="r-rent-wrap" style="background:var(--silver-50);padding:10px 12px;border-radius:12px;margin-top:4px">
          <label>الإيجارات العقارية السنوية (ريال) — اختياري</label>
          <input class="input ltr" id="r-rent" type="number" min="0" step="10000" placeholder="مثلاً: 200000">
        </div>
      </div>

      <button class="btn lg block" type="submit" id="r-submit">${icon('compass')} ترشيح الجهات المناسبة الآن</button>
    </form>

    <div id="rec-out"></div>
  </div>`;

  let ownership = 'saudi';
  let entityType = 'establishment';
  let posFinancing = 'none';
  $$('#r-etype button', el).forEach((b) => { b.onclick = () => { entityType = b.dataset.v; $$('#r-etype button', el).forEach((x) => x.classList.toggle('on', x === b)); }; });
  $$('#r-own button', el).forEach((b) => { b.onclick = () => { ownership = b.dataset.v; $$('#r-own button', el).forEach((x) => x.classList.toggle('on', x === b)); }; });
  $$('#r-posf button', el).forEach((b) => {
    b.onclick = () => {
      posFinancing = b.dataset.v;
      $$('#r-posf button', el).forEach((x) => x.classList.toggle('on', x === b));
      $('#r-subcr-wrap', el).classList.toggle('hidden', posFinancing === 'none');
    };
  });
  $$('[data-age]', el).forEach((b) => { b.onclick = () => { $('#r-age', el).value = b.dataset.age; }; });
  $$('[data-rev]', el).forEach((b) => { b.onclick = () => { $('#r-rev', el).value = b.dataset.rev; }; });
  $('#r-pos', el).onchange = (e) => { $('#r-pos-extra', el).classList.toggle('hidden', !e.target.checked); };
  $('#r-inv', el).onchange = (e) => { $('#r-assign-wrap', el).classList.toggle('hidden', !e.target.checked); };
  $('#r-prop', el).onchange = (e) => { $('#r-rent-wrap', el).classList.toggle('hidden', !e.target.checked); };
  $('#r-contact', el).onchange = (e) => {
    const opt = e.target.selectedOptions[0];
    if (opt?.dataset.name && !$('#r-name', el).value) $('#r-name', el).value = opt.dataset.name;
  };
  $('#rec-reset', el).onclick = () => renderRecommend(el);

  $('#rec-form', el).onsubmit = async (e) => {
    e.preventDefault();
    const input = {
      name: $('#r-name', el).value, ownership, entityType, ageMonths: $('#r-age', el).value,
      annualRevenue: $('#r-rev', el).value, requestedAmount: $('#r-amt', el).value,
      hasPOS: $('#r-pos', el).checked, posFinancing: $('#r-pos', el).checked ? posFinancing : 'none',
      hasUnfundedSubCR: $('#r-subcr', el).checked, taxReturnsCount: $('#r-tax', el).value,
      existingDebt: $('#r-debt', el).value, has24mReturns: $('#r-24m', el).checked,
      rajhiAccount: $('#r-rajhi', el).checked, hasFinancialStatements: $('#r-fs', el).checked,
      hasDeferredInvoices: $('#r-inv', el).checked, acceptsContractAssignment: $('#r-assign', el).checked,
      hasProperty: $('#r-prop', el).checked, annualRent: $('#r-rent', el).value,
    };
    const contactId = $('#r-contact', el).value || null;
    const contactPhone = $('#r-contact', el).selectedOptions[0]?.dataset.phone || '';
    try {
      const res = await api('/recommend', { method: 'POST', body: { input, contact_id: contactId } });
      renderResults($('#rec-out', el), res, contactId, contactPhone);
      $('#rec-out', el).scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { fail(err); }
  };
}

function buildOfferText(res) {
  const ok = res.results.filter((r) => r.status !== 'ineligible').slice(0, 3);
  const lines = [`عرض ترشيح تمويلي — ${res.input.name || 'منشأتكم'}`, 'من جنان برو للاستشارات التمويلية:', ''];
  ok.forEach((r, i) => {
    lines.push(`${i + 1}) ${r.entity} — ${r.product}`);
    lines.push(`   • الفائدة: ${r.rateText}${r.termMonths ? ` | المدة: ${r.termMonths} شهراً` : ''}`);
    if (r.estimate) lines.push(`   • قسط شهري تقريبي (${n(r.estimate.financed)} ر.س): ${money(r.estimate.monthly)}`);
    if (r.warns.length) lines.push(`   • ملاحظة: ${r.warns[0]}`);
  });
  lines.push('', 'يسعدنا البدء معكم فور تزويدنا بالمستندات المطلوبة.');
  return lines.join('\n');
}

function renderResults(box, res, contactId, contactPhone) {
  const eligible = res.results.filter((r) => r.status !== 'ineligible');
  const offerText = eligible.length ? buildOfferText(res) : '';

  box.innerHTML = `<div class="stack">
    ${res.best ? `<section class="best">
      <div class="label">الترشيح الأفضل · ${res.best.status === 'eligible' ? 'مؤهل بالكامل' : 'مؤهل بشروط'}</div>
      <h2>${esc(res.best.entity)} — ${esc(res.best.product)}</h2>
      <div class="facts">
        <div><span>الفائدة / الرسوم</span><b>${esc(res.best.rateText)}</b></div>
        <div><span>المدة</span><b>${res.best.termMonths ? res.best.termMonths + ' شهراً' : 'حسب التقييم'}</b></div>
        <div><span>${res.best.estimate ? 'قسط تقديري' : 'السقف'}</span><b>${res.best.estimate ? money(res.best.estimate.monthly) : (res.best.maxAmount ? 'حتى 1 مليون' : 'حسب الإيراد')}</b></div>
      </div>
      <div class="row wrap" style="margin-top:14px">
        <button class="btn chrome sm" id="ro-copy">${icon('copy', 'sm')} نسخ ملخص العرض</button>
        ${eligible.length ? `<button class="btn sm" id="ro-compare-pdf" style="background:rgba(255,255,255,.18);box-shadow:none">${icon('file', 'sm')} بطاقة مقارنة للعميل (PDF / طباعة)</button>` : ''}
        ${contactPhone ? `<a class="btn ok sm" target="_blank" rel="noopener" id="ro-wa" href="${waLink(contactPhone, offerText)}">${icon('wa', 'sm')} إرسال عبر واتساب</a>` : ''}
        ${contactId ? `<button class="btn sm" id="ro-log" style="background:rgba(255,255,255,.15);box-shadow:none">${icon('send', 'sm')} تسجيل كعرض مرسل للعميل</button>` : ''}
      </div>
    </section>` : `<section class="card"><div class="banner">${icon('alert')}<span>لا توجد جهة مطابقة حالياً — راجع أسباب عدم الأهلية أدناه لمعرفة ما ينقص العميل.</span></div></section>`}

    <section class="card">
      <div class="card-h"><h3>${icon('bulb')} توجيهات المرشد لك في هذه الصفقة</h3></div>
      <div class="stack" style="gap:6px">
        ${res.advice.map((a) => `<div class="cond hn">${icon('spark', 'sm')}<span>${esc(a)}</span></div>`).join('')}
      </div>
    </section>

    <div class="section-title">جميع الجهات (${eligible.length} مناسبة من ${res.results.length})</div>
    ${res.results.map((r, i) => `
      <div class="result ${r.status} ${i < 2 && r.status !== 'ineligible' ? 'open' : ''}">
        <div class="rh">
          <div class="rank">${r.status === 'eligible' ? icon('check', 'sm') : r.status === 'conditional' ? icon('alert', 'sm') : icon('x', 'sm')}</div>
          <div class="grow">
            <div class="row wrap" style="gap:6px">
              <strong>${esc(r.entity)}</strong>
              <span class="small muted">— ${esc(r.product)}</span>
              ${r.nearMiss ? '<span class="badge warn">قريب جداً (شرط واحد)</span>' : ''}
            </div>
            <div class="meta">
              <span>الفائدة: <b>${esc(r.rateText)}</b></span>
              ${r.termMonths ? `<span>المدة: <b>${r.termMonths} ش</b></span>` : ''}
              ${r.maxAmount ? `<span>السقف: <b>1,000,000 ر.س</b></span>` : ''}
            </div>
          </div>
          <span class="badge ${r.status === 'eligible' ? 'ok' : r.status === 'conditional' ? 'warn' : ''}">${r.status === 'eligible' ? 'مؤهل' : r.status === 'conditional' ? 'بشروط' : 'غير مؤهل'}</span>
        </div>
        <div class="rb">
          ${r.estimate ? `<div class="est">
            <b>حسبة تقريبية لمبلغ ${money(r.estimate.financed)}:</b>
            القسط الشهري ≈ <b>${money(r.estimate.monthly)}</b> · إجمالي الأرباح ≈ ${money(r.estimate.profit)}${r.estimate.fee ? ` · رسوم إدارية ${money(r.estimate.fee)}` : ''}${r.estimate.capped ? ' (تم السقف عند 1 مليون)' : ''}
          </div>` : ''}
          <div style="margin-top:8px">
            ${r.fails.map((f) => `<div class="cond no">${icon('x', 'sm')}<span>${esc(f)}</span></div>`).join('')}
            ${r.warns.map((w) => `<div class="cond wn">${icon('alert', 'sm')}<span>${esc(w)}</span></div>`).join('')}
            ${r.hints.map((h) => `<div class="cond hn">${icon('bulb', 'sm')}<span>${esc(h)}</span></div>`).join('')}
            ${r.passes.map((p) => `<div class="cond ok">${icon('check', 'sm')}<span>${esc(p)}</span></div>`).join('')}
          </div>
          <hr class="divider">
          <div class="spread" style="margin-bottom:6px">
            <b class="small">المستندات المطلوبة (${r.docs.length}):</b>
            <button type="button" class="btn outline sm" data-copy-docs="${i}">${icon('copy', 'sm')} نسخ المستندات للعميل</button>
          </div>
          <ol class="xs" style="margin:0;padding-inline-start:18px;color:var(--ink-2);line-height:1.9">
            ${r.docs.map((doc) => `<li>${esc(doc)}</li>`).join('')}
          </ol>
        </div>
      </div>`).join('')}
  </div>`;

  $$('.result .rh', box).forEach((h) => { h.onclick = () => h.parentElement.classList.toggle('open'); });
  $$('[data-copy-docs]', box).forEach((b) => {
    b.onclick = () => {
      const r = res.results[Number(b.dataset.copyDocs)];
      const txt = `المستندات المطلوبة للتقديم لدى ${r.entity} (${r.product}):\n` + r.docs.map((d, idx) => `${idx + 1}. ${d}`).join('\n');
      copyText(txt);
    };
  });
  if ($('#ro-copy', box)) $('#ro-copy', box).onclick = () => copyText(offerText);
  if ($('#ro-compare-pdf', box)) {
    $('#ro-compare-pdf', box).onclick = () => {
      const top = eligible.slice(0, 3);
      const waveSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 148" width="800" height="148" preserveAspectRatio="none">' +
        '<path d="M0,126 C245,172 495,12 800,32 L800,52 C495,30 245,180 0,132 Z" fill="#8c96a0"/>' +
        '<path d="M0,132 C260,180 510,34 800,52 L800,78 C510,56 260,188 0,136 Z" fill="#0d478a"/>' +
        '</svg>',
      );
      const w = window.open('', '_blank', 'width=880,height=980');
      if (!w) return toast('اسمح بالنوافذ المنبثقة للطباعة', 'err');
      w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>مقارنة عروض التمويل — جنان برو</title>
        <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap" rel="stylesheet">
        <style>
          *{box-sizing:border-box;-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important}
          html,body{margin:0;padding:0;background:#fff;font-family:'IBM Plex Sans Arabic',Tahoma,sans-serif;color:#0f172a;line-height:1.8}
          @page{size:A4 portrait;margin:0}
          table{width:100%;border-collapse:collapse;margin:18px 0;font-size:14px}
          th{background:#0d478a;color:#fff;padding:10px;border:1px solid #cbd5e1;text-align:right}
          td{padding:10px;border:1px solid #cbd5e1}
        </style></head>
        <body>
          <div style="position:relative;width:794px;min-height:1122px;display:flex;flex-direction:column;overflow:hidden;background:#fff">
            <div style="position:relative;height:148px;width:100%;flex-shrink:0">
              <img src="${waveSvg}" alt="" style="position:absolute;inset:0;width:100%;height:148px;display:block">
              <img src="/logo.png" alt="جنان برو" style="position:absolute;left:28px;top:12px;height:82px;object-fit:contain">
            </div>
            <img src="/logo.png" alt="" style="position:absolute;top:52%;left:50%;transform:translate(-50%,-50%);width:380px;opacity:0.075;pointer-events:none">
            <div style="position:relative;z-index:1;padding:10px 42px 24px;flex:1">
              <h2 style="margin:0 0 6px;color:#0d478a;text-align:center">مقارنة أفضل العروض التمويلية المرشحة</h2>
              <div style="color:#475569;font-size:13.5px;text-align:center;margin-bottom:16px">للمنشأة: <b>${esc(res.input.name || 'منشأتكم الكريمة')}</b></div>
              <table>
                <thead><tr><th>#</th><th>الجهة التمويلية</th><th>المنتج</th><th>الفائدة / الرسوم</th><th>المدة</th><th>القسط التقريبي</th><th>الأهلية</th></tr></thead>
                <tbody>${top.map((r, i) => `<tr style="background:${i % 2 === 1 ? '#f8fafc' : '#ffffff'}">
                  <td><b>${i + 1}</b></td>
                  <td><b>${esc(r.entity)}</b></td>
                  <td>${esc(r.product)}</td>
                  <td>${esc(r.rateText)}</td>
                  <td>${r.termMonths ? `${r.termMonths} شهراً` : 'حسب التقييم'}</td>
                  <td><b>${r.estimate ? esc(money(r.estimate.monthly)) : 'حسب المبلغ'}</b></td>
                  <td>${r.status === 'eligible' ? 'مؤهل بالكامل ✓' : 'مؤهل بشروط'}</td>
                </tr>`).join('')}</tbody>
              </table>
              <p style="font-size:13px;color:#475569">* الأرقام والأقساط تقريبية وتخضع للتقييم النهائي من الجهة التمويلية بعد استكمال المستندات.</p>
            </div>
            <div style="position:relative;z-index:1;margin:0 34px 22px;padding-top:10px;border-top:2px solid #0d478a;text-align:center;font-size:12px;font-weight:700;color:#0d478a">
              جنان برو &nbsp;|&nbsp; الرقم الوطني الموحد: 7055290048 &nbsp;|&nbsp; العنوان: الرياض، طريق عمر بن الخطاب &nbsp;|&nbsp; الجوال: 0569202920
            </div>
          </div>
          <script>window.onload=()=>{const imgs=Array.from(document.images);Promise.all(imgs.map(im=>im.complete?Promise.resolve():new Promise(r=>{im.onload=r;im.onerror=r;}))).then(()=>setTimeout(()=>window.print(),300));};</script>
        </body></html>`);
      w.document.close();
    };
  }
  const logOffer = async () => {
    if (!contactId || !res.id) return;
    try { await api(`/recommendations/${res.id}/offer`, { method: 'POST', body: { contact_id: contactId } }); toast('تم تسجيل إرسال العرض وتحديث حالة العميل'); } catch (e) { fail(e); }
  };
  if ($('#ro-log', box)) $('#ro-log', box).onclick = logOffer;
  if ($('#ro-wa', box)) $('#ro-wa', box).onclick = () => { if (contactId) logOffer(); };
}
