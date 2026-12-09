'use strict';
/** المرشد الذكي: يحسب التنبيهات والإحصاءات والنصائح لكل موظف */
const { q, getSettings } = require('./db');
const F = require('./financing');

const TYPE_LABEL = { client: 'العميل', broker: 'الوسيط', company: 'الجهة', other: '' };
const CLOSED = ['funded', 'rejected', 'lost', 'inactive'];

function tzDate(d = new Date(), tz = 'Asia/Riyadh') {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
function tzHour(d = new Date(), tz = 'Asia/Riyadh') {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hour12: false }).format(d)) % 24;
}
function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10);
}
/** فرق الأيام التقويمية بتوقيت المنشأة */
function daysBetween(fromIso, tz) {
  const a = new Date(tzDate(new Date(fromIso), tz) + 'T00:00:00Z');
  const b = new Date(tzDate(new Date(), tz) + 'T00:00:00Z');
  return Math.round((b - a) / 86400000);
}
/** بداية اليوم المحلي بصيغة UTC ISO (لاستعلامات اليوم) */
function dayStartIso(dateStr, tz) {
  // نحسب الإزاحة الحالية للمنطقة الزمنية
  const probe = new Date(dateStr + 'T12:00:00Z');
  const local = new Date(probe.toLocaleString('en-US', { timeZone: tz }));
  const utc = new Date(probe.toLocaleString('en-US', { timeZone: 'UTC' }));
  const offsetMs = local - utc;
  return new Date(new Date(dateStr + 'T00:00:00Z').getTime() - offsetMs).toISOString();
}
const plural = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`);
const daysText = (n) => plural(n, 'يوم واحد', 'يومين', 'أيام', 'يوماً');

function dayStats(userId, date, s) {
  const from = dayStartIso(date, s.timezone);
  const to = dayStartIso(addDays(date, 1), s.timezone);
  const rows = q.all('SELECT type, outcome, contact_id FROM interactions WHERE user_id = ? AND created_at >= ? AND created_at < ?', userId, from, to);
  const calls = rows.filter((r) => r.type === 'call').length;
  const touches = rows.length;
  const offers = rows.filter((r) => r.type === 'offer').length;
  const deals = rows.filter((r) => r.outcome === 'deal').length;
  const uniqueContacts = new Set(rows.map((r) => r.contact_id)).size;
  const newContacts = q.get('SELECT COUNT(*) n FROM contacts WHERE owner_id = ? AND created_at >= ? AND created_at < ?', userId, from, to).n;
  const tasks = q.get('SELECT COUNT(*) total, COALESCE(SUM(done),0) done FROM tasks WHERE user_id = ? AND date = ?', userId, date);
  const report = q.get('SELECT id FROM reports WHERE user_id = ? AND date = ?', userId, date);
  const recs = q.get('SELECT COUNT(*) n FROM recommendations WHERE user_id = ? AND created_at >= ? AND created_at < ?', userId, from, to).n;

  const target = Number(s.daily_call_target) || 15;
  const ncTarget = Number(s.daily_new_contacts_target) || 3;
  let score = 0;
  score += Math.min(40, (touches / target) * 40);
  score += Math.min(15, offers * 7.5);
  score += Math.min(15, (newContacts / ncTarget) * 15);
  score += tasks.total ? 10 * (tasks.done / tasks.total) : 0;
  score += tasks.total ? 5 : 0;
  score += report ? 10 : 0;
  score += Math.min(5, recs * 2.5);
  return {
    calls, touches, offers, deals, uniqueContacts, newContacts, recs,
    tasksTotal: tasks.total, tasksDone: tasks.done, reportDone: !!report,
    target, newContactsTarget: ncTarget, score: Math.round(Math.min(100, score)),
  };
}

function computeAlerts(userId, s = getSettings()) {
  const tz = s.timezone;
  const today = tzDate(new Date(), tz);
  const hour = tzHour(new Date(), tz);
  const alerts = [];
  const push = (level, text, extra = {}) => alerts.push({ level, text, ...extra });

  const contacts = q.all(`
    SELECT c.*,
      (SELECT COUNT(*) FROM interactions i WHERE i.contact_id = c.id AND i.type = 'offer') AS offers
    FROM contacts c WHERE c.owner_id = ? AND c.archived = 0`, userId);

  const repeatDays = Number(s.repeat_financing_days) || 90;
  const reengageDays = Number(s.reengage_unfunded_days) || 60;
  for (const c of contacts) {
    if (c.status === 'funded') {
      const fundedRef = c.funded_at || c.updated_at;
      if (fundedRef) {
        const fundedDays = daysBetween(fundedRef, tz);
        if (fundedDays >= repeatDays) {
          const estName = c.company || c.name;
          push('warn',
            `لقد مرّ ${daysText(fundedDays)} على استلام التمويل لـ ${estName} — لماذا لا تتواصل معه وتعرض عليه تمويلاً جديداً؟`,
            { contactId: c.id, contactName: c.name, company: c.company || null, contactType: c.type, phone: c.phone, days: fundedDays, kind: 'repeat_financing', priority: 1 });
        }
      }
      continue;
    }
    if (c.status === 'rejected' || c.status === 'lost') {
      const refClosed = c.last_contact_at || c.updated_at || c.created_at;
      const idleDays = daysBetween(refClosed, tz);
      if (idleDays >= reengageDays) {
        const estName = c.company || c.name;
        const reasonPart = c.incomplete_reason ? ` (السبب السابق: ${c.incomplete_reason})` : '';
        push('info',
          `لقد مرّ ${daysText(idleDays)} على ${estName} ولم تستلم تمويلاً${reasonPart} — لماذا لا تتواصل معها الآن؟ ربما زال العائق أو ارتفعت إيراداتها وتطلب تمويلاً جديداً!`,
          { contactId: c.id, contactName: c.name, company: c.company || null, reason: c.incomplete_reason || null, contactType: c.type, phone: c.phone, days: idleDays, kind: 'reengage_unfunded', priority: 2 });
      }
      continue;
    }
    if (CLOSED.includes(c.status)) continue;
    const label = TYPE_LABEL[c.type] || '';
    const who = `${label} ${c.name}`.trim();
    const ref = c.last_contact_at || c.created_at;
    const days = daysBetween(ref, tz);
    const base = { contactId: c.id, contactName: c.name, contactType: c.type, phone: c.phone, days };

    if (c.next_followup && c.next_followup <= today) {
      const late = Math.round((new Date(today) - new Date(c.next_followup)) / 86400000);
      push(late > 0 ? 'danger' : 'warn',
        late > 0 ? `موعد متابعة ${who} تأخر ${daysText(late)} — اتصل به الآن` : `لديك موعد متابعة اليوم مع ${who}`,
        { ...base, kind: 'followup', priority: late > 0 ? 1 : 2 });
      continue;
    }
    if (!c.last_contact_at) {
      if (days >= 1) push('danger', `أضفت ${who} منذ ${daysText(days)} ولم تتواصل معه حتى الآن`, { ...base, kind: 'never', priority: 1 });
      else push('info', `ابدأ أول تواصل مع ${who} اليوم — الانطباع الأول يصنع الصفقة`, { ...base, kind: 'new', priority: 4 });
      continue;
    }
    if (c.type === 'client') {
      if (c.status === 'interested' && !c.offers) {
        push('warn', `${who} مهتم ولم ترسل له عرضاً بعد — استخدم أداة الترشيح وأرسل العرض`, { ...base, kind: 'offer', priority: 2 });
        continue;
      }
      if (c.status === 'offer_sent' && days >= s.offer_followup_days) {
        push('danger', `أرسلت عرضاً إلى ${who} منذ ${daysText(days)} ولم تتابعه — العرض يبرد مع الوقت`, { ...base, kind: 'offer_followup', priority: 1 });
        continue;
      }
      if (c.status === 'docs' && days >= 2) {
        push('warn', `ذكّر ${who} باستكمال المستندات (آخر تواصل منذ ${daysText(days)})`, { ...base, kind: 'docs', priority: 2 });
        continue;
      }
      if (c.status === 'submitted' && days >= 3) {
        push('info', `ملف ${who} مرفوع للجهة منذ ${daysText(days)} — تابع مع الجهة وطمئن العميل`, { ...base, kind: 'submitted', priority: 3 });
        continue;
      }
    }
    const threshold = c.type === 'broker' ? s.broker_followup_days : c.type === 'client' ? s.client_followup_days : s.partner_followup_days;
    if (days >= threshold) {
      const lastDt = c.last_contact_at ? new Date(c.last_contact_at).toLocaleString('ar-SA', { timeZone: tz, day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : 'لم يُسجّل تواصل';
      const proofHint = s.require_contact_proof ? ' — وبمجرد تواصلك معه هاتفياً أو واتساب صوّر الشاشة وأرفقها هنا لإثبات التواصل.' : '';
      const msg = c.type === 'broker'
        ? `لقد مرّ ${daysText(days)} ولم تتصل على الوسيط ${c.name} (آخر تواصل: ${lastDt}) تسلّم عليه وتسأله عن المعاملات الجديدة${proofHint}`
        : c.type === 'client'
          ? `لقد مرّ ${daysText(days)} ولم تتواصل مع العميل ${c.name} (آخر تواصل: ${lastDt}) — تواصل معه الآن قبل أن يبرد الطلب${proofHint}`
          : `لقد مرّ ${daysText(days)} ولم تتواصل مع ${who} (آخر تواصل: ${lastDt})${proofHint}`;
      push(days >= threshold * 2 ? 'danger' : 'warn', msg, { ...base, kind: 'stale', priority: days >= threshold * 2 ? 1 : 2 });
    }
  }

  // تنبيهات يومية عامة
  const att = q.get('SELECT * FROM attendance WHERE user_id = ? AND date = ?', userId, today);
  const stats = dayStats(userId, today, s);
  if (!stats.tasksTotal) push('warn', 'لم تضع خطة يومك بعد — حدد 3 مهام على الأقل قبل أن تبدأ', { kind: 'plan', priority: 2, action: 'daily' });
  const yesterdayAtt = q.get('SELECT id FROM attendance WHERE user_id = ? AND date < ? ORDER BY date DESC LIMIT 1', userId, today);
  if (yesterdayAtt) {
    const last = q.get('SELECT date FROM attendance WHERE id = ?', yesterdayAtt.id).date;
    if (!q.get('SELECT id FROM reports WHERE user_id = ? AND date = ?', userId, last)) {
      push('warn', `لم تكتب تقرير يوم ${last} — ماذا أنجزت؟`, { kind: 'report', priority: 3, action: 'daily' });
    }
  }
  const endHour = Number(String(s.work_end || '17:00').split(':')[0]);
  if (att && att.check_in_at && !att.check_out_at && hour >= endHour - 1) {
    push('info', 'اقترب نهاية الدوام: اكتب تقرير اليوم وسجّل انصرافك', { kind: 'checkout', priority: 3, action: 'daily' });
  }
  if (hour >= 12 && stats.touches < stats.target) {
    push('info', `تواصلت ${stats.touches} مرة اليوم من هدف ${stats.target} — باقي ${stats.target - stats.touches}`, { kind: 'target', priority: 4 });
  }
  const brokers = contacts.filter((c) => c.type === 'broker' && !CLOSED.includes(c.status)).length;
  if (brokers < 5) push('info', `لديك ${brokers} وسطاء نشطين فقط — الهدف 10 وسطاء على الأقل لضمان تدفق العملاء`, { kind: 'network', priority: 5, action: 'contacts' });
  const lastClient = q.get("SELECT MAX(created_at) m FROM contacts WHERE owner_id = ? AND type = 'client'", userId).m;
  if (!lastClient || daysBetween(lastClient, tz) >= 5) {
    push('info', lastClient ? `لم تضف عميلاً جديداً منذ ${daysText(daysBetween(lastClient, tz))} — خصص ساعة اليوم لعملاء جدد` : 'لم تسجّل أي عميل بعد — ابدأ بإضافة عملائك', { kind: 'pipeline', priority: 5, action: 'contacts' });
  }

  alerts.sort((a, b) => (a.priority || 9) - (b.priority || 9) || (b.days || 0) - (a.days || 0));
  return { alerts, stats, today };
}

const TIPS = [
  { cat: 'المبيعات', text: 'ابدأ يومك بأصعب مكالمة. طاقتك في الصباح أعلى، والمكالمات المؤجلة تتراكم.' },
  { cat: 'المبيعات', text: 'لا تسأل العميل "هل تحتاج تمويل؟" بل اسأله: "ما الخطوة القادمة التي تريد تمويلها لتوسيع نشاطك؟"' },
  { cat: 'المبيعات', text: 'اعرض دائماً خيارين لا ثلاثة: الأقل تكلفة والأطول مدة. كثرة الخيارات تؤخر القرار.' },
  { cat: 'المبيعات', text: 'كل اعتراض هو طلب لمعلومة إضافية. "النسبة عالية" تعني: وضّح لي القسط الشهري مقارنة بالعائد.' },
  { cat: 'المبيعات', text: 'اختم كل مكالمة بموعد محدد: "أتصل بك الأحد الساعة 10 لنستكمل المستندات؟" ثم سجّله في التطبيق.' },
  { cat: 'المبيعات', text: 'المتابعة خلال 24-48 ساعة من إرسال العرض ترفع نسبة الإغلاق بشكل كبير. لا تنتظر العميل يتصل بك.' },
  { cat: 'المبيعات', text: 'اسأل عن نقاط البيع والإقرارات في أول دقيقتين — هذان السؤالان يحددان 70% من الجهات المناسبة.' },
  { cat: 'الوسطاء', text: 'الوسيط شريك لا مورد. اتصل به مرة كل 3 أيام حتى لو لم يكن لديه عميل — سؤال بسيط يبقيك في ذهنه.' },
  { cat: 'الوسطاء', text: 'أرسل للوسطاء ملخصاً أسبوعياً بالجهات وشروطها المحدثة. الوسيط الذي يفهم الشروط يرسل لك عملاء مؤهلين.' },
  { cat: 'الوسطاء', text: 'اشكر الوسيط علناً عند نجاح أي صفقة من طرفه وأخبره بالنتيجة فوراً — هذا يضاعف إحالاته.' },
  { cat: 'الوسطاء', text: 'صنّف وسطاءك: من أحال صفقة خلال 30 يوماً يستحق اتصالاً أسبوعياً وزيارة شهرية.' },
  { cat: 'التسويق', text: 'اطلب من كل عميل تم تمويله إحالة شخصين من معارفه أصحاب المنشآت. العميل الراضي أفضل مسوّق.' },
  { cat: 'التسويق', text: 'استخدم حالة الواتساب يومياً: معلومة تمويلية قصيرة أو قصة نجاح (بدون أسماء). الظهور المستمر يجلب الاستفسارات.' },
  { cat: 'التسويق', text: 'استهدف القطاعات التي تملك نقاط بيع بكثرة: المطاعم، الصيدليات، محلات التجزئة، المغاسل. هي الأسرع موافقة.' },
  { cat: 'التسويق', text: 'شركات المقاولات ذات المستخلصات مرشحة قوية لمنتج التنمية للفواتير — ابحث عنها في المناقصات والمشاريع القائمة.' },
  { cat: 'التسويق', text: 'زُر الغرف التجارية وفعاليات رواد الأعمال — اجمع 5 بطاقات أعمال في كل فعالية وسجّلها في التطبيق في نفس اليوم.' },
  { cat: 'المعرفة', text: 'عميل لديه تمويل نقاط من الراجحي؟ لا تقل له "لا يمكن". إمكان تقبله بسداد المديونية أو على الإقرارات.' },
  { cat: 'المعرفة', text: 'المنشأة الأجنبية عند الراجحي تحتاج 36 شهراً، بينما إمكان تقبلها من 24 شهراً. اعرف الفرق لتوجه بسرعة.' },
  { cat: 'المعرفة', text: 'منشأة عمرها سنة فقط؟ إمكان تقبل تمويل نقاط البيع للمنشأة السعودية من 12 شهراً (مؤسسة أو شركة شخص واحد)، والتنمية تقبل سعودية أو أجنبية من 12 شهراً (بشرط 4 إقرارات والإيراد المطلوب).' },
  { cat: 'المعرفة', text: 'المديونية القائمة تقتل الطلب عند الأولى وتأجير إذا تجاوزت 20% من الإيرادات. احسبها قبل الرفع لتوفر وقتك.' },
  { cat: 'المعرفة', text: 'العميل يملك عقاراً مؤجراً بـ 200 ألف سنوياً أو أكثر؟ الرهن العقاري يفتح له مبالغ أكبر من التمويلات العادية.' },
  { cat: 'الإنتاجية', text: 'قاعدة 10-3-1: عشر مكالمات تنتج ثلاثة مهتمين، وثلاثة مهتمين ينتجون صفقة. الأرقام تعمل لصالحك إن التزمت.' },
  { cat: 'الإنتاجية', text: 'سجّل كل مكالمة فور انتهائها — دقيقة الآن توفر عليك ساعة بحث وتمنع نسيان المتابعة.' },
  { cat: 'الإنتاجية', text: 'خصص ساعة "بلا مقاطعة" يومياً للمكالمات فقط: أغلق الإشعارات واتصل بقائمة المتابعة كاملة.' },
  { cat: 'الإنتاجية', text: 'نهاية كل يوم: اكتب 3 مهام للغد. ستبدأ يومك التالي بوضوح بدلاً من التفكير فيما يجب فعله.' },
  { cat: 'الإنتاجية', text: 'راجع العملاء "غير المؤهلين حالياً" كل شهر — عمر المنشأة يزيد والإيرادات تتغير، والعميل المرفوض اليوم قد يُقبل غداً.' },
  { cat: 'العميل', text: 'جهّز للعميل قائمة المستندات مكتوبة في رسالة واحدة واضحة. نقص المستندات أكبر سبب لتأخر الصفقات.' },
  { cat: 'العميل', text: 'تحدث بلغة الأرقام: "قسطك الشهري التقريبي كذا" أوضح للعميل من "النسبة 10%".' },
  { cat: 'العميل', text: 'اتصل بالعميل لتبلغه بكل تقدم في ملفه حتى لو بسيط. الصمت يجعله يبحث عن مكتب آخر.' },
  { cat: 'العميل', text: 'بعد التمويل بأسبوعين اتصل للاطمئنان فقط. هذه المكالمة تبني ولاءً وتأتي بإحالات وتمويلات مستقبلية.' },
];

const IDEAS = [
  { title: 'صمّم إعلاناً وأرسله لعملائك', text: 'لماذا لا تصمم إعلاناً مرتباً عن تمويل نقاط البيع (بدون قوائم مالية) وترسله لقائمة عملائك ووسطائك على الواتساب اليوم؟' },
  { title: 'أعلن على فيسبوك وقروبات الأعمال', text: 'لماذا لا تصمم إعلاناً جذاباً وتنشره في فيسبوك ومجموعات أصحاب المطاعم والمقاولين والتجار؟ إعلان واحد قد يجلب لك 5 عملاء جادين.' },
  { title: 'حالة الواتساب يومياً', text: 'لماذا لا تنشر في حالة الواتساب الآن بوستاً قصيراً عن تمويل المنشآت حتى مليون ريال بدون قوائم مالية؟ أغلب عملائك يشاهدون الحالة يومياً.' },
  { title: 'اتصال سلام على الوسطاء', text: 'لماذا لا تختار 3 وسطاء الآن وتسلّم عليهم وتسألهم: "هل عندكم معاملات جديدة هذا الأسبوع نخلصها لكم؟" — السؤال البسيط يحرك السوق.' },
  { title: 'فيديو قصير على سناب وتيك توك', text: 'لماذا لا تنشر مقطعاً قصيراً (30 ثانية) تشرح فيه: "عندك نقاط بيع؟ تقدر تحصل على تمويل بـ 10% بدون قوائم مالية" مع رقم تواصلك؟' },
  { title: 'استغل عملاء الراجحي الحاليين', text: 'لماذا لا تبحث عن منشآت لديها تمويل نقاط بيع قائم من الراجحي وتخبرهم أن لديهم فرصة تمويل إضافي عبر إمكان؟ أغلبهم لا يعرف هذه الميزة!' },
  { title: 'اطلب إحالات من عملائك', text: 'لماذا لا تتصل بآخر 3 عملاء تم تمويلهم، تطمئن عليهم وتطلب من كل واحد ترشيح صاحب منشأة من معارفه؟' },
  { title: 'استهدف قطاعاً واحداً اليوم', text: 'لماذا لا تختار قطاعاً واحداً هذا الأسبوع (مطاعم، مقاولات، صيدليات، مغاسل) وتجمع 20 رقماً من خرائط قوقل وتتصل بهم؟' },
  { title: 'راجع العملاء غير المؤهلين سابقاً', text: 'لماذا لا تراجع العملاء الذين لم يتأهلوا قبل أشهر؟ ربما اكتمل عمر منشأتهم الآن وأصبحوا مؤهلين فوراً!' },
  { title: 'زيارة ميدانية سريعة', text: 'لماذا لا تزور وسيطاً أو 3 محلات تجارية قريبة منك اليوم وتسلّمهم بطاقتك وتشرح لهم التمويل في دقيقتين؟' },
  { title: 'قائمة بث أسبوعية للوسطاء', text: 'لماذا لا تنشئ قائمة بث واتساب لوسطائك وترسل لهم كل أحد ملخص الجهات التمويلية والشروط المحدثة لتبقى أول من يخطر ببالهم؟' },
  { title: 'إعلان لقطاع المقاولات', text: 'لماذا لا تنشر إعلاناً مخصصاً لشركات المقاولات عن تمويل المستخلصات والفواتير الآجلة حتى مليون ريال خلال 9 أشهر؟' },
];

const AD_TEMPLATES = [
  {
    channel: 'واتساب / فيسبوك — نقاط البيع',
    text: '💼 لأصحاب المؤسسات والشركات في المملكة\nهل لديك نقاط بيع (POS) وعمر منشأتك سنتان فأكثر؟\n✅ تمويل يصل إلى 36 شهراً\n✅ فائدة تبدأ من 10% سنوياً\n✅ بدون قوائم مالية وبدون إقرارات ضريبية\n📩 تواصل معنا الآن لدراسة أهلية منشأتك مجاناً — جنان برو للاستشارات التمويلية.',
  },
  {
    channel: 'واتساب / سناب — تمويل المؤسسات',
    text: '🚀 وسّع نشاط مؤسستك الآن!\nتمويل مؤسسات يصل حتى 1,000,000 ريال:\n• بدون قوائم مالية\n• فائدة 10% ومدة سداد تصل إلى 36 شهراً\n• للأنشطة ذات الإيرادات 3 مليون ريال فأكثر\nتواصل معنا لنرشّح لك الجهة الأنسب خلال دقائق.',
  },
  {
    channel: 'فيسبوك / لينكدإن — المقاولات',
    text: '🏗️ لشركات ومؤسسات المقاولات:\nلا تنتظر تحصيل المستخلصات لتبدأ مشروعك القادم!\nتمويل فواتير المبيعات الآجلة والمستخلصات حتى 1,000,000 ريال — عمر منشأة سنة فأكثر.\nتواصل معنا الآن للبدء.',
  },
  {
    channel: 'رسالة سلام للوسطاء (واتساب)',
    text: 'السلام عليكم ورحمة الله وبركاته، حياك الله يا غالي 🌹\nحبينا نسلم عليك ونسأل عن أخبارك، إذا عندك أي معاملات جديدة (نقاط بيع، إقرارات، مؤسسات، مقاولات، أو رهن عقاري) جاهزين نخدمك ونرشح لك أفضل جهة بأسرع وقت.',
  },
];

function tipOfDay(userId, offset = 0) {
  const dayIndex = Math.floor(Date.now() / 86400000);
  return TIPS[(dayIndex + userId * 7 + offset) % TIPS.length];
}
function ideaOfDay(userId, offset = 0) {
  const dayIndex = Math.floor(Date.now() / 86400000);
  return IDEAS[(dayIndex + userId * 3 + offset) % IDEAS.length];
}

const DEAL_DOC_PRESETS = {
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

function getDealMissingDocs(deal) {
  let details = {};
  try { details = deal.details_json ? JSON.parse(deal.details_json) : {}; } catch { details = {}; }
  const preset = details.doc_preset || 'general';
  const required = [...(DEAL_DOC_PRESETS[preset] || DEAL_DOC_PRESETS.general)];
  if (details.is_foreign) required.push('شهادة الترخيص الاستثماري (شركة أجنبية)');
  if (details.is_contracting && preset === 'general') required.push('عقد المشروع (نشاط مقاولات)');
  const checked = new Set(Array.isArray(details.docs_checked) ? details.docs_checked : []);
  const missing = required.filter((d) => !checked.has(d));
  return { total: required.length, checkedCount: required.length - missing.length, missing };
}

function formatTimeNowAr(tz = 'Asia/Riyadh') {
  return new Intl.DateTimeFormat('ar-SA', { timeZone: tz, hour: 'numeric', minute: '2-digit', hour12: true }).format(new Date());
}

function formatMinsAr(mins) {
  const total = Math.max(0, Math.round(Number(mins) || 0));
  const h = Math.floor(total / 60), m = total % 60;
  const hTxt = h === 0 ? '' : h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h <= 10 ? `${h} ساعات` : `${h} ساعة`;
  const mTxt = m === 0 ? '' : m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتين' : m <= 10 ? `${m} دقائق` : `${m} دقيقة`;
  if (hTxt && mTxt) return `${hTxt} و${mTxt}`;
  return hTxt || mTxt || 'أقل من دقيقة';
}

/** التقييم اليومي المفصّل من المشرف الذكي */
function computeEvaluation(userId, date, s = getSettings()) {
  const st = dayStats(userId, date, s);
  const yesterday = dayStats(userId, addDays(date, -1), s);
  let weekSum = 0;
  for (let i = 1; i <= 7; i++) weekSum += dayStats(userId, addDays(date, -i), s).score;
  const weekAvg = Math.round(weekSum / 7);

  const score = st.score;
  let grade = 'ضعيف', tone = 'danger', summary = 'نشاطك اليوم لا يزال منخفضاً — ابدأ فوراً بـ 5 مكالمات سريعة لرفع تقييمك!';
  if (score >= 85) { grade = 'ممتاز'; tone = 'ok'; summary = 'أداء استثنائي اليوم! التزامك بالتواصل والمهام يصنع الصفقات.'; }
  else if (score >= 70) { grade = 'جيد جداً'; tone = 'aqua'; summary = 'أداء قوي ومتوازن — بقي القليل لتصل إلى التقييم الممتاز.'; }
  else if (score >= 50) { grade = 'جيد'; tone = 'warn'; summary = 'بداية جيدة، ركّز على إكمال هدف التواصل وإرسال العروض لرفع نتيجتك.'; }
  else if (score >= 30) { grade = 'يحتاج تحسين'; tone = 'warn'; summary = 'تحتاج لتسريع وتيرة التواصل والمتابعة قبل نهاية الدوام.'; }

  const breakdown = [
    { label: 'التواصل اليومي', got: Math.round(Math.min(40, (st.touches / st.target) * 40)), max: 40, detail: `${st.touches} / ${st.target}` },
    { label: 'العروض التمويلية', got: Math.round(Math.min(15, st.offers * 7.5)), max: 15, detail: `${st.offers} عرض` },
    { label: 'عملاء ووسطاء جدد', got: Math.round(Math.min(15, (st.newContacts / st.newContactsTarget) * 15)), max: 15, detail: `${st.newContacts} / ${st.newContactsTarget}` },
    { label: 'خطة ومهام اليوم', got: Math.round((st.tasksTotal ? 5 : 0) + (st.tasksTotal ? 10 * (st.tasksDone / st.tasksTotal) : 0)), max: 15, detail: `${st.tasksDone} / ${st.tasksTotal}` },
    { label: 'التقرير اليومي', got: st.reportDone ? 10 : 0, max: 10, detail: st.reportDone ? 'مكتمل' : 'لم يُكتب' },
    { label: 'استخدام أداة الترشيح', got: Math.round(Math.min(5, st.recs * 2.5)), max: 5, detail: `${st.recs} ترشيح` },
  ];

  const strengths = [];
  const improvements = [];
  if (st.touches >= st.target) strengths.push(`حققت هدف التواصل اليومي (${st.touches} تواصل)`);
  else improvements.push(`أكمل ${st.target - st.touches} تواصل إضافي للوصول لهدفك اليومي (+${40 - breakdown[0].got} نقطة)`);

  if (st.offers >= 2) strengths.push(`أرسلت ${st.offers} عروض تمويلية اليوم`);
  else improvements.push(`أرسل ${2 - st.offers} عرض تمويلي لعملاء مهتمين (+${15 - breakdown[1].got} نقطة)`);

  if (st.newContacts >= st.newContactsTarget) strengths.push(`أضفت ${st.newContacts} جهات اتصال جديدة`);
  else improvements.push(`أضف ${st.newContactsTarget - st.newContacts} عميل/وسيط جديد لتوسيع شبكتك`);

  if (st.tasksTotal && st.tasksDone === st.tasksTotal) strengths.push('أنجزت جميع مهامك اليومية بنسبة 100%');
  else if (!st.tasksTotal) improvements.push('فعّل مهام اليوم من المرشد لتنظيم عملك (+15 نقطة)');
  else improvements.push(`أكمل ${st.tasksTotal - st.tasksDone} مهام متبقية من خطتك اليوم`);

  if (st.reportDone) strengths.push('التزمت بكتابة التقرير اليومي');
  else improvements.push('اكتب التقرير اليومي قبل الانصراف (+10 نقاط)');

  return { score, grade, tone, summary, breakdown, strengths, improvements, yesterdayScore: yesterday.score, weekAvg, diffYesterday: score - yesterday.score };
}

/** توليد مهام يومية تلقائية ذكية في مجال العمل */
function generateDailyTasks(userId, s = getSettings()) {
  const today = tzDate(new Date(), s.timezone);
  const created = [];
  const addTask = (title, contactId = null, source = 'mentor') => {
    if (!title) return;
    const exists = q.get('SELECT id FROM tasks WHERE user_id = ? AND date = ? AND title = ?', userId, today, title);
    if (exists) return;
    if (contactId) {
      const cExists = q.get('SELECT id FROM tasks WHERE user_id = ? AND date = ? AND contact_id = ? AND done = 0', userId, today, contactId);
      if (cExists) return;
    }
    const r = q.run('INSERT INTO tasks(user_id, date, title, contact_id, source) VALUES(?, ?, ?, ?, ?)', userId, today, title, contactId, source);
    created.push(q.get('SELECT * FROM tasks WHERE id = ?', r.lastInsertRowid));
  };

  // 1. معاملات بانتظار الاستلام أو ينقصها مستندات
  const deals = q.all("SELECT * FROM deals WHERE assigned_to = ? AND status IN ('pending_accept','in_progress') ORDER BY CASE status WHEN 'pending_accept' THEN 0 ELSE 1 END, deadline_at ASC LIMIT 3", userId);
  for (const dl of deals) {
    const name = dl.company || dl.client_name || dl.phone;
    if (dl.status === 'pending_accept') {
      addTask(`استلام معاملة "${name}" والبدء بالتواصل مع العميل`, dl.contact_id || null, 'mentor');
    } else {
      const m = getDealMissingDocs(dl);
      if (m.missing.length) {
        addTask(`طلب مستند "${m.missing[0]}" لاستكمال معاملة "${name}"`, dl.contact_id || null, 'mentor');
      } else {
        addTask(`مراجعة ورفع معاملة "${name}" للجهة التمويلية`, dl.contact_id || null, 'mentor');
      }
    }
  }

  // 2. أهم المتابعات العاجلة (عملاء متأخرون / لم يكملوا / عملاء سابقون / وسطاء)
  const { alerts } = computeAlerts(userId, s);
  const contactAlerts = alerts.filter((a) => a.contactId).slice(0, 2);
  for (const a of contactAlerts) {
    if (a.kind === 'repeat_financing') addTask(`عرض تمويل جديد على العميل السابق: ${a.company || a.contactName}`, a.contactId, 'mentor');
    else if (a.kind === 'reengage_unfunded') addTask(`إعادة التواصل مع ${a.company || a.contactName} (لم يكمل طلبه سابقاً)`, a.contactId, 'mentor');
    else if (a.contactType === 'broker') addTask(`اتصال سلام وسؤال عن معاملات جديدة مع الوسيط: ${a.contactName}`, a.contactId, 'mentor');
    else addTask(`متابعة العميل: ${a.contactName}`, a.contactId, 'mentor');
  }

  // 3. مهمة تسويقية يومية من أفكار المرشد
  const idea = ideaOfDay(userId, 0);
  if (idea) addTask(`تسويق: ${idea.title}`, null, 'mentor');

  // 4. مهمة الوصول لهدف التواصل + التقرير اليومي
  const target = Number(s.daily_call_target) || 15;
  addTask(`تحقيق هدف التواصل اليومي (${target} مكالمة/تواصل) وإضافة ${Number(s.daily_new_contacts_target) || 3} جهات جديدة`, null, 'mentor');
  addTask('كتابة التقرير اليومي وتحديد خطة الغد قبل الانصراف', null, 'mentor');

  return created;
}

/** التقرير الافتتاحي التفاعلي للرجل الآلي (المرشد الذكي) فور فتح التطبيق */
function computeRobotBriefing(userId, userName, s = getSettings()) {
  const tz = s.timezone || 'Asia/Riyadh';
  const today = tzDate(new Date(), tz);
  const hour = tzHour(new Date(), tz);
  const timeNow = formatTimeNowAr(tz);
  const greet = (hour >= 5 && hour < 12) ? 'صباح الخير' : (hour >= 12 && hour < 17) ? 'مساء النور' : 'مساء الخير';
  const first = String(userName || '').trim().split(/\s+/)[0] || 'بطل';

  const att = q.get('SELECT * FROM attendance WHERE user_id = ? AND date = ?', userId, today);
  const messages = [];

  // 1. التحية + الوقت + حالة الحضور والتأخير
  if (att?.check_in_at) {
    if (att.late_minutes > 0) {
      messages.push({
        tone: 'danger',
        icon: 'clock',
        text: `${greet} يا ${first}! الوقت الآن ${timeNow} — لقد تأخرت اليوم عن الدوام مدة ${formatMinsAr(att.late_minutes)}، لا بأس! لنعوّض ذلك بإنتاجية عالية وتركيز مضاعف الآن.`,
      });
    } else {
      messages.push({
        tone: 'ok',
        icon: 'spark',
        text: `${greet} يا ${first}! الوقت الآن ${timeNow} — ممتاز، حضرت في الموعد! يومك جاهز لتحقيق صفقات جديدة.`,
      });
    }
  } else {
    const startParts = String(s.work_start || '08:30').split(':');
    const startMins = (Number(startParts[0]) || 8) * 60 + (Number(startParts[1]) || 30);
    const nowParts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date());
    const nowM = (Number(nowParts.find((p) => p.type === 'hour')?.value || 0) % 24) * 60 + Number(nowParts.find((p) => p.type === 'minute')?.value || 0);
    const lateNow = nowM - startMins;
    if (lateNow > (Number(s.grace_minutes) || 0)) {
      messages.push({
        tone: 'danger',
        icon: 'alert',
        text: `${greet} يا ${first}! الوقت الآن ${timeNow} — لقد تأخرت عن بداية الدوام بـ ${formatMinsAr(lateNow)} ولم تسجل حضورك بعد. سجّل حضورك الآن ولنبدأ العمل فوراً!`,
        action: { label: 'تسجيل الحضور', href: '#/daily' },
      });
    } else {
      messages.push({
        tone: 'info',
        icon: 'spark',
        text: `${greet} يا ${first}! الوقت الآن ${timeNow} — جاهز لبداية قوية اليوم؟ لا تنسَ تسجيل حضورك.`,
        action: { label: 'صفحة يومي', href: '#/daily' },
      });
    }
  }

  // 2. فحص المعاملات الجارية والمستندات الناقصة بالاسم (بما فيها طلبات النواقص من المدير)
  const deals = q.all("SELECT * FROM deals WHERE assigned_to = ? AND status IN ('pending_accept','in_progress') ORDER BY CASE status WHEN 'pending_accept' THEN 0 ELSE 1 END, deadline_at ASC LIMIT 5", userId);
  for (const dl of deals) {
    const label = dl.company || dl.client_name || dl.phone;
    let dlDetails = {};
    try { dlDetails = dl.details_json ? JSON.parse(dl.details_json) : {}; } catch { dlDetails = {}; }
    if (dlDetails.admin_missing_docs && (dlDetails.admin_missing_docs.docs?.length || dlDetails.admin_missing_docs.note)) {
      const reqDocs = (dlDetails.admin_missing_docs.docs || []).join('، ') || dlDetails.admin_missing_docs.note;
      messages.push({
        tone: 'danger',
        icon: 'alert',
        text: `طلب نواقص من المدير: معاملة "${label}" تحتاج مستند: ${reqDocs} — اطلبه من العميل وارفعه الآن!`,
        action: { label: 'استكمال النواقص', href: `#/deal/${dl.id}` },
      });
      continue;
    }
    if (dl.status === 'pending_accept') {
      messages.push({
        tone: 'danger',
        icon: 'briefcase',
        text: `لديك معاملة "${label}" بانتظار الاستلام — اضغط استلام الآن وتواصل مع العميل قبل أن يبرد الطلب.`,
        action: { label: 'افتح المعاملة', href: `#/deal/${dl.id}` },
      });
    } else {
      const m = getDealMissingDocs(dl);
      const daysLeft = dl.deadline_at ? Math.max(0, Math.ceil((new Date(dl.deadline_at) - Date.now()) / 86400000)) : dl.sla_days;
      if (m.missing.length) {
        const topMissing = m.missing.slice(0, 2).join('، ');
        messages.push({
          tone: daysLeft <= 3 ? 'danger' : 'warn',
          icon: 'file',
          text: `معاملة "${label}" لم تجهز بعد (باقي ${daysText(daysLeft)}) — بقي أن تطلب من العميل: ${topMissing}${m.missing.length > 2 ? ` (+${m.missing.length - 2} مستندات أخرى)` : ''}.`,
          action: { label: 'استكمل المعاملة', href: `#/deal/${dl.id}` },
        });
      } else {
        messages.push({
          tone: 'ok',
          icon: 'check',
          text: `معاملة "${label}" مستنداتها مكتملة (باقي ${daysText(daysLeft)}) — راجعها مع المراجع الذكي وارفعها للجهة التمويلية الآن!`,
          action: { label: 'مراجعة ورفع الطلب', href: `#/deal/${dl.id}` },
        });
      }
    }
  }

  // 3. تذكير بالوسطاء الذين لم يُتواصل معهم والعملاء السابقين
  const { alerts, stats } = computeAlerts(userId, s);
  const brokerAlert = alerts.find((a) => a.contactType === 'broker' && (a.kind === 'stale' || a.kind === 'new_contact' || a.kind === 'followup'));
  if (brokerAlert) {
    messages.push({
      tone: 'danger',
      icon: 'users',
      text: `تنبيه وسيط: ${brokerAlert.text} — الوسيط النشط هو أسرع مصدر للصفقات، تواصل معه الآن!`,
      action: { label: 'تواصل مع الوسيط', href: `#/contact/${brokerAlert.contactId}` },
    });
  }
  const repeat = alerts.find((a) => a.kind === 'repeat_financing');
  if (repeat) {
    messages.push({
      tone: 'warn',
      icon: 'spark',
      text: `فرصة ذهبية: ${repeat.text}`,
      action: { label: 'ملف العميل', href: `#/contact/${repeat.contactId}` },
    });
  }
  const reengage = alerts.find((a) => a.kind === 'reengage_unfunded');
  if (reengage) {
    messages.push({
      tone: 'info',
      icon: 'refresh',
      text: `عميل لم يكمل سابقاً: ${reengage.text}`,
      action: { label: 'ملف العميل', href: `#/contact/${reengage.contactId}` },
    });
  }

  // 4. فحص نشاط الإعلانات والعروض التسويقية (لم يرسل إعلان/عرض منذ كذا يوم)
  const lastMkt = q.get(`
    SELECT MAX(dt) AS last_dt FROM (
      SELECT created_at AS dt FROM interactions WHERE user_id = ? AND type = 'offer'
      UNION ALL
      SELECT created_at AS dt FROM activity WHERE user_id = ? AND action IN ('ad_post','marketing','offer_sent')
    )
  `, userId, userId);
  const mktDays = lastMkt?.last_dt ? daysBetween(lastMkt.last_dt, tz) : null;
  if (mktDays === null || mktDays >= 2) {
    messages.push({
      tone: 'warn',
      icon: 'bulb',
      text: mktDays === null
        ? `لم ترسل أي إعلان أو عرض تمويلي بعد يا ${first}! انشر إعلاناً جاهزاً اليوم على واتساب أو تيك توك لجذب منشآت جديدة.`
        : `لم ترسل إعلاناً أو عرضاً تسويقياً منذ ${daysText(mktDays)} يا ${first} — التسويق المستمر يصنع الصفقات، انشر إعلاناً الآن!`,
      action: { label: 'إعلانات جاهزة', href: '#/tips' },
    });
  }

  // 5. متابعة تارجت اليوم والتحفيز الإيجابي ("أنت أفضل!") + المهام المفتوحة
  const openTasks = q.get('SELECT COUNT(*) n FROM tasks WHERE user_id = ? AND date = ? AND done = 0', userId, today).n;
  const ncTarget = Number(s.daily_new_contacts_target) || 3;
  const remTouches = Math.max(0, (stats.target || 15) - (stats.touches || 0));
  const remContacts = Math.max(0, ncTarget - (stats.newContacts || 0));
  if (remTouches > 0 || remContacts > 0) {
    messages.push({
      tone: hour >= 13 && stats.touches < Math.ceil((stats.target || 15) / 2) ? 'danger' : 'info',
      icon: 'target',
      text: `تارجت اليوم: أنجزت ${stats.touches}/${stats.target} تواصل و${stats.newContacts}/${ncTarget} منشآت جديدة — أنت أفضل من كذا يا ${first}! بقي ${remTouches} تواصل، ابدأ بـ 3 مكالمات سريعة الآن${openTasks ? ` (ولديك ${openTasks} مهام مفتوحة اليوم)` : ''}.`,
      action: { label: 'مهام يومي', href: '#/daily' },
    });
  } else {
    messages.push({
      tone: 'ok',
      icon: 'star',
      text: `كفو يا ${first}! حققت تارجت اليوم بالكامل (${stats.touches} تواصل و${stats.newContacts} منشآت جديدة) — أنت نجم الفريق اليوم! استثمر بقية الوقت في إغلاق الصفقات.`,
    });
  }

  return { greet, first, timeNow, messages };
}

