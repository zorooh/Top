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

  // ---------- 6) استخراج واجهة من صورة ----------
  const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();

  function analyze(img, W, H) {
    const { data, width: w, height: h } = img, N = w * h;
    const key = new Int32Array(N);
    for (let i = 0; i < N; i++) { const p = i * 4; key[i] = (data[p] >> 4) << 8 | (data[p + 1] >> 4) << 4 | (data[p + 2] >> 4); }
    const lab = new Int32Array(N).fill(-1), st = new Int32Array(N), comps = [];
    for (let s = 0; s < N; s++) {
      if (lab[s] >= 0) continue;
      const id = comps.length, k = key[s]; let sp = 0; st[sp++] = s; lab[s] = id;
      let x0 = w, y0 = h, x1 = 0, y1 = 0, a = 0, R = 0, G = 0, B = 0;
      while (sp) {
        const i = st[--sp], x = i % w, y = (i / w) | 0, p = i * 4; a++; R += data[p]; G += data[p + 1]; B += data[p + 2];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && lab[i - 1] < 0 && key[i - 1] === k) { lab[i - 1] = id; st[sp++] = i - 1; }
        if (x < w - 1 && lab[i + 1] < 0 && key[i + 1] === k) { lab[i + 1] = id; st[sp++] = i + 1; }
        if (y > 0 && lab[i - w] < 0 && key[i - w] === k) { lab[i - w] = id; st[sp++] = i - w; }
        if (y < h - 1 && lab[i + w] < 0 && key[i + w] === k) { lab[i + w] = id; st[sp++] = i + w; }
      }
      comps.push({ id, k, x0, y0, x1, y1, a, c: [R / a, G / a, B / a] });
    }
    // خلفية عامة + لوحة ألوان
    const hist = new Map();
    comps.forEach(c => { const o = hist.get(c.k) || { a: 0, r: 0, g: 0, b: 0 }; o.a += c.a; o.r += c.c[0] * c.a; o.g += c.c[1] * c.a; o.b += c.c[2] * c.a; hist.set(c.k, o); });
    const pal = [];
    [...hist.entries()].sort((a, b) => b[1].a - a[1].a).forEach(([k, o]) => {
      const kr = k >> 8, kg = (k >> 4) & 15, kb = k & 15;
      if (pal.length < 7 && !pal.some(p => Math.abs(p.kr - kr) + Math.abs(p.kg - kg) + Math.abs(p.kb - kb) < 4))
        pal.push({ kr, kg, kb, hex: hex(o.r / o.a, o.g / o.a, o.b / o.a), pct: +(o.a * 100 / N).toFixed(1) });
    });
    const edge = new Map(); const bump = i => edge.set(lab[i], (edge.get(lab[i]) || 0) + 1);
    for (let x = 0; x < w; x++) { bump(x); bump((h - 1) * w + x); } for (let y = 0; y < h; y++) { bump(y * w); bump(y * w + w - 1); }
    const bgId = [...edge.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const bg = hex(...comps[bgId].c);
    const sx = W / w, sy = H / h;
    const regs = [], texts = [];
    comps.forEach(c => {
      const bw = c.x1 - c.x0 + 1, bh = c.y1 - c.y0 + 1, ba = bw * bh;
      if (ba >= N * 0.004 && bw >= 6 && bh >= 6 && c.a >= ba * 0.3 && c.a >= N * 0.002) regs.push(c);
      else if (bh >= 3 && bh <= h * 0.15 && bw <= w * 0.5 && c.a >= 2) texts.push(c);
    });
    regs.sort((a, b) => (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1) - (a.x1 - a.x0 + 1) * (a.y1 - a.y0 + 1));
    const area = r => (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1);
    const inside = (o, p, t) => o.x0 >= p.x0 - t && o.y0 >= p.y0 - t && o.x1 <= p.x1 + t && o.y1 <= p.y1 + t;
    const nodes = [];
    regs.forEach(r => {
      if (r.id === bgId) return;
      let par = null;
      for (const n of nodes) if (inside(r, n._c, 1) && (!par || area(n._c) < area(par._c))) par = n;
      if (par && area(r) > area(par._c) * 0.96 && Math.abs(r.c[0] - par._c.c[0]) + Math.abs(r.c[1] - par._c.c[1]) + Math.abs(r.c[2] - par._c.c[2]) < 60) return; // تجزئة لنفس العنصر
      let rad = 0; const bw = r.x1 - r.x0 + 1, bh = r.y1 - r.y0 + 1;
      while (rad < bw / 2 && lab[r.y0 * w + r.x0 + rad] !== r.id) rad++;
      let rad2 = 0; while (rad2 < bh / 2 && lab[(r.y0 + rad2) * w + r.x0] !== r.id) rad2++;
      rad = Math.max(rad, rad2);
      const circle = Math.abs(bw - bh) <= 2 && rad >= bw * 0.4;
      const n = { _c: r, kind: circle ? 'circle' : 'frame', x: Math.round(r.x0 * sx), y: Math.round(r.y0 * sy), w: Math.round(bw * sx), h: Math.round(bh * sy),
        fill: hex(...r.c), radius: circle ? Math.round(Math.min(bw * sx, bh * sy) / 2) : Math.round(rad * Math.max(sx, sy)), parent: par, kids: [], texts: [] };
      nodes.push(n); (par ? par.kids : (nodes.root = nodes.root || [])).push(n);
    });
    // أسطر النص: نجمّع القطع الصغيرة حسب الأب والصف
    const owner = t => { let b = null; for (const n of nodes) if (inside(t, n._c, 0) && (!b || area(n._c) < area(b._c))) b = n; return b; };
    const groups = new Map();
    texts.forEach(t => { const o = owner(t); if (!o || t.k === o._c.k) return; const gk = nodes.indexOf(o); (groups.get(gk) || groups.set(gk, []).get(gk)).push(t); });
    groups.forEach((ts, gk) => {
      ts.sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1)); const rows = [];
      ts.forEach(t => { const cy = (t.y0 + t.y1) / 2, th = t.y1 - t.y0 + 1, r = rows.find(r => Math.abs(r.cy - cy) < Math.max(r.h, th) * 0.7); r ? (r.items.push(t), r.cy = (r.cy + cy) / 2, r.h = Math.max(r.h, th)) : rows.push({ cy, h: th, items: [t] }); });
      rows.forEach(r => {
        r.items.sort((a, b) => a.x0 - b.x0); let cur = null;
        const flush = () => { if (cur && cur.n >= 2 || cur && cur.h >= 5) nodes[gk].texts.push({ x: Math.round(cur.x0 * sx), y: Math.round(cur.y0 * sy), w: Math.round((cur.x1 - cur.x0 + 1) * sx), h: Math.round((cur.y1 - cur.y0 + 1) * sy), color: hex(cur.c[0] / cur.n, cur.c[1] / cur.n, cur.c[2] / cur.n) }); };
        r.items.forEach(t => {
          if (cur && t.x0 - cur.x1 <= r.h * 1.3) { cur.x1 = Math.max(cur.x1, t.x1); cur.y0 = Math.min(cur.y0, t.y0); cur.y1 = Math.max(cur.y1, t.y1); cur.n++; cur.h = cur.y1 - cur.y0 + 1; t.c.forEach((v, i) => cur.c[i] += v); }
          else { flush(); cur = { x0: t.x0, x1: t.x1, y0: t.y0, y1: t.y1, n: 1, h: t.y1 - t.y0 + 1, c: t.c.slice() }; }
        }); flush();
      });
    });
    nodes.forEach(n => { if (n.kind === 'frame' && n.texts.length && !n.kids.length && n.h <= H * 0.22 && n.w <= W * 0.7) n.kind = 'button'; });
    return { W, H, bg, palette: pal, roots: nodes.root || [], count: nodes.length };
  }

  const walk = (ns, f, d = 0) => ns.forEach(n => { f(n, d); walk(n.kids, f, d + 1); });
  const tl = (t, o) => t.text ? t.text : tl(t, o);
  const rel = n => ({ x: n.x - (n.parent ? n.parent.x : 0), y: n.y - (n.parent ? n.parent.y : 0) });

  function toBlueprint(m, o) {
    const L = ['CANVAS: ' + m.W + '×' + m.H + 'px', 'BACKGROUND: ' + m.bg, 'PALETTE: ' + m.palette.map(p => p.hex + ' (' + p.pct + '%)').join(' · '), '', 'COMPONENT TREE:'];
    walk(m.roots, (n, d) => {
      const r = rel(n);
      L.push('  '.repeat(d + 1) + '- ' + n.kind.toUpperCase() + ' ' + n.w + '×' + n.h + ' @(' + r.x + ',' + r.y + ')' + (o.deep ? ' fill ' + n.fill + (n.radius ? ' radius ' + n.radius + 'px' : '') : ''));
      n.texts.forEach(t => L.push('  '.repeat(d + 2) + '· ' + (o.template ? '[TEXT]' : 'TEXT') + ' ' + t.w + '×' + t.h + ' @(' + (t.x - n.x) + ',' + (t.y - n.y) + ')' + (o.deep ? ' color ' + t.color + ' ≈' + Math.round(t.h * 0.9) + 'px' : '')));
    });
    L.push('', 'ELEMENTS: ' + m.count + ' regions');
    return L.join('\n');
  }

  function toLuau(m, o) {
    const out = ['-- Generated by IB Image Extractor (measured from the screenshot)', 'local Players = game:GetService("Players")',
      'local gui = Instance.new("ScreenGui"); gui.Name = "ExtractedUI"; gui.ResetOnSpawn = false',
      'local ok = pcall(function() gui.Parent = (gethui and gethui()) or game:GetService("CoreGui") end)',
      'if not ok or not gui.Parent then gui.Parent = Players.LocalPlayer:WaitForChild("PlayerGui") end', '',
      'local function mk(class, parent, props) local o = Instance.new(class); for k, v in pairs(props) do o[k] = v end; o.Parent = parent; return o end',
      'local c = function(h) return Color3.fromRGB(tonumber(h:sub(2,3),16), tonumber(h:sub(4,5),16), tonumber(h:sub(6,7),16)) end', '',
      `local root = mk("Frame", gui, {Name="Root", Size=UDim2.fromOffset(${m.W},${m.H}), Position=UDim2.new(0.5,-${Math.round(m.W / 2)},0.5,-${Math.round(m.H / 2)}), BackgroundColor3=c("${m.bg}"), BorderSizePixel=0, Active=true, Draggable=true})`];
    let i = 0; const names = new Map();
    walk(m.roots, n => {
      const id = 'e' + (++i), r = rel(n), par = n.parent ? names.get(n.parent) : 'root'; names.set(n, id);
      const cls = n.kind === 'button' ? 'TextButton' : 'Frame';
      out.push(`local ${id} = mk("${cls}", ${par}, {Name="${n.kind}_${i}", Position=UDim2.fromOffset(${r.x},${r.y}), Size=UDim2.fromOffset(${n.w},${n.h}), BackgroundColor3=c("${n.fill}"), BorderSizePixel=0${cls === 'TextButton' ? ', Text="", AutoButtonColor=true' : ''}})`);
      if (n.radius > 1) out.push(`mk("UICorner", ${id}, {CornerRadius=UDim.new(${n.kind === 'circle' ? '1,0' : '0,' + n.radius})})`);
      n.texts.forEach((t, j) => out.push(`mk("TextLabel", ${id}, {Name="Text_${j + 1}", BackgroundTransparency=1, Position=UDim2.fromOffset(${t.x - n.x},${t.y - n.y}), Size=UDim2.fromOffset(${t.w + 8},${t.h + 2}), Text="${tl(t, o).replace(/"/g, '\\"')}", TextColor3=c("${t.color}"), TextSize=${Math.max(8, Math.min(40, Math.round(t.h * 0.9)))}, Font=Enum.Font.GothamMedium, TextXAlignment=Enum.TextXAlignment.Left})`));
    });
    return out.join('\n');
  }

  function toPrompt(m, o) {
    return `[1. نظرة عامة]\nأعد بناء واجهة/قائمة بحجم ${m.W}×${m.H}px بخلفية ${m.bg}. عدد المناطق المقاسة: ${m.count}.\n\n[2. الألوان والخطوط]\nلوحة الألوان (مقاسة من الصورة): ${m.palette.map(p => p.hex + ' ' + p.pct + '%').join('، ')}.\nاستخدم هذه الألوان حرفياً دون تغيير.\n\n[3. البنية الهرمية]\n${toBlueprint(m, o)}\n\n[4. التباعد والأبعاد]\nالأبعاد والإحداثيات أعلاه بالبكسل بالنسبة للحاوية الأب، والتزم بها حرفياً.\n\n[5. قواعد التنفيذ الصارمة]\n- لا تغيّر الألوان ولا الأبعاد ولا الترتيب.\n- ${o.template ? 'استبدل النصوص بعناصر نائبة [TEXT].' : 'ضع نصاً مناسباً بنفس الحجم في كل سطر نص.'}\n- ${o.inter ? 'أضف حالات Hover/Active/Click لكل زر.' : 'الحالة الثابتة فقط.'}`;
  }

  // ---------- OCR محلي (Tesseract.js) بدون مفتاح ----------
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
        if (i >= TESS_URLS.length) return rej(new Error('تعذر تحميل محرك OCR من كل المصادر (' + TESS_URLS.length + ')'));
        const s = document.createElement('script');
        s.src = TESS_URLS[i++]; s.onload = () => window.Tesseract ? res() : next(); s.onerror = () => { s.remove(); next(); };
        document.head.appendChild(s);
      };
      next();
    });
  }
  async function ocrLines(canvas) {
    await loadTess();
    const wk = await Tesseract.createWorker('ara+eng');
    try {
      const r = await wk.recognize(canvas);
      return (r.data.lines && r.data.lines.length) ? r.data.lines : (r.data.words || []);
    } finally { await wk.terminate(); }
  }
  // يربط كل نص مكتشف بالسطر المقروء الواقع داخله (الإحداثيات بالأصل)
  function attachText(m, lines, k) {
    const all = []; walk(m.roots, n => n.texts.forEach(t => all.push(t)));
    lines.forEach(l => {
      const b = l.bbox || {}, cx = (b.x0 + b.x1) / 2 * k, cy = (b.y0 + b.y1) / 2 * k, txt = (l.text || '').trim();
      if (!txt) return;
      const t = all.find(t => cx >= t.x - 4 && cx <= t.x + t.w + 4 && cy >= t.y - 4 && cy <= t.y + t.h + 4);
      if (t) t.text = (t.text ? t.text + ' ' : '') + txt;
    });
  }

  // ---------- واجهة الصفحة ----------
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
      <div class="row wrap" style="gap:14px;margin:6px 0">
        <label style="display:flex;align-items:center"><input type="checkbox" id="vxDeep" style="width:18px;height:18px;min-width:18px;margin:0 0 0 6px" checked> ألوان وخطوط عميقة</label>
        <label style="display:flex;align-items:center"><input type="checkbox" id="vxOcr" style="width:18px;height:18px;min-width:18px;margin:0 0 0 6px" checked> قراءة النصوص (OCR)</label>
        <label style="display:flex;align-items:center"><input type="checkbox" id="vxTpl" style="width:18px;height:18px;min-width:18px;margin:0 0 0 6px"> نصوص نائبة [Placeholder]</label>
        <label style="display:flex;align-items:center"><input type="checkbox" id="vxInter" style="width:18px;height:18px;min-width:18px;margin:0 0 0 6px" checked> تفاعلات وحالات</label>
      </div>
      <div class="row wrap"><button class="btn pri" id="vxGo" disabled>⚡ استخراج</button><button class="btn" id="vxClear">🗑 مسح</button></div>
    </div>
    <div class="card" style="margin-top:10px"><div class="small muted" id="vxBadge">النتيجة</div>
      <textarea id="vxOut" class="editor" rows="14" spellcheck="false" style="width:100%" placeholder="ستظهر النتيجة هنا…"></textarea>
      <div class="row wrap" style="margin-top:8px"><button class="btn pri" id="vxCopy">📋 نسخ</button><button class="btn" id="vxDl">⬇ تنزيل TXT</button>
      <button class="btn" id="vxEd">فتح في المحرر</button><button class="btn" id="vxRun">▶ تشغيل Luau</button></div></div>
  </section>`);

  let vx = { b64: null };
  function loadImage(f) {
    if (!f || !f.type.startsWith('image/')) return say('اختر ملف صورة صالح', 'err');
    const url = URL.createObjectURL(f), im = new Image();
    im.onload = () => {
      const sc = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas');
      c.width = Math.round(im.width * sc); c.height = Math.round(im.height * sc);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      vx = { b64: true, img: im, ow: im.width, oh: im.height, full: c };
      $('vxImg').src = url; $('vxImg').style.display = 'block'; $('vxHint').style.display = 'none'; $('vxGo').disabled = false; $('vxOver').style.display = 'none';
    };
    im.src = url;
  }
  $('vxFile').onchange = e => { loadImage(e.target.files[0]); e.target.value = ''; };
  $('vxDrop').ondragover = e => e.preventDefault();
  $('vxDrop').ondrop = e => { e.preventDefault(); loadImage(e.dataTransfer.files[0]); };
  window.addEventListener('paste', e => { if (!$('view-vision').classList.contains('on')) return; for (const it of (e.clipboardData || {}).items || []) if (it.type.startsWith('image/')) { loadImage(it.getAsFile()); break; } });
  $('vxClear').onclick = () => { vx = { b64: null }; $('vxImg').style.display = 'none'; $('vxHint').style.display = ''; $('vxOver').style.display = 'none'; $('vxGo').disabled = true; $('vxOut').value = ''; };

  function localModel() {
    const sc = Math.min(1, 240 / vx.img.width), w = Math.max(1, Math.round(vx.img.width * sc)), h = Math.max(1, Math.round(vx.img.height * sc));
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(vx.img, 0, 0, w, h);
    return analyze(x.getImageData(0, 0, w, h), vx.ow, vx.oh);
  }
  function drawOverlay(m) {
    const ov = $('vxOver'), s = Math.min(1, 520 / vx.ow); ov.width = vx.ow * s; ov.height = vx.oh * s; ov.style.display = 'block';
    const g = ov.getContext('2d'); g.drawImage(vx.img, 0, 0, ov.width, ov.height); g.lineWidth = 2;
    walk(m.roots, (n, d) => { g.strokeStyle = ['#ff5370', '#4da3ff', '#3ddc97', '#ffcb6b'][d % 4]; g.strokeRect(n.x * s, n.y * s, n.w * s, n.h * s); });
  }
  $('vxGo').onclick = async () => {
    if (!vx.b64) return;
    const mode = document.querySelector('input[name=vxMode]:checked').value;
    const o = { deep: $('vxDeep').checked, template: $('vxTpl').checked, inter: $('vxInter').checked };
    $('vxGo').disabled = true;
    try {
      const m = localModel();
      if ($('vxOcr').checked) {
        $('vxGo').textContent = '⏳ قراءة النصوص… (أول مرة تحتاج إنترنت)';
        try {
          const lines = await ocrLines(vx.full);
          attachText(m, lines, vx.ow / vx.full.width);
        } catch (oe) { say('⚠ تعذر OCR (' + oe.message + ') — أكملت الاستخراج بدون قراءة النص', 'warn'); }
      }
      drawOverlay(m);
      const text = mode === 'luau' ? toLuau(m, o) : mode === 'blueprint' ? toBlueprint(m, o) : toPrompt(m, o);
      $('vxOut').value = text;
      const read = $('vxOcr').checked ? 'OCR' : 'بدون OCR';
      $('vxBadge').textContent = mode.toUpperCase() + ' · محلي · ' + read + ' · ' + m.count + ' منطقة';
      say('تم الاستخراج');
    } catch (e) { say('❌ ' + e.message, 'err'); }
    finally { $('vxGo').disabled = false; $('vxGo').textContent = '⚡ استخراج'; }
  };
  $('vxCopy').onclick = () => navigator.clipboard?.writeText($('vxOut').value).then(() => say('تم النسخ'));
  $('vxDl').onclick = () => $('vxOut').value && download('extracted-ui.txt', $('vxOut').value);
  $('vxEd').onclick = () => { if (!$('vxOut').value) return; scripts.unshift({ id: uid(), name: 'UI من صورة', code: $('vxOut').value, updated: Date.now() }); currentId = scripts[0].id; persist(); go('editor'); };
  $('vxRun').onclick = () => { if (!$('vxOut').value) return; $('rnCode').value = $('vxOut').value; go('runner'); rnRun(); };

  window.IBExtras = { analyze, toLuau, toBlueprint, toPrompt };
  buildNav();
})();
