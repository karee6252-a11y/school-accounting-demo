// ========================================
// شيتات Excel تفصيلية — اليونيفورم + الاستردادات
// بيعتمد على firebase-config.js (txItemAmounts / parseUniformDetailsFromTransaction / refundCategories)
// ========================================

async function sheetsEnsureExcelJS() {
  if (typeof ExcelJS !== 'undefined') return;
  await new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
    s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
}

function sheetsStyle(school) {
  const hex = (c, d) => 'FF' + String(c || d).replace('#', '').toUpperCase().padEnd(6, '0').slice(0, 6);
  const PRI = hex(school && school.primaryColor, '#1E2D5A');
  const SEC = hex(school && school.secondaryColor, '#4A6FA5');
  const ACC = hex(school && school.accentColor, '#E8ECF5');
  const WHT = 'FFFFFFFF';
  const fill = a => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: a } });
  const thin = { style: 'thin', color: { argb: 'FFBBBBBB' } };
  const B = { top: thin, bottom: thin, left: thin, right: thin };
  const NUM = '#,##0;[Red]-#,##0;"-"';

  function title(ws, n, t, s) {
    ws.addRow([t]); ws.mergeCells(1, 1, 1, n);
    const c = ws.getCell(1, 1);
    c.fill = fill(PRI); c.font = { name: 'Arial', bold: true, size: 14, color: { argb: WHT } };
    c.alignment = { horizontal: 'center', vertical: 'middle' }; ws.getRow(1).height = 32;
    ws.addRow([s]); ws.mergeCells(2, 1, 2, n);
    const d = ws.getCell(2, 1);
    d.fill = fill(SEC); d.font = { name: 'Arial', bold: true, size: 10, color: { argb: WHT } };
    d.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; ws.getRow(2).height = 22;
    ws.addRow([]);
  }
  function header(ws, cols) {
    const r = ws.addRow(cols.map(c => c.h)); r.height = 34;
    r.eachCell(c => {
      c.fill = fill(PRI); c.font = { name: 'Arial', bold: true, size: 10, color: { argb: WHT } };
      c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; c.border = B;
    });
    ws.columns = cols.map(c => ({ width: c.w }));
  }
  function body(ws, vals, cols, i, rightKeys, numKeys) {
    const r = ws.addRow(vals);
    r.eachCell({ includeEmpty: true }, (c, ci) => {
      const k = cols[ci - 1] && cols[ci - 1].k;
      c.border = B;
      c.font = { name: 'Arial', size: 10, bold: k === 'amount' || k === 'paid' };
      c.alignment = { horizontal: rightKeys.includes(k) ? 'right' : 'center', vertical: 'middle', wrapText: true };
      if (i % 2) c.fill = fill(ACC);
      if (numKeys.includes(k)) c.numFmt = NUM;
    });
    return r;
  }
  function total(ws, vals, n, mergeTo) {
    const r = ws.addRow(vals); r.height = 24;
    for (let ci = 1; ci <= n; ci++) {
      const c = r.getCell(ci);
      c.fill = fill(PRI); c.font = { name: 'Arial', bold: true, size: 11, color: { argb: WHT } };
      c.alignment = { horizontal: 'center', vertical: 'middle' }; c.border = B;
      if (typeof c.value === 'number') c.numFmt = NUM;
    }
    if (mergeTo) ws.mergeCells(r.number, 1, r.number, mergeTo);
  }
  function summaryBlock(ws, name, rows, keyFn, valueCols, order) {
    const g = {};
    rows.forEach(r => {
      const k = keyFn(r) || 'غير محدد';
      const o = g[k] || (g[k] = { n: 0, v: valueCols.map(() => 0) });
      o.n++; valueCols.forEach((vc, i) => { o.v[i] += Number(vc.get(r)) || 0; });
    });
    const h = ws.addRow([name, 'العدد', ...valueCols.map(v => v.h)]); h.height = 22;
    h.eachCell(c => { c.fill = fill(SEC); c.font = { name: 'Arial', bold: true, color: { argb: WHT } }; c.alignment = { horizontal: 'center' }; c.border = B; });
    const keys = Object.keys(g);
    if (order) keys.sort(order); else keys.sort((a, b) => g[b].v[0] - g[a].v[0]);
    keys.forEach((k, i) => {
      const r = ws.addRow([k, g[k].n, ...g[k].v]);
      r.eachCell((c, ci) => { c.border = B; c.font = { name: 'Arial', size: 10 }; c.alignment = { horizontal: ci === 1 ? 'right' : 'center', wrapText: true }; if (i % 2) c.fill = fill(ACC); if (ci > 2) c.numFmt = NUM; });
    });
    const tot = valueCols.map((vc, i) => keys.reduce((s, k) => s + g[k].v[i], 0));
    const t = ws.addRow(['الإجمالي', rows.length, ...tot]);
    t.eachCell((c, ci) => { c.fill = fill(PRI); c.font = { name: 'Arial', bold: true, color: { argb: WHT } }; c.alignment = { horizontal: 'center' }; c.border = B; if (ci > 2) c.numFmt = NUM; });
    ws.addRow([]);
  }
  return { PRI, SEC, ACC, WHT, fill, B, NUM, title, header, body, total, summaryBlock };
}