/** قاعدة معرفة المعلم التفاعلي (اسأل المرشد في التسويق والمبيعات والاعتراضات) */
const COACH_QA = [
  {
    id: 'high_rate',
    title: 'العميل يقول: «النسبة / الفائدة عالية»',
    keywords: ['فائدة', 'نسبة', 'عالية', 'غالي', 'غالية', 'ارباح', 'مرتفعة'],
    advice: 'لا تدافع عن النسبة كرقم مجرد — حوّل الحديث إلى القسط الشهري مقابل العائد الذي سيجنيه العميل من التوسع بالتمويل، وقارن بين خيارين (أقل فائدة vs أطول مدة سداد).',
    steps: [
      'وافق العميل أولاً: «معك حق، مهم جداً تحسب التكلفة بدقة».',
      'احسب له القسط الشهري الفعلي من حاسبة التمويل في التطبيق.',
      'اسأله: «لو استثمرت مبلغ التمويل في بضاعة/توسع، كم العائد الشهري المتوقع مقارنة بهذا القسط؟»',
      'اذكر ميزة السرعة وعدم اشتراط قوائم مالية في بعض الجهات.',
    ],
    script: 'معك حق يا غالي تحسبها بدقة؛ لكن خلنا نحسبها بالقسط الشهري: قسطك التقريبي بيكون بسيط مقارنة بالعائد اللي بيدخله التمويل على نشاطك، والأهم إننا نرشّح لك أقل جهة فائدة متاحة لوضع منشأتك وبأسرع موافقة بدون تعقيد.',
  },
  {
    id: 'think_about_it',
    title: 'العميل يقول: «بفكر وأرد لك»',
    keywords: ['بفكر', 'أفكر', 'ارد لك', 'أرد لك', 'بعدين', 'لاحقا', 'مشغول'],
    advice: '«بفكر» تعني غالباً أن هناك سؤالاً أو تردداً لم يُحسم بعد. اكتشف العائق بلطف وحدد موعداً دقيقاً للمتابعة.',
    steps: [
      'قل له: «خذ راحتك تماماً، بس عشان أساعدك تقرر بوضوح: هل التردد في المبلغ أم القسط أم المستندات؟»',
      'قدّم دراسة أهلية مجانية بدون التزام.',
      'ثبّت موعد متابعة محدد وسجّله فوراً في التطبيق.',
    ],
    script: 'خذ راحتك تماماً يا أبو فلان، وبإمكاني أرفع لك دراسة أهلية مبدئية مجانية بدون أي التزام عشان تعرف المبلغ والقسط الفعليين قبل ما تقرر. يناسبك أتواصل معك بكرة الساعة 11 صباحاً؟',
  },
  {
    id: 'no_financials',
    title: 'العميل يقول: «ما عندي قوائم مالية»',
    keywords: ['قوائم', 'مالية', 'ميزانية', 'محاسب', 'إقرارات', 'نقاط بيع'],
    advice: 'هذه نقطة قوة وليست عائقاً! لدينا جهات تمول على نقاط البيع (POS) أو الإقرارات الضريبية بدون قوائم مالية.',
    steps: [
      'اسأله فوراً: «هل عندك نقاط بيع (POS) أو إقرارات ضريبية لآخر 12-24 شهراً؟»',
      'افتح أداة الترشيح الإلكتروني في التطبيق وأدخل بياناته لتظهر له الجهات المناسبة فوراً.',
      'أرسل له قائمة المستندات المختصرة عبر واتساب.',
    ],
    script: 'ممتاز إنك بلغتني — أبشرك عندنا جهات تمويل معتمدة تموّل المؤسسات والشركات بناءً على نقاط البيع أو الإقرارات الضريبية بدون الحاجة لقوائم مالية! عطني بس عمر المنشأة وتقريباً مبيعات نقاط البيع وأطلع لك أفضل جهة خلال دقيقتين.',
  },
  {
    id: 'marketing_sectors',
    title: 'كيف أسوّق وأجيب عملاء جدد اليوم؟',
    keywords: ['تسويق', 'عملاء', 'جدد', 'اعلان', 'إعلان', 'مبيعات', 'مقاولات', 'مطاعم'],
    advice: 'ركّز على القطاعات عالية القبول (المطاعم، الصيدليات، التجزئة، المغاسل لنقاط البيع؛ وشركات المقاولات لتمويل الفواتير والمستخلصات).',
    steps: [
      'افتح خرائط قوقل واختر حياً تجارياً، اجمع 20 رقم منشأة في قطاع واحد اليوم.',
      'انشر إعلاناً قصيراً في حالة الواتساب وقروبات أصحاب الأعمال على فيسبوك.',
      'اتصل بآخر 3 عملاء تم تمويلهم واطلب من كل واحد ترشيح صاحب منشأة.',
      'سجّل كل رقم جديد في التطبيق لتصل لهدفك اليومي.',
    ],
    script: 'السلام عليكم، معك [اسمك] من جنان برو للاستشارات التمويلية. نساعد أصحاب المنشآت في الحصول على تمويل سريع يصل لمليون ريال على نقاط البيع أو الإقرارات بدون قوائم مالية. هل تخططون لتوسع قريب نعمل لكم دراسة أهلية مجانية؟',
  },
  {
    id: 'brokers',
    title: 'كيف أستقطب وسطاء وأحافظ على تفاعلهم؟',
    keywords: ['وسيط', 'وسطاء', 'مسوق', 'إحالة', 'شريك', 'عمولة'],
    advice: 'الوسيط هو أسرع مصدر لصفقات مستمرة. حافظ على اتصال سلام كل 3 أيام وأرسل له تحديثات الجهات.',
    steps: [
      'أضف الوسطاء في قسم جهات الاتصال بنوع «وسيط» ليذكّرك المرشد بهم تلقائياً.',
      'أرسل لهم كل أحد ملخصاً قصيراً بشروط الجهات المحدثة.',
      'أبلغ الوسيط فوراً بتقدم أي معاملة من طرفه واشكره عند إغلاق الصفقة.',
    ],
    script: 'السلام عليكم يا غالي 🌹 حبينا نسلم عليك ونسأل عن أخبارك — إذا عندك أي معاملات جديدة (نقاط بيع، إقرارات، مؤسسات، مقاولات، أو رهن عقاري) جاهزين ندرسها ونرشح لك أفضل جهة بأسرع وقت.',
  },
];

