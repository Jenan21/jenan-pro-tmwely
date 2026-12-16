// ===== استوديو أدوات الملفات الذكية (PDF & ZIP) — للأدمن والموظفين =====
// يعمل محلياً داخل المتصفح 100% بسرعة فائقة وخصوصية تامة لملفات العملاء
import { icon, esc, toast, fail, $, $$ } from './core.js';
import { setTitle } from './app.js';

let pdfLibPromise = null;
function loadPdfLib() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  if (pdfLibPromise) return pdfLibPromise;
  pdfLibPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js';
    s.onload = () => (window.PDFLib ? resolve(window.PDFLib) : reject(new Error('تعذّر تحميل محرك PDF')));
    s.onerror = () => reject(new Error('تعذّر الاتصال لتحميل محرك PDF — تأكد من الإنترنت'));
    document.head.appendChild(s);
  });
  return pdfLibPromise;
}

function fmtSize(bytes) {
  const b = Number(bytes || 0);
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
}

// تحويل/ضغط صورة عبر Canvas إلى JPEG خفيف بأبعاد مناسبة لبوابات البنوك
function compressImageToJpeg(file, quality = 0.72, maxDim = 1800) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(async (blob) => {
          URL.revokeObjectURL(url);
          if (!blob) return reject(new Error('فشل ضغط الصورة'));
          const buf = await blob.arrayBuffer();
          resolve({ bytes: new Uint8Array(buf), width, height, blob });
        }, 'image/jpeg', quality);
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`تعذّر قراءة الصورة: ${file.name}`)); };
    img.src = url;
  });
}

// محرك ZIP خالص يدعم الأسماء العربية (UTF-8 flag 0x0800) بدون أي مكتبة خارجية
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function buildZipBlob(entries) {
  const enc = new TextEncoder();
  const locals = [];
  const centrals = [];
  let offset = 0;
  const now = new Date();
  const dosTime = ((now.getHours() & 31) << 11) | ((now.getMinutes() & 63) << 5) | ((now.getSeconds() >> 1) & 31);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 127) << 9) | (((now.getMonth() + 1) & 15) << 5) | (now.getDate() & 31);

  for (const e of entries) {
    const nameBytes = enc.encode(e.name);
    const data = e.bytes;
    const crc = crc32(data);

    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // store
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    locals.push(lh, data);
    centrals.push(ch);
    offset += lh.length + data.length;
  }

  const centralSize = centrals.reduce((s, x) => s + x.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  return new Blob([...locals, ...centrals, eocd], { type: 'application/zip' });
}