const SHEETS_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const SHEETS_STAGE_AR = { international: 'American Section', semi_international: 'Semi-International', pre_kg: 'Pre-KG', kg: 'KG', grade: 'Grade', prep: 'Prep', secondary: 'الثانوي' };

function sheetsMonthLabel(date) {
  const m = String(date || '').slice(5, 7);
  return m ? SHEETS_MONTHS[+m - 1] + ' ' + String(date).slice(0, 4) : 'غير محدد';
}

async function sheetsDownload(wb, filename) {
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}

function sheetsNormName(n) {
  return String(n || '').replace(/أ|إ|آ/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLowerCase();
}

// ────────────────────────────────────────
// شيت اليونيفورم: المدفوعات والبيان
// ────────────────────────────────────────
async function exportUniformReport({ schoolId, from, to }) {
  await sheetsEnsureExcelJS();
  const school = SCHOOLS[schoolId] || SESSION.getSchool();
  const snap = await db.collection('transactions').where('schoolId', '==', schoolId)
    .where('date', '>=', from).where('date', '<=', to).get();
  const txs = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(t => transactionHasUniform(t));
  if (!txs.length) { alert('مفيش مدفوعات يونيفورم في الفترة دي'); return null; }

  const rows = txs.map(t => {
    const d = parseUniformDetailsFromTransaction(t) || { mode: 'unknown', lines: [] };
    const ui = (t.paymentItems || []).find(p => (p.item || '').trim() === 'يونيفورم') || {};
    const value = ui.netPrice != null ? Number(ui.netPrice) || 0 : (Number(ui.price) || uniformItemAmount(t));
    const paid = uniformItemAmount(t);
    const full = getUniformPackagePrice(t.stage, t.grade) || (/^Prep/.test(t.grade || '') ? 4800 : 4500);
    const cardiffFull = school && school.id === 'cardiff' ? (/^Prep/.test(t.grade || '') ? 4800 : 4500) : full;
    let type, desc = '', pieces = 0;
    if (isUniformDebtSettlement(t)) { type = 'تسوية مديونية'; desc = t.notes || 'سداد مديونية يونيفورم'; }
    else if (d.lines.length) {
      type = d.mode === 'package' ? 'باكدج كامل' : 'قطع فردانية';
      desc = d.lines.map(l => `${l.name}${l.qty > 1 ? ' ×' + l.qty : ''}${l.size ? ' (مقاس ' + l.size + ')' : ''}`).join(' + ');
      pieces = d.lines.reduce((s, l) => s + (l.qty || 1), 0);
      if (d.extraTotal) desc += ` | زيادة مقاسات ${d.extraTotal}`;
    } else if (value === full || value === cardiffFull) { type = 'باكدج كامل'; desc = 'باكدج يونيفورم كامل — المقاسات مش متسجلة'; pieces = UNIFORM_ITEMS.length; }
    else if (value > Math.min(full, cardiffFull)) { type = 'باكدج كامل + زيادة'; desc = `باكدج كامل + ${value - Math.min(full, cardiffFull)} (غالباً زيادة مقاس) — المقاسات مش متسجلة`; pieces = UNIFORM_ITEMS.length; }
    else { type = 'مبلغ جزئي — غير مفصّل'; desc = 'اتسجل "يونيفورم" بس من غير تحديد القطع (غالباً فرق مقاس أو قطعة)'; }
    const refundNotes = (t.refunds || []).filter(r => refundCategories(r.notes).has('uni')).map(r => `${r.amount} — ${r.notes}`).join(' | ');
    return {
      id: t.id, date: String(t.date || ''), receipt: t.receiptNumber || '', name: t.studentName || '', grade: t.grade || '',
      stage: SHEETS_STAGE_AR[t.stage] || t.stageName || t.stage || '', tier: t.paymentTierName || '',
      type, desc, pieces, value, paid, diff: Math.round((value - paid) * 100) / 100, refundNotes,
      txItems: t.paymentItem || '', txAmount: Number(t.amount) || 0, txDebt: Number(t.debt) || 0,
      payType: t.paymentTypeName || '', notes: d.lines.length ? '' : (t.notes || ''), by: t.createdBy || '',
      lines: d.lines.map(l => ({ name: l.name, qty: l.qty || 1, size: l.size || '—' }))
    };
  }).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'ar'));

  const S = sheetsStyle(school);
  const wb = new ExcelJS.Workbook(); wb.creator = 'School Accounting System'; wb.views = [{ rightToLeft: true }];
  const today = localDateStr(new Date());
  const totVal = rows.reduce((s, r) => s + r.value, 0), totPaid = rows.reduce((s, r) => s + r.paid, 0);
  const sub = `الفترة: من ${from} إلى ${to}   |   عدد المدفوعات: ${rows.length}   |   عدد الطلاب: ${new Set(rows.map(r => sheetsNormName(r.name))).size}   |   المدفوع فعلاً بعد الاسترداد: ${formatCurrency(totPaid)}   |   تاريخ التصدير: ${today}`;

  // 1) تفاصيل المدفوعات
  const C1 = [
    { h: 'م', k: 'idx', w: 5 }, { h: 'التاريخ', k: 'date', w: 12 }, { h: 'رقم الإيصال', k: 'receipt', w: 19 }, { h: 'اسم الطالب', k: 'name', w: 32 },
    { h: 'الصف', k: 'grade', w: 9 }, { h: 'المرحلة', k: 'stage', w: 17 }, { h: 'نوع الدفعة', k: 'tier', w: 11 }, { h: 'النوع', k: 'type', w: 18 },
    { h: 'البيان (القطع والمقاسات)', k: 'desc', w: 60 }, { h: 'عدد القطع', k: 'pieces', w: 8 },
    { h: 'قيمة اليونيفورم في الإيصال', k: 'value', w: 13 }, { h: 'المدفوع فعلاً بعد الاسترداد', k: 'paid', w: 14 }, { h: 'الفرق (استرداد / غير مدفوع)', k: 'diff', w: 13 },
    { h: 'استردادات اليونيفورم (البيان)', k: 'refundNotes', w: 40 },
    { h: 'بنود الإيصال كله', k: 'txItems', w: 30 }, { h: 'المدفوع في الإيصال الآن', k: 'txAmount', w: 13 }, { h: 'مديونية الإيصال', k: 'txDebt', w: 12 },
    { h: 'طريقة الدفع', k: 'payType', w: 11 }, { h: 'ملاحظات', k: 'notes', w: 30 }, { h: 'سجّله', k: 'by', w: 28 }
  ];
  const ws1 = wb.addWorksheet('تفاصيل المدفوعات');
  S.title(ws1, C1.length, `${school.name}  —  كشف اليونيفورم (المدفوعات والبيان)`, sub); S.header(ws1, C1);
  ws1.views = [{ state: 'frozen', ySplit: 4, xSplit: 4, rightToLeft: true }];
  rows.forEach((r, i) => {
    const row = S.body(ws1, C1.map(c => c.k === 'idx' ? i + 1 : (r[c.k] ?? '')), C1, i, ['name', 'desc', 'refundNotes', 'txItems', 'notes'], ['value', 'paid', 'diff', 'txAmount', 'txDebt']);
    if (/غير مفصّل/.test(r.type)) row.getCell(8).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFB8860B' } };
  });
  S.total(ws1, C1.map(c => c.k === 'idx' ? `الإجمالي (${rows.length} دفعة)` : c.k === 'value' ? totVal : c.k === 'paid' ? totPaid : c.k === 'diff' ? totVal - totPaid : c.k === 'pieces' ? rows.reduce((s, r) => s + r.pieces, 0) : ''), C1.length, 8);
  ws1.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: C1.length } };

  // 2) ملخص الطلاب
  const stu = {};
  rows.forEach(r => {
    const k = sheetsNormName(r.name);
    const s = stu[k] || (stu[k] = { name: r.name.trim().replace(/\s+/g, ' '), grade: r.grade, stage: r.stage, tier: r.tier, n: 0, value: 0, paid: 0, full: false, desc: [], last: '' });
    s.n++; s.value += r.value; s.paid += r.paid; if (/باكدج/.test(r.type)) s.full = true;
    s.desc.push(`${r.date}: ${r.desc}`); s.grade = r.grade || s.grade; s.last = r.date;
  });
  const SL = Object.values(stu).sort((a, b) => a.grade.localeCompare(b.grade, 'en', { numeric: true }) || a.name.localeCompare(b.name, 'ar'));
  const C2 = [
    { h: 'م', k: 'idx', w: 5 }, { h: 'اسم الطالب', k: 'name', w: 32 }, { h: 'الصف', k: 'grade', w: 9 }, { h: 'المرحلة', k: 'stage', w: 17 },
    { h: 'نوع الدفعة', k: 'tier', w: 11 }, { h: 'أخد باكدج كامل؟', k: 'full', w: 10 }, { h: 'عدد المدفوعات', k: 'n', w: 9 },
    { h: 'قيمة اليونيفورم', k: 'value', w: 13 }, { h: 'المدفوع فعلاً', k: 'paid', w: 13 }, { h: 'الفرق', k: 'diff', w: 11 },
    { h: 'آخر دفعة', k: 'last', w: 12 }, { h: 'البيان بالتفصيل', k: 'desc', w: 80 }
  ];
  const ws2 = wb.addWorksheet('ملخص الطلاب');
  S.title(ws2, C2.length, `${school.name}  —  اليونيفورم لكل طالب`, sub); S.header(ws2, C2);
  ws2.views = [{ state: 'frozen', ySplit: 4, xSplit: 2, rightToLeft: true }];
  SL.forEach((s, i) => S.body(ws2, C2.map(c => c.k === 'idx' ? i + 1 : c.k === 'full' ? (s.full ? 'نعم' : 'لا') : c.k === 'diff' ? s.value - s.paid : c.k === 'desc' ? s.desc.join('\n') : s[c.k]), C2, i, ['name', 'desc'], ['value', 'paid', 'diff']));
  S.total(ws2, C2.map(c => c.k === 'idx' ? `الإجمالي (${SL.length} طالب)` : c.k === 'n' ? rows.length : c.k === 'value' ? totVal : c.k === 'paid' ? totPaid : c.k === 'diff' ? totVal - totPaid : ''), C2.length, 6);
  ws2.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: C2.length } };

  // 3) القطع والمقاسات (من المدفوعات المفصّلة بس)
  const detailed = rows.filter(r => r.lines.length);
  const sizes = [...new Set(detailed.flatMap(r => r.lines.map(l => l.size)))].sort((a, b) => getUniformSizeIndex(a) - getUniformSizeIndex(b));
  const piv = {};
  detailed.forEach(r => r.lines.forEach(l => { (piv[l.name] = piv[l.name] || {}); piv[l.name][l.size] = (piv[l.name][l.size] || 0) + l.qty; }));
  const C3 = [{ h: 'القطعة', k: 'p', w: 18 }, ...sizes.map(s => ({ h: 'مقاس ' + s, k: 's' + s, w: 9 })), { h: 'الإجمالي', k: 't', w: 10 }];
  const ws3 = wb.addWorksheet('القطع والمقاسات');
  const noSizes = rows.filter(r => /باكدج/.test(r.type) && !r.lines.length).length;
  S.title(ws3, C3.length, 'عدد القطع حسب المقاس', `من ${detailed.length} دفعة متسجل فيها القطع والمقاسات — ${noSizes} باكدج مش متسجل مقاساتها ومش داخلين هنا`);
  S.header(ws3, C3);
  const colT = {};
  UNIFORM_ITEMS.map(i => i.name).filter(p => piv[p]).forEach((p, i) => {
    const v = [p, ...sizes.map(s => { colT[s] = (colT[s] || 0) + (piv[p][s] || 0); return piv[p][s] || 0; }), Object.values(piv[p]).reduce((a, b) => a + b, 0)];
    S.body(ws3, v, C3, i, ['p'], C3.slice(1).map(c => c.k));
  });
  S.total(ws3, ['الإجمالي', ...sizes.map(s => colT[s] || 0), Object.values(colT).reduce((a, b) => a + b, 0)], C3.length);

  // 4) ملخص
  const ws4 = wb.addWorksheet('ملخص');
  ws4.columns = [{ width: 34 }, { width: 12 }, { width: 16 }, { width: 16 }];
  S.title(ws4, 4, `${school.name}  —  ملخص اليونيفورم`, sub);
  const vc = [{ h: 'قيمة اليونيفورم', get: r => r.value }, { h: 'المدفوع فعلاً', get: r => r.paid }];
  S.summaryBlock(ws4, 'حسب النوع', rows, r => r.type, vc);
  S.summaryBlock(ws4, 'حسب الصف', rows, r => r.grade, vc, (a, b) => a.localeCompare(b, 'en', { numeric: true }));
  S.summaryBlock(ws4, 'حسب المرحلة', rows, r => r.stage, vc);
  S.summaryBlock(ws4, 'حسب الشهر', rows, r => sheetsMonthLabel(r.date), vc, () => 0);
  S.summaryBlock(ws4, 'حسب نوع الدفعة', rows, r => r.tier || '—', vc);

  const filename = `يونيفورم_${school.name}_${from}_${to}.xlsx`;
  await sheetsDownload(wb, filename);
  return { count: rows.length, students: SL.length, value: totVal, paid: totPaid };
}