function normAr(str) {
  return String(str || '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const STOP_ENTITY_WORDS = new Set([
  'شركه', 'شركة', 'مصرف', 'بنك', 'للتمويل', 'تمويل', 'التمويل', 'المؤسسات', 'الجهه', 'جهه', 'نقاط', 'البيع', 'الاقرارات', 'الضريبيه', 'فواتير', 'الاجل', 'المستخلصات', 'مقاولات', 'pos', 'عن', 'في', 'من', 'علي',
]);

function extractEntityTokens(p) {
  const raw = normAr(`${p.entity} ${p.product}`);
  const words = raw.split(/[^a-z0-9\u0621-\u064a]+/).filter((w) => w.length >= 3 && !STOP_ENTITY_WORDS.has(w));
  const tokens = new Set();
  for (const w of words) {
    tokens.add(w);
    if (w.startsWith('ال') && w.length >= 5) tokens.add(w.slice(2));
  }
  return [...tokens];
}

function matchFinancingProducts(qNorm, products) {
  const hits = [];
  for (const p of products) {
    const tokens = extractEntityTokens(p);
    let score = 0;
    for (const tk of tokens) {
      if (qNorm.includes(tk)) score += tk.length;
    }
    if (score > 0) hits.push({ p, score });
  }
  if (!hits.length) return [];
  const maxScore = Math.max(...hits.map((h) => h.score));
  return hits.filter((h) => h.score >= Math.max(3, maxScore - 2)).map((h) => h.p);
}