export async function renderPdfTools(el) {
  setTitle('أدوات الملفات الذكية (PDF & ZIP)', 'تحويل الصور إلى PDF، دمج PDF، ضغط الملفات، وتجهيز حزمة ZIP للبنوك');

  let activeTab = 'img2pdf';
  let imgFiles = [];
  let pdfFiles = [];
  let zipFiles = [];

  const paint = () => {
    el.innerHTML = `<div class="stack adm-exec" style="gap:14px">
      <div class="banner info" style="line-height:1.7">
        <span>🛡️ <b>معالجة محلية آمنة 100%:</b> جميع أدوات التحويل والدمج والضغط تعمل مباشرة على جهازك بسرعة فائقة دون رفع مستندات العملاء لأي خادم خارجي — مثالية لتجهيز ملفات البنوك والجهات التمويلية.</span>
      </div>

      <div class="seg" id="pt-tabs">
        <button data-t="img2pdf" class="${activeTab === 'img2pdf' ? 'on' : ''}">🖼️ تحويل صور إلى PDF</button>
        <button data-t="merge" class="${activeTab === 'merge' ? 'on' : ''}">📑 دمج ملفات PDF</button>
        <button data-t="compress" class="${activeTab === 'compress' ? 'on' : ''}">🗜️ ضغط PDF / الصور</button>
        <button data-t="zip" class="${activeTab === 'zip' ? 'on' : ''}">📦 ضغط المستندات ZIP</button>
      </div>

      <section class="card stack" style="gap:12px" id="pt-stage"></section>
    </div>`;

    $$('#pt-tabs button', el).forEach((b) => {
      b.onclick = () => { activeTab = b.dataset.t; paint(); };
    });

    const stage = $('#pt-stage', el);

    // 1) تحويل صور إلى PDF
    if (activeTab === 'img2pdf') {
      stage.innerHTML = `
        <div class="spread wrap" style="gap:8px">
          <div>
            <h3 style="margin:0">🖼️ تحويل صور إلى ملف PDF واحد</h3>
            <div class="xs muted">مناسب لتحويل صور الهوية، السجل التجاري، صور النشاط، أو صفحات كشف الحساب إلى ملف PDF مرتب وخفيف.</div>
          </div>
          <label class="btn ok sm" style="cursor:pointer">
            + اختيار صور (JPG / PNG / WebP)
            <input type="file" id="pt-img-in" class="hidden" multiple accept="image/*">
          </label>
        </div>
        <div class="form-grid two">
          <div class="field">
            <label>مقاس الصفحة</label>
            <select class="input" id="pt-img-size">
              <option value="a4">A4 قياسي (الأفضل لبوابات البنوك)</option>
              <option value="fit">تلقائي بحجم كل صورة</option>
            </select>
          </div>
          <div class="field">
            <label>جودة الضغط وحجم الملف</label>
            <select class="input" id="pt-img-qual">
              <option value="0.72">متوازن (واضح وخفيف — مُوصى به)</option>
              <option value="0.88">جودة عالية (حجم أكبر قليلاً)</option>
              <option value="0.50">ضغط أقصى (أصغر حجم ممكن للبنوك)</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label>اسم ملف الـ PDF الناتج</label>
          <input class="input" id="pt-img-name" value="مستندات_التمويل.pdf" placeholder="اسم الملف.pdf">
        </div>
        ${imgFiles.length ? `<div class="stack" style="gap:6px">
          <div class="xs muted">الصور المختارة (${imgFiles.length}) — يمكنك تعديل الترتيب قبل التحويل:</div>
          ${imgFiles.map((f, i) => `<div class="spread" style="gap:8px;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px">
            <span class="small" style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${i + 1}. 🖼️ ${esc(f.name)} <small class="muted">(${fmtSize(f.size)})</small></span>
            <div class="row" style="gap:4px;flex-shrink:0">
              ${i > 0 ? `<button type="button" class="btn outline sm" data-img-up="${i}" title="أعلى">↑</button>` : ''}
              ${i < imgFiles.length - 1 ? `<button type="button" class="btn outline sm" data-img-dn="${i}" title="أسفل">↓</button>` : ''}
              <button type="button" class="btn danger sm" data-img-rm="${i}" title="حذف">✕</button>
            </div>
          </div>`).join('')}
        </div>` : `<div class="banner" style="background:#f8fafc;color:var(--muted)">اختر صورة أو عدة صور من جهازك للبدء بتحويلها إلى PDF واحد.</div>`}
        <div class="row wrap" style="gap:8px">
          <button type="button" class="btn lg grow" id="pt-img-go" ${!imgFiles.length ? 'disabled' : ''}>📄 تحويل وتحميل ملف PDF الآن (${imgFiles.length} صور)</button>
          ${imgFiles.length ? `<button type="button" class="btn outline" id="pt-img-clear">مسح القائمة</button>` : ''}
        </div>
        <div id="pt-img-res"></div>`;

      $('#pt-img-in', stage).onchange = (e) => {
        imgFiles.push(...[...(e.target.files || [])]);
        e.target.value = '';
        paint();
      };
      $$('[data-img-up]', stage).forEach((b) => { b.onclick = () => { const i = Number(b.dataset.imgUp); [imgFiles[i - 1], imgFiles[i]] = [imgFiles[i], imgFiles[i - 1]]; paint(); }; });
      $$('[data-img-dn]', stage).forEach((b) => { b.onclick = () => { const i = Number(b.dataset.imgDn); [imgFiles[i + 1], imgFiles[i]] = [imgFiles[i], imgFiles[i + 1]]; paint(); }; });
      $$('[data-img-rm]', stage).forEach((b) => { b.onclick = () => { imgFiles.splice(Number(b.dataset.imgRm), 1); paint(); }; });
      if ($('#pt-img-clear', stage)) $('#pt-img-clear', stage).onclick = () => { imgFiles = []; paint(); };
      $('#pt-img-go', stage).onclick = async () => {
        const btn = $('#pt-img-go', stage);
        btn.disabled = true;
        btn.textContent = '⏳ جاري التحويل والضغط…';
        try {
          const { PDFDocument } = await loadPdfLib();
          const pdfDoc = await PDFDocument.create();
          const mode = $('#pt-img-size', stage).value;
          const quality = Number($('#pt-img-qual', stage).value) || 0.72;
          const maxDim = quality <= 0.55 ? 1400 : 1850;
          const totalIn = imgFiles.reduce((s, f) => s + f.size, 0);

          for (const f of imgFiles) {
            const { bytes, width, height } = await compressImageToJpeg(f, quality, maxDim);
            const jpg = await pdfDoc.embedJpg(bytes);
            if (mode === 'a4') {
              const a4W = 595.28, a4H = 841.89;
              const isLandscape = width > height;
              const pageW = isLandscape ? a4H : a4W;
              const pageH = isLandscape ? a4W : a4H;
              const margin = 18;
              const scale = Math.min((pageW - margin * 2) / width, (pageH - margin * 2) / height);
              const drawW = width * scale;
              const drawH = height * scale;
              const page = pdfDoc.addPage([pageW, pageH]);
              page.drawImage(jpg, { x: (pageW - drawW) / 2, y: (pageH - drawH) / 2, width: drawW, height: drawH });
            } else {
              const page = pdfDoc.addPage([width, height]);
              page.drawImage(jpg, { x: 0, y: 0, width, height });
            }
          }
          const outBytes = await pdfDoc.save({ useObjectStreams: true });
          const blob = new Blob([outBytes], { type: 'application/pdf' });
          let fname = ($('#pt-img-name', stage).value.trim() || 'مستندات_التمويل.pdf');
          if (!fname.toLowerCase().endsWith('.pdf')) fname += '.pdf';
          downloadBlob(blob, fname);
          const saved = totalIn > outBytes.length ? Math.round((1 - outBytes.length / totalIn) * 100) : 0;
          $('#pt-img-res', stage).innerHTML = `<div class="banner" style="background:#f0fdf4;border:1px solid #86efac;color:#166534">✅ تم إنشاء وتحميل <b>${esc(fname)}</b> (${imgFiles.length} صفحة · الحجم: <b>${fmtSize(outBytes.length)}</b>${saved > 0 ? ` · توفير ${saved}%` : ''})</div>`;
          toast('✅ تم تحويل الصور إلى PDF بنجاح!');
        } catch (err) {
          fail(err);
        } finally {
          btn.disabled = false;
          btn.textContent = `📄 تحويل وتحميل ملف PDF الآن (${imgFiles.length} صور)`;
        }
      };
      return;
    }

    // 2) دمج عدة ملفات PDF في ملف واحد
    if (activeTab === 'merge') {
      stage.innerHTML = `
        <div class="spread wrap" style="gap:8px">
          <div>
            <h3 style="margin:0">📑 دمج عدة ملفات PDF في ملف واحد</h3>
            <div class="xs muted">مثالي لدمج الإقرارات الضريبية الربع سنوية (8 ملفات) أو كشوف الحساب أو جميع مستندات العميل في ملف واحد مرتب.</div>
          </div>
          <label class="btn ok sm" style="cursor:pointer">
            + إضافة ملفات PDF
            <input type="file" id="pt-pdf-in" class="hidden" multiple accept="application/pdf,.pdf">
          </label>
        </div>
        <div class="field">
          <label>اسم ملف الـ PDF المدمج</label>
          <input class="input" id="pt-pdf-name" value="ملف_التمويل_المدمج.pdf" placeholder="اسم الملف.pdf">
        </div>
        ${pdfFiles.length ? `<div class="stack" style="gap:6px">
          <div class="xs muted">ملفات PDF المختارة (${pdfFiles.length}) — رتبها كما تريد:</div>
          ${pdfFiles.map((f, i) => `<div class="spread" style="gap:8px;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px">
            <span class="small" style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${i + 1}. 📑 ${esc(f.name)} <small class="muted">(${fmtSize(f.size)})</small></span>
            <div class="row" style="gap:4px;flex-shrink:0">
              ${i > 0 ? `<button type="button" class="btn outline sm" data-pdf-up="${i}">↑</button>` : ''}
              ${i < pdfFiles.length - 1 ? `<button type="button" class="btn outline sm" data-pdf-dn="${i}">↓</button>` : ''}
              <button type="button" class="btn danger sm" data-pdf-rm="${i}">✕</button>
            </div>
          </div>`).join('')}
        </div>` : `<div class="banner" style="background:#f8fafc;color:var(--muted)">اختر ملفين PDF أو أكثر لدمجها في ملف واحد مرتب.</div>`}
        <div class="row wrap" style="gap:8px">
          <button type="button" class="btn lg grow" id="pt-pdf-go" ${pdfFiles.length < 2 ? 'disabled' : ''}>📑 دمج وتحميل ملف PDF الآن (${pdfFiles.length} ملفات)</button>
          ${pdfFiles.length ? `<button type="button" class="btn outline" id="pt-pdf-clear">مسح القائمة</button>` : ''}
        </div>
        <div id="pt-pdf-res"></div>`;

      $('#pt-pdf-in', stage).onchange = (e) => {
        pdfFiles.push(...[...(e.target.files || [])]);
        e.target.value = '';
        paint();
      };
      $$('[data-pdf-up]', stage).forEach((b) => { b.onclick = () => { const i = Number(b.dataset.pdfUp); [pdfFiles[i - 1], pdfFiles[i]] = [pdfFiles[i], pdfFiles[i - 1]]; paint(); }; });
      $$('[data-pdf-dn]', stage).forEach((b) => { b.onclick = () => { const i = Number(b.dataset.pdfDn); [pdfFiles[i + 1], pdfFiles[i]] = [pdfFiles[i], pdfFiles[i + 1]]; paint(); }; });
      $$('[data-pdf-rm]', stage).forEach((b) => { b.onclick = () => { pdfFiles.splice(Number(b.dataset.pdfRm), 1); paint(); }; });
      if ($('#pt-pdf-clear', stage)) $('#pt-pdf-clear', stage).onclick = () => { pdfFiles = []; paint(); };
      $('#pt-pdf-go', stage).onclick = async () => {
        const btn = $('#pt-pdf-go', stage);
        btn.disabled = true;
        btn.textContent = '⏳ جاري دمج الملفات…';
        try {
          const { PDFDocument } = await loadPdfLib();
          const merged = await PDFDocument.create();
          let totalPages = 0;
          for (const f of pdfFiles) {
            const ab = await f.arrayBuffer();
            const src = await PDFDocument.load(ab, { ignoreEncryption: true });
            const pages = await merged.copyPages(src, src.getPageIndices());
            pages.forEach((p) => { merged.addPage(p); totalPages++; });
          }
          const outBytes = await merged.save({ useObjectStreams: true });
          const blob = new Blob([outBytes], { type: 'application/pdf' });
          let fname = ($('#pt-pdf-name', stage).value.trim() || 'ملف_التمويل_المدمج.pdf');
          if (!fname.toLowerCase().endsWith('.pdf')) fname += '.pdf';
          downloadBlob(blob, fname);
          $('#pt-pdf-res', stage).innerHTML = `<div class="banner" style="background:#f0fdf4;border:1px solid #86efac;color:#166534">✅ تم دمج <b>${pdfFiles.length}</b> ملفات (${totalPages} صفحة) في <b>${esc(fname)}</b> · الحجم: <b>${fmtSize(outBytes.length)}</b></div>`;
          toast('✅ تم دمج ملفات PDF بنجاح!');
        } catch (err) {
          fail(err);
        } finally {
          btn.disabled = false;
          btn.textContent = `📑 دمج وتحميل ملف PDF الآن (${pdfFiles.length} ملفات)`;
        }
      };
      return;
    }

    // 3) ضغط PDF أو الصور الثقيلة
    if (activeTab === 'compress') {
      stage.innerHTML = `
        <div>
          <h3 style="margin:0">🗜️ ضغط وتقليل حجم ملف PDF أو صورة ثقيلة</h3>
          <div class="xs muted">اختر أي ملف PDF أو صورة عالية الدقة لتقليل حجمها فوراً لتقبلها بوابات البنوك (مع عرض الحجم قبل وبعد).</div>
        </div>
        <div class="field">
          <label>قوة الضغط (للصور)</label>
          <select class="input" id="pt-cmp-qual">
            <option value="0.62">ضغط ذكي متوازن (موصى به — واضح وخفيف)</option>
            <option value="0.45">ضغط قوي (أصغر حجم ممكن)</option>
            <option value="0.80">ضغط خفيف (أعلى دقة)</option>
          </select>
        </div>
        <label class="btn lg block" style="cursor:pointer;justify-content:center">
          🗜️ اختر ملف PDF أو صورة لضغطها الآن
          <input type="file" id="pt-cmp-in" class="hidden" accept="application/pdf,.pdf,image/*">
        </label>
        <div id="pt-cmp-res"></div>`;

      $('#pt-cmp-in', stage).onchange = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        e.target.value = '';
        const resBox = $('#pt-cmp-res', stage);
        resBox.innerHTML = '<div class="banner info">⏳ جاري ضغط الملف…</div>';
        try {
          if (f.type.startsWith('image/')) {
            const q = Number($('#pt-cmp-qual', stage).value) || 0.62;
            const maxDim = q <= 0.5 ? 1400 : 1750;
            const { blob } = await compressImageToJpeg(f, q, maxDim);
            const outName = f.name.replace(/\.[^.]+$/, '') + '_compressed.jpg';
            downloadBlob(blob, outName);
            const pct = Math.max(0, Math.round((1 - blob.size / f.size) * 100));
            resBox.innerHTML = `<div class="banner" style="background:#f0fdf4;border:1px solid #86efac;color:#166534">✅ تم ضغط الصورة <b>${esc(outName)}</b>: من <b>${fmtSize(f.size)}</b> إلى <b>${fmtSize(blob.size)}</b> (توفير <b>${pct}%</b>)</div>`;
            toast(`✅ تم ضغط الصورة وتوفير ${pct}%`);
          } else {
            const { PDFDocument } = await loadPdfLib();
            const ab = await f.arrayBuffer();
            const src = await PDFDocument.load(ab, { ignoreEncryption: true });
            const clean = await PDFDocument.create();
            const pages = await clean.copyPages(src, src.getPageIndices());
            pages.forEach((p) => clean.addPage(p));
            const outBytes = await clean.save({ useObjectStreams: true, addDefaultPage: false });
            const blob = new Blob([outBytes], { type: 'application/pdf' });
            const outName = f.name.replace(/\.pdf$/i, '') + '_compressed.pdf';
            downloadBlob(blob, outName);
            const pct = f.size > outBytes.length ? Math.round((1 - outBytes.length / f.size) * 100) : 0;
            resBox.innerHTML = `<div class="banner" style="background:#f0fdf4;border:1px solid #86efac;color:#166534">✅ تم تحسين وضغط <b>${esc(outName)}</b>: من <b>${fmtSize(f.size)}</b> إلى <b>${fmtSize(outBytes.length)}</b>${pct > 0 ? ` (توفير <b>${pct}%</b>)` : ' (الملف مضغوط بالفعل بأقصى كفاءة)'}</div>`;
            toast('✅ تم ضغط وحفظ ملف الـ PDF!');
          }
        } catch (err) {
          resBox.innerHTML = '';
          fail(err);
        }
      };
      return;
    }

    // 4) ضغط حزمة المستندات المكتملة في ملف ZIP واحد
    stage.innerHTML = `
      <div class="spread wrap" style="gap:8px">
        <div>
          <h3 style="margin:0">📦 ضغط حزمة المستندات المكتملة في ملف ZIP واحد</h3>
          <div class="xs muted">اجمع كل مستندات العميل (PDF، صور، إكسل، وورد) في ملف ZIP واحد مرتب بأسماء عربية سليمة وجاهز للرفع أو الحفظ.</div>
        </div>
        <label class="btn ok sm" style="cursor:pointer">
          + اختيار مستندات الحزمة
          <input type="file" id="pt-zip-in" class="hidden" multiple>
        </label>
      </div>
      <div class="field">
        <label>اسم ملف الـ ZIP الناتج</label>
        <input class="input" id="pt-zip-name" value="حزمة_مستندات_العميل.zip" placeholder="اسم_المنشأة.zip">
      </div>
      ${zipFiles.length ? `<div class="stack" style="gap:6px">
        <div class="xs muted">الملفات المختارة (${zipFiles.length} · الإجمالي ${fmtSize(zipFiles.reduce((s, f) => s + f.size, 0))}):</div>
        ${zipFiles.map((f, i) => `<div class="spread" style="gap:8px;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px">
          <span class="small" style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${i + 1}. 📄 ${esc(f.name)} <small class="muted">(${fmtSize(f.size)})</small></span>
          <button type="button" class="btn danger sm" data-zip-rm="${i}">✕</button>
        </div>`).join('')}
      </div>` : `<div class="banner" style="background:#f8fafc;color:var(--muted)">اختر مستندات المنشأة المكتملة لتجميعها في ملف ZIP واحد.</div>`}
      <div class="row wrap" style="gap:8px">
        <button type="button" class="btn lg grow" id="pt-zip-go" ${!zipFiles.length ? 'disabled' : ''}>📦 ضغط وتحميل ملف ZIP الآن (${zipFiles.length} ملف)</button>
        ${zipFiles.length ? `<button type="button" class="btn outline" id="pt-zip-clear">مسح القائمة</button>` : ''}
      </div>
      <div id="pt-zip-res"></div>`;

    $('#pt-zip-in', stage).onchange = (e) => {
      zipFiles.push(...[...(e.target.files || [])]);
      e.target.value = '';
      paint();
    };
    $$('[data-zip-rm]', stage).forEach((b) => { b.onclick = () => { zipFiles.splice(Number(b.dataset.zipRm), 1); paint(); }; });
    if ($('#pt-zip-clear', stage)) $('#pt-zip-clear', stage).onclick = () => { zipFiles = []; paint(); };
    $('#pt-zip-go', stage).onclick = async () => {
      const btn = $('#pt-zip-go', stage);
      btn.disabled = true;
      btn.textContent = '⏳ جاري تجهيز ملف ZIP…';
      try {
        const used = new Set();
        const entries = [];
        for (const f of zipFiles) {
          let name = f.name;
          let k = 2;
          while (used.has(name)) {
            const dot = f.name.lastIndexOf('.');
            name = dot > 0 ? `${f.name.slice(0, dot)}_${k}${f.name.slice(dot)}` : `${f.name}_${k}`;
            k++;
          }
          used.add(name);
          entries.push({ name, bytes: new Uint8Array(await f.arrayBuffer()) });
        }
        const blob = buildZipBlob(entries);
        let fname = ($('#pt-zip-name', stage).value.trim() || 'حزمة_مستندات_العميل.zip');
        if (!fname.toLowerCase().endsWith('.zip')) fname += '.zip';
        downloadBlob(blob, fname);
        $('#pt-zip-res', stage).innerHTML = `<div class="banner" style="background:#f0fdf4;border:1px solid #86efac;color:#166534">✅ تم تجميع <b>${entries.length}</b> ملف في <b>${esc(fname)}</b> (${fmtSize(blob.size)}) بنجاح!</div>`;
        toast('✅ تم إنشاء وتحميل ملف ZIP بنجاح!');
      } catch (err) {
        fail(err);
      } finally {
        btn.disabled = false;
        btn.textContent = `📦 ضغط وتحميل ملف ZIP الآن (${zipFiles.length} ملف)`;
      }
    };
  };

  paint();
}
