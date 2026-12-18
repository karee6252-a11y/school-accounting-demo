/* ================================================================
   MOCK FIREBASE — DEMO MODE
   ----------------------------------------------------------------
   بديل كامل لـ Firebase SDK (compat) شغال جوه المتصفح بس، ببيانات وهمية.
   مفيش أي اتصال بأي سيرفر أو مشروع Firebase حقيقي.
   أي تعديل بيتحفظ في localStorage بتاع الزائر بس، وزرار "تصفير" بيرجّع الأصل.
   ================================================================ */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'demo_firestore_v2';

  function uid(prefix) { return (prefix || 'id') + '_' + Math.random().toString(36).slice(2, 10); }
  function deepClone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }

  /* ---------- Timestamp ---------- */
  function makeTimestamp(ms) {
    var seconds = Math.floor(ms / 1000);
    return {
      __ts: true, seconds: seconds, nanoseconds: 0,
      toDate: function () { return new Date(seconds * 1000); },
      toMillis: function () { return seconds * 1000; },
      isEqual: function (o) { return !!o && o.seconds === seconds; },
      toJSON: function () { return { __ts: true, seconds: seconds, nanoseconds: 0 }; }
    };
  }
  var Timestamp = {
    now: function () { return makeTimestamp(Date.now()); },
    fromDate: function (d) { return makeTimestamp(d.getTime()); },
    fromMillis: function (ms) { return makeTimestamp(ms); }
  };

  /* ---------- Sentinels ---------- */
  var DEL = { __op: 'delete' };
  function isOp(v, name) { return v && typeof v === 'object' && v.__op === name; }

  function normalizeForStorage(val) {
    if (val === null || val === undefined) return val;
    if (val.__isServerTimestamp) return { __ts: true, seconds: Math.floor(Date.now() / 1000), nanoseconds: 0 };
    if (val instanceof Date) return { __ts: true, seconds: Math.floor(val.getTime() / 1000), nanoseconds: 0 };
    if (val.__op) return val;
    if (Array.isArray(val)) return val.map(normalizeForStorage);
    if (typeof val === 'object') {
      if (val.__ts) return { __ts: true, seconds: val.seconds, nanoseconds: 0 };
      var out = {};
      for (var k in val) if (Object.prototype.hasOwnProperty.call(val, k)) out[k] = normalizeForStorage(val[k]);
      return out;
    }
    return val;
  }

  /* يطبق increment / delete / arrayUnion / arrayRemove على الدوكيومنت القديم */
  function applyOps(oldDoc, patch, nested) {
    var out = Object.assign({}, oldDoc || {});
    Object.keys(patch).forEach(function (k) {
      var v = patch[k];
      if (k.indexOf('.') > -1 && !nested) {
        var parts = k.split('.'); var head = parts.shift();
        var sub = {}; sub[parts.join('.')] = v;
        out[head] = applyOps(out[head] && typeof out[head] === 'object' ? out[head] : {}, sub, false);
        return;
      }
      if (isOp(v, 'delete')) { delete out[k]; return; }
      if (isOp(v, 'inc')) { out[k] = (Number(out[k]) || 0) + v.n; return; }
      if (isOp(v, 'union')) {
        var arr = Array.isArray(out[k]) ? out[k].slice() : [];
        v.items.forEach(function (it) { var s = JSON.stringify(it); if (!arr.some(function (x) { return JSON.stringify(x) === s; })) arr.push(it); });
        out[k] = arr; return;
      }
      if (isOp(v, 'remove')) {
        var keep = Array.isArray(out[k]) ? out[k] : [];
        var rm = v.items.map(function (x) { return JSON.stringify(x); });
        out[k] = keep.filter(function (x) { return rm.indexOf(JSON.stringify(x)) === -1; }); return;
      }
      out[k] = v;
    });
    return out;
  }
  function stripOps(doc) { return applyOps({}, doc); }

  function reviveForRead(val) {
    if (val === null || val === undefined) return val;
    if (Array.isArray(val)) return val.map(reviveForRead);
    if (typeof val === 'object') {
      if (val.__ts) return makeTimestamp(val.seconds * 1000);
      var out = {};
      for (var k in val) if (Object.prototype.hasOwnProperty.call(val, k)) out[k] = reviveForRead(val[k]);
      return out;
    }
    return val;
  }
  function cmpValue(v) {
    if (v && typeof v === 'object' && v.__ts) return v.seconds;
    return v;
  }

  /* ================= Seed (بيانات وهمية بالكامل) ================= */
  var DB = null;
  function pad(n) { return String(n).padStart(2, '0'); }
  function dayDate(daysAgo) { var d = new Date(); d.setHours(10, 0, 0, 0); d.setDate(d.getDate() - daysAgo); return d; }
  function dateStr(daysAgo) { var d = dayDate(daysAgo); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function ts(daysAgo, minutes) { var d = dayDate(daysAgo); d.setMinutes((minutes || 0) % 600); return { __ts: true, seconds: Math.floor(d.getTime() / 1000), nanoseconds: 0 }; }

  /* مولّد أرقام عشوائية ثابت — عشان البيانات تطلع نفس الشكل كل مرة */
  var seedState = 20261218;
  function rnd() { seedState = (seedState * 1103515245 + 12345) % 2147483648; return seedState / 2147483648; }
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }
  function rint(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }

  var FIRST_M = ['أحمد', 'محمد', 'يوسف', 'عمر', 'آدم', 'مالك', 'زياد', 'حمزة', 'علي', 'كريم', 'سيف', 'ياسين', 'مصطفى', 'إياد', 'تميم', 'معاذ', 'نوح', 'بلال'];
  var FIRST_F = ['سلمى', 'مريم', 'جنى', 'ملك', 'لينا', 'فريدة', 'نور', 'حبيبة', 'رقية', 'جودي', 'تالين', 'ليلى', 'هنا', 'كنزي', 'سارة', 'روان'];
  var FATHERS = ['خالد', 'وائل', 'عمرو', 'هشام', 'طارق', 'شريف', 'أيمن', 'حسام', 'ماجد', 'تامر', 'رامي', 'إيهاب', 'سامح', 'وليد', 'باسم', 'عادل', 'جمال', 'نبيل'];
  var FAMILY = ['عبد الله', 'السيد', 'محمود', 'إبراهيم', 'حسن', 'فتحي', 'منصور', 'سليمان', 'عبد الرحمن', 'الشناوي', 'النجار', 'رضوان', 'عثمان', 'البنا', 'صالح', 'زكي'];

  function stagesFor(sid) {
    try { if (typeof getSchoolStages === 'function') return getSchoolStages(sid); } catch (e) {}
    return {};
  }
  function schoolName(sid) {
    try { return SCHOOLS[sid].name; } catch (e) { return sid; }
  }
  function dateFields(ds) {
    try { if (typeof txDateFields === 'function') return txDateFields(ds); } catch (e) {}
    return {};
  }
  function stagePrice(stage, grade, item) {
    if (stage.prices && stage.prices[item]) return stage.prices[item];
    if (stage.gradeFees && stage.gradeFees[grade]) {
      var gf = stage.gradeFees[grade];
      if (item === 'مصروفات - قسط 1') return gf.inst1;
      if (item === 'مصروفات - قسط 2') return gf.inst2;
      if (item === 'مصروفات دراسية') return gf.total;
    }
    if (stage.otherPrices && stage.otherPrices[item]) return stage.otherPrices[item];
    if (stage.fees && stage.fees[item]) return stage.fees[item];
    return 0;
  }

  var PAY_TYPES = [['cash', 'نقدي'], ['cash', 'نقدي'], ['cash', 'نقدي'], ['instapay', 'إنستاباي'], ['bank_transfer', 'تحويل بنكي'], ['check', 'شيك']];
  var ITEM_PLAN = ['مصروفات - قسط 1', 'مصروفات - قسط 1', 'مصروفات - قسط 2', 'يونيفورم', 'باص', 'فايل', 'أبليكيشن', 'مصروفات دراسية'];
  var EXP_CATS = [['electricity', 'كهرباء', 1800, 4200], ['water', 'ماء', 300, 900], ['transport', 'بدل انتقال', 100, 400], ['buffet', 'بوفيه وضيافة', 150, 900],
    ['stationery', 'مكتبات', 200, 1600], ['mobile_charge', 'شحن موبايل', 50, 200], ['net_charge', 'شحن نت', 400, 900], ['events', 'حفلات', 1500, 6000], ['gifts', 'هدايا', 300, 1200]];
  var RECIPIENTS = ['أ. محمود سعيد', 'أ. منى عادل', 'عم رجب (العامل)', 'شركة الكهرباء', 'مكتبة النور', 'أ. هالة فاروق', 'سائق الباص'];

  function buildSeed() {
    seedState = 20261218;
    var seed = {};
    var tx = {}, debts = {}, exps = {}, sa = {}, party = {}, emps = {}, att = {}, leaves = {}, pens = {}, rews = {}, perms = {};
    var counters = {};
    var schoolIds = ['bristol', 'cardiff', 'stanford1', 'stanford2'];
    var ADMIN = 'admin@schools-demo.test';

    schoolIds.forEach(function (sid, si) {
      var stages = stagesFor(sid);
      var stageKeys = Object.keys(stages);
      if (!stageKeys.length) return;
      var nStudents = sid === 'bristol' ? 70 : 38;
      var receipt = 1000 + si * 1000;

      for (var s = 0; s < nStudents; s++) {
        var female = rnd() < 0.5;
        var name = (female ? pick(FIRST_F) : pick(FIRST_M)) + ' ' + pick(FATHERS) + ' ' + pick(FAMILY);
        var stKey = pick(stageKeys);
        var stage = stages[stKey];
        var grade = pick(stage.grades || ['Grade 1']);
        var nPays = rint(1, 3);

        /* طالب مسجّل في شئون الطلاب */
        var saId = 'sa_' + sid + '_' + s;
        sa[saId] = {
          schoolId: sid, studentName: name, studentNameEn: '', gender: female ? 'أنثى' : 'ذكر', nationality: 'مصري', religion: 'مسلم',
          grade: grade, classroom: grade + ' - ' + pick(['A', 'B', 'C']), secondLang: pick(['فرنساوي', 'ألماني']),
          fatherName: name.split(' ').slice(1).join(' '), fatherPhone: '0100000' + pad(s) + pad(si), fatherJob: pick(['مهندس', 'محاسب', 'طبيب', 'مدرس', 'أعمال حرة']),
          motherName: pick(FIRST_F) + ' ' + pick(FAMILY), motherPhone: '', address: 'عنوان تجريبي',
          status: rnd() < 0.18 ? 'pending' : 'active', registeredBy: 'shu2on@demo.demo-school.test',
          registeredAt: ts(rint(20, 120)), createdAt: ts(rint(20, 120))
        };

        for (var p = 0; p < nPays; p++) {
          var item = p === 0 ? pick(ITEM_PLAN.slice(0, 3)) : pick(ITEM_PLAN);
          var price = stagePrice(stage, grade, item) || rint(4, 18) * 500;
          var discount = rnd() < 0.12 ? Math.round(price * 0.1) : 0;
          var net = price - discount;
          var partial = rnd() < 0.2 && net > 3000;
          var amount = partial ? Math.round(net * (0.4 + rnd() * 0.4) / 50) * 50 : net;
          var debt = net - amount;
          /* أغلب العمليات في آخر 45 يوم + شوية النهاردة */
          var daysAgo = rnd() < 0.12 ? 0 : (rnd() < 0.75 ? rint(1, 45) : rint(46, 150));
          var ds = dateStr(daysAgo);
          var pt = pick(PAY_TYPES);
          var id = 'tx_' + sid + '_' + s + '_' + p;
          receipt += 1;
          var t = Object.assign({
            schoolId: sid, schoolName: schoolName(sid), studentName: name, stage: stKey, stageName: stage.labelAr || stKey,
            paymentTier: null, paymentTierName: null, grade: grade,
            paymentItems: [{ item: item, price: price, discount: discount, discountType: 'amount', netPrice: net }],
            paymentItem: item, totalDue: net, amount: amount, debt: debt, hasDebt: debt > 0,
            paymentType: pt[0], paymentTypeName: pt[1], receiptNumber: String(receipt), date: ds,
            notes: discount ? 'خصم إخوة' : '', createdBy: pick(['acc1@demo.demo-school.test', 'acc2@demo.demo-school.test', ADMIN]),
            createdAt: ts(daysAgo, rint(0, 420)), shu2onStudentId: saId
          }, dateFields(ds));
          if (debt > 0) {
            var dId = 'debt_' + id;
            t.debtId = dId;
            var settled = rnd() < 0.25;
            debts[dId] = Object.assign({
              schoolId: sid, studentName: name, stage: stKey, grade: grade, stageName: stage.labelAr || stKey,
              paymentItem: item, paymentTier: null, paymentTierName: null, totalDue: net,
              paid: settled ? net : amount, remaining: settled ? 0 : debt, transactionId: id, date: ds, createdAt: ts(daysAgo)
            }, { academicYear: dateFields(ds).academicYear || '' });
          }
          tx[id] = t;
        }

        if (rnd() < 0.35) {
          party['pa_' + sid + '_' + s] = {
            schoolId: sid, studentName: name, grade: grade, ticketId: 'TCK-' + (si + 1) + pad(s) + rint(10, 99),
            status: rnd() < 0.6 ? 'active' : 'pending', attendedAt: rnd() < 0.5 ? ts(1) : null, createdAt: ts(rint(2, 12)),
            price: 350, paymentType: 'cash'
          };
        }
      }

      /* مصروفات */
      for (var e = 0; e < (sid === 'bristol' ? 48 : 22); e++) {
        var c = pick(EXP_CATS);
        var ed = rnd() < 0.15 ? 0 : rint(1, 60);
        var eds = dateStr(ed);
        var df = dateFields(eds);
        exps['exp_' + sid + '_' + e] = {
          schoolId: sid, recipientName: pick(RECIPIENTS), date: eds, amount: Math.round(rint(c[2], c[3]) / 10) * 10,
          category: c[0], categoryLabel: c[1], customLabel: null, notes: '', createdBy: ADMIN, createdAt: ts(ed, rint(0, 400)),
          year: df.year, month: df.month, week: df.week
        };
      }

      /* موظفين */
      var JOBS = [['محاسب', 'الحسابات', 7500], ['مدرس لغة إنجليزية', 'التدريس', 9000], ['مدرسة رياضيات', 'التدريس', 8800], ['أخصائي اجتماعي', 'شئون الطلاب', 6500],
        ['سكرتارية', 'الإدارة', 5500], ['مشرف دور', 'الإشراف', 5000], ['عامل نظافة', 'الخدمات', 4200], ['سائق باص', 'النقل', 5200], ['مدرسة KG', 'التدريس', 7000], ['مسؤول IT', 'الإدارة', 8000]];
      var nEmp = sid === 'bristol' ? 18 : 8;
      for (var m = 0; m < nEmp; m++) {
        var job = JOBS[m % JOBS.length];
        var ef = rnd() < 0.5;
        var eid = 'emp_' + sid + '_' + m;
        emps[eid] = {
          schoolId: sid, nameAr: (ef ? pick(FIRST_F) : pick(FIRST_M)) + ' ' + pick(FATHERS) + ' ' + pick(FAMILY), nameEn: '', name: '',
          nationalId: '2900000000000' + pad(m), birthDate: (1975 + rint(0, 25)) + '-0' + rint(1, 9) + '-1' + rint(0, 9),
          phone: '01100000' + pad(m) + pad(si), email: '', address: 'عنوان تجريبي', dept: job[1], jobTitle: job[0],
          startDate: dateStr(rint(200, 2000)), endDate: null, docs: [], photo: null, status: m === nEmp - 1 ? 'resigned' : 'active',
          salary: job[2], insuranceStatus: rnd() < 0.7 ? 'مؤمن عليه' : 'غير مؤمن', insuranceAmount: 0, advance: 0,
          createdAt: ts(rint(200, 900)), createdBy: ADMIN, resignedAt: null, resignedNote: null
        };
        emps[eid].name = emps[eid].nameAr;
        for (var dd = 0; dd < 6; dd++) {
          att['att_' + eid + '_' + dd] = { schoolId: sid, empId: eid, employeeId: eid, date: dateStr(dd), status: rnd() < 0.88 ? 'present' : 'absent', checkIn: '07:' + pad(rint(30, 59)), createdAt: ts(dd) };
        }
        if (rnd() < 0.3) leaves['lv_' + eid] = { schoolId: sid, empId: eid, employeeId: eid, type: pick(['إجازة عارضة', 'إجازة اعتيادية', 'إجازة مرضية']), from: dateStr(rint(5, 30)), to: dateStr(rint(1, 4)), days: rint(1, 3), status: 'approved', createdAt: ts(10) };
        if (rnd() < 0.2) pens['pn_' + eid] = { schoolId: sid, empId: eid, employeeId: eid, reason: 'تأخير متكرر', amount: 100, date: dateStr(rint(1, 20)), createdAt: ts(8) };
        if (rnd() < 0.25) rews['rw_' + eid] = { schoolId: sid, empId: eid, employeeId: eid, reason: 'أداء متميز', amount: rint(2, 6) * 100, date: dateStr(rint(1, 30)), createdAt: ts(20) };
        if (rnd() < 0.2) perms['pm_' + eid] = { schoolId: sid, empId: eid, employeeId: eid, date: dateStr(rint(1, 10)), from: '10:00', to: '12:00', reason: 'ظرف شخصي', createdAt: ts(4) };
      }

      /* خزنة وعُهد */
      seed['custodians'] = seed['custodians'] || {};
      seed['custodians'][sid] = { schoolId: sid, vaultBalance: 18500 + si * 2500, prevAmount: 0, updatedAt: ts(0) };

      /* باصات */
      seed['busCompanies/' + sid + '/companies'] = {
        bc1: { schoolId: sid, name: 'شركة النقل الحديث', cars: 3, days: 26, monthly: 23400, subCount: 55, subVal: 600, subTotal: 33000, createdAt: ts(60), updatedAt: ts(2) },
        bc2: { schoolId: sid, name: 'مؤسسة الطريق للنقل', cars: 2, days: 26, monthly: 15600, subCount: 32, subVal: 600, subTotal: 19200, createdAt: ts(50), updatedAt: ts(3) }
      };
      seed['busCompanies/' + sid + '/companies/bc1/vehicles'] = {
        v1: { companyId: 'bc1', schoolId: sid, plate: 'أ ب ج 1234', lineNum: '1', route: 'الحي الأول', dayVal: 300, monthlyCost: 7800, createdAt: ts(60) },
        v2: { companyId: 'bc1', schoolId: sid, plate: 'د هـ و 5678', lineNum: '2', route: 'الحي الثالث', dayVal: 300, monthlyCost: 7800, createdAt: ts(60) },
        v3: { companyId: 'bc1', schoolId: sid, plate: 'س ص ع 9012', lineNum: '3', route: 'المنطقة المركزية', dayVal: 300, monthlyCost: 7800, createdAt: ts(60) }
      };
      seed['busCompanies/' + sid + '/companies/bc2/vehicles'] = {
        v4: { companyId: 'bc2', schoolId: sid, plate: 'ق ر ن 3456', lineNum: '4', route: 'الحي السادس', dayVal: 300, monthlyCost: 7800, createdAt: ts(50) },
        v5: { companyId: 'bc2', schoolId: sid, plate: 'ط م ل 7890', lineNum: '5', route: 'المنطقة الصناعية', dayVal: 300, monthlyCost: 7800, createdAt: ts(50) }
      };
      seed['busCompanies'] = seed['busCompanies'] || {};
      seed['busCompanies'][sid] = { schoolId: sid, createdAt: ts(60) };
    });

    seed['transactions'] = tx;
    seed['debts'] = debts;
    seed['expenses'] = exps;
    seed['studentAffairs'] = sa;
    seed['partyAttendees'] = party;
    seed['employees'] = emps;
    seed['attendance'] = att;
    seed['leaves'] = leaves;
    seed['penalties'] = pens;
    seed['rewards'] = rews;
    seed['permissions'] = perms;

    seed['busExpenses'] = {
      be1: { schoolId: 'bristol', item: 'وقود', amount: 2200, date: dateStr(3), createdAt: ts(3) },
      be2: { schoolId: 'bristol', item: 'صيانة', amount: 1450, date: dateStr(9), createdAt: ts(9) }
    };
    seed['busSubscriptions'] = {};

    seed['contractors_suppliers'] = {
      s1: { schoolId: 'bristol', name: 'مؤسسة الأمل للتوريدات', phone: '01000000000', category: 'مطبوعات', createdAt: ts(30) },
      s2: { schoolId: 'bristol', name: 'شركة البناء الحديث', phone: '01000000009', category: 'مقاولات', createdAt: ts(40) }
    };
    seed['contractors_purchases'] = {
      p1: { schoolId: 'bristol', supplierId: 's1', supplierName: 'مؤسسة الأمل للتوريدات', item: 'كراسات ودفاتر', amount: 6000, paid: 4000, remaining: 2000, date: dateStr(6), paymentSource: 'accounts', createdAt: ts(6) },
      p2: { schoolId: 'bristol', supplierId: 's2', supplierName: 'شركة البناء الحديث', item: 'دهانات فصول الدور الثاني', amount: 18500, paid: 18500, remaining: 0, date: dateStr(14), paymentSource: 'accounts', createdAt: ts(14) }
    };
    seed['contractors_contracts'] = {
      c1: { schoolId: 'bristol', contractorName: 'شركة النظافة المتكاملة', service: 'نظافة عامة', value: 12000, date: dateStr(15), createdAt: ts(15) }
    };
    seed['custody_entries'] = {};
    return seed;
  }

  function loadDB() {
    try { var raw = localStorage.getItem(STORAGE_KEY); if (raw) return JSON.parse(raw); } catch (e) {}
    return null;
  }
  var persistTimer = null;
  function persist() {
    clearTimeout(persistTimer);
    persistTimer = setTimeout(function () { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(DB)); } catch (e) {} }, 50);
  }
  function ensureDB() {
    if (!DB) { DB = loadDB(); if (!DB) { DB = buildSeed(); persist(); } }
    return DB;
  }
  function resetDemoData() {
    try { localStorage.removeItem(STORAGE_KEY); sessionStorage.clear(); } catch (e) {}
    DB = buildSeed(); persist();
  }
  global.resetDemoData = resetDemoData;

  /* ---------- listeners ---------- */
  var listeners = {};
  function notify(colPath) {
    var base = colPath.split('/')[0];
    setTimeout(function () {
      Object.keys(listeners).forEach(function (k) {
        if (k.split('::')[0].split('/')[0] === base) (listeners[k] || []).forEach(function (fn) { try { fn(); } catch (e) {} });
      });
    }, 0);
  }
  function addListener(key, cb) {
    (listeners[key] = listeners[key] || []).push(cb);
    return function () { listeners[key] = (listeners[key] || []).filter(function (f) { return f !== cb; }); };
  }

  function parentPath(path) { var p = path.split('/'); p.pop(); return p.join('/'); }

  /* ================= Query ================= */
  function getField(data, field) {
    if (field === '__name__') return undefined;
    if (field.indexOf('.') === -1) return data[field];
    return field.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, data);
  }
  function applyFilters(docs, filters) {
    return docs.filter(function (d) {
      return filters.every(function (f) {
        var raw = f.field === '__name__' ? d.id : getField(d.data, f.field);
        var a = cmpValue(raw), b = cmpValue(f.value);
        switch (f.op) {
          case '==': return a === b;
          case '!=': return a !== b && a !== undefined;
          case '>': return a !== undefined && a !== null && a > b;
          case '>=': return a !== undefined && a !== null && a >= b;
          case '<': return a !== undefined && a !== null && a < b;
          case '<=': return a !== undefined && a !== null && a <= b;
          case 'array-contains': return Array.isArray(raw) && raw.indexOf(b) !== -1;
          case 'array-contains-any': return Array.isArray(raw) && Array.isArray(b) && b.some(function (x) { return raw.indexOf(x) !== -1; });
          case 'in': return Array.isArray(b) && b.indexOf(a) !== -1;
          case 'not-in': return Array.isArray(b) && b.indexOf(a) === -1;
          default: return true;
        }
      });
    });
  }
  function applyOrder(docs, orders) {
    if (!orders.length) return docs;
    return docs.slice().sort(function (x, y) {
      for (var i = 0; i < orders.length; i++) {
        var o = orders[i], dir = o.dir === 'desc' ? -1 : 1;
        var a = cmpValue(getField(x.data, o.field)), b = cmpValue(getField(y.data, o.field));
        if (a === b) continue;
        if (a === undefined || a === null) return -1 * dir;
        if (b === undefined || b === null) return 1 * dir;
        return (a < b ? -1 : 1) * dir;
      }
      return 0;
    });
  }
  function makeDocSnapshot(colPath, id, rawData) {
    var exists = rawData !== undefined && rawData !== null;
    return {
      id: id, exists: exists, ref: makeDocRef(colPath + '/' + id),
      data: function () { return exists ? reviveForRead(deepClone(rawData)) : undefined; },
      get: function (f) { return exists ? reviveForRead(deepClone(getField(rawData, f))) : undefined; }
    };
  }
  function buildSnapshot(colPath, docs) {
    var snaps = docs.map(function (d) { return makeDocSnapshot(colPath, d.id, d.data); });
    return {
      docs: snaps, size: snaps.length, empty: snaps.length === 0,
      forEach: function (cb) { snaps.forEach(cb); },
      docChanges: function () { return snaps.map(function (s) { return { type: 'added', doc: s }; }); }
    };
  }

  function makeQuery(path, st) {
    st = st || { filters: [], orders: [], limit: null, startAfter: null };
    function next(patch) { return makeQuery(path, Object.assign({}, st, patch)); }
    var self = {
      where: function (field, op, value) {
        if (field && typeof field === 'object' && field.__docId) field = '__name__';
        return next({ filters: st.filters.concat([{ field: field, op: op, value: normalizeForStorage(value) }]) });
      },
      orderBy: function (field, dir) { return next({ orders: st.orders.concat([{ field: field, dir: dir || 'asc' }]) }); },
      limit: function (n) { return next({ limit: n }); },
      limitToLast: function (n) { return next({ limit: n }); },
      startAfter: function (snap) { return next({ startAfter: snap && snap.id }); },
      startAt: function () { return self; }, endAt: function () { return self; }, endBefore: function () { return self; },
      _run: function () {
        var col = ensureDB()[path] || {};
        var docs = Object.keys(col).map(function (id) { return { id: id, data: col[id] }; });
        docs = applyOrder(applyFilters(docs, st.filters), st.orders);
        if (st.startAfter) { var i = docs.findIndex(function (d) { return d.id === st.startAfter; }); if (i > -1) docs = docs.slice(i + 1); }
        if (st.limit) docs = docs.slice(0, st.limit);
        return docs;
      },
      get: function () { return Promise.resolve().then(function () { return buildSnapshot(path, self._run()); }); },
      count: function () {
        return { get: function () { return Promise.resolve().then(function () { var n = self._run().length; return { data: function () { return { count: n }; } }; }); } };
      },
      onSnapshot: function (a, b) {
        var onNext = typeof a === 'function' ? a : (a && a.next) || b;
        var onError = typeof a === 'function' ? b : (a && a.error);
        var cb = function () { self.get().then(onNext).catch(onError || function () {}); };
        var unsub = addListener(path + '::q' + Math.random(), cb);
        cb();
        return unsub;
      }
    };
    return self;
  }

  function makeCollectionRef(path) {
    var q = makeQuery(path);
    return Object.assign({}, q, {
      id: path.split('/').pop(), path: path,
      doc: function (id) { return makeDocRef(path + '/' + (id || uid('doc'))); },
      add: function (data) { var ref = makeDocRef(path + '/' + uid('doc')); return ref.set(data).then(function () { return ref; }); }
    });
  }

  function makeDocRef(path) {
    var id = path.split('/').pop();
    var col = parentPath(path);
    var ref = {
      id: id, path: path,
      parent: { id: col.split('/').pop(), path: col },
      collection: function (name) { return makeCollectionRef(path + '/' + name); },
      _read: function () { var c = ensureDB()[col] || {}; return c[id]; },
      get: function () { return Promise.resolve().then(function () { return makeDocSnapshot(col, id, ref._read()); }); },
      set: function (data, opts) {
        return Promise.resolve().then(function () {
          var db = ensureDB(); if (!db[col]) db[col] = {};
          var n = normalizeForStorage(data);
          db[col][id] = (opts && (opts.merge || opts.mergeFields)) ? applyOps(db[col][id], n) : stripOps(n);
          persist(); notify(col); return null;
        });
      },
      update: function (data) {
        return Promise.resolve().then(function () {
          var db = ensureDB();
          if (!db[col] || db[col][id] === undefined) throw new Error('No document to update: ' + path);
          db[col][id] = applyOps(db[col][id], normalizeForStorage(data));
          persist(); notify(col); return null;
        });
      },
      delete: function () {
        return Promise.resolve().then(function () {
          var db = ensureDB(); if (db[col]) delete db[col][id];
          persist(); notify(col); return null;
        });
      },
      onSnapshot: function (a, b) {
        var onNext = typeof a === 'function' ? a : (a && a.next);
        var onError = typeof a === 'function' ? b : (a && a.error);
        var cb = function () { ref.get().then(onNext).catch(onError || function () {}); };
        var unsub = addListener(col + '::d' + Math.random(), cb);
        cb();
        return unsub;
      }
    };
    return ref;
  }

  function makeBatch() {
    var ops = [];
    return {
      set: function (r, d, o) { ops.push(function () { return r.set(d, o); }); return this; },
      update: function (r, d) { ops.push(function () { return r.update(d); }); return this; },
      delete: function (r) { ops.push(function () { return r.delete(); }); return this; },
      commit: function () { return ops.reduce(function (p, f) { return p.then(f); }, Promise.resolve()); }
    };
  }

  var firestoreInstance = {
    collection: function (name) { return makeCollectionRef(name); },
    doc: function (p) { return makeDocRef(p); },
    batch: makeBatch,
    runTransaction: function (fn) {
      var ops = [];
      var t = {
        get: function (r) { return r.get(); },
        set: function (r, d, o) { ops.push(function () { return r.set(d, o); }); return t; },
        update: function (r, d) { ops.push(function () { return r.update(d); }); return t; },
        delete: function (r) { ops.push(function () { return r.delete(); }); return t; }
      };
      return Promise.resolve().then(function () { return fn(t); }).then(function (res) {
        return ops.reduce(function (p, f) { return p.then(f); }, Promise.resolve()).then(function () { return res; });
      });
    },
    enablePersistence: function () { return Promise.resolve(); },
    settings: function () {}
  };
  function FirestoreFn() { return firestoreInstance; }
  FirestoreFn.FieldValue = {
    serverTimestamp: function () { return { __isServerTimestamp: true }; },
    delete: function () { return DEL; },
    increment: function (n) { return { __op: 'inc', n: Number(n) || 0 }; },
    arrayUnion: function () { return { __op: 'union', items: Array.prototype.slice.call(arguments) }; },
    arrayRemove: function () { return { __op: 'remove', items: Array.prototype.slice.call(arguments) }; }
  };
  FirestoreFn.Timestamp = Timestamp;
  FirestoreFn.FieldPath = { documentId: function () { return { __docId: true }; } };

  /* ================= Fake Auth ================= */
  var DEMO_USER = { uid: 'demo-admin', email: 'admin@schools-demo.test', displayName: 'Admin (Demo)', getIdToken: function () { return Promise.resolve('demo'); } };
  var authInstance = {
    currentUser: DEMO_USER,
    onAuthStateChanged: function (cb) { setTimeout(function () { cb(DEMO_USER); }, 0); return function () {}; },
    signInWithEmailAndPassword: function () { return Promise.resolve({ user: DEMO_USER }); },
    signOut: function () { return Promise.resolve(); },
    setPersistence: function () { return Promise.resolve(); },
    sendPasswordResetEmail: function () { return Promise.resolve(); }
  };
  function AuthFn() { return authInstance; }
  AuthFn.Auth = { Persistence: { LOCAL: 'local', SESSION: 'session', NONE: 'none' } };

  global.firebase = {
    apps: [{}],
    initializeApp: function () { return {}; },
    app: function () { return {}; },
    firestore: FirestoreFn,
    auth: AuthFn,
    messaging: function () { return { getToken: function () { return Promise.reject(new Error('demo')); }, onMessage: function () {} }; }
  };
  global.firebase.messaging.isSupported = function () { return false; };


  /* ربط المنصة (LMS) — في الديمو بنرجّع ردود وهمية بدل ما نكلم سيرفر */
  var realFetch = global.fetch ? global.fetch.bind(global) : null;
  global.fetch = function (url, opts) {
    var u = String(url && url.url || url);
    if (/\/integrations\/student-affairs\//.test(u)) {
      var body = /class-levels/.test(u)
        ? { levels: ['KG1', 'KG2', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Prep 1', 'Prep 2', 'Prep 3'].map(function (g, i) { return { id: i + 1, name: g, label: g, sections: ['A', 'B', 'C'].map(function (x, j) { return { id: (i + 1) * 10 + j, label: g + ' ' + x }; }) }; }) }
        : { ok: true, demo: true, email: 'student' + Math.floor(Math.random() * 9000 + 1000) + '@student.nile-school.demo', username: 'demo.student', password: 'Demo@1234' };
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    return realFetch ? realFetch(url, opts) : Promise.reject(new Error('fetch unavailable'));
  };

  /* ================= Sandbox-safe dialogs =================
     الديمو ممكن يتعرض جوه iframe بيمنع alert/confirm — فبنعرض رسالة جوه الصفحة. */
  function toast(msg) {
    if (!document.body) return;
    var box = document.getElementById('demo-toast-wrap');
    if (!box) {
      box = document.createElement('div'); box.id = 'demo-toast-wrap';
      box.style.cssText = 'position:fixed;top:16px;left:50%;transform:translateX(-50%);z-index:100000;display:flex;flex-direction:column;gap:8px;max-width:90vw';
      document.body.appendChild(box);
    }
    var el = document.createElement('div');
    el.style.cssText = 'background:#111827;color:#fff;padding:12px 18px;border-radius:12px;font:600 14px/1.5 Cairo,Tahoma,sans-serif;direction:rtl;box-shadow:0 8px 24px rgba(0,0,0,.25);white-space:pre-line';
    el.textContent = String(msg == null ? '' : msg).trim();
    box.appendChild(el);
    setTimeout(function () { el.remove(); }, 3500);
  }
  global.alert = function (m) { toast(m); };
  global.confirm = function () { return true; };
  global.prompt = function (m, d) { return d || ''; };

  /* شارة الوضع التجريبي */
  function injectDemoBadge() {
    if (document.getElementById('demo-mode-badge') || /ticket\.html/.test(location.pathname)) return;
    var style = document.createElement('style');
    style.textContent = '#demo-mode-badge{position:fixed;bottom:14px;left:14px;z-index:99999;background:#111827;color:#fff;padding:8px 14px;border-radius:999px;font:700 12px Cairo,Tahoma,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);display:flex;align-items:center;gap:8px;direction:rtl;opacity:.92;cursor:pointer;border:0}#demo-mode-badge .dot{width:8px;height:8px;border-radius:50%;background:#22c55e}';
    document.head.appendChild(style);
    var badge = document.createElement('button');
    badge.id = 'demo-mode-badge'; badge.type = 'button';
    badge.title = 'اضغط لإرجاع بيانات الديمو لأصلها';
    badge.innerHTML = '<span class="dot"></span><span>Demo — بيانات وهمية · إعادة ضبط</span>';
    badge.onclick = function () { resetDemoData(); setTimeout(function () { location.reload(); }, 120); };
    document.body.appendChild(badge);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', injectDemoBadge);
  else injectDemoBadge();
})(window);