function fmtMoneyAr(n) {
  if (n == null || !Number.isFinite(Number(n))) return 'حسب التقييم';
  return `${Math.round(Number(n)).toLocaleString('en-US')} ريال`;
}

function parseAmountFromText(qNorm) {
  const mMillion = qNorm.match(/(\d+(?:\.\d+)?)\s*مليون/);
  if (mMillion) return Number(mMillion[1]) * 1_000_000;
  if (/(?:^|\s)مليون(?:\s|$)/.test(qNorm)) return 1_000_000;
  const mThousand = qNorm.match(/(\d+(?:\.\d+)?)\s*(?:الف|الاف)/);
  if (mThousand) return Number(mThousand[1]) * 1_000;
  const mNum = qNorm.match(/(?:^|\s)(\d{4,9})(?:\s|$)/);
  if (mNum) return Number(mNum[1]);
  return null;
}

function parseMonthsFromText(qNorm) {
  const mMonths = qNorm.match(/(\d+)\s*(?:شهر|اشهر|شهور)/);
  if (mMonths) return Number(mMonths[1]);
  const mYears = qNorm.match(/(\d+)\s*(?:سنه|سنوات|سنين)/);
  if (mYears) return Number(mYears[1]) * 12;
  if (qNorm.includes('سنتين')) return 24;
  if (qNorm.includes('سنه')) return 12;
  return null;
}

function formatProductDetails(p, focus) {
  const lines = [`• الجهة: ${p.entity} — ${p.product}`];
  lines.push(`• نسبة الفائدة: ${p.rateText || (p.annualRate != null ? `${+(p.annualRate * 100).toFixed(2)}% سنوياً` : 'حسب التقييم')}`);
  if (p.adminFee > 0) lines.push(`• الرسوم الإدارية: ${+(p.adminFee * 100).toFixed(2)}%`);
  if (p.termMonths) lines.push(`• مدة السداد: حتى ${p.termMonths} شهراً`);
  if (p.maxAmount) lines.push(`• الحد الأقصى للتمويل: ${fmtMoneyAr(p.maxAmount)}`);
  if (p.age) lines.push(`• عمر المنشأة المطلوب: ${p.age}`);
  if (focus === 'docs') {
    lines.push(`• المستندات المطلوبة (${p.docs.length}):\n  - ${p.docs.join('\n  - ')}`);
  } else if (focus === 'conditions') {
    if (p.conditions.length) lines.push(`• الشروط الأساسية:\n  - ${p.conditions.join('\n  - ')}`);
    if (p.rules?.noStatementsNote) lines.push(`• ملاحظة: ${p.rules.noStatementsNote}`);
  } else {
    if (p.conditions.length) lines.push(`• أبرز الشروط: ${p.conditions.join(' | ')}`);
    if (p.rules?.noStatementsNote) lines.push(`• ملاحظة: ${p.rules.noStatementsNote}`);
  }
  return lines.join('\n');
}

function findMentionedEmployee(qNorm, history = []) {
  const emps = q.all("SELECT * FROM users WHERE role = 'employee' ORDER BY id ASC");
  const matchInText = (txt) => {
    const t = normAr(txt);
    let best = null, bestLen = 0;
    for (const e of emps) {
      const full = normAr(e.full_name);
      const user = normAr(e.username);
      const parts = full.split(' ').filter((w) => w.length >= 3);
      if (full && t.includes(full) && full.length > bestLen) { best = e; bestLen = full.length; continue; }
      if (user && user.length >= 3 && t.includes(user) && user.length > bestLen) { best = e; bestLen = user.length; continue; }
      for (const p of parts) {
        if (t.includes(p) && p.length > bestLen) { best = e; bestLen = p.length; }
      }
    }
    return best;
  };
  const direct = matchInText(qNorm);
  if (direct) return direct;
  // إذا استخدم المستخدم ضميراً ("تفاصيله"، "أداءه"، "نبهه") نرجع لآخر موظف ذُكر في المحادثة
  if (/(تفاصيله|اداءه|اداؤه|وضعه|ملفه|نبهه|ارسل له|اعتمده|اوقفه|معاملاته)/.test(qNorm) && Array.isArray(history)) {
    for (let i = history.length - 1; i >= 0; i--) {
      const found = matchInText(history[i]?.text || '');
      if (found) return found;
    }
  }
  return null;
}

/** محرك تقييم الوسيط من جميع الجوانب (التواصل، فاعلية طلباته، استكمالها ونجاحها، والنشاط الحديث) */
function computeBrokerScore(brokerId, s = getSettings()) {
  const tz = s.timezone || 'Asia/Riyadh';
  const b = q.get('SELECT * FROM contacts WHERE id = ?', Number(brokerId));
  if (!b) return null;
  const bDays = Number(s.broker_followup_days) || 3;
  const daysSinceContact = b.last_contact_at ? daysBetween(b.last_contact_at, tz) : daysBetween(b.created_at, tz);
  const interactionsCount = q.get('SELECT COUNT(*) n FROM interactions WHERE contact_id = ?', b.id).n;
  const since30 = new Date(Date.now() - 30 * 86400000).toISOString();

  // 1. انتظام التواصل والتفاعل مع الوسيط (25 نقطة)
  const commBase = Math.min(15, interactionsCount * 3);
  const recencyBonus = !b.last_contact_at ? 0 : daysSinceContact <= bDays ? 10 : daysSinceContact <= bDays * 2 ? 6 : 2;
  const commScore = Math.max(0, Math.min(25, commBase + recencyBonus));

  // الطلبات المحوّلة من هذا الوسيط
  const referred = q.all('SELECT id, name, company, status, incomplete_reason, created_at FROM contacts WHERE broker_id = ? AND archived = 0', b.id);
  const referredTotal = referred.length;
  const recentReferred30d = referred.filter((r) => r.created_at >= since30).length;

  let successful = 0, rejected = 0, incomplete = 0, inProgress = 0;
  for (const r of referred) {
    const linkedDeal = q.get('SELECT status, details_json FROM deals WHERE contact_id = ? ORDER BY id DESC LIMIT 1', r.id);
    if (r.status === 'funded' || r.status === 'submitted' || linkedDeal?.status === 'completed') {
      successful++;
    } else if (r.status === 'rejected' || r.status === 'lost') {
      rejected++;
    } else {
      inProgress++;
    }
    if (r.incomplete_reason && String(r.incomplete_reason).trim()) incomplete++;
  }

  // 2. حجم وفاعلية الطلبات المحوّلة منه (25 نقطة)
  const volumeScore = Math.min(25, referredTotal * 5);

  // 3. نسبة استكمال ونجاح الطلبات (35 نقطة)
  const completionRate = referredTotal > 0 ? Math.round((successful / referredTotal) * 100) : 0;
  let completionScore = 0;
  if (referredTotal > 0) {
    const baseRateScore = Math.round((completionRate / 100) * 30) + Math.min(5, successful * 2);
    const penalty = rejected * 3 + incomplete * 2;
    completionScore = Math.max(0, Math.min(35, baseRateScore - penalty));
  }

  // 4. النشاط الحديث خلال آخر 30 يوماً (15 نقطة)
  const recentScore = Math.min(15, recentReferred30d * 5 + (b.last_contact_at && daysSinceContact <= 7 ? 5 : 0));

  const score = Math.max(0, Math.min(100, commScore + volumeScore + completionScore + recentScore));
  const grade = score >= 80 ? 'وسيط مميز ⭐' : score >= 60 ? 'وسيط فعال ✓' : score >= 40 ? 'وسيط متوسط' : 'وسيط ضعيف / خامل';
  const tone = score >= 80 ? 'ok' : score >= 60 ? 'aqua' : score >= 40 ? 'warn' : 'danger';

  const summary = referredTotal === 0
    ? (b.last_contact_at ? `لم يحِل أي منشآت بعد (آخر تواصل منذ ${daysText(daysSinceContact)}) — حفّزه بطلب أول منشأة هذا الأسبوع.` : 'وسيط جديد لم يُتواصل معه بعد — ابدأ أول اتصال لتفعيله.')
    : `أحال ${referredTotal} طلبات (ناجحة/مكتملة: ${successful} · قيد العمل: ${inProgress} · مرفوضة: ${rejected} · ناقصة: ${incomplete}) بنسبة استكمال ${completionRate}%.`;

  return {
    id: b.id,
    name: b.name,
    company: b.company,
    score,
    grade,
    tone,
    referredTotal,
    successful,
    inProgress,
    rejected,
    incomplete,
    completionRate,
    interactionsCount,
    daysSinceContact,
    recentReferred30d,
    summary,
    breakdown: [
      { label: 'انتظام التواصل والتفاعل', got: commScore, max: 25, detail: `${interactionsCount} تواصل · آخر تواصل ${b.last_contact_at ? `منذ ${daysText(daysSinceContact)}` : 'لا يوجد'}` },
      { label: 'حجم وفاعلية الطلبات المحوّلة', got: volumeScore, max: 25, detail: `${referredTotal} طلب محوّل` },
      { label: 'استكمال ونجاح الطلبات', got: completionScore, max: 35, detail: `مكتملة ${successful} · مرفوضة ${rejected} · ناقصة ${incomplete} (${completionRate}%)` },
      { label: 'النشاط الحديث (آخر 30 يوماً)', got: recentScore, max: 15, detail: `${recentReferred30d} طلبات جديدة هذا الشهر` },
    ],
  };
}

