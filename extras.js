/* IB Toolkit V13 — extras: نسخة احتياطية كاملة، Paste بالرئيسية، حذف كل شيء بالمشغّل،
   جلب من الروابط (rscripts / scriptblox / pastebin / github) في كل الأدوات، فحص عميق،
   واستخراج واجهة من صورة (محلي + ذكاء اصطناعي اختياري). */
(function () {
  'use strict';
  const q = (s, r) => (r || document).querySelector(s);
  const LS_KEYS = ['ib_scripts', 'ib_design', 'ib_vault', 'ib_settings_v10', 'ib_api'];
  const MIRROR = 'ib_paste_mirror';
  const say = (m, k) => (typeof toast === 'function' ? toast(m, k) : alert(m));

  // ---------- 1) الرئيسية: Paste + استخراج الصورة + النسخة الاحتياطية ----------
  navDef.splice(navDef.length - 1, 0, ['vision', '🖼', 'nav_vision']);
  I18N.ar.nav_vision = 'استخراج من صورة'; I18N.en.nav_vision = 'Image extractor';
  const grid = q('#view-home .grid.g3');
  if (grid) grid.insertAdjacentHTML('beforeend',
    `<button class="tile" onclick="go('paste')">📋 <span><b>Paste · loadstring</b><small>احفظ نصك واحصل على رابط raw</small></span></button>
     <button class="tile" onclick="go('vision')">🖼️ <span><b>استخراج من صورة</b><small>برومبت · هيكل · Luau من لقطة قائمة</small></span></button>`);
  const heroRow = q('#view-home .heroMain .row');
  if (heroRow) heroRow.insertAdjacentHTML('beforeend', `<button class="btn" onclick="go('paste')">📋 Paste</button>`);
  const homeGrid2 = [...document.querySelectorAll('#view-home > .grid.g2')].pop();
  if (homeGrid2) homeGrid2.insertAdjacentHTML('beforebegin',
    `<div class="card" style="margin-top:12px"><h3>💾 نسخة احتياطية كاملة</h3>
      <p class="small muted">تشمل: سكربتاتك، التصاميم، الحافظ، الإعدادات، وكل صفحات Paste (بنفس الروابط). بعد إعادة النشر ارفع الملف وترجع كلها.</p>
      <div class="row wrap"><button class="btn pri" onclick="ibBackupAll()">⬇ تنزيل النسخة</button>
      <button class="btn" onclick="$('ibRestoreFile').click()">⬆ استرجاع من ملف</button>
      <input id="ibRestoreFile" type="file" accept=".json" style="display:none"></div></div>`);

  // ---------- 2) نسخة احتياطية / استرجاع ----------
  async function serverBackup() {
    try { const r = await fetch(apiBase + '/api/backup'); if (r.ok) return await r.json(); } catch (e) { /* no server */ }
    return null;
  }
  window.ibBackupAll = async function () {
    const local = {}; LS_KEYS.forEach(k => { const v = localStorage.getItem(k); if (v != null) local[k] = v; });
    const server = await serverBackup();
    const pastes = (server && server.pastes && server.pastes.length) ? server.pastes : readMirror();
    const out = { format: 'ib-full-backup', version: 13, exported: Date.now(), local, pastes, scripts: server ? server.scripts : [] };
    download('IB-Toolkit-Backup-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(out), 'application/json');
    say('تم تنزيل النسخة (' + pastes.length + ' Paste)');
  };
  async function restoreData(d) {
    if (d.local) Object.keys(d.local).forEach(k => LS_KEYS.includes(k) && localStorage.setItem(k, d.local[k]));
    else { // نسخة قديمة V10 (backupAll القديمة)
      if (d.scripts && !d.format) localStorage.setItem('ib_scripts', JSON.stringify(d.scripts));
      if (d.design) localStorage.setItem('ib_design', JSON.stringify(d.design));
      if (d.localVault) localStorage.setItem('ib_vault', JSON.stringify(d.localVault));
      if (d.settings) localStorage.setItem('ib_settings_v10', JSON.stringify(d.settings));
    }
    let n = 0;
    if ((d.pastes && d.pastes.length) || (d.format === 'ib-full-backup' && d.scripts && d.scripts.length)) {
      const r = await fetch(apiBase + '/api/restore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pastes: d.pastes || [], scripts: d.format ? d.scripts : [] }) });
      const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'فشل استرجاع الـ Paste');
      n = j.pastes || 0;
    }
    return n;
  }
  async function onRestoreFile(e) {
    const f = e.target.files[0]; if (!f) return; e.target.value = '';
    try { const n = await restoreData(JSON.parse(await f.text())); say('تم الاسترجاع ✅ (' + n + ' Paste)'); setTimeout(() => location.reload(), 900); }
    catch (err) { say('❌ ' + err.message, 'err'); }
  }
  const rf = $('ibRestoreFile'); if (rf) rf.onchange = onRestoreFile;
  window.backupAll = window.ibBackupAll;           // زر الإعدادات القديم
  if ($('backupFile')) $('backupFile').onchange = onRestoreFile;

  // نسخة مرآة داخل المتصفح: لو السيرفر انمسح (Render المجاني) تُعرض عليك الاستعادة تلقائياً
  const readMirror = () => { try { return JSON.parse(localStorage.getItem(MIRROR) || '[]'); } catch (e) { return []; } };
  async function syncMirror() {
    try {
      const list = await (await fetch(apiBase + '/api/pastes')).json();
      const mirror = readMirror();
      if (!list.length && mirror.length) {
        if (confirm('السيرفر فاضي لكن عندك ' + mirror.length + ' Paste محفوظة بالمتصفح. أرجّعها بنفس الروابط؟')) {
          await restoreData({ pastes: mirror }); say('تم إرجاع الـ Paste ✅'); if (typeof psList === 'function') psList();
        }
        return;
      }
      const full = [];
      for (const p of list) { const t = await (await fetch(apiBase + '/raw/' + p.id)).text(); full.push({ id: p.id, title: p.title, code: t, created: p.created }); }
      localStorage.setItem(MIRROR, JSON.stringify(full));
    } catch (e) { /* مساحة المتصفح أو لا يوجد سيرفر */ }
  }
  const _psList = window.psList;
  window.psList = async function () { await _psList.apply(this, arguments); syncMirror(); };
  const pasteCard = q('#view-paste .card');
  if (pasteCard) pasteCard.insertAdjacentHTML('beforeend',
    `<div class="row wrap" style="margin-top:8px"><button class="btn sm" onclick="ibBackupAll()">⬇ نسخة احتياطية</button><button class="btn sm" onclick="$('ibRestoreFile').click()">⬆ استرجاع</button></div>`);
  setTimeout(syncMirror, 1500);

  // ---------- 3) المشغّل: حذف كل شيء ----------
  window.rnWipe = function () {
    if (typeof IBLuau !== 'undefined' && IBLuau.stop) IBLuau.stop();
    ['rnUrl', 'rnCode'].forEach(i => { if ($(i)) $(i).value = ''; });
    if ($('rnPreview')) $('rnPreview').innerHTML = '';
    if ($('rnOut')) $('rnOut').textContent = '';
    if (typeof rnClearNotes === 'function') rnClearNotes();
    say('تم حذف كل شيء');
  };
  const clr = q('#view-runner [onclick="rnClear()"]');
  if (clr) clr.insertAdjacentHTML('afterend', `<button class="btn dng" onclick="rnWipe()">🗑 حذف كل شيء</button>`);

  // ---------- 4) جلب من رابط في كل الأدوات ----------
  function urlBar(afterEl, targetId, hint) {
    if (!afterEl || !$(targetId)) return;
    afterEl.insertAdjacentHTML('beforebegin',
      `<div class="row wrap" style="margin:6px 0"><input data-urlfor="${targetId}" placeholder="${hint}" style="flex:1;min-width:180px">
       <button class="btn sm pri" data-urlgo="${targetId}">🔗 جلب من رابط</button></div>`);
  }
  urlBar($('inspectInput') && $('inspectInput').previousElementSibling, 'inspectInput', 'رابط rscripts / scriptblox / pastebin / github raw');
  urlBar($('cryptoInput') && $('cryptoInput').previousElementSibling, 'cryptoInput', 'رابط rscripts / scriptblox / pastebin / github raw');
  urlBar($('codeEditor'), 'codeEditor', 'رابط rscripts / scriptblox / pastebin / github raw');
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-urlgo]'); if (!b) return;
    const id = b.dataset.urlgo, inp = q('[data-urlfor="' + id + '"]'), raw = inp.value.trim();
    if (!raw) return say('الصق الرابط أولاً', 'warn');
    try {
      b.disabled = true;
      const u = (raw.match(/https?:\/\/[^\s"')]+/) || [raw])[0];
      $(id).value = await rnFetchText(u);
      $(id).dispatchEvent(new Event('input', { bubbles: true }));
      say('تم الجلب (' + $(id).value.length + ' حرف)');
    } catch (err) { say('❌ ' + err.message, 'err'); } finally { b.disabled = false; }
  });

  // ---------- 5) فحص عميق: يفحص الأصل + نتيجة فك التشفير ----------
  const PATS = [
    ['روابط', /https?:\/\/[^\s"'<>)\]\\]+/g],
    ['Webhooks', /https?:\/\/(?:[a-z]+\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+/g],
    ['سلاسل loadstring/HttpGet', /loadstring\s*\(\s*(?:game:)?HttpGet(?:Async)?\s*\(\s*["']([^"']+)["']/g],
    ['Remotes', /([\w.\[\]"']{1,60}):(?:FireServer|InvokeServer)\s*\(/g],
    ['مفاتيح / إعدادات', /(script_key|getgenv\(\)\.\w+|_G\.\w+)\s*=\s*["']([^"']{1,120})["']/g],
    ['PlaceId / GameId', /(?:PlaceId|GameId)\s*==\s*(\d{5,})/g],
    ['أصول rbxassetid', /rbxassetid:\/\/(\d+)/g],
    ['مكتبات واجهة', /\b(Rayfield|OrionLib|Orion|Kavo|Fluent|Linoria|Luna|WindUI|Venyx|Wally)\b/g],
    ['نصوص Base64 طويلة', /["']([A-Za-z0-9+\/=]{240,})["']/g]
  ];
  const scan = src => PATS.map(([n, re]) => [n, [...new Set([...src.matchAll(re)].map(m => (m[2] && n.startsWith('مفاتيح') ? m[1] + ' = ' + m[2] : m[1] || m[0]).slice(0, 160)))]]);
  const _insp = window.runInspector;
  window.runInspector = async function () {
    _insp.apply(this, arguments);
    const src = $('inspectInput').value; if (!src.trim()) return;
    let dec = '';
    try { if (typeof IBDeob !== 'undefined') dec = (await IBDeob.deobfuscate(src, {})).code || ''; } catch (e) { /* ignore */ }
    const a = scan(src), b = dec && dec !== src ? scan(dec) : [];
    const rows = a.map(([n, l], i) => {
      const extra = b[i] ? b[i][1].filter(x => !l.includes(x)) : [];
      return (l.length || extra.length) ? `<div style="margin-top:6px"><b>${esc(n)}</b> (${l.length + extra.length})<pre class="out" style="white-space:pre-wrap;max-height:160px;overflow:auto">${esc(l.concat(extra.map(x => x + '   ← بعد فك التشفير')).join('\n'))}</pre></div>` : '';
    }).join('');
    $('inspectResults').insertAdjacentHTML('afterbegin', `<div class="card" style="grid-column:1/-1"><h3>🔬 فحص عميق ${dec && dec !== src ? '(الأصل + بعد فك التشفير)' : ''}</h3>${rows || '<span class="small muted">لا شيء إضافي</span>'}</div>`);
  };

  // ---------- 6) استخراج واجهة من صورة (V14: تقسيم أدق + OCR لكل سطر + Luau أقرب للأصل) ----------
  // <<PURE-START>>
  const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
  const cdist = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
  const carea = c => c.bw * c.bh;
  const hasAr = s => /[\u0600-\u06FF]/.test(s || '');
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const lumOf = a => 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  const satOf = a => (Math.max(a[0], a[1], a[2]) - Math.min(a[0], a[1], a[2])) / 255;

  // المرحلة 1: تقسيم الصورة لمناطق لونية (يتحمّل التدرّج والحواف الناعمة) + حلقات الإطار + تجميع الحروف في أسطر
  function segment(img, W, H) {
    const { data, width: w, height: h } = img, N = w * h;
    const STEP = 14, SEED = 56;
    const lab = new Int32Array(N).fill(-1), st = new Int32Array(N), comps = [];
    for (let s = 0; s < N; s++) {
      if (lab[s] >= 0) continue;
      const id = comps.length, p0 = s * 4, sr = data[p0], sg = data[p0 + 1], sb = data[p0 + 2];
      let sp = 0; st[sp++] = s; lab[s] = id;
      let x0 = w, y0 = h, x1 = 0, y1 = 0, a = 0, R = 0, G = 0, B = 0;
      while (sp) {
        const i = st[--sp], x = i % w, y = (i / w) | 0, p = i * 4, r = data[p], g = data[p + 1], b = data[p + 2];
        a++; R += r; G += g; B += b;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let d = 0; d < 4; d++) {
          let j;
          if (d === 0) { if (x === 0) continue; j = i - 1; }
          else if (d === 1) { if (x === w - 1) continue; j = i + 1; }
          else if (d === 2) { if (y === 0) continue; j = i - w; }
          else { if (y === h - 1) continue; j = i + w; }
          if (lab[j] >= 0) continue;
          const q = j * 4, nr = data[q], ng = data[q + 1], nb = data[q + 2];
          if (Math.abs(nr - r) > STEP || Math.abs(ng - g) > STEP || Math.abs(nb - b) > STEP) continue;
          if (Math.abs(nr - sr) > SEED || Math.abs(ng - sg) > SEED || Math.abs(nb - sb) > SEED) continue;
          lab[j] = id; st[sp++] = j;
        }
      }
      comps.push({ id, x0, y0, x1, y1, a, c: [R / a, G / a, B / a], bw: x1 - x0 + 1, bh: y1 - y0 + 1, fill: a / ((x1 - x0 + 1) * (y1 - y0 + 1)) });
    }
    // حواف ناعمة (Anti-aliasing): مناطق رفيعة يقع لونها بين لوني جارتين => تُهمل حتى لا تتحول لعناصر وهمية
    const inter = new Int32Array(comps.length);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, l = lab[i]; if (lab[i - 1] === l && lab[i + 1] === l && lab[i - w] === l && lab[i + w] === l) inter[l]++; }
    const thin = comps.map(c => inter[c.id] < c.a * 0.15), nbr = new Map();
    const addNb = (l, m) => { if (!thin[l]) return; let s = nbr.get(l); if (!s) nbr.set(l, s = new Set()); s.add(m); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, l = lab[i];
      if (x < w - 1) { const m = lab[i + 1]; if (m !== l) { addNb(l, m); addNb(m, l); } }
      if (y < h - 1) { const m = lab[i + w]; if (m !== l) { addNb(l, m); addNb(m, l); } }
    }
    nbr.forEach((set, l) => {
      const c = comps[l]; if (c.a > N * 0.05) return;
      // شريحة رفيعة بلون قريب من منطقة صلبة مجاورة = حافة ناعمة لنفس المنطقة
      if (Math.min(c.bw, c.bh) <= 3) { let near = false; set.forEach(m => { if (!thin[m] && cdist(comps[m].c, c.c) <= 70) near = true; }); if (near) { c.aa = true; return; } }
      // نهايتا التدرّج: مناطق صلبة مجاورة مباشرة أو عبر قطعة رفيعة وسيطة (حافة ناعمة بعرض بكسلين)
      const ends = new Set();
      set.forEach(m => { if (!thin[m]) ends.add(m); else { const s2 = nbr.get(m); if (s2) s2.forEach(k => { if (!thin[k]) ends.add(k); }); } });
      const ns = [...ends].slice(0, 10);
      for (let i = 0; i < ns.length && !c.aa; i++) for (let j = i + 1; j < ns.length; j++) {
        const A = comps[ns[i]].c, B = comps[ns[j]].c;
        if (cdist(A, B) > 20 && [0, 1, 2].every(k => c.c[k] >= Math.min(A[k], B[k]) - 10 && c.c[k] <= Math.max(A[k], B[k]) + 10)) { c.aa = true; break; }
      }
    });
    // الخلفية = المنطقة الأكثر ملامسة للحواف
    const edge = new Map(); const bump = i => edge.set(lab[i], (edge.get(lab[i]) || 0) + 1);
    for (let x = 0; x < w; x++) { bump(x); bump((h - 1) * w + x); } for (let y = 0; y < h; y++) { bump(y * w); bump(y * w + w - 1); }
    const bgId = [...edge.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const bg = hex(...comps[bgId].c);
    // لوحة الألوان (دمج الألوان المتقاربة)
    const pal = [];
    comps.filter(c => c.a >= N * 0.0004 && !c.aa).sort((a, b) => b.a - a.a).forEach(c => {
      const p = pal.find(p => cdist(p.rgb, c.c) < 28);
      if (p) p.a += c.a; else if (pal.length < 8) pal.push({ rgb: c.c, a: c.a });
    });
    const palette = pal.sort((a, b) => b.a - a.a).map(p => ({ hex: hex(...p.rgb), pct: +(p.a * 100 / N).toFixed(1) }));

    const run = (x, y, dx, dy, c) => { let n = 0; while (x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1 && lab[y * w + x] === c.id) { n++; x += dx; y += dy; } return n; };
    function ringT(c) {
      const ym = (c.y0 + c.y1) >> 1, xm = (c.x0 + c.x1) >> 1;
      if (lab[ym * w + xm] === c.id) return 0;
      let L = 0, R = 0, T = 0, B = 0;
      for (let k = -1; k <= 1; k++) { L = Math.max(L, run(c.x0, ym + k, 1, 0, c)); R = Math.max(R, run(c.x1, ym + k, -1, 0, c)); T = Math.max(T, run(xm + k, c.y0, 0, 1, c)); B = Math.max(B, run(xm + k, c.y1, 0, -1, c)); }
      const ts = [L, R, T, B].sort((a, b) => a - b), t = (ts[1] + ts[2]) / 2;
      if (ts[0] < 2 || ts[3] > t * 1.7 + 1 || t > Math.min(c.bw, c.bh) * 0.3) return 0;
      if (c.a < 0.5 * t * (2 * (c.bw + c.bh) - 4 * t)) return 0;
      return t;
    }
    comps.forEach(c => { if (c.id !== bgId && !c.aa && c.bw >= 12 && c.bh >= 12 && carea(c) >= N * 0.003 && c.fill < 0.45) { const t = ringT(c); if (t) c.ring = t; } });
    // نصف قطر الزوايا بالقياس القطري (أدق من القياس الأفقي)
    function radiusOf(c) {
      const dg = (x, y, dx, dy) => { let d = 0; while (x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1) { if (lab[y * w + x] === c.id) return d; x += dx; y += dy; d++; } return d; };
      const ds = [dg(c.x0, c.y0, 1, 1), dg(c.x1, c.y0, -1, 1), dg(c.x0, c.y1, 1, -1), dg(c.x1, c.y1, -1, -1)].sort((a, b) => a - b);
      const r = Math.min(ds[1] / 0.293, Math.min(c.bw, c.bh) / 2);
      return r < 1.5 ? 0 : r;
    }
    // قطع تشبه الحروف
    const glyphy = c => c.id !== bgId && !c.aa && !c.ring && c.a >= 3 && c.bh >= 3 && c.bh <= h * 0.4 && c.bw <= w * 0.6 &&
      (c.bh <= h * 0.05 || c.fill < 0.88 || c.bh / c.bw >= 1.8) && (c.fill >= 0.14 || Math.min(c.bw, c.bh) < 10) &&
      !(Math.min(c.bw, c.bh) <= 1 && Math.max(c.bw, c.bh) >= 20) && !(Math.min(c.bw, c.bh) <= 2 && Math.max(c.bw, c.bh) >= 40);
    const ringsL = comps.filter(c => c.ring);
    const onRing = c => ringsL.some(R => c.x1 >= R.x0 && c.x0 <= R.x1 && c.y1 >= R.y0 && c.y0 <= R.y1 &&
      !(c.x0 > R.x0 + R.ring + 3 && c.x1 < R.x1 - R.ring - 3 && c.y0 > R.y0 + R.ring + 3 && c.y1 < R.y1 - R.ring - 3));
    const pieces = comps.filter(c => glyphy(c) && !onRing(c)).sort((a, b) => a.x0 - b.x0);
    const inside = (c, d) => c !== d && c.x0 >= d.x0 && c.x1 <= d.x1 && c.y0 >= d.y0 && c.y1 <= d.y1;
    const holes = new Set();
    if (pieces.length <= 4000) {
      const byArea = pieces.slice().sort((a, b) => carea(b) - carea(a));
      for (const c of pieces) for (const d of byArea) { if (carea(d) <= carea(c)) break; if (inside(c, d)) { holes.add(c); break; } }
    }
    const groups = [];
    pieces.filter(c => !holes.has(c)).forEach(c => {
      let best = null, bestGap = 1e9;
      for (const g of groups) {
        const gh = g.y1 - g.y0 + 1, ov = Math.min(g.y1, c.y1) - Math.max(g.y0, c.y0) + 1;
        if (ov < Math.min(gh, c.bh) * 0.4) continue;
        const gap = c.x0 - g.x1;
        if (gap > Math.max(gh, c.bh) * 1.5 || gap < -gh * 0.5) continue;
        if (Math.max(gh, c.bh) / Math.min(gh, c.bh) > 3.2) continue;
        if (c.a > 60 && g.A > 60 && cdist([g.R / g.A, g.G / g.A, g.B / g.A], c.c) > 80) continue;
        if (gap < bestGap) { best = g; bestGap = gap; }
      }
      if (best) {
        best.members.push(c); best.x1 = Math.max(best.x1, c.x1); best.y0 = Math.min(best.y0, c.y0); best.y1 = Math.max(best.y1, c.y1);
        best.A += c.a; best.R += c.c[0] * c.a; best.G += c.c[1] * c.a; best.B += c.c[2] * c.a;
      } else groups.push({ members: [c], x0: c.x0, x1: c.x1, y0: c.y0, y1: c.y1, A: c.a, R: c.c[0] * c.a, G: c.c[1] * c.a, B: c.c[2] * c.a });
    });
    const sx = W / w, sy = H / h;
    const gl = groups.filter(g => (g.y1 - g.y0 + 1) >= 5 && !(g.members.length === 1 && (g.A < 8 || g.x1 - g.x0 < 2))).map(g => {
      const bw = g.x1 - g.x0 + 1, bh = g.y1 - g.y0 + 1, col = [g.R / g.A, g.G / g.A, g.B / g.A], m0 = g.members[0];
      return { members: g.members, x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1, bw, bh, color: hex(...col), rgb: col, ink: g.A / (bw * bh),
        weak: g.members.length === 1 && m0.fill > 0.6 && m0.bh / m0.bw < 1.8,
        ox: g.x0 * sx, oy: g.y0 * sy, ow: bw * sx, oh: bh * sy };
    }).sort((a, b) => carea(b) - carea(a)).slice(0, 300);
    return { w, h, sx, sy, N, lab, comps, bgId, bg, palette, groups: gl, radiusOf, W, H };
  }

  // المرحلة 2: بناء الشجرة. verdicts[i] = {ok, text} نتيجة OCR للمجموعة i (أو undefined)
  function assemble(seg, verdicts) {
    const { comps, bgId, sx, sy, N, radiusOf, W, H } = seg, avg = (sx + sy) / 2;
    const accepted = [], consumed = new Set();
    seg.groups.forEach((g, i) => {
      const v = verdicts ? verdicts[i] : undefined;
      const ok = v ? !!v.ok : !g.weak;
      if (!ok) return;
      g.text = v && v.text ? v.text : ''; accepted.push(g); g.members.forEach(c => consumed.add(c));
    });
    const insideG = (c, g) => c.x0 >= g.x0 && c.x1 <= g.x1 && c.y0 >= g.y0 && c.y1 <= g.y1;
    const cands = comps.filter(c => c.id !== bgId && !c.aa && !consumed.has(c) && c.bw >= 5 && c.bh >= 5 && (c.ring || (c.fill >= 0.5 && carea(c) >= N * 0.0004)) &&
      !accepted.some(g => insideG(c, g)));
    cands.sort((a, b) => carea(b) - carea(a));
    const mk = c => {
      const bw = c.bw, bh = c.bh, r = c.ring ? radiusOf(c) : radiusOf(c);
      const n = { _c: c, kind: 'frame', x: Math.round(c.x0 * sx), y: Math.round(c.y0 * sy), w: Math.round(bw * sx), h: Math.round(bh * sy), fill: hex(...c.c),
        radius: Math.round(r * avg), stroke: null, parent: null, kids: [], texts: [], ring: !!c.ring };
      return n;
    };
    const kept = [];
    cands.slice(0, 200).forEach(c => {
      const dup = kept.find(m => Math.abs(m._c.x0 - c.x0) <= 2 && Math.abs(m._c.x1 - c.x1) <= 2 && Math.abs(m._c.y0 - c.y0) <= 2 && Math.abs(m._c.y1 - c.y1) <= 2 && (cdist(m._c.c, c.c) < 40 || (m.ring && c.ring)));
      if (dup) return;
      kept.push(mk(c));
    });
    const roots = [];
    const contains = (p, c, t) => c.x0 >= p.x0 - t && c.y0 >= p.y0 - t && c.x1 <= p.x1 + t && c.y1 <= p.y1 + t;
    kept.forEach((n, i) => {
      let par = null;
      for (let j = 0; j < i; j++) { const p = kept[j]; if (contains(p._c, n._c, 1) && carea(p._c) > carea(n._c) && (!par || carea(p._c) < carea(par._c))) par = p; }
      n.parent = par; (par ? par.kids : roots).push(n);
    });
    // دمج الحلقة (إطار) مع المنطقة الداخلية => إطار واحد بحدّ UIStroke
    let nodes = kept.slice();
    kept.filter(n => n.ring).forEach(R => {
      const rc = R._c, tol = Math.max(2, rc.ring * 0.6);
      const inner = R.kids.find(k => !k.ring && Math.abs(k._c.x0 - rc.x0 - rc.ring) <= tol && Math.abs(k._c.y0 - rc.y0 - rc.ring) <= tol && Math.abs(rc.x1 - k._c.x1 - rc.ring) <= tol && Math.abs(rc.y1 - k._c.y1 - rc.ring) <= tol);
      const holder = R.parent ? R.parent.kids : roots;
      if (inner) {
        const t = ((rc.bw - inner._c.bw) / 2 + (rc.bh - inner._c.bh) / 2) / 2;
        inner.stroke = { color: R.fill, t: Math.max(1, Math.round(t * avg)), outer: [R.w, R.h] };
        const idx = holder.indexOf(R); if (idx >= 0) holder.splice(idx, 1, inner);
        inner.parent = R.parent;
        R.kids.forEach(k => { if (k !== inner) { k.parent = inner; inner.kids.push(k); } });
        nodes = nodes.filter(n => n !== R);
      } else {
        const t = rc.ring, d = Math.round(t * avg);
        R.stroke = { color: R.fill, t: Math.max(1, d), outer: [R.w, R.h] }; R.fill = null;
        R.x += d; R.y += d; R.w = Math.max(1, R.w - 2 * d); R.h = Math.max(1, R.h - 2 * d); R.radius = Math.max(0, R.radius - d);
      }
    });
    nodes.forEach(n => { if (n.radius >= Math.min(n.w, n.h) * 0.45 && n.radius > 0) n.radius = Math.round(Math.min(n.w, n.h) / 2); });
    nodes.forEach(n => { if (Math.abs(n.w - n.h) <= 2 && n.radius >= n.w * 0.45) n.kind = 'circle'; });
    // ربط أسطر النص بأصغر حاوية تحتويها
    const rootTexts = [];
    accepted.forEach(g => {
      const cx = (g.x0 + g.x1) / 2, cy = (g.y0 + g.y1) / 2;
      let owner = null;
      nodes.forEach(n => { const c = n._c; if (cx >= c.x0 && cx <= c.x1 && cy >= c.y0 && cy <= c.y1 && (!owner || carea(c) < carea(owner._c))) owner = n; });
      const txt = g.text || '', ar = hasAr(txt);
      const em = Math.round(g.oh / (ar ? 0.9 : /[gjpqy,;()\[\]]/.test(txt) ? 0.95 : 0.74));
      const t = { x: Math.round(g.ox), y: Math.round(g.oy), w: Math.round(g.ow), h: Math.round(g.oh), color: g.color, text: txt || 'Text', known: !!txt,
        size: Math.max(8, em), bold: g.ink > 0.42, ar };
      (owner ? owner.texts : rootTexts).push(t);
    });
    nodes.forEach(n => { if (n.kind === 'frame' && n.texts.length && !n.kids.length && n.h <= H * 0.25 && n.w <= W * 0.85) n.kind = 'button'; });
    // أسماء ثابتة بالترتيب الهرمي
    const cnt = {}; let tcount = 0;
    const walk = (ns, f, d = 0) => ns.forEach(n => { f(n, d); walk(n.kids, f, d + 1); });
    walk(roots, n => { cnt[n.kind] = (cnt[n.kind] || 0) + 1; n.id = n.kind.toUpperCase() + '_' + cnt[n.kind]; n.texts.forEach(t => { t.id = 'TEXT_' + (++tcount); }); });
    rootTexts.forEach(t => { t.id = 'TEXT_' + (++tcount); });
    return { W, H, bg: seg.bg, palette: seg.palette, roots, rootTexts, count: nodes.length, textCount: tcount };
  }

  function analyze(img, W, H, verdicts) { return assemble(segment(img, W, H), verdicts); }

  const walk = (ns, f, d = 0) => ns.forEach(n => { f(n, d); walk(n.kids, f, d + 1); });
  const rel = n => ({ x: n.x - (n.parent ? n.parent.x : 0), y: n.y - (n.parent ? n.parent.y : 0) });
  const lq = s => '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, '\\n') + '"';
  const c3 = h => { const a = hexRgb(h); return 'Color3.fromRGB(' + a[0] + ',' + a[1] + ',' + a[2] + ')'; };
  const allTexts = m => { const o = m.rootTexts.slice(); walk(m.roots, n => n.texts.forEach(t => o.push(t))); return o.sort((a, b) => a.y - b.y || a.x - b.x); };
  const desc = n => n.id + ' ' + n.w + '×' + n.h + (n.fill ? ' fill ' + n.fill : ' fill none') + (n.radius ? ' radius ' + n.radius + 'px' : '') + (n.stroke ? ' stroke ' + n.stroke.t + 'px ' + n.stroke.color : '');

  function toBlueprint(m) {
    const L = ['CANVAS: ' + m.W + '×' + m.H + 'px', 'BACKGROUND: ' + m.bg, 'PALETTE: ' + m.palette.map(p => p.hex + ' (' + p.pct + '%)').join(' · '), '', 'COMPONENT TREE (x,y relative to parent):'];
    const line = (t, d, px, py) => L.push('  '.repeat(d + 1) + '· ' + t.id + ' "' + t.text + '" ' + t.w + '×' + t.h + ' @(' + (t.x - px) + ',' + (t.y - py) + ') color ' + t.color + ' size≈' + t.size + 'px ' + (t.bold ? 'bold' : 'regular'));
    m.rootTexts.forEach(t => line(t, 0, 0, 0));
    walk(m.roots, (n, d) => {
      const r = rel(n);
      L.push('  '.repeat(d + 1) + '- ' + desc(n) + ' @(' + r.x + ',' + r.y + ')');
      n.texts.forEach(t => line(t, d + 1, n.x, n.y));
    });
    L.push('', 'ELEMENTS: ' + m.count + ' shapes · ' + m.textCount + ' texts');
    return L.join('\n');
  }

  function toLuau(m) {
    const scale = Math.max(0.2, Math.min(1, +(Math.min(600 / m.H, 900 / m.W)).toFixed(2)));
    const out = ['-- Generated by IB Image Extractor V14 (measured from the image: ' + m.W + 'x' + m.H + ')', 'local Players = game:GetService("Players")', 'local TweenService = game:GetService("TweenService")',
      'local gui = Instance.new("ScreenGui"); gui.Name = "ExtractedUI"; gui.ResetOnSpawn = false; gui.ZIndexBehavior = Enum.ZIndexBehavior.Sibling',
      'local ok = pcall(function() gui.Parent = (gethui and gethui()) or game:GetService("CoreGui") end)',
      'if not ok or not gui.Parent then gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui") end', '',
      'local function mk(class, parent, props)', '\tlocal o = Instance.new(class)', '\tfor k, v in pairs(props) do o[k] = v end', '\to.Parent = parent', '\treturn o', 'end', '',
      'local SCALE = ' + scale + ' -- غيّر الحجم من هنا', 'local buttons = {}', '',
      `local root = mk("Frame", gui, {Name="Root", Size=UDim2.fromOffset(${m.W},${m.H}), AnchorPoint=Vector2.new(0.5,0.5), Position=UDim2.fromScale(0.5,0.5), BackgroundColor3=${c3(m.bg)}, BorderSizePixel=0, Active=true, Draggable=true})`,
      'mk("UIScale", root, {Scale = SCALE})'];
    let z = 0;
    const label = (t, par, px, py) => {
      const cx = t.x + t.w / 2 - px, cy = t.y + t.h / 2 - py, big = t.size > 100;
      const font = 'Enum.Font.' + (t.bold ? 'GothamBold' : 'GothamMedium');
      out.push(`mk("TextLabel", ${par}, {Name="${t.id}", BackgroundTransparency=1, AnchorPoint=Vector2.new(0.5,0.5), Position=UDim2.fromOffset(${Math.round(cx)},${Math.round(cy)}), Size=UDim2.fromOffset(${t.w + 12},${big ? t.h + 8 : t.size + 4}), Text=${lq(t.text)}, TextColor3=${c3(t.color)}, ${big ? 'TextScaled=true' : 'TextSize=' + t.size}, TextWrapped=false, Font=${font}, TextXAlignment=Enum.TextXAlignment.Center, TextYAlignment=Enum.TextYAlignment.Center, ZIndex=${++z}})`);
    };
    m.rootTexts.forEach(t => label(t, 'root', 0, 0));
    const names = new Map();
    walk(m.roots, n => {
      const v = 'e' + (names.size + 1), r = rel(n), par = n.parent ? names.get(n.parent) : 'root'; names.set(n, v);
      const isBtn = n.kind === 'button', t0 = n.texts[0];
      const merge = isBtn && n.texts.length === 1 && Math.abs((t0.x + t0.w / 2) - (n.x + n.w / 2)) <= n.w * 0.12 && Math.abs((t0.y + t0.h / 2) - (n.y + n.h / 2)) <= n.h * 0.2 && t0.size <= 100;
      const props = [`Name="${n.id}"`, `Position=UDim2.fromOffset(${r.x},${r.y})`, `Size=UDim2.fromOffset(${n.w},${n.h})`, n.fill ? `BackgroundColor3=${c3(n.fill)}` : 'BackgroundTransparency=1', 'BorderSizePixel=0', `ZIndex=${++z}`];
      if (isBtn) props.push('AutoButtonColor=false', merge ? `Text=${lq(t0.text)}, TextColor3=${c3(t0.color)}, TextSize=${t0.size}, Font=Enum.Font.${t0.bold ? 'GothamBold' : 'GothamMedium'}` : 'Text=""');
      out.push(`local ${v} = mk("${isBtn ? 'TextButton' : 'Frame'}", ${par}, {${props.join(', ')}})`);
      if (isBtn) out.push(`table.insert(buttons, ${v})`);
      if (n.radius > 0) out.push(`mk("UICorner", ${v}, {CornerRadius=UDim.new(${n.kind === 'circle' || n.radius >= Math.min(n.w, n.h) / 2 ? '1,0' : '0,' + n.radius})})`);
      if (n.stroke) out.push(`mk("UIStroke", ${v}, {Color=${c3(n.stroke.color)}, Thickness=${n.stroke.t}, ApplyStrokeMode=Enum.ApplyStrokeMode.Border})`);
      n.texts.forEach((t, j) => { if (!(merge && j === 0)) label(t, v, n.x, n.y); });
    });
    out.push('', '-- Hover / Press feedback للأزرار',
      'for _, b in ipairs(buttons) do', '\tlocal base = b.BackgroundColor3', '\tlocal function tw(col) TweenService:Create(b, TweenInfo.new(0.12), {BackgroundColor3 = col}):Play() end',
      '\tb.MouseEnter:Connect(function() tw(base:Lerp(Color3.new(1,1,1), 0.15)) end)', '\tb.MouseLeave:Connect(function() tw(base) end)',
      '\tb.MouseButton1Down:Connect(function() tw(base:Lerp(Color3.new(0,0,0), 0.2)) end)', '\tb.MouseButton1Up:Connect(function() tw(base) end)', 'end');
    return out.join('\n');
  }

  function toPrompt(m, en) {
    const dark = lumOf(hexRgb(m.bg)) < 128;
    const acc = m.palette.slice().filter(p => p.hex !== m.bg).sort((a, b) => satOf(hexRgb(b.hex)) - satOf(hexRgb(a.hex)))[0];
    const tx = allTexts(m);
    const textLines = tx.length ? tx.map((t, i) => (i + 1) + ') "' + t.text + '" — ' + t.color + ' — ' + t.size + 'px ' + (t.bold ? 'bold' : 'regular') + ' — @(' + t.x + ',' + t.y + ')').join('\n') : (en ? '(no text detected)' : '(لا توجد نصوص مقروءة)');
    const pal = m.palette.map(p => p.hex + ' ' + p.pct + '%').join(en ? ', ' : '، ');
    if (en) return `You are a senior Roblox UI developer. Rebuild the interface below pixel-perfectly from the measurements extracted from the image.

[1. Overview]
- Canvas: ${m.W}×${m.H}px, background ${m.bg} (${dark ? 'dark' : 'light'} theme)${acc ? ', accent color ' + acc.hex : ''}.
- ${m.count} shapes and ${m.textCount} text lines measured.

[2. Palette (measured)]
${pal}
Use these exact colors.

[3. Component tree]
${toBlueprint(m)}

[4. Texts (screen position, color, estimated size)]
${textLines}

[5. Strict rules]
- Keep colors, sizes, corner radius (UICorner), strokes (UIStroke) and layer order exactly as listed. Do not add or remove elements.
- Positions are in pixels relative to the parent frame.
- Buttons get hover/press feedback without changing their resting look.
- Output one ready-to-run Luau LocalScript (ScreenGui) and nothing else.`;
    return `أنت مطوّر واجهات Roblox محترف. أعد بناء الواجهة التالية بدقة بكسلية (Pixel-perfect) اعتماداً على القياسات المستخرجة من الصورة.

[1. نظرة عامة]
- حجم اللوحة: ${m.W}×${m.H}px، الخلفية ${m.bg} (ثيم ${dark ? 'داكن' : 'فاتح'})${acc ? '، لون التمييز ' + acc.hex : ''}.
- عدد العناصر المقاسة: ${m.count} شكل و ${m.textCount} سطر نص.

[2. لوحة الألوان (مقاسة)]
${pal}
استخدم هذه الألوان حرفياً.

[3. البنية الهرمية]
${toBlueprint(m)}

[4. النصوص (الموضع واللون والحجم التقديري)]
${textLines}

[5. قواعد التنفيذ الصارمة]
- التزم بالألوان والأبعاد ونصف قطر الزوايا (UICorner) والحدود (UIStroke) وترتيب الطبقات كما هي، ولا تضف أو تحذف عناصر.
- الإحداثيات بالبكسل بالنسبة للإطار الأب.
- الأزرار تحصل على Hover/Press دون تغيير شكلها الثابت.
- أخرج كود Luau واحداً جاهزاً للتشغيل (LocalScript داخل ScreenGui) فقط.`;
  }
  // <<PURE-END>>

  // ---------- OCR محلي (Tesseract.js) لكل سطر على حدة ----------
  const TESS_URLS = [
    'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
    'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js',
    'https://unpkg.com/tesseract.js@5.1.1/dist/tesseract.min.js',
    'https://unpkg.com/tesseract.js@5/dist/tesseract.min.js'
  ];
  function loadTess() {
    if (window.Tesseract) return Promise.resolve();
    let i = 0;
    return new Promise((res, rej) => {
      const next = () => {
        if (i >= TESS_URLS.length) return rej(new Error('تعذر تحميل محرك OCR (تحتاج إنترنت أول مرة)'));
        const s = document.createElement('script');
        s.src = TESS_URLS[i++]; s.onload = () => window.Tesseract ? res() : next(); s.onerror = () => { s.remove(); next(); };
        document.head.appendChild(s);
      };
      next();
    });
  }
  // يجهّز مقطع السطر: يحوّل (لون النص ↔ لون الخلفية) إلى حبر أسود على أبيض ويكبّره، فيقرأه OCR بدقة حتى لو النص فاتح على خلفية داكنة
  function prepCrop(img, g) {
    const pad = Math.max(4, Math.round(g.oh * 0.3));
    const sx0 = Math.max(0, Math.floor(g.ox - pad)), sy0 = Math.max(0, Math.floor(g.oy - pad));
    const sw = Math.min(img.width - sx0, Math.ceil(g.ow + pad * 2)), sh = Math.min(img.height - sy0, Math.ceil(g.oh + pad * 2));
    if (sw < 2 || sh < 2) return null;
    const c = document.createElement('canvas'); c.width = sw; c.height = sh;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, sx0, sy0, sw, sh, 0, 0, sw, sh);
    const id = x.getImageData(0, 0, sw, sh), d = id.data, bs = [[], [], []];
    const edge = (px, py) => { const p = (py * sw + px) * 4; bs[0].push(d[p]); bs[1].push(d[p + 1]); bs[2].push(d[p + 2]); };
    for (let i = 0; i < sw; i++) { edge(i, 0); edge(i, sh - 1); } for (let j = 0; j < sh; j++) { edge(0, j); edge(sw - 1, j); }
    const bg = bs.map(a => a.sort((p, q) => p - q)[a.length >> 1]), fg = g.rgb;
    const ax = fg[0] - bg[0], ay = fg[1] - bg[1], az = fg[2] - bg[2], den = ax * ax + ay * ay + az * az;
    if (den < 300) return null; // تباين ضعيف جداً
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.max(0, Math.min(1, ((d[i] - bg[0]) * ax + (d[i + 1] - bg[1]) * ay + (d[i + 2] - bg[2]) * az) / den)), gr = Math.round(255 * (1 - v));
      d[i] = d[i + 1] = d[i + 2] = gr; d[i + 3] = 255;
    }
    x.putImageData(id, 0, 0);
    const f = Math.max(1, Math.min(6, 44 / Math.max(1, g.oh))), P = 14;
    const o = document.createElement('canvas'); o.width = Math.round(sw * f) + P * 2; o.height = Math.round(sh * f) + P * 2;
    const ox = o.getContext('2d'); ox.fillStyle = '#fff'; ox.fillRect(0, 0, o.width, o.height); ox.imageSmoothingEnabled = true; ox.imageSmoothingQuality = 'high';
    ox.drawImage(c, 0, 0, sw, sh, P, P, Math.round(sw * f), Math.round(sh * f));
    return o;
  }
  async function ocrGroups(seg, img, progress) {
    await loadTess();
    const wk = await Tesseract.createWorker('ara+eng');
    const verdicts = new Array(seg.groups.length);
    try {
      try { await wk.setParameters({ tessedit_pageseg_mode: '7', preserve_interword_spaces: '1' }); } catch (e) { /* قيمة افتراضية */ }
      const order = seg.groups.map((g, i) => i).slice(0, 40), t0 = Date.now();
      for (let k = 0; k < order.length; k++) {
        if (Date.now() - t0 > 60000) break;
        const i = order[k], g = seg.groups[i]; progress && progress(k + 1, order.length);
        const cv = prepCrop(img, g);
        if (!cv) continue;
        try {
          const r = (await wk.recognize(cv)).data, txt = (r.text || '').replace(/\s+/g, ' ').replace(/^[\s|_\-—~`'".,:;]+|[\s|_~`]+$/g, '').trim();
          const good = txt && /[\p{L}\p{N}]/u.test(txt) && (r.confidence || 0) >= 30 && txt.length <= 80;
          verdicts[i] = good ? { ok: true, text: txt } : { ok: false };
        } catch (e) { /* نترك التقدير الافتراضي */ }
      }
    } finally { try { await wk.terminate(); } catch (e) { /* */ } }
    return verdicts;
  }

  // ---------- واجهة الصفحة (3 أوضاع فقط) ----------
  const radio = (v, t, d, c) => `<label style="display:flex;align-items:center;gap:12px;border:1px solid var(--line,#2a3350);border-radius:12px;padding:10px;margin:6px 0;cursor:pointer"><input type="radio" name="vxMode" value="${v}" ${c ? 'checked' : ''} style="width:20px;height:20px;min-width:20px;margin:0;flex:none"><span><b>${t}</b><div class="small muted">${d}</div></span></label>`;
  $('view-settings').insertAdjacentHTML('beforebegin', `
  <section id="view-vision" class="view">
    <div class="pagehead"><h2>استخراج من صورة</h2><span class="chip">محلي · بدون مفتاح</span></div>
    <div class="card">
      <label id="vxDrop" style="display:block;border:2px dashed var(--line,#2a3350);border-radius:16px;padding:22px;text-align:center;cursor:pointer">
        <input id="vxFile" type="file" accept="image/*" style="display:none">
        <div id="vxHint">📷 اضغط لاختيار صورة القائمة، أو اسحبها هنا، أو الصقها (Ctrl+V)</div>
        <img id="vxImg" style="display:none;max-width:100%;max-height:260px;margin:8px auto 0;border-radius:10px">
      </label>
      <canvas id="vxOver" style="display:none;max-width:100%;margin-top:8px;border-radius:10px"></canvas>
      ${radio('ai_prompt', 'برومبت دقيق للذكاء الاصطناعي', 'وصف هندسي كامل لإعادة بناء التصميم', true)}
      ${radio('blueprint', 'هيكل وتخطيط خام (Blueprint)', 'شجرة المكونات والأبعاد والألوان')}
      ${radio('luau', 'كود Luau UI (Roblox)', 'سكربت واجهة جاهز للتشغيل')}
      <div class="row wrap"><button class="btn pri" id="vxGo" disabled>⚡ استخراج</button><button class="btn" id="vxClear">🗑 مسح</button></div>
      <div class="small muted" id="vxStatus" style="margin-top:6px"></div>
    </div>
    <div class="card" style="margin-top:10px"><div class="small muted" id="vxBadge">النتيجة</div>
      <textarea id="vxOut" class="editor" rows="14" spellcheck="false" style="width:100%" placeholder="ستظهر النتيجة هنا…"></textarea>
      <div class="row wrap" style="margin-top:8px"><button class="btn pri" id="vxCopy">📋 نسخ</button><button class="btn" id="vxDl">⬇ تنزيل TXT</button>
      <button class="btn" id="vxEd" style="display:none">فتح في المحرر</button><button class="btn" id="vxRun" style="display:none">▶ تشغيل Luau</button></div></div>
  </section>`);

  let vx = { ready: false };
  const curMode = () => document.querySelector('input[name=vxMode]:checked').value;
  const status = s => { $('vxStatus').textContent = s || ''; };
  function loadImage(f) {
    if (!f || !f.type.startsWith('image/')) return say('اختر ملف صورة صالح', 'err');
    const url = URL.createObjectURL(f), im = new Image();
    im.onload = () => {
      vx = { ready: true, img: im, ow: im.naturalWidth || im.width, oh: im.naturalHeight || im.height, model: null };
      $('vxImg').src = url; $('vxImg').style.display = 'block'; $('vxHint').style.display = 'none'; $('vxGo').disabled = false; $('vxOver').style.display = 'none'; status('');
    };
    im.onerror = () => say('تعذر قراءة الصورة', 'err');
    im.src = url;
  }
  $('vxFile').onchange = e => { loadImage(e.target.files[0]); e.target.value = ''; };
  $('vxDrop').ondragover = e => e.preventDefault();
  $('vxDrop').ondrop = e => { e.preventDefault(); loadImage(e.dataTransfer.files[0]); };
  window.addEventListener('paste', e => { if (!$('view-vision').classList.contains('on')) return; for (const it of (e.clipboardData || {}).items || []) if (it.type.startsWith('image/')) { loadImage(it.getAsFile()); break; } });
  $('vxClear').onclick = () => { vx = { ready: false }; $('vxImg').style.display = 'none'; $('vxHint').style.display = ''; $('vxOver').style.display = 'none'; $('vxGo').disabled = true; $('vxOut').value = ''; status(''); $('vxBadge').textContent = 'النتيجة'; };

  // صورة التحليل: أكبر بعد 800px، ومع الشفافية نختار خلفية تناسب الألوان
  function analysisImage() {
    const sc = Math.min(1, 800 / Math.max(vx.ow, vx.oh)), w = Math.max(1, Math.round(vx.ow * sc)), h = Math.max(1, Math.round(vx.oh * sc));
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true });
    const paint = bgc => { x.globalCompositeOperation = 'source-over'; x.fillStyle = bgc; x.fillRect(0, 0, w, h); x.drawImage(vx.img, 0, 0, w, h); return x.getImageData(0, 0, w, h); };
    x.clearRect(0, 0, w, h); x.drawImage(vx.img, 0, 0, w, h);
    const raw = x.getImageData(0, 0, w, h).data; let tr = 0, sum = 0, n = 0;
    for (let i = 0; i < raw.length; i += 4) { if (raw[i + 3] < 250) tr++; if (raw[i + 3] > 200) { sum += raw[i] * 0.3 + raw[i + 1] * 0.59 + raw[i + 2] * 0.11; n++; } }
    return paint(tr > raw.length / 4 * 0.02 ? (n && sum / n > 200 ? '#000' : '#fff') : '#fff');
  }
  function drawOverlay(m) {
    const ov = $('vxOver'), s = Math.min(1, 520 / vx.ow); ov.width = Math.round(vx.ow * s); ov.height = Math.round(vx.oh * s); ov.style.display = 'block';
    const g = ov.getContext('2d'); g.drawImage(vx.img, 0, 0, ov.width, ov.height); g.lineWidth = 2;
    walk(m.roots, (n, d) => { g.strokeStyle = ['#ff5370', '#4da3ff', '#3ddc97', '#ffcb6b'][d % 4]; const o = n.stroke ? Math.round(n.stroke.t) : 0; g.strokeRect((n.x - o) * s, (n.y - o) * s, (n.w + 2 * o) * s, (n.h + 2 * o) * s); });
    g.strokeStyle = '#ffe14d'; g.setLineDash([4, 3]); allTexts(m).forEach(t => g.strokeRect(t.x * s, t.y * s, t.w * s, t.h * s));
  }
  function render() {
    const m = vx.model; if (!m) return;
    const mode = curMode(), en = typeof settings !== 'undefined' && settings.lang === 'en';
    $('vxOut').value = mode === 'luau' ? toLuau(m) : mode === 'blueprint' ? toBlueprint(m) : toPrompt(m, en);
    $('vxBadge').textContent = mode.toUpperCase() + ' · ' + m.count + ' شكل · ' + m.textCount + ' نص' + (vx.ocr ? ' · OCR' : ' · بدون OCR');
    $('vxEd').style.display = $('vxRun').style.display = mode === 'luau' ? '' : 'none';
  }
  document.querySelectorAll('input[name=vxMode]').forEach(r => r.addEventListener('change', render));
  $('vxGo').onclick = async () => {
    if (!vx.ready) return;
    $('vxGo').disabled = true; $('vxGo').textContent = '⏳ جاري التحليل…'; status('تحليل الألوان والأشكال…');
    try {
      await new Promise(r => setTimeout(r, 30));
      const seg = segment(analysisImage(), vx.ow, vx.oh);
      let verdicts;
      vx.ocr = false;
      if (seg.groups.length) {
        try {
          verdicts = await ocrGroups(seg, vx.img, (i, n) => status('قراءة النصوص ' + i + '/' + n + (i === 1 ? ' (أول مرة تحتاج إنترنت)' : '')));
          vx.ocr = true;
        } catch (oe) { say('⚠ تعذر OCR — أكملت بتقدير النصوص (' + oe.message + ')', 'warn'); }
      }
      vx.model = assemble(seg, verdicts);
      drawOverlay(vx.model); render(); status(''); say('تم الاستخراج');
    } catch (e) { status(''); say('❌ ' + (e && e.message || e), 'err'); }
    finally { $('vxGo').disabled = false; $('vxGo').textContent = '⚡ استخراج'; }
  };
  // نسخ موثوق: Clipboard API ثم execCommand ثم تحديد النص للنسخ اليدوي
  async function copyText(txt) {
    try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(txt); return true; } } catch (e) { /* نكمل */ }
    const ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
    document.body.appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, txt.length);
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove(); return ok;
  }
  $('vxCopy').onclick = async () => {
    const v = $('vxOut').value; if (!v) return say('لا توجد نتيجة للنسخ', 'warn');
    if (await copyText(v)) say('تم النسخ ✓ (' + v.length + ' حرف)');
    else { $('vxOut').focus(); $('vxOut').select(); say('حدّدت النص — اضغط مطولاً ثم «نسخ»', 'warn'); }
  };
  $('vxDl').onclick = () => $('vxOut').value && download('extracted-ui.txt', $('vxOut').value);
  $('vxEd').onclick = () => { if (!$('vxOut').value) return; scripts.unshift({ id: uid(), name: 'UI من صورة', code: $('vxOut').value, updated: Date.now() }); currentId = scripts[0].id; persist(); go('editor'); };
  $('vxRun').onclick = () => { if (!$('vxOut').value) return; $('rnCode').value = $('vxOut').value; go('runner'); rnRun(); };

  window.IBExtras = { analyze, segment, assemble, toLuau, toBlueprint, toPrompt };
  buildNav();
})();
