'use strict';
/** المرشد الذكي: يحسب التنبيهات والإحصاءات والنصائح لكل موظف */
const { q, getSettings } = require('./db');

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
      const msg = c.type === 'broker'
        ? `لقد مرّ ${daysText(days)} ولم تتصل على الوسيط ${c.name} تسلّم عليه وتسأله عن المعاملات الجديدة`
        : c.type === 'client'
          ? `لقد مرّ ${daysText(days)} ولم تتواصل مع العميل ${c.name} — تواصل معه الآن قبل أن يبرد الطلب`
          : `لقد مرّ ${daysText(days)} ولم تتواصل مع ${who}`;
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

module.exports = { computeAlerts, dayStats, tipOfDay, ideaOfDay, TIPS, IDEAS, AD_TEMPLATES, tzDate, tzHour, addDays, dayStartIso, daysBetween };