/** تقييم شامل لأداء الموظف من جميع الجوانب خلال آخر N يوماً (افتراضياً 15 يوماً) */
function computeComprehensiveScore(userId, days = 15, s = getSettings()) {
  const tz = s.timezone || 'Asia/Riyadh';
  const today = tzDate(new Date(), tz);
  const fromDate = addDays(today, -(days - 1));
  const sinceIso = dayStartIso(fromDate, tz);

  // 1. المعاملات والإنجاز والالتزام بالمهل (20 نقطة)
  const completedDeals = q.get("SELECT COUNT(*) n FROM deals WHERE assigned_to = ? AND status = 'completed' AND completed_at >= ?", userId, sinceIso).n;
  const activeDeals = q.all("SELECT * FROM deals WHERE assigned_to = ? AND status IN ('pending_accept','in_progress')", userId);
  const overdueDeals = activeDeals.filter((d) => d.status === 'in_progress' && d.deadline_at && new Date(d.deadline_at).getTime() < Date.now()).length;
  const lostByTimeout = q.get("SELECT COUNT(*) n FROM deal_history WHERE action = 'reassigned' AND details LIKE '%انتهاء المهلة%' AND created_at >= ? AND deal_id IN (SELECT id FROM deals WHERE previous_owner_id = ?)", sinceIso, userId).n;
  const dealsScore = Math.max(0, Math.min(20, completedDeals * 6 + (activeDeals.length > 0 && overdueDeals === 0 ? 5 : 0) - overdueDeals * 5 - lostByTimeout * 7));

  // 2. جودة ونتائج الطلبات: الناجحة مقابل المرفوضة والناقصة (15 نقطة)
  const fundedContacts = q.get("SELECT COUNT(*) n FROM contacts WHERE owner_id = ? AND status = 'funded' AND COALESCE(funded_at, updated_at, created_at) >= ?", userId, sinceIso).n;
  const rejectedContacts = q.get("SELECT COUNT(*) n FROM contacts WHERE owner_id = ? AND status IN ('rejected','lost') AND COALESCE(updated_at, created_at) >= ?", userId, sinceIso).n;
  const incompleteContacts = q.get("SELECT COUNT(*) n FROM contacts WHERE owner_id = ? AND archived = 0 AND incomplete_reason IS NOT NULL AND incomplete_reason != ''", userId).n;
  let incompleteDeals = 0;
  for (const dl of activeDeals) {
    let det = {};
    try { det = dl.details_json ? JSON.parse(dl.details_json) : {}; } catch { det = {}; }
    const hasAdminMissing = !!(det.admin_missing_docs && (det.admin_missing_docs.docs?.length || det.admin_missing_docs.note));
    if (hasAdminMissing || getDealMissingDocs(dl).missing.length > 0) incompleteDeals++;
  }
  const successfulCount = completedDeals + fundedContacts;
  const rejectedCount = rejectedContacts;
  const incompleteCount = incompleteDeals + incompleteContacts;
  const qualityBase = successfulCount > 0 ? Math.min(15, 6 + successfulCount * 4) : (rejectedCount === 0 && incompleteCount === 0 ? 8 : 5);
  const qualityScore = Math.max(0, Math.min(15, qualityBase - rejectedCount * 3 - incompleteCount * 2));
  const successRate = (successfulCount + rejectedCount) > 0 ? Math.round((successfulCount / (successfulCount + rejectedCount)) * 100) : null;

  // 3. سرعة الرد على تقييم الأهلية خلال ساعة (10 نقاط)
  const recentDeals = q.all('SELECT details_json FROM deals WHERE assigned_to = ? AND accepted_at >= ?', userId, sinceIso);
  let evalTotal = 0, evalOnTime = 0, evalLate = 0;
  for (const d of recentDeals) {
    let det = {};
    try { det = d.details_json ? JSON.parse(d.details_json) : {}; } catch { det = {}; }
    if (det.eval_result) {
      evalTotal++;
      if (det.eval_within_hour) evalOnTime++; else evalLate++;
    } else if (det.eval_deadline_at && Date.now() > new Date(det.eval_deadline_at).getTime()) {
      evalTotal++;
      evalLate++;
    }
  }
  const evalScore = evalTotal === 0 ? 7 : Math.round((evalOnTime / evalTotal) * 10);

  // 4. الحضور والانضباط (15 نقطة)
  const attRows = q.all('SELECT check_in_at, late_minutes, early_leave_minutes FROM attendance WHERE user_id = ? AND date BETWEEN ? AND ?', userId, fromDate, today);
  const presentDays = attRows.filter((a) => a.check_in_at).length;
  const lateDays = attRows.filter((a) => (a.late_minutes || 0) > 0).length;
  const earlyDays = attRows.filter((a) => (a.early_leave_minutes || 0) > 0).length;
  const workDaysRef = Math.max(1, Math.min(days, 11));
  const attBase = Math.min(15, Math.round((presentDays / workDaysRef) * 15));
  const attScore = Math.max(0, attBase - lateDays * 2 - earlyDays * 2);

  // 5. التواصل الموثّق بصورة مع العملاء والوسطاء (السابقين والجدد) وحداثة آخر تواصل (15 نقطة)
  const touches = q.get('SELECT COUNT(*) n FROM interactions WHERE user_id = ? AND created_at >= ?', userId, sinceIso).n;
  const verifiedTouches = q.get("SELECT COUNT(*) n FROM interactions WHERE user_id = ? AND created_at >= ? AND proof_file IS NOT NULL AND proof_file != ''", userId, sinceIso).n;
  const brokerTouches = q.get("SELECT COUNT(*) n FROM interactions i JOIN contacts c ON c.id = i.contact_id WHERE i.user_id = ? AND i.created_at >= ? AND c.type = 'broker'", userId, sinceIso).n;
  const offers = q.get("SELECT COUNT(*) n FROM interactions WHERE user_id = ? AND type = 'offer' AND created_at >= ?", userId, sinceIso).n;
  const newContacts = q.get('SELECT COUNT(*) n FROM contacts WHERE owner_id = ? AND created_at >= ?', userId, sinceIso).n;
  const allOwned = q.all("SELECT type, last_contact_at, created_at FROM contacts WHERE owner_id = ? AND archived = 0 AND status NOT IN ('funded','rejected','lost','inactive')", userId);
  const bDays = Number(s.broker_followup_days) || 3;
  const cDays = Number(s.client_followup_days) || 2;
  let staleBrokers = 0, staleClients = 0;
  for (const c of allOwned) {
    const gap = daysBetween(c.last_contact_at || c.created_at, tz);
    if (c.type === 'broker' && gap >= bDays) staleBrokers++;
    else if (c.type !== 'broker' && gap >= cDays) staleClients++;
  }
  const effectiveTouches = verifiedTouches + Math.floor((touches - verifiedTouches) * 0.4);
  const rawComm = Math.min(7, (effectiveTouches / Math.max(1, (s.daily_call_target || 15) * 2)) * 7)
    + Math.min(4, newContacts * 1.0)
    + Math.min(2, brokerTouches * 0.8)
    + Math.min(2, offers * 1.0);
  const stalePenalty = Math.min(5, staleBrokers * 1.5 + staleClients * 0.7);
  const commScore = Math.max(0, Math.min(15, Math.round(rawComm - stalePenalty)));

  // 6. التقارير اليومية (15 نقطة)
  const reportsCount = q.get('SELECT COUNT(*) n FROM reports WHERE user_id = ? AND date BETWEEN ? AND ?', userId, fromDate, today).n;
  const repScore = Math.min(15, Math.round((reportsCount / workDaysRef) * 15));

  // 7. إنجاز المهام والاطلاع على التعاميم (10 نقاط)
  const tasksDone = q.get('SELECT COUNT(*) n FROM tasks WHERE user_id = ? AND date BETWEEN ? AND ? AND done = 1', userId, fromDate, today).n;
  const annRead = q.get('SELECT COUNT(*) n FROM announcement_reads WHERE user_id = ? AND read_at >= ?', userId, sinceIso).n;
  const disciplineScore = Math.min(10, Math.min(6, tasksDone) + Math.min(4, annRead * 2));

  const totalScore = Math.max(0, Math.min(100, dealsScore + qualityScore + evalScore + attScore + commScore + repScore + disciplineScore));
  const grade = totalScore >= 85 ? 'ممتاز' : totalScore >= 70 ? 'جيد جداً' : totalScore >= 55 ? 'جيد' : totalScore >= 40 ? 'مقبول' : 'يحتاج تطوير';

  const strengths = [];
  const weaknesses = [];
  if (dealsScore >= 14) strengths.push(`إنجاز قوي للمعاملات (${completedDeals} مقدّمة)`);
  else if (overdueDeals > 0 || lostByTimeout > 0) weaknesses.push(`تأخر في مهل المعاملات (متأخرة: ${overdueDeals}، مسحوبة: ${lostByTimeout})`);
  if (successfulCount > 0 && qualityScore >= 11) strengths.push(`جودة عالية للطلبات (ناجحة: ${successfulCount}${successRate !== null ? ` · نسبة النجاح ${successRate}%` : ''})`);
  if (rejectedCount > 0 || incompleteCount > 0) weaknesses.push(`طلبات مرفوضة (${rejectedCount}) أو ناقصة (${incompleteCount}) تحتاج تحسين تجهيز الملفات`);
  if (evalTotal > 0 && evalOnTime === evalTotal) strengths.push('سرعة استجابة ممتازة لتقييم الأهلية خلال ساعة');
  else if (evalLate > 0) weaknesses.push(`تأخر في الرد على الأهلية خلال ساعة (${evalLate} مرة)`);
  if (attScore >= 12) strengths.push(`انضباط ممتاز في الحضور (${presentDays} يوم)`);
  else weaknesses.push(`الحضور والتأخير يحتاج تحسناً (حضور ${presentDays} يوم · تأخير ${lateDays})`);
  if (commScore >= 11) strengths.push(`تواصل منتظم وموثّق بصور الاتصال (${verifiedTouches} موثّق · ${brokerTouches} تواصل وسطاء · ${newContacts} جديد)`);
  else weaknesses.push(`التواصل ومتابعة العملاء/الوسطاء يحتاج تحسناً (موثّق بصورة: ${verifiedTouches}/${touches}${staleBrokers ? ` · وسطاء متأخرون: ${staleBrokers}` : ''}${staleClients ? ` · عملاء متأخرون: ${staleClients}` : ''})`);
  if (repScore >= 11) strengths.push(`التزام برفع التقارير اليومية (${reportsCount} تقرير)`);
  else weaknesses.push(`قلة رفع التقارير اليومية (${reportsCount} تقرير خلال ${days} يوماً)`);

  return {
    days,
    totalScore,
    grade,
    breakdown: {
      deals: { score: dealsScore, max: 20, completed: completedDeals, overdue: overdueDeals, lostByTimeout },
      quality: { score: qualityScore, max: 15, successful: successfulCount, rejected: rejectedCount, incomplete: incompleteCount, successRate },
      evalSpeed: { score: evalScore, max: 10, onTime: evalOnTime, total: evalTotal },
      attendance: { score: attScore, max: 15, presentDays, lateDays, earlyDays },
      communication: { score: commScore, max: 15, touches, verifiedTouches, brokerTouches, newContacts, offers, staleBrokers, staleClients },
      reports: { score: repScore, max: 15, count: reportsCount },
      discipline: { score: disciplineScore, max: 10, tasksDone, annRead },
    },
    strengths,
    weaknesses,
  };
}

function buildEmployeeSupervisorReport(emp, today, s) {
  const ev = computeEvaluation(emp.id, today, s);
  const comp15 = computeComprehensiveScore(emp.id, 15, s);
  const att = q.get('SELECT * FROM attendance WHERE user_id = ? AND date = ?', emp.id, today);
  const rep = q.get('SELECT * FROM reports WHERE user_id = ? AND date = ?', emp.id, today);
  const deals = q.all("SELECT company, client_name, status, deadline_at FROM deals WHERE assigned_to = ? AND status != 'cancelled' ORDER BY created_at DESC LIMIT 30", emp.id);
  const pend = deals.filter((x) => x.status === 'pending_accept');
  const prog = deals.filter((x) => x.status === 'in_progress');
  const comp = deals.filter((x) => x.status === 'completed');
  const overdue = prog.filter((x) => x.deadline_at && new Date(x.deadline_at).getTime() < Date.now());
  const statusAr = emp.approval_status === 'pending' ? 'بانتظار الموافقة' : emp.approval_status === 'rejected' ? 'مرفوض' : emp.active ? 'نشط' : 'موقوف';
  const attLine = !att?.check_in_at
    ? 'لم يسجل حضور اليوم بعد'
    : att.late_minutes > 0
      ? `حضر متأخراً (${att.late_minutes} دقيقة)`
      : 'حاضر في الموعد ✓';
  const b = comp15.breakdown;
  const advice = [
    `تقرير إشرافي شامل — ${emp.full_name} (@${emp.username}) [${statusAr}]:`,
    `• التقييم الشامل (آخر 15 يوماً): ${comp15.totalScore}/100 (${comp15.grade}) | تقييم اليوم: ${ev.score}/100`,
    `• تفصيل التقييم من جميع الجوانب:`,
    `  1) إنجاز المعاملات والمهل: ${b.deals.score}/${b.deals.max} (مقدّمة: ${b.deals.completed} · متأخرة: ${b.deals.overdue})`,
    `  2) نتائج وجودة الطلبات: ${b.quality.score}/${b.quality.max} (ناجحة: ${b.quality.successful} · مرفوضة: ${b.quality.rejected} · ناقصة: ${b.quality.incomplete}${b.quality.successRate !== null ? ` · نسبة النجاح: ${b.quality.successRate}%` : ''})`,
    `  3) سرعة الرد على الأهلية خلال ساعة: ${b.evalSpeed.score}/${b.evalSpeed.max}`,
    `  4) الحضور والانضباط: ${b.attendance.score}/${b.attendance.max} (حضور: ${b.attendance.presentDays} يوم · تأخير: ${b.attendance.lateDays})`,
    `  5) التواصل الموثّق (عملاء ووسطاء سابقين وجدد): ${b.communication.score}/${b.communication.max} (موثّق بصورة: ${b.communication.verifiedTouches}/${b.communication.touches} · وسطاء: ${b.communication.brokerTouches} · جدد: ${b.communication.newContacts}${b.communication.staleBrokers || b.communication.staleClients ? ` · متأخر عن متابعة: ${b.communication.staleBrokers} وسيط و${b.communication.staleClients} عميل` : ''})`,
    `  6) التقارير اليومية: ${b.reports.score}/${b.reports.max} (${b.reports.count} تقرير)`,
    `  7) المهام والاطلاع على التعاميم: ${b.discipline.score}/${b.discipline.max}`,
    `• حالة اليوم: ${attLine} · التقرير اليومي: ${rep ? 'تم الرفع ✓' : 'لم يُرفع بعد'} · معاملات جارية: ${prog.length + pend.length}`,
    comp15.strengths.length ? `• نقاط القوة: ${comp15.strengths.join(' | ')}` : null,
    comp15.weaknesses.length ? `• نقاط التحسين: ${comp15.weaknesses.join(' | ')}` : null,
  ].filter(Boolean).join('\n');
  const steps = [];
  if (emp.approval_status !== 'approved' || !emp.active) {
    steps.push(`يمكنك كتابة: «اعتمد ${emp.full_name}» لتفعيل حسابه فوراً من هنا.`);
  } else {
    if (!att?.check_in_at) steps.push(`يمكنك كتابة: «نبه ${emp.full_name}: يرجى تسجيل الحضور ومباشرة العمل».`);
    if (overdue.length) steps.push(`يمكنك كتابة: «نبه ${emp.full_name}: يرجى سرعة إنجاز المعاملات المتأخرة».`);
    if (!rep) steps.push(`ذكّره برفع التقرير اليومي قبل نهاية الدوام.`);
  }
  return { matched: true, title: `تقييم شامل — ${emp.full_name}`, advice, steps, script: '' };
}