// ────────────────────────────────────────
// شيت الاستردادات: كل البنود
// ────────────────────────────────────────
async function exportRefundsReport({ schoolId, from, to }) {
  await sheetsEnsureExcelJS();
  const school = SCHOOLS[schoolId] || SESSION.getSchool();
  const [exSnap, txSnap] = await Promise.all([
    db.collection('expenses').where('schoolId', '==', schoolId).where('category', '==', 'refund').get(),
    db.collection('transactions').where('schoolId', '==', schoolId).get()
  ]);
  const ex = exSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const tx = txSnap.docs.map(d => ({ id: d.id, ...d.data() }));
  const txById = Object.fromEntries(tx.map(t => [t.id, t]));

  const base = sheetsNormName;
  const clean = n => base(String(n || '').replace(/^\s*ال?طالب[ةه]?\s*[\/:\-]?\s*/, '').replace(/(ال)?مقيد[ةه]?\s*ب?\s*/g, ' ').replace(/\s*(kg\s?\d|gr(ade)?\s?\d+|prep\s?\d|pre-?kg)\s*$/i, ''));
  const gradeFrom = n => {
    const m = String(n || '').match(/(kg\s?\d|gr(?:ade)?\s?\d+|prep\s?\d)/i); if (!m) return '';
    let g = m[1].toUpperCase().replace(/\s/g, '');
    if (g.startsWith('GR')) g = 'Grade ' + g.replace(/\D/g, '');
    if (g.startsWith('PREP')) g = 'Prep ' + g.replace(/\D/g, '');
    return g;
  };
  const CAT_AR = { fees: 'رسوم دراسية', uni: 'يونيفورم', bus: 'باص', app: 'أبليكيشن', file: 'فتح ملف', summer: 'سمر كورس' };
  const itemsOf = text => { const c = [...refundCategories(text)]; const order = ['fees', 'uni', 'bus', 'app', 'file', 'summer']; return c.length ? order.filter(k => c.includes(k)).map(k => CAT_AR[k]).join(' + ') : 'أخرى'; };
  const fmtD = v => v && v.toDate ? localDateStr(v.toDate()) : (v ? String(v).slice(0, 10) : '');
  const fillFromTx = (r, t) => Object.assign(r, {
    grade: t.grade || r.grade, stage: SHEETS_STAGE_AR[t.stage] || t.stageName || t.stage || '', tier: t.paymentTierName || '',
    receipt: t.receiptNumber || '', txDate: t.date || '', txItems: t.paymentItem || '', payType: t.paymentTypeName || '',
    txNow: Number(t.amount) || 0, debt: Number(t.debt) || 0
  });

  const rows = [];
  ex.filter(e => e.date >= from && e.date <= to).forEach(e => {
    const label = e.customLabel || e.categoryLabel || e.notes || '';
    const r = {
      date: e.date, name: e.linkedStudentName || '', recipient: e.recipientName || '', grade: '', stage: '', tier: '',
      items: itemsOf(label), label, amount: Number(e.amount) || 0, receipt: '', txDate: '', txItems: '', payType: '',
      before: e.originalAmount ?? '', after: e.remainingAfterRefund ?? '', txNow: '', debt: '',
      source: 'مصروف استرداد', match: '', by: e.createdBy || '', at: fmtD(e.createdAt)
    };
    let t = e.linkedTransactionId ? txById[e.linkedTransactionId] : null;
    if (t) { fillFromTx(r, t); r.name = r.name || t.studentName; r.match = 'مربوط بالدفعة'; }
    else {
      const key = clean(e.recipientName); const words = key.split(' ');
      let c = tx.filter(x => base(x.studentName) === key);
      if (!c.length && words.length >= 3) c = tx.filter(x => base(x.studentName).startsWith(words.slice(0, 3).join(' ')));
      const g = gradeFrom(e.recipientName);
      if (c.length > 1 && g) { const cg = c.filter(x => x.grade === g); if (cg.length) c = cg; }
      t = c.filter(x => x.date <= e.date).sort((a, b) => b.date.localeCompare(a.date))[0] || c[0];
      if (t) { fillFromTx(r, t); r.name = t.studentName; r.match = 'مطابقة بالاسم — راجعها (مش مربوطة في السيستم)'; }
      else {
        r.grade = g;
        r.name = String(e.recipientName || '').replace(/^\s*ال?طالب[ةه]?\s*\/\s*/, '').replace(/\s*(المقيد[ةه]?\s*ب?\s*)?(kg\s?\d|gr(ade)?\s?\d+|prep\s?\d)\s*$/i, '').trim();
        r.match = 'غير مربوط — مفيش دفعة بنفس الاسم';
      }
    }
    rows.push(r);
  });
  // استردادات اتخصمت من الدفعة من غير مصروف استرداد متسجل
  // (المصروف ممكن يكون متسجل بتاريخ مختلف عن الخصم — بنطابق بالدفعة والمبلغ، وكل مصروف بيتطابق مرة واحدة)
  const usedEx = new Set();
  tx.forEach(t => (t.refunds || []).forEach(rf => {
    if (!rf) return;
    const m = ex.find(e => !usedEx.has(e.id) && e.linkedTransactionId === t.id && Number(e.amount) === Number(rf.amount));
    if (m) { usedEx.add(m.id); return; }
    if (rf.date < from || rf.date > to) return;
    const r = {
      date: rf.date, name: t.studentName, recipient: '', items: itemsOf((rf.notes || '') + ' ' + (refundCategories(rf.notes).size ? '' : t.paymentItem)),
      label: rf.notes || '', amount: Number(rf.amount) || 0, before: '', after: '',
      source: 'خصم من الدفعة بدون مصروف', match: '⚠ مفيش مصروف استرداد مسجل', by: rf.refundedBy || '', at: String(rf.refundedAt || '').slice(0, 10)
    };
    fillFromTx(r, t); rows.push(r);
  }));
  if (!rows.length) { alert('مفيش استردادات في الفترة دي'); return null; }
  rows.sort((a, b) => a.date.localeCompare(b.date) || String(a.name).localeCompare(String(b.name), 'ar'));

  const S = sheetsStyle(school);
  const wb = new ExcelJS.Workbook(); wb.creator = 'School Accounting System'; wb.views = [{ rightToLeft: true }];
  const today = localDateStr(new Date());
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const sub = `الفترة: من ${from} إلى ${to}   |   عدد الاستردادات: ${rows.length}   |   إجمالي المسترد: ${formatCurrency(total)}   |   تاريخ التصدير: ${today}`;

  const cols = [
    { h: 'م', k: 'idx', w: 5 }, { h: 'تاريخ الاسترداد', k: 'date', w: 13 }, { h: 'اسم الطالب', k: 'name', w: 34 }, { h: 'الصف', k: 'grade', w: 10 },
    { h: 'المرحلة', k: 'stage', w: 17 }, { h: 'نوع الدفعة', k: 'tier', w: 11 }, { h: 'البند المسترد', k: 'items', w: 22 }, { h: 'البيان', k: 'label', w: 46 },
    { h: 'مبلغ الاسترداد', k: 'amount', w: 14 }, { h: 'رقم إيصال الدفعة الأصلية', k: 'receipt', w: 20 }, { h: 'تاريخ الدفعة الأصلية', k: 'txDate', w: 13 },
    { h: 'بنود الدفعة الأصلية', k: 'txItems', w: 30 }, { h: 'طريقة الدفع', k: 'payType', w: 11 }, { h: 'المدفوع قبل الاسترداد', k: 'before', w: 14 },
    { h: 'المتبقي بعد الاسترداد', k: 'after', w: 14 }, { h: 'المدفوع الحالي في الدفعة', k: 'txNow', w: 14 }, { h: 'المديونية الحالية', k: 'debt', w: 13 },
    { h: 'المستلم (كما في المصروف)', k: 'recipient', w: 34 }, { h: 'المصدر', k: 'source', w: 18 }, { h: 'حالة الربط', k: 'match', w: 30 },
    { h: 'سجّله', k: 'by', w: 28 }, { h: 'تاريخ التسجيل', k: 'at', w: 13 }
  ];
  const numKeys = ['amount', 'before', 'after', 'txNow', 'debt'];
  const matchIdx = cols.findIndex(c => c.k === 'match') + 1;
  const ws = wb.addWorksheet('تفاصيل الاستردادات');
  S.title(ws, cols.length, `${school.name}  —  كشف الاستردادات (كل البنود)`, sub); S.header(ws, cols);
  ws.views = [{ state: 'frozen', ySplit: 4, xSplit: 3, rightToLeft: true }];
  rows.forEach((r, i) => {
    const row = S.body(ws, cols.map(c => c.k === 'idx' ? i + 1 : (r[c.k] ?? '')), cols, i, ['name', 'label', 'txItems', 'recipient', 'match'], numKeys);
    if (/⚠|غير مربوط/.test(r.match)) row.getCell(matchIdx).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFC0392B' } };
    else if (/راجعها/.test(r.match)) row.getCell(matchIdx).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFB8860B' } };
  });
  S.total(ws, cols.map(c => c.k === 'idx' ? `الإجمالي (${rows.length})` : c.k === 'amount' ? total : ''), cols.length, 8);
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: cols.length } };

  const ws2 = wb.addWorksheet('ملخص');
  ws2.columns = [{ width: 34 }, { width: 14 }, { width: 18 }];
  S.title(ws2, 3, `${school.name}  —  ملخص الاستردادات`, sub);
  const vc = [{ h: 'الإجمالي', get: r => r.amount }];
  S.summaryBlock(ws2, 'حسب البند المسترد', rows, r => r.items, vc);
  S.summaryBlock(ws2, 'حسب الشهر', rows, r => sheetsMonthLabel(r.date), vc, () => 0);
  S.summaryBlock(ws2, 'حسب المرحلة', rows, r => r.stage, vc);
  S.summaryBlock(ws2, 'حسب الصف', rows, r => r.grade, vc, (a, b) => a.localeCompare(b, 'en', { numeric: true }));
  S.summaryBlock(ws2, 'حسب حالة الربط', rows, r => r.match, vc);

  const rev = rows.filter(r => r.match !== 'مربوط بالدفعة');
  if (rev.length) {
    const c3 = cols.filter(c => ['idx', 'date', 'name', 'grade', 'label', 'amount', 'receipt', 'txDate', 'recipient', 'source', 'match'].includes(c.k));
    const ws3 = wb.addWorksheet('للمراجعة');
    S.title(ws3, c3.length, `استردادات محتاجة مراجعة (${rev.length})`, 'استردادات مش مربوطة بدفعة في السيستم، أو اتخصمت من الدفعة من غير مصروف استرداد مسجل');
    S.header(ws3, c3);
    rev.forEach((r, i) => S.body(ws3, c3.map(c => c.k === 'idx' ? i + 1 : (r[c.k] ?? '')), c3, i, ['name', 'label', 'recipient', 'match'], ['amount']));
    S.total(ws3, c3.map(c => c.k === 'idx' ? 'الإجمالي' : c.k === 'amount' ? rev.reduce((s, r) => s + r.amount, 0) : ''), c3.length);
  }

  const filename = `استردادات_${school.name}_${from}_${to}.xlsx`;
  await sheetsDownload(wb, filename);
  return { count: rows.length, total, review: rev.length };
}