function buildTeamLeaderboard(today, s) {
  const emps = q.all("SELECT * FROM users WHERE role = 'employee' AND approval_status = 'approved' AND active = 1 ORDER BY full_name");
  if (!emps.length) {
    const pending = q.all("SELECT full_name FROM users WHERE role = 'employee' AND approval_status = 'pending'");
    return {
      matched: true,
      title: 'تقييم الفريق الشامل',
      advice: pending.length
        ? `لا يوجد موظفون نشطون حالياً، لكن يوجد ${pending.length} طلب تسجيل بانتظار موافقتك: ${pending.map((p) => p.full_name).join('، ')}.`
        : 'لا يوجد موظفون مسجلون ونشطون في النظام حالياً.',
      steps: pending.length ? ['اكتب «اعتمد كل الطلبات المعلقة» للموافقة عليهم فوراً.'] : ['أضف موظفين من صفحة «الموظفون والتقارير».'],
      script: '',
    };
  }
  const rows = emps.map((e) => {
    const ev = computeEvaluation(e.id, today, s);
    const comp15 = computeComprehensiveScore(e.id, 15, s);
    const att = q.get('SELECT check_in_at, late_minutes FROM attendance WHERE user_id = ? AND date = ?', e.id, today);
    const rep = q.get('SELECT id FROM reports WHERE user_id = ? AND date = ?', e.id, today);
    const activeDeals = q.get("SELECT COUNT(*) n FROM deals WHERE assigned_to = ? AND status IN ('pending_accept','in_progress')", e.id).n;
    return { e, ev, comp15, att, rep: !!rep, activeDeals };
  }).sort((a, b) => b.comp15.totalScore - a.comp15.totalScore || b.ev.score - a.ev.score);

  const lines = rows.map((r, i) => {
    const attTxt = !r.att?.check_in_at ? 'غائب' : r.att.late_minutes > 0 ? `متأخر ${r.att.late_minutes}د` : 'حاضر';
    return `${i + 1}. ${r.e.full_name} — شامل 15 يوم: ${r.comp15.totalScore}/100 (${r.comp15.grade}) · اليوم: ${r.ev.score}/100 · ${attTxt} · معاملات نشطة: ${r.activeDeals} · التقرير: ${r.rep ? '✓' : '✗'}`;
  });
  const top = rows[0];
  const low = rows[rows.length - 1];
  const advice = `التقييم الشامل وترتيب الفريق (جميع الجوانب — آخر 15 يوماً + اليوم ${today}):\n\n${lines.join('\n')}\n\n• الأفضل تقييماً (أولوية التوزيع بعد 15 يوم): ${top.e.full_name} (${top.comp15.totalScore}/100)${rows.length > 1 ? `\n• يحتاج متابعة وتوجيه: ${low.e.full_name} (${low.comp15.totalScore}/100)` : ''}`;
  const steps = [
    `للتفصيل الكامل من جميع الجوانب اكتب: «تقرير ${top.e.full_name}».`,
    rows.length > 1 && low.comp15.totalScore < 55 ? `وجّه تنبيهاً فورياً: «نبه ${low.e.full_name}: يرجى رفع وتيرة التواصل وإنجاز المعاملات ورفع التقرير اليومي».` : 'يمكنك إرسال تعميم تحفيزي: «أرسل تعميم: شكراً للفريق على أدائكم المميز».',
  ];
  return { matched: true, title: 'التقييم الشامل للفريق (15 يوماً)', advice, steps, script: '' };
}

function tryChatRecommendation(qNorm) {
  if (!/(رشح|ترشيح|تاهيل|مؤهل|يناسب|منشاه عمرها|عميل عمر|سجله عمره|ايش يناسب|وش يناسب)/.test(qNorm)) return null;
  const ageMonths = parseMonthsFromText(qNorm) || 0;
  const revMatch = qNorm.match(/(?:ايراد|مبيعات|دخل|مليون)[^\d]{0,12}(\d+(?:\.\d+)?)\s*(مليون|الف|الاف)?/) || qNorm.match(/(\d+(?:\.\d+)?)\s*(مليون)/);
  let annualRevenue = 0;
  if (revMatch) {
    const val = Number(revMatch[1]);
    const unit = revMatch[2] || '';
    annualRevenue = unit === 'مليون' ? val * 1_000_000 : (unit === 'الف' || unit === 'الاف') ? val * 1_000 : val;
  }
  const input = {
    ownership: /(اجنبي|مستثمر)/.test(qNorm) ? 'foreign' : 'saudi',
    entityType: /(متعدد|شركاء|شركه ذات)/.test(qNorm) ? 'multi_partner_company' : /(شخص واحد)/.test(qNorm) ? 'single_person_company' : 'establishment',
    ageMonths,
    annualRevenue,
    hasPOS: /(نقاط|شبكه|pos)/.test(qNorm),
    has24mReturns: /(24|سنتين|اقرارات)/.test(qNorm),
    taxReturnsCount: /(اقرارات|ضريبي)/.test(qNorm) ? 8 : 0,
    rajhiAccount: /(حساب راجحي|حساب في الراجحي|الراجحي)/.test(qNorm),
    hasDeferredInvoices: /(فواتير|مستخلص|مقاول)/.test(qNorm),
    acceptsContractAssignment: /(تنازل|عقد)/.test(qNorm),
    hasProperty: /(عقار|صك|رهن)/.test(qNorm),
  };
  const res = F.recommend(input);
  const ok = res.results.filter((r) => r.status !== 'ineligible');
  const near = res.results.filter((r) => r.status === 'ineligible' && r.nearMiss);
  if (!ageMonths && !annualRevenue && !input.hasPOS && !input.hasProperty && !input.hasDeferredInvoices) {
    return {
      matched: true,
      title: 'ترشيح سريع داخل الدردشة',
      advice: 'أعطني تفاصيل المنشأة في رسالة واحدة وسأرشح لك أفضل الجهات فوراً، مثال:\n«رشح جهة لمنشأة عمرها 24 شهر وعندها نقاط بيع وإيراداتها 3 مليون»',
      steps: ['اذكر: عمر المنشأة (أشهر/سنوات)، هل يوجد نقاط بيع، الإيرادات السنوية، وهل المالك سعودي أو مستثمر أجنبي.'],
      script: '',
    };
  }
  const lines = ok.length
    ? ok.map((r, i) => `${i + 1}. ${r.entity} — ${r.product} (${r.status === 'eligible' ? 'مؤهل ✓' : 'مؤهل بشروط'}) · الفائدة: ${r.rateText}`)
    : ['لا توجد جهة مطابقة بالكامل بالبيانات المذكورة حالياً.'];
  const nearTxt = near.length ? `\n\nقريبة من الأهلية (ينقصها شرط واحد):\n${near.slice(0, 3).map((r) => `• ${r.entity} (${r.product}): ${r.fails.join('، ')}`).join('\n')}` : '';
  return {
    matched: true,
    title: `نتيجة الترشيح الذكي (${ok.length} جهة مناسبة)`,
    advice: `بناءً على المعطيات (العمر: ${ageMonths || 'غير محدد'} شهر · نقاط بيع: ${input.hasPOS ? 'نعم' : 'لا'} · الإيرادات: ${annualRevenue ? fmtMoneyAr(annualRevenue) : 'غير محددة'}):\n\n${lines.join('\n')}${nearTxt}`,
    steps: res.advice.slice(0, 3),
    script: '',
  };
}

function askMentor(question = '', userId, s = getSettings(), opts = {}) {
  const qText = String(question || '').trim();
  const qNorm = normAr(qText);
  const isAdmin = !!opts.isAdmin;
  const history = Array.isArray(opts.history) ? opts.history : [];
  const products = F.getProducts(false);
  const today = tzDate(new Date(), s.timezone);

  // 0. ترشيح تمويلي فوري داخل الدردشة
  const recHit = tryChatRecommendation(qNorm);
  if (recHit) return recHit;

  // 1. حاسبة قسط سريعة داخل الدردشة عند ذكر مبلغ + (قسط/احسب/حسبة)
  const calcAmount = parseAmountFromText(qNorm);
  if (calcAmount && /(قسط|احسب|حسبه|حاسبه|كم يطلع|كم يكون|اجمالي)/.test(qNorm)) {
    const matchedProds = matchFinancingProducts(qNorm, products);
    const chosen = matchedProds[0] || null;
    const months = parseMonthsFromText(qNorm) || chosen?.termMonths || 36;
    const annualRate = chosen?.annualRate ?? (chosen?.monthlyRate ? chosen.monthlyRate * 12 : 0.10);
    const adminFeeRate = chosen?.adminFee || 0;
    const years = months / 12;
    const totalProfit = calcAmount * annualRate * years;
    const adminFeeAmt = calcAmount * adminFeeRate;
    const totalRepay = calcAmount + totalProfit;
    const monthly = totalRepay / months;
    const title = chosen ? `حسبة تمويل تقريبية — ${chosen.entity}` : 'حسبة تمويل تقريبية';
    const advice = [
      `حسبة تمويل لمبلغ ${fmtMoneyAr(calcAmount)} لمدة ${months} شهراً${chosen ? ` لدى ${chosen.entity} (${chosen.rateText})` : ` (بفائدة افتراضية ${+(annualRate * 100).toFixed(1)}% سنوياً)`}:`,
      `• القسط الشهري التقريبي: ${fmtMoneyAr(monthly)}`,
      `• إجمالي الأرباح / الفائدة: ${fmtMoneyAr(totalProfit)}`,
      adminFeeAmt > 0 ? `• الرسوم الإدارية (${+(adminFeeRate * 100).toFixed(1)}%): ${fmtMoneyAr(adminFeeAmt)}` : null,
      `• إجمالي السداد: ${fmtMoneyAr(totalRepay)}`,
    ].filter(Boolean).join('\n');
    return {
      matched: true,
      title,
      advice,
      steps: chosen ? [`الحد الأقصى للجهة: ${fmtMoneyAr(chosen.maxAmount)}`, `عمر المنشأة المطلوب: ${chosen.age}`] : ['يمكنك ذكر اسم الجهة (مثل: الراجحي، تأجير، إمكان، التنمية، الأولى) للحساب بنسبة فائدتها الدقيقة.'],
      script: '',
    };
  }

  // 1.5 إشراف مباشر على موظف محدد (للمدير)
  if (isAdmin) {
    const targetEmp = findMentionedEmployee(qNorm, history);
    if (targetEmp && /(تقرير|اداء|وضع|ملف|تفاصيل|حاله|اخبار|كيف|متابع|معاملات|حضور)/.test(qNorm)) {
      return buildEmployeeSupervisorReport(targetEmp, today, s);
    }
    if (/(تقييم الفريق|تقييم الموظفين|اداء الفريق|اداء الموظفين|افضل موظف|اضعف موظف|ترتيب الموظفين|ملخص اليوم|ملخص الاداء)/.test(qNorm)) {
      return buildTeamLeaderboard(today, s);
    }
    if (/(لم يرفع|ما رفع|التقارير اليوميه|تقارير اليوم|تقارير الموظفين)/.test(qNorm)) {
      const emps = q.all("SELECT id, full_name FROM users WHERE role = 'employee' AND approval_status = 'approved' AND active = 1 ORDER BY full_name");
      const reps = q.all('SELECT r.*, u.full_name FROM reports r JOIN users u ON u.id = r.user_id WHERE r.date = ?', today);
      const repSet = new Set(reps.map((r) => r.user_id));
      const missing = emps.filter((e) => !repSet.has(e.id));
      const advice = [
        `حالة التقارير اليومية (${today}):`,
        `• رفعوا التقرير (${reps.length}): ${reps.length ? reps.map((r) => `${r.full_name}${r.done_text ? ` (${String(r.done_text).slice(0, 45)})` : ''}`).join(' | ') : 'لا أحد بعد'}`,
        `• لم يرفعوا التقرير بعد (${missing.length}): ${missing.length ? missing.map((e) => e.full_name).join('، ') : 'الجميع رفع تقريره ✓'}`,
      ].join('\n');
      return {
        matched: true,
        title: 'متابعة التقارير اليومية',
        advice,
        steps: missing.length ? [`يمكنك تذكيرهم فوراً بكتابة: «أرسل تعميم: يرجى رفع التقرير اليومي قبل نهاية الدوام».`] : [],
        script: '',
      };
    }
  }

  // 2. البحث الذكي عن جهة تمويلية محددة (الراجحي، إمكان، التنمية، الأولى، تأجير، الرهن العقاري، أو أي جهة مضافة)
  const matchedProds = matchFinancingProducts(qNorm, products);
  if (matchedProds.length) {
    const askRate = /(فايد|نسب|ربح|رسوم|هامش|كم)/.test(qNorm);
    const askDocs = /(مستند|اوراق|ورق|وثايق|متطلب|ملف)/.test(qNorm);
    const askCond = /(شرط|شروط|عمر|ايراد|مديون|يقبل|تقبل|اجنبي|سعودي)/.test(qNorm);
    const focus = askDocs ? 'docs' : askCond ? 'conditions' : askRate ? 'rate' : 'full';
    const header = matchedProds.length === 1
      ? `بيانات ${matchedProds[0].entity} (${matchedProds[0].product}):`
      : `إليك تفاصيل المنتجات المتوفرة (${matchedProds.length}):`;
    const advice = `${header}\n\n${matchedProds.map((p) => formatProductDetails(p, focus)).join('\n\n')}`;
    const steps = [];
    if (!askDocs) steps.push('يمكنك سؤالي عن "مستندات ' + matchedProds[0].entity + '" لعرض القائمة الكاملة.');
    steps.push('يمكنك طلب حسبة سريعة مثل: "احسب قسط 500 الف في ' + matchedProds[0].entity + '".');
    return { matched: true, title: matchedProds[0].entity, advice, steps, script: '' };
  }

  // 3. مقارنات واستعلامات عامة عن الجهات التمويلية والفوائد
  if (/(اقل فايد|ارخص|مقارن|مقارنه|الفوايد|فوايد الشرك|فوايد الجه|نسب الفايد|نسبه الفايد)/.test(qNorm)) {
    const ranked = [...products].sort((a, b) => (a.annualRate ?? 99) - (b.annualRate ?? 99));
    const lines = ranked.map((p, i) => `${i + 1}. ${p.entity} (${p.product}) — الفائدة: ${p.rateText}${p.termMonths ? ` · المدة: ${p.termMonths} شهر` : ''}${p.maxAmount ? ` · حتى ${fmtMoneyAr(p.maxAmount)}` : ''}`);
    return {
      matched: true,
      title: 'مقارنة نسب الفائدة في الجهات التمويلية',
      advice: `مقارنة الفوائد للجهات التمويلية المفعّلة حالياً (${ranked.length} جهة/منتج) مرتبة من الأقل فائدة:\n\n${lines.join('\n')}`,
      steps: ['للتفاصيل الكاملة أو المستندات، اكتب اسم الجهة (مثلاً: شروط شركة تأجير، أو مستندات إمكان).'],
      script: '',
    };
  }

  if (/(اطول مد|اعلي مبلغ|اكبر مبلغ|حد اقصي)/.test(qNorm)) {
    const byTerm = [...products].filter((p) => p.termMonths).sort((a, b) => b.termMonths - a.termMonths);
    const lines = byTerm.map((p) => `• ${p.entity} (${p.product}): المدة حتى ${p.termMonths} شهراً · الفائدة ${p.rateText}${p.maxAmount ? ` · الحد الأقصى ${fmtMoneyAr(p.maxAmount)}` : ''}`);
    return {
      matched: true,
      title: 'مقارنة المدد والحدود القصوى للتمويل',
      advice: `الجهات التمويلية مرتبة حسب أطول مدة سداد:\n\n${lines.join('\n')}`,
      steps: ['ملاحظة: الراجحي وإمكان وتأجير تصل مدتها إلى 36 شهراً.'],
      script: '',
    };
  }

  if (/(نقاط بيع|نقاط البيع|pos|شبكه|مبيعات شبكه)/.test(qNorm)) {
    const posProds = products.filter((p) => p.rules?.requirePOS || normAr(p.product).includes('نقاط'));
    const lines = posProds.map((p) => formatProductDetails(p, 'rate'));
    return {
      matched: true,
      title: 'جهات تمويل نقاط البيع (POS)',
      advice: `الجهات المتاحة لتمويل نقاط البيع (${posProds.length}):\n\n${lines.join('\n\n')}`,
      steps: ['استخدم أداة الترشيح الذكي لإدخال عمر المنشأة والتحقق من الأهلية الدقيقة.'],
      script: '',
    };
  }

  if (/(اقرار|ضريب|زكاه)/.test(qNorm)) {
    const taxProds = products.filter((p) => normAr(p.product).includes('اقرار') || p.rules?.require24mReturns || (p.rules?.minTaxReturns || 0) > 0);
    const lines = taxProds.map((p) => formatProductDetails(p, 'rate'));
    return {
      matched: true,
      title: 'جهات تمويل الإقرارات الضريبية',
      advice: `الجهات التي تعتمد على الإقرارات الضريبية (${taxProds.length}):\n\n${lines.join('\n\n')}`,
      steps: ['الراجحي يشترط حساباً بنكياً لديه، بينما إمكان لا تشترط بنكاً محدداً وتقبل عميل نقاط الراجحي كتمويل إضافي.'],
      script: '',
    };
  }

  if (/(فواتير|مستخلص|مقاول|اجل)/.test(qNorm)) {
    const invProds = products.filter((p) => p.rules?.requireDeferredInvoices || normAr(p.product).includes('فواتير'));
    const lines = invProds.map((p) => formatProductDetails(p, 'full'));
    return {
      matched: true,
      title: 'تمويل الفواتير الآجلة والمستخلصات',
      advice: lines.length ? lines.join('\n\n') : 'لا توجد حالياً جهة مفعّلة لفواتير الآجل في الدليل.',
      steps: [],
      script: '',
    };
  }

  if (/(اجنبي|مستثمر|استثمار اجنبي)/.test(qNorm)) {
    const lines = products.map((p) => `• ${p.entity} (${p.product}): ${p.age} · الفائدة ${p.rateText}`);
    return {
      matched: true,
      title: 'شروط عمر المنشأة للاستثمار الأجنبي',
      advice: `متطلبات عمر المنشأة عبر الجهات التمويلية:\n\n${lines.join('\n')}`,
      steps: ['للاستثمار الأجنبي يُضاف مستند «ترخيص الاستثمار الأجنبي» تلقائياً إلى قائمة المستندات.'],
      script: '',
    };
  }

  if (/(كل الجهات|الجهات التمويليه|الشركات التمويليه|قائمه الشركات|قائمه الجهات|ما هي الشركات|وش الشركات|وش الجهات|جهات التمويل|شركات التمويل)/.test(qNorm)) {
    const lines = products.map((p, i) => `${i + 1}. ${p.entity} — ${p.product}\n   الفائدة: ${p.rateText}${p.termMonths ? ` · المدة: ${p.termMonths} شهر` : ''}${p.maxAmount ? ` · حتى ${fmtMoneyAr(p.maxAmount)}` : ''}`);
    return {
      matched: true,
      title: `دليل الجهات التمويلية المفعّلة (${products.length})`,
      advice: `الجهات والمنتجات التمويلية المسجلة حالياً في النظام:\n\n${lines.join('\n')}`,
      steps: ['اكتب اسم أي جهة (مثل: فائدة تأجير، شروط إمكان، مستندات الراجحي) لعرض تفاصيلها الكاملة.'],
      script: '',
    };
  }

  // 4. استعلامات حية عن بيانات الفريق / الحضور / المعاملات / المنشآت / مهام الموظف
  if (/(موظف|فريق|حضور|تأخير|تاخير|غياب|لم يحضر|طلبات التسجيل|موافقه)/.test(qNorm) && isAdmin) {
    const emps = q.all("SELECT id, full_name, active, approval_status FROM users WHERE role = 'employee'");
    const approved = emps.filter((e) => e.approval_status === 'approved' && e.active);
    const pending = emps.filter((e) => e.approval_status === 'pending');
    const att = q.all('SELECT a.user_id, a.late_minutes, a.check_in_at, u.full_name FROM attendance a JOIN users u ON u.id = a.user_id WHERE a.date = ? AND a.check_in_at IS NOT NULL', today);
    const presentIds = new Set(att.map((a) => a.user_id));
    const absent = approved.filter((e) => !presentIds.has(e.id));
    const late = att.filter((a) => a.late_minutes > 0);
    const advice = [
      `ملخص الفريق والحضور اليوم (${today}):`,
      `• الموظفون النشطون: ${approved.length}`,
      `• الحاضرون اليوم: ${att.length} من ${approved.length}`,
      late.length ? `• المتأخرون اليوم (${late.length}): ${late.map((x) => `${x.full_name} (${x.late_minutes} د)`).join('، ')}` : '• لا يوجد متأخرون اليوم.',
      absent.length ? `• لم يسجلوا حضور بعد (${absent.length}): ${absent.map((x) => x.full_name).join('، ')}` : '• جميع الموظفين النشطين حاضرون ✓',
      pending.length ? `• طلبات تسجيل بانتظار موافقتك (${pending.length}): ${pending.map((p) => p.full_name).join('، ')}` : '• لا توجد طلبات تسجيل معلقة حالياً.',
    ].join('\n');
    const steps = [];
    if (pending.length) steps.push('اكتب «اعتمد كل الطلبات المعلقة» أو «اعتمد <الاسم>» للموافقة فوراً من هنا.');
    if (absent.length) steps.push(`يمكنك إرسال تذكير فوري: «نبه ${absent[0].full_name}: يرجى تسجيل الحضور ومباشرة العمل».`);
    return { matched: true, title: 'ملخص الفريق والحضور', advice, steps, script: '' };
  }

  if (!isAdmin && /(تارجت|الهدف|هدفي|تحفيز|كم باقي)/.test(qNorm)) {
    const st = dayStats(userId, today, s);
    const ev = computeEvaluation(userId, today, s);
    const ncTarget = Number(s.daily_new_contacts_target) || 3;
    const remT = Math.max(0, st.target - st.touches);
    const remC = Math.max(0, ncTarget - st.newContacts);
    const advice = [
      `متابعة تارجت اليوم (${today}) — تقييمك الحالي: ${ev.score}/100 (${ev.grade}):`,
      `• التواصل اليومي: ${st.touches} / ${st.target}${remT ? ` (متبقي ${remT})` : ' ✓ مكتمل!'}`,
      `• منشآت / عملاء جدد: ${st.newContacts} / ${ncTarget}${remC ? ` (متبقي ${remC})` : ' ✓ مكتمل!'}`,
      `• عروض تمويل مرسلة اليوم: ${st.offers}`,
      remT > 0 || remC > 0
        ? '\nأنت أفضل وقادر تقفّل التارجت اليوم! ابدأ الآن بـ 5 مكالمات مركزة وستشوف الفرق فوراً.'
        : '\nأداء بطولي اليوم! حققت تارجت اليوم بالكامل — ركز الآن على إغلاق الصفقات الجارية.',
    ].join('\n');
    return { matched: true, title: 'متابعة تارجت اليوم', advice, steps: ['اكتب «أعطني مهام اليوم» لأجهز لك قائمة مهام فورية في صفحتك اليومية.'], script: '' };
  }

  if (/(تقييم الوسطا|افضل وسيط|اداء الوسطا|ترتيب الوسطا)/.test(qNorm)) {
    const brokers = isAdmin
      ? q.all("SELECT id, name, company FROM contacts WHERE type = 'broker' AND archived = 0 LIMIT 40")
      : q.all("SELECT id, name, company FROM contacts WHERE owner_id = ? AND type = 'broker' AND archived = 0 LIMIT 40", userId);
    if (!brokers.length) {
      return { matched: true, title: 'تقييم الوسطاء', advice: 'لا يوجد وسطاء مسجلون حالياً لتقييمهم.', steps: ['أضف الوسطاء في قسم «المنشآت والعملاء ← وسطائي» ليتم تقييم أدائهم تلقائياً.'], script: '' };
    }
    const ranked = brokers.map((b) => computeBrokerScore(b.id, s)).filter(Boolean).sort((a, b) => b.score - a.score);
    const lines = ranked.slice(0, 8).map((r, i) => `${i + 1}. ${r.name}${r.company ? ` (${r.company})` : ''} — ${r.score}/100 (${r.grade}) · طلباته: ${r.referredTotal} (مكتملة: ${r.successful} · مرفوضة: ${r.rejected} · ناقصة: ${r.incomplete} · استكمال ${r.completionRate}%)`);
    return {
      matched: true,
      title: `تقييم الوسطاء (${ranked.length})`,
      advice: `ترتيب وتقييم الوسطاء حسب التواصل وفاعلية واستكمال الطلبات:\n\n${lines.join('\n')}`,
      steps: [`الأقوى أداءً: ${ranked[0].name} (${ranked[0].score}/100) — ركّز على تقوية العلاقة معه.`],
      script: '',
    };
  }

  if (!isAdmin && /(وسيط|وسطا|الوسطاء)/.test(qNorm)) {
    const brokers = q.all("SELECT id, name, company, phone, last_contact_at, created_at FROM contacts WHERE owner_id = ? AND type = 'broker' AND archived = 0 ORDER BY COALESCE(last_contact_at, '1970-01-01') ASC LIMIT 8", userId);
    if (!brokers.length) {
      return {
        matched: true,
        title: 'متابعة الوسطاء',
        advice: 'لا يوجد وسطاء مسجلون في قائمتك حالياً — إضافة 3 وسطاء نشطين (محاسبين أو معقبين) يضاعف صفقاتك الشهرية!',
        steps: ['أضف أول وسيط من صفحة «المنشآت والعملاء».'],
        script: '',
      };
    }
    const lines = brokers.map((b, i) => {
      const days = b.last_contact_at ? daysBetween(b.last_contact_at, s.timezone) : null;
      return `${i + 1}. ${b.name}${b.company ? ` (${b.company})` : ''}${b.phone ? ` — ${b.phone}` : ''} · ${days === null ? 'لم تتواصل معه بعد ⚠️' : `آخر تواصل منذ ${daysText(days)}`}`;
    });
    return {
      matched: true,
      title: `الوسطاء الذين يحتاجون تواصلك (${brokers.length})`,
      advice: `قائمة وسطائك مرتبة من الأقدم تواصلاً:\n\n${lines.join('\n')}`,
      steps: ['تواصل مع أول وسيطين الآن واسألهم عن أي منشآت لديهم تحتاج تمويل هذا الأسبوع.'],
      script: 'السلام عليكم أبو فلان، بشرني عنك؟ حبيت أطمن عليك وأذكرك إن عندنا عروض تمويل سريعة للمنشآت (نقاط بيع وإقرارات) — إذا عندك أي منشأة جاهزة أرسل لي بياناتها ونخدمها فوراً.',
    };
  }

  if (!isAdmin && /(لم تستكمل|نواقص|ناقص|طلبات ناقص|غير مكتمل)/.test(qNorm)) {
    const deals = q.all("SELECT * FROM deals WHERE assigned_to = ? AND status IN ('pending_accept','in_progress') ORDER BY deadline_at ASC LIMIT 10", userId);
    if (!deals.length) {
      return { matched: true, title: 'الطلبات غير المكتملة', advice: 'ممتاز! ليس لديك أي طلبات أو معاملات ناقصة حالياً ✓', steps: ['استثمر وقتك الآن في التواصل مع عملاء ووسطاء جدد أو نشر إعلان تسويقي.'], script: '' };
    }
    const lines = deals.map((dl, i) => {
      const label = dl.company || dl.client_name || dl.phone;
      if (dl.status === 'pending_accept') return `${i + 1}. ${label} — بانتظار استلامك للطلب فوراً ⚠️`;
      const m = getDealMissingDocs(dl);
      return `${i + 1}. ${label} — ${m.missing.length ? `ينقصها (${m.missing.length}): ${m.missing.slice(0, 3).join('، ')}` : 'مستنداتها مكتملة وجاهزة للرفع ✓'}`;
    });
    return {
      matched: true,
      title: `طلبات تحتاج استكمالاً (${deals.length})`,
      advice: `ملخص طلباتك الجارية والنواقص المطلوبة:\n\n${lines.join('\n')}`,
      steps: ['تواصل مع أصحاب الطلبات الناقصة الآن واطلب المستندات عبر واتساب لتسريع الرفع.'],
      script: '',
    };
  }

  if (!isAdmin && /(اعلان|إعلان|منشور|تسويق|محتوي|محتوى)/.test(qNorm)) {
    const ad = AD_TEMPLATES[Math.floor(Math.random() * AD_TEMPLATES.length)] || AD_TEMPLATES[0];
    return {
      matched: true,
      title: `إعلان تسويقي جاهز — ${ad?.title || 'عرض تمويل منشآت'}`,
      advice: 'انشر هذا الإعلان اليوم على حالات واتساب ومجموعات التجار ولينكدإن لجذب عملاء جدد (لا تترك يومك بدون تسويق!):',
      steps: ['انسخ النص وعدّل رقم جوالك في الأسفل، ثم انشره الآن وسجّل أي استفسار فوراً.'],
      script: ad?.body || 'تمويل سريع للمنشآت والمؤسسات عبر جنان برو — تواصل معنا الآن لدراسة أهليتك مجاناً!',
    };
  }

  if (!isAdmin && /(ماذا افعل|وش اسوي|مهامي|خطتي|ابدأ ب|عملاء يحتاجون|من اتواصل|اولوياتي)/.test(qNorm)) {
    const br = computeRobotBriefing(userId, '', s);
    const staleContacts = q.all("SELECT name, company, phone, type, last_contact_at FROM contacts WHERE owner_id = ? AND archived = 0 ORDER BY COALESCE(last_contact_at, '1970-01-01') ASC LIMIT 5", userId);
    const advice = [
      'أولوياتك العملية الآن بناءً على بياناتك الحية:',
      ...(br.messages.slice(0, 5).map((m, i) => `${i + 1}. ${m.text}`)),
      staleContacts.length ? `\nأول 5 جهات اتصال تحتاج تواصلك الآن:\n${staleContacts.map((c) => `• ${c.type === 'broker' ? '[وسيط] ' : ''}${c.company || c.name}${c.phone ? ` (${c.phone})` : ''}`).join('\n')}` : '',
    ].filter(Boolean).join('\n');
    return { matched: true, title: 'خطة عملك الفورية', advice, steps: ['اكتب «أعطني مهام اليوم» وسأضيف هذه المهام تلقائياً إلى جدول مهامك اليومي لتنفذها واحدة تلو الأخرى!'], script: '' };
  }

  if (/(معامل|صفق|ملفاتي|متاخر)/.test(qNorm)) {
    const rows = isAdmin
      ? q.all("SELECT d.company, d.client_name, d.status, d.deadline_at, u.full_name AS emp FROM deals d JOIN users u ON u.id = d.assigned_to WHERE d.status != 'cancelled' ORDER BY d.created_at DESC LIMIT 50")
      : q.all("SELECT company, client_name, status, deadline_at FROM deals WHERE assigned_to = ? AND status != 'cancelled' ORDER BY created_at DESC LIMIT 50", userId);
    const pend = rows.filter((x) => x.status === 'pending_accept');
    const prog = rows.filter((x) => x.status === 'in_progress');
    const comp = rows.filter((x) => x.status === 'completed');
    const overdue = prog.filter((x) => x.deadline_at && new Date(x.deadline_at).getTime() < Date.now());
    const advice = [
      `${isAdmin ? 'ملخص معاملات الفريق' : 'ملخص معاملاتك الحالية'}:`,
      `• بانتظار الاستلام: ${pend.length}`,
      `• قيد التجهيز: ${prog.length}${overdue.length ? ` (منها ${overdue.length} متأخرة ⚠️)` : ''}`,
      `• تم تقديمها: ${comp.length}`,
      overdue.length ? `\nالمعاملات المتأخرة التي تحتاج تدخلاً فورياً:\n${overdue.slice(0, 5).map((r) => `• ${r.company || r.client_name}${r.emp ? ` — الموظف: ${r.emp}` : ''}`).join('\n')}` : '',
      rows.length ? `\nأحدث المعاملات:\n${rows.slice(0, 5).map((r) => `• ${r.company || r.client_name}${r.emp ? ` (${r.emp})` : ''} — ${r.status === 'completed' ? 'مقدّمة' : r.status === 'pending_accept' ? 'بانتظار الاستلام' : 'قيد التجهيز'}`).join('\n')}` : '',
    ].filter(Boolean).join('\n');
    const steps = isAdmin && overdue.length ? [`يمكنك تنبيه الموظف فوراً بكتابة: «نبه ${overdue[0].emp}: يرجى سرعة إنجاز معاملة ${overdue[0].company || overdue[0].client_name}».`] : [];
    return { matched: true, title: 'ملخص المعاملات', advice, steps, script: '' };
  }

  if (/(منشا|منشات|عملا|وسطا)/.test(qNorm) && /(كم|عدد|اخر|قائمه|ملخص|منشاتي)/.test(qNorm)) {
    const ests = q.all('SELECT name, phone, city FROM establishments ORDER BY created_at DESC LIMIT 6');
    const totalEst = q.get('SELECT COUNT(*) n FROM establishments').n;
    const advice = `إجمالي المنشآت المسجلة في النظام: ${totalEst} منشأة.${ests.length ? `\n\nأحدث المنشآت:\n${ests.map((e) => `• ${e.name}${e.city ? ` (${e.city})` : ''}${e.phone ? ` — ${e.phone}` : ''}`).join('\n')}` : ''}`;
    return { matched: true, title: 'ملخص المنشآت', advice, steps: [], script: '' };
  }

  if (/(خطاب|صياغ|رساله عرض|عرض تمويل|نموذج خطاب)/.test(qNorm)) {
    const tpl = q.get('SELECT title, body FROM letter_templates ORDER BY id ASC LIMIT 1');
    return {
      matched: true,
      title: tpl?.title || 'نموذج خطاب عرض تمويل',
      advice: 'إليك صياغة جاهزة يمكنك نسخها وتعديل بيانات المنشأة فيها (أو استخدام «مولّد الخطابات» لطباعتها PDF):',
      steps: ['استبدل القيم بين {{ }} ببيانات المنشأة والجهة المرشحة.'],
      script: tpl?.body || 'السادة / {{اسم_المنشأة}} المحترمين، يسرنا في جنان برو تقديم عرض التمويل المبدئي لكم...',
    };
  }

  // 5. بنك أسئلة المبيعات والتسويق (مع مطابقة عربية مرنة)
  const matched = COACH_QA.find((item) => item.id === qText || item.keywords.some((kw) => qNorm.includes(normAr(kw))));
  if (matched) return { matched: true, ...matched };

  // 6. تقييم الأداء اليومي (يظهر فقط عند السؤال عنه)
  if (/(تقييم|ادائي|نقاطي|درجتي|كم تقييمي)/.test(qNorm)) {
    if (isAdmin) return buildTeamLeaderboard(today, s);
    const ev = computeEvaluation(userId, today, s);
    return {
      matched: true,
      title: 'تقييمك اليومي الآن',
      advice: `تقييمك الحالي اليوم ${ev.score}/100 (${ev.grade}). ${ev.summary}`,
      steps: ev.improvements.length ? ev.improvements : ['أداؤك ممتاز اليوم — استمر على هذا المستوى!'],
      script: '',
    };
  }

  // 7. رد تفاعلي واضح ومفيد حسب الدور (مدير / موظف)
  const entityNames = [...new Set(products.map((p) => p.entity))].slice(0, 6).join('، ');
  return {
    matched: false,
    title: isAdmin ? 'أوامر المشرف التنفيذي الذكي' : 'كيف أقدر أساعدك الآن؟',
    advice: isAdmin
      ? `أهلاً بك يا مدير — أنا مشرفك التنفيذي المتصل ببيانات الفريق والجهات التمويلية (${entityNames}). أستطيع التحليل والتنفيذ الفوري بأوامر مباشرة:`
      : `لم أفهم سؤالك بدقة: "${qText}".\nأستطيع الإجابة فوراً على بيانات الموقع والجهات التمويلية المسجلة (${entityNames}) ومساعدتك في عملك اليومي.`,
    steps: isAdmin
      ? [
        'إشراف فوري: «تقييم الفريق اليوم»، «تقرير <اسم الموظف>»، «من لم يحضر؟»، «من لم يرفع التقرير؟»، «المعاملات المتأخرة».',
        'تنفيذ مباشر: «اعتمد <اسم الموظف>»، «اعتمد كل الطلبات المعلقة»، «نبه <اسم الموظف>: <رسالتك>»، «أرسل تعميم: <الرسالة>».',
        'الجهات والترشيح: «فائدة شركة تأجير كم؟»، «أقل فائدة»، «رشح جهة لمنشأة عمرها 24 شهر ونقاط بيع»، «احسب قسط 500 الف في تأجير».',
      ]
      : [
        'الجهات التمويلية: «فائدة شركة تأجير كم؟»، «شروط إمكان»، «مستندات الراجحي»، «أقل فائدة».',
        'الترشيح والحاسبة: «رشح جهة لمنشأة عمرها 18 شهر ونقاط بيع»، «احسب قسط 500 الف على 36 شهر في تأجير».',
        'عملك اليومي: «ماذا أفعل الآن؟»، «معاملاتي»، «خطاب عرض تمويل».',
      ],
    script: '',
  };
}

/** المساعد الذكي للمدير — ملخص حي فوري لكل ما يحدث في الفريق والمعاملات والمنشآت */
function computeAdminBriefing(s = getSettings()) {
  const tz = s.timezone || 'Asia/Riyadh';
  const today = tzDate(new Date(), tz);
  const hour = tzHour(new Date(), tz);
  const timeNow = formatTimeNowAr(tz);
  const greet = (hour >= 5 && hour < 12) ? 'صباح الخير' : (hour >= 12 && hour < 17) ? 'مساء النور' : 'مساء الخير';
  const messages = [];

  // 1. معاملات تجاوزت أو اقتربت من انتهاء المهلة
  const activeDeals = q.all(`
    SELECT d.*, u.full_name AS assigned_name
    FROM deals d JOIN users u ON u.id = d.assigned_to
    WHERE d.status IN ('pending_accept', 'in_progress')
    ORDER BY COALESCE(d.deadline_at, d.created_at) ASC LIMIT 12
  `);
  for (const dl of activeDeals) {
    const label = dl.company || dl.client_name || dl.phone;
    if (dl.status === 'in_progress' && dl.deadline_at) {
      const daysLeft = Math.ceil((new Date(dl.deadline_at) - Date.now()) / 86400000);
      const elapsed = Math.max(0, (dl.sla_days || 10) - daysLeft);
      if (daysLeft <= 0) {
        messages.push({
          tone: 'danger', icon: 'alert',
          text: `${dl.assigned_name} تجاوز مهلة ${dl.sla_days || 10} أيام ولم يكمل معاملة "${label}" — تحتاج متابعة أو سحب وتحويل فوري.`,
          action: { label: 'افتح المعاملة', href: `#/deal/${dl.id}` },
        });
      } else if (daysLeft <= 3 || elapsed >= 7) {
        messages.push({
          tone: 'warn', icon: 'clock',
          text: `${dl.assigned_name} مضى له ${daysText(elapsed)} على معاملة "${label}" ولم يكملها بعد (متبقي ${daysText(daysLeft)}).`,
          action: { label: 'متابعة المعاملة', href: `#/deal/${dl.id}` },
        });
      }
    }
  }

  // 2. آخر المعاملات العشوائية التي تم توزيعها وإلى من ذهبت
  const recentDeals = q.all(`
    SELECT d.id, d.company, d.client_name, d.phone, d.status, u.full_name AS assigned_name
    FROM deals d JOIN users u ON u.id = d.assigned_to
    ORDER BY d.created_at DESC LIMIT 3
  `);
  for (const dl of recentDeals) {
    const label = dl.company || dl.client_name || dl.phone;
    const stTxt = dl.status === 'pending_accept' ? 'وبانتظار استلامه لها' : dl.status === 'completed' ? 'وقد أكمل تقديمها ✓' : 'وهو يعمل على تجهيزها الآن';
    messages.push({
      tone: dl.status === 'completed' ? 'ok' : 'info', icon: 'spark',
      text: `المعاملة العشوائية "${label}" ذهبت إلى ${dl.assigned_name} (${stTxt}).`,
      action: { label: 'التفاصيل', href: `#/deal/${dl.id}` },
    });
  }

  // 3. أحدث المنشآت التي أضافها الموظفون وما زالوا يستكملون بياناتها
  const recentEsts = q.all(`
    SELECT e.name, e.created_at, e.incomplete_reason, u.full_name AS emp_name
    FROM establishments e JOIN users u ON u.id = e.registered_by
    WHERE u.role = 'employee'
    ORDER BY e.created_at DESC LIMIT 3
  `);
  for (const e of recentEsts) {
    messages.push({
      tone: 'info', icon: 'briefcase',
      text: `${e.emp_name} أضاف منشأة "${e.name}"${e.incomplete_reason ? ` (ملاحظة: ${e.incomplete_reason})` : ' وما زال يستكمل بياناتها ومتابعتها'}.`,
      action: { label: 'قسم المنشآت', href: '#/admin/establishments' },
    });
  }

  // 4. الحضور والتأخير اليوم وطلبات الموافقة
  const lateRows = q.all(`
    SELECT u.full_name, a.late_minutes FROM attendance a JOIN users u ON u.id = a.user_id
    WHERE a.date = ? AND a.late_minutes > 0 ORDER BY a.late_minutes DESC LIMIT 3
  `, today);
  if (lateRows.length) {
    messages.push({
      tone: 'warn', icon: 'clock',
      text: `تأخير عن الدوام اليوم: ${lateRows.map((r) => `${r.full_name} (${formatMinsAr(r.late_minutes)})`).join('، ')}.`,
      action: { label: 'سجل الحضور', href: '#/admin/attendance' },
    });
  }

  const pendingUsers = q.all("SELECT id, full_name, username, phone FROM users WHERE approval_status = 'pending' ORDER BY created_at DESC LIMIT 5");
  for (const pu of pendingUsers) {
    messages.push({
      tone: 'danger', icon: 'users',
      text: `طلب تسجيل موظف جديد: "${pu.full_name}" (@${pu.username}${pu.phone ? ' · ' + pu.phone : ''}) — هل أقبله لك الآن؟`,
      approveUserId: pu.id,
      action: { label: 'إدارة الموظفين', href: '#/admin/users' },
    });
  }

  // 5. اقتراحات ذكية للمدير لعرض التمويل على المنشآت أو استكمال بياناتها للترشيح
  const unrecommended = q.get(`
    SELECT c.id, c.name, c.company, c.status
    FROM contacts c
    WHERE c.archived = 0 AND c.type IN ('client', 'company') AND c.status NOT IN ('funded', 'rejected', 'lost')
      AND NOT EXISTS (SELECT 1 FROM recommendations r WHERE r.contact_id = c.id)
    ORDER BY c.created_at DESC LIMIT 1
  `);
  if (unrecommended) {
    const estName = unrecommended.company || unrecommended.name;
    messages.push({
      tone: 'info', icon: 'bulb',
      text: `اقتراحي لك: لماذا لا نفحص أهلية منشأة "${estName}" ونعرض عليها أفضل جهة تمويلية تنطبق عليها؟ زوّدني ببياناتها (العمر، نقاط البيع، الإقرارات) لأرشّح لك العرض الأنسب فوراً!`,
      action: { label: 'فحص وترشيح الآن', href: `#/recommend/${unrecommended.id}` },
    });
  } else {
    const latestRec = q.get(`
      SELECT r.id, r.establishment, r.summary, r.contact_id
      FROM recommendations r
      WHERE r.eligible_count > 0
      ORDER BY r.created_at DESC LIMIT 1
    `);
    if (latestRec) {
      messages.push({
        tone: 'ok', icon: 'bulb',
        text: `فرصة جاهزة: منشأة "${latestRec.establishment || 'عميل'}" ينطبق عليها (${latestRec.summary}) — لماذا لا توجّه الموظف لعرض هذا التمويل عليها اليوم وإغلاق الصفقة؟`,
        action: latestRec.contact_id ? { label: 'ملف المنشأة', href: `#/contact/${latestRec.contact_id}` } : { label: 'أداة الترشيح', href: '#/recommend' },
      });
    } else {
      messages.push({
        tone: 'info', icon: 'bulb',
        text: 'نصيحة مساعدك الذكي: كلما زوّدني فريقك ببيانات المنشآت (العمر، نقاط البيع، الإقرارات، المديونية) أستطيع ترشيح أفضل جهة تمويلية وتنبيهك بالفرص الذهبية تلقائياً!',
        action: { label: 'جرّب أداة الترشيح', href: '#/recommend' },
      });
    }
  }

  if (!messages.length) {
    messages.push({
      tone: 'ok', icon: 'spark',
      text: `الوضع هادئ ومنظم الآن (${timeNow}) — لا توجد معاملات متأخرة أو طلبات معلقة. يمكنك توزيع معاملة جديدة عشوائياً على الفريق.`,
      action: { label: 'توزيع معاملة', href: '#/admin/deals' },
    });
  }

  return { greet, timeNow, messages: messages.slice(0, 9) };
}

module.exports = {
  computeAlerts, dayStats, computeEvaluation, computeComprehensiveScore, computeBrokerScore, generateDailyTasks, computeRobotBriefing, computeAdminBriefing,
  askMentor, normAr, findMentionedEmployee, COACH_QA, getDealMissingDocs, tipOfDay, ideaOfDay, TIPS, IDEAS, AD_TEMPLATES,
  tzDate, tzHour, addDays, dayStartIso, daysBetween,
};
