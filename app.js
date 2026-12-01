'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const toast = (m, type = 'ok') => {
  const n = document.createElement('div');
  n.className = 'toast ' + type;
  n.textContent = m;
  $('toasts').append(n);
  setTimeout(() => n.remove(), 3000);
};

// ================= i18n =================
const I18N = {
  ar: {
    subtitle: 'قائمة IB المطوّرة · V10.0',
    nav_paste: 'Paste · loadstring', nav_home: 'الرئيسية', nav_editor: 'محرر Luau', nav_runner: 'تشغيل Luau', nav_gui: 'مصمم GUI',
    nav_vault: 'حافظ السكربتات', nav_searcher: 'باحث السكربتات', nav_inspector: 'فاحص السكربتات', nav_crypto: 'تشفير وفك', nav_settings: 'الإعدادات',
    ws_group: 'مساحة العمل',
    home_title: 'لوحة التحكم', hero_title: 'مساحة تطوير Roblox V10',
    hero_desc: 'محرر Luau، مشغّل سكربتات تفاعلي يدعم CoreGui وTweenService وConnect واللمس، مصمم GUI، فاحص سكربتات، وأداة فك وتشفير.',
    btn_new_script: '＋ سكربت جديد', btn_open_runner: '▶ تشغيل Luau', btn_open_gui: 'فتح مصمم GUI',
    stat_scripts: 'سكربتاتي', stat_lines: 'أسطر الكود', stat_vault: 'في الحافظ', stat_elements: 'عناصر التصميم',
    tile_editor_d: 'كتابة وحفظ وتصدير', tile_runner_d: 'محاكي V10 التفاعلي واللمس', tile_gui_d: 'Canvas وخصائص وطبقات',
    tile_vault_d: 'محلي وعام عبر الخادم', tile_searcher_d: 'بحث متعدد المصادر (ScriptBlox & RScripts)', tile_inspector_d: 'فحص بناء، ريموتات وتحذيرات', tile_crypto_d: 'تعتيم مباشر وفك ترميز', opt_custom_size: 'تخصيص (Customize)', btn_apply: 'تطبيق', btn_obfuscate: '🔒 تشفير وتشغيل مباشر (Executor)', btn_search: '🔍 بحث', ph_search_script: 'ابحث عن أي ماب أو سكربت (مثال: Blox Fruits)...',
    recent_scripts: 'آخر السكربتات', project_status: 'حالة المشروع',
    project_status_desc: 'ملفاتك وإعداداتك محفوظة محليًا في هذا المتصفح. الحافظ العام يحتاج تشغيل الخادم.',
    btn_new: 'جديد', btn_save: 'حفظ', btn_export_txt: 'تصدير TXT', btn_import: 'استيراد',
    lbl_script_name: 'اسم السكربت', btn_format: 'تنسيق', btn_inspect: 'فحص', btn_run: '▶ تشغيل', btn_stop: '⏹ إيقاف', btn_copy: 'نسخ',
    btn_publish_vault: 'نشر في الحافظ', runner_badge: 'محاكي تفاعلي V10 · Connect & Touch',
    lbl_width: 'العرض', lbl_height: 'الارتفاع', btn_clear: 'مسح',
    btn_export_luau: 'تصدير Luau', btn_ref_img: 'صورة مرجعية', btn_delete: 'حذف', btn_el_script: 'سكربت العنصر',
    el_script_title: 'سكربت العنصر / الواجهة', btn_close: 'إغلاق', btn_link_el: 'ربط بالعنصر',
    lbl_props: 'الخصائص', lbl_layers: 'الطبقات', btn_duplicate: 'نسخ', lbl_ref: 'الصورة المرجعية', lbl_show_ref: 'إظهار الصورة كخلفية',
    vault_notice: 'المسودات محلية. اضغط «نشر عام» لإرسال نسخة إلى خادمك المتصل.',
    vault_add: 'إضافة سكربت إلى الحافظ', lbl_author: 'اسم الناشر', lbl_desc: 'الوصف', lbl_code: 'الكود',
    lbl_img: 'صورة توضيحية', lbl_cat: 'التصنيف', btn_save_local: 'حفظ محلي', btn_publish: 'نشر عام',
    ph_search: 'ابحث في الحافظ…', btn_refresh_pub: 'تحديث العام', btn_backup: 'نسخة احتياطية',
    inspector_note: 'الصق السكربت مباشرة أو اختر ملف (.txt / .lua / .luau). لا يقبل .rbxl أو .rbxmx. يفحص صحة بناء Luau، يستخرج الريموتات والروابط، ويحذر من الأنماط الخطيرة دون تنفيذها.',
    lbl_choose_txt: 'اختر ملف (.txt / .lua / .luau)', lbl_paste_script: 'أو الصق السكربت مباشرة هنا',
    btn_run_inspect: 'فحص واستخراج', btn_download_txt: 'تنزيل النتائج TXT', btn_open_editor: 'فتح في المحرر',
    crypto_note: 'فك ترميز Base64 / Hex / Byte Arrays، إعادة تنسيق الكود، أو تشفير وفك تشفير سكربتاتك بمفتاح حقيقي وعرض النتيجة في المحرر.',
    lbl_secret_key: 'المفتاح السري (للتشفير وفك التشفير)', lbl_input_code: 'النص / السكربت المُدخل', lbl_output_code: 'النتيجة',
    btn_decode: '🔓 فك الترميز', btn_beautify: '✨ تنسيق وترتيب', btn_encrypt: '🔒 تشفير بمفتاح', btn_decrypt: '🗝️ فك التشفير بمفتاح',
    set_lang_theme: 'اللغة والمظهر', lbl_language: 'اللغة / Language', lbl_presets: 'قوالب ألوان جاهزة',
    preset_cyan: 'سماوي', preset_violet: 'بنفسجي', preset_matrix: 'ماتريكس', preset_ember: 'جمري',
    lbl_accent: 'لون التمييز (Accent)', lbl_glow: 'لون التوهج (Glow)', lbl_bg: 'لون الخلفية',
    lbl_opacity: 'شفافية اللوحات', lbl_fontsize: 'حجم الخط', lbl_radius: 'شكل الزوايا (Radius)',
    btn_reset_settings: '↺ استعادة الافتراضي', set_server: 'الخادم العام', lbl_api: 'عنوان API',
    api_hint: 'على الهاتف نفسه استخدم العنوان المحلي. للأجهزة الأخرى استخدم IP الهاتف على نفس Wi-Fi.',
    btn_test_conn: 'اختبار الاتصال', set_backup: 'نسخة احتياطية', btn_export_json: 'تصدير بياناتي JSON',
    btn_import_backup: 'استيراد نسخة', btn_clear_local: 'مسح البيانات المحلية',
    backup_hint: 'احتفظ بنسخة احتياطية قبل مسح بيانات المتصفح.',
    local_mode: 'وضع محلي', server_ok: 'الخادم متصل', ready: 'جاهز'
  },
  en: {
    subtitle: 'IB Developer Menu · V10.0',
    nav_paste: 'Paste · loadstring', nav_home: 'Dashboard', nav_editor: 'Luau Editor', nav_runner: 'Run Luau', nav_gui: 'GUI Designer',
    nav_vault: 'Script Vault', nav_searcher: 'Script Searcher', nav_inspector: 'Script Inspector', nav_crypto: 'Obfuscate & Decode', nav_settings: 'Settings',
    ws_group: 'Workspace',
    home_title: 'Dashboard', hero_title: 'Roblox V10 Dev Workspace',
    hero_desc: 'Luau editor, interactive runner with CoreGui, TweenService, Connect & mobile touch, GUI designer, script inspector, and key cipher.',
    btn_new_script: '＋ New Script', btn_open_runner: '▶ Run Luau', btn_open_gui: 'Open GUI Designer',
    stat_scripts: 'My Scripts', stat_lines: 'Code Lines', stat_vault: 'In Vault', stat_elements: 'GUI Elements',
    tile_editor_d: 'Write, save & export', tile_runner_d: 'Interactive V10 & Touch', tile_gui_d: 'Canvas, props & layers',
    tile_vault_d: 'Local & public server', tile_searcher_d: 'Multi-source (ScriptBlox & RScripts)', tile_inspector_d: 'Syntax, remotes & warnings', tile_crypto_d: 'Obfuscate, decode & beautify', opt_custom_size: 'Customize', btn_apply: 'Apply', btn_obfuscate: '🔒 Obfuscate (Runnable in Executor)', btn_search: '🔍 Search', ph_search_script: 'Search any game or script (e.g. Blox Fruits)...',
    recent_scripts: 'Recent Scripts', project_status: 'Project Status',
    project_status_desc: 'Your scripts and settings are saved locally in this browser. Public vault requires running the server.',
    btn_new: 'New', btn_save: 'Save', btn_export_txt: 'Export TXT', btn_import: 'Import',
    lbl_script_name: 'Script Name', btn_format: 'Format', btn_inspect: 'Inspect', btn_run: '▶ Run', btn_stop: '⏹ Stop', btn_copy: 'Copy',
    btn_publish_vault: 'Publish to Vault', runner_badge: 'V10 Interactive Sandbox · Connect & Touch',
    lbl_width: 'Width', lbl_height: 'Height', btn_clear: 'Clear',
    btn_export_luau: 'Export Luau', btn_ref_img: 'Reference Image', btn_delete: 'Delete', btn_el_script: 'Element Script',
    el_script_title: 'Element / UI Script', btn_close: 'Close', btn_link_el: 'Link to Element',
    lbl_props: 'Properties', lbl_layers: 'Layers', btn_duplicate: 'Duplicate', lbl_ref: 'Reference Image', lbl_show_ref: 'Show as background',
    vault_notice: 'Drafts are local. Click "Publish Public" to send a copy to your connected server.',
    vault_add: 'Add Script to Vault', lbl_author: 'Author', lbl_desc: 'Description', lbl_code: 'Code',
    lbl_img: 'Preview Image', lbl_cat: 'Category', btn_save_local: 'Save Local', btn_publish: 'Publish Public',
    ph_search: 'Search vault…', btn_refresh_pub: 'Refresh Public', btn_backup: 'Backup JSON',
    inspector_note: 'Paste a script directly or choose a (.txt / .lua / .luau) file. Does not accept .rbxl or .rbxmx. Validates Luau syntax, extracts remotes & URLs, and warns about dangerous patterns.',
    lbl_choose_txt: 'Choose file (.txt / .lua / .luau)', lbl_paste_script: 'Or paste script directly here',
    btn_run_inspect: 'Inspect & Extract', btn_download_txt: 'Download Results TXT', btn_open_editor: 'Open in Editor',
    crypto_note: 'Decode Base64 / Hex / Byte Arrays, beautify Luau code, or encrypt/decrypt your scripts with a real key and open in Editor.',
    lbl_secret_key: 'Secret Key (Encrypt & Decrypt)', lbl_input_code: 'Input Text / Script', lbl_output_code: 'Output',
    btn_decode: '🔓 Decode', btn_beautify: '✨ Beautify', btn_encrypt: '🔒 Encrypt with Key', btn_decrypt: '🗝️ Decrypt with Key',
    set_lang_theme: 'Language & Appearance', lbl_language: 'Language / اللغة', lbl_presets: 'Quick Color Presets',
    preset_cyan: 'Cyan', preset_violet: 'Violet', preset_matrix: 'Matrix', preset_ember: 'Ember',
    lbl_accent: 'Accent Color', lbl_glow: 'Glow Color', lbl_bg: 'Background Color',
    lbl_opacity: 'Panel Opacity', lbl_fontsize: 'Font Size', lbl_radius: 'Border Radius',
    btn_reset_settings: '↺ Reset to Default', set_server: 'Public Server', lbl_api: 'API URL',
    api_hint: 'Use local address on the same device, or LAN IP on Wi-Fi.',
    btn_test_conn: 'Test Connection', set_backup: 'Backup & Data', btn_export_json: 'Export JSON',
    btn_import_backup: 'Import Backup', btn_clear_local: 'Clear Local Data',
    backup_hint: 'Export a backup before clearing browser storage.',
    local_mode: 'Local Mode', server_ok: 'Server Online', ready: 'Ready'
  }
};

const DEFAULT_SETTINGS = {
  lang: 'ar',
  preset: 'default',
  accent: '#00f0ff',
  glow: '#00f0ff',
  bg: '#05070f',
  opacity: 0.78,
  fontSize: 15,
  radius: 14
};
let settings = { ...DEFAULT_SETTINGS };

function t(k) { return (I18N[settings.lang] || I18N.ar)[k] || k; }

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('ib_settings_v10') || 'null');
    if (saved) settings = { ...DEFAULT_SETTINGS, ...saved };
  } catch {}
}

function saveSettings() {
  localStorage.setItem('ib_settings_v10', JSON.stringify(settings));
}

function hexToRgba(hex, a) {
  const [r, g, b] = hexRGB(hex);
  return `rgba(${r},${g},${b},${a})`;
}

function applySettings() {
  const root = document.documentElement;
  root.lang = settings.lang;
  root.dir = settings.lang === 'en' ? 'ltr' : 'rtl';
  root.dataset.theme = settings.preset === 'default' ? '' : settings.preset;

  root.style.setProperty('--a1', settings.accent);
  root.style.setProperty('--glow-c', settings.glow);
  root.style.setProperty('--bg0', settings.bg);
  root.style.setProperty('--bg1', settings.bg);
  root.style.setProperty('--line', hexToRgba(settings.accent, 0.22));
  root.style.setProperty('--panel', `rgba(14,20,40,${settings.opacity})`);
  root.style.setProperty('--ui-size', settings.fontSize + 'px');
  root.style.setProperty('--code-size', Math.max(12, settings.fontSize - 1) + 'px');
  root.style.setProperty('--r', settings.radius + 'px');
  root.style.setProperty('--r2', Math.max(0, Math.round(settings.radius * 0.7)) + 'px');

  if ($('setLang')) $('setLang').value = settings.lang;
  if ($('setAccent')) $('setAccent').value = settings.accent;
  if ($('setGlow')) $('setGlow').value = settings.glow;
  if ($('setBg')) $('setBg').value = settings.bg;
  if ($('setOpacity')) $('setOpacity').value = settings.opacity;
  if ($('setFontSize')) $('setFontSize').value = settings.fontSize;
  if ($('setRadius')) $('setRadius').value = settings.radius;

  document.querySelectorAll('[data-i18n]').forEach(el => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll('[data-i18n-ph]').forEach(el => {
    el.placeholder = t(el.dataset.i18nPh);
  });
  if ($('editorStatus')) $('editorStatus').textContent = t('ready');
  buildNav();
}

function updateSetting(k, v) {
  settings[k] = v;
  saveSettings();
  applySettings();
}

function applyPreset(name) {
  const presets = {
    default: { accent: '#00f0ff', glow: '#00f0ff', bg: '#05070f' },
    violet: { accent: '#c084fc', glow: '#c084fc', bg: '#080512' },
    matrix: { accent: '#2bff9a', glow: '#2bff9a', bg: '#030907' },
    ember: { accent: '#ffb824', glow: '#ffb824', bg: '#0b0605' }
  };
  const p = presets[name] || presets.default;
  settings.preset = name;
  settings.accent = p.accent;
  settings.glow = p.glow;
  settings.bg = p.bg;
  saveSettings();
  applySettings();
}

function resetSettings() {
  settings = { ...DEFAULT_SETTINGS };
  saveSettings();
  applySettings();
  toast(settings.lang === 'en' ? 'Default settings restored' : 'تمت استعادة الإعدادات الافتراضية');
}

function toggleQuickLang() {
  updateSetting('lang', settings.lang === 'ar' ? 'en' : 'ar');
}

// ================= Navigation & State =================
const navDef = [
  ['home', '⌂', 'nav_home'],
  ['editor', '⌨', 'nav_editor'],
  ['runner', '▶', 'nav_runner'],
  ['paste', '📋', 'nav_paste'],
  ['gui', '▦', 'nav_gui'],
  ['searcher', '🌐', 'nav_searcher'],
  ['vault', '▤', 'nav_vault'],
  ['dumper', '⌕', 'nav_inspector'],
  ['crypto', '🔐', 'nav_crypto'],
  ['settings', '☷', 'nav_settings']
];

let active = 'home', scripts = [], currentId = null, lastInspectReport = '', refData = '', selected = null;
const defaultDesign = () => ({ name: 'قائمة الجوال', width: 600, height: 300, elements: [] });
let design = defaultDesign();
let apiBase = localStorage.getItem('ib_api') || '';
let localVault = JSON.parse(localStorage.getItem('ib_vault') || '[]');
let publicVault = [];

function loadState() {
  try { scripts = JSON.parse(localStorage.getItem('ib_scripts') || '[]'); } catch { scripts = []; }
  if (!scripts.length) {
    scripts = [{
      id: uid(),
      name: 'سكربت جديد',
      code: '-- IB ADVANCED TOOLKIT V10\nlocal Players = game:GetService("Players")\nprint("Hello Roblox V10!")\n',
      updated: Date.now()
    }];
  }
  currentId = scripts[0].id;
  try { design = JSON.parse(localStorage.getItem('ib_design') || 'null') || defaultDesign(); } catch { design = defaultDesign(); }
}

function persist() {
  localStorage.setItem('ib_scripts', JSON.stringify(scripts));
  localStorage.setItem('ib_design', JSON.stringify(design));
  localStorage.setItem('ib_vault', JSON.stringify(localVault));
  updateStats();
}

function buildNav() {
  const side = $('side'), bottom = $('bottom');
  if (!side || !bottom) return;
  side.innerHTML = `<div class="grp">${esc(t('ws_group'))}</div>` +
    navDef.map(([id, ic, key]) => `<button class="nav ${active === id ? 'on' : ''}" onclick="go('${id}')"><span class="ic">${ic}</span>${esc(t(key))}</button>`).join('');
  bottom.innerHTML = navDef.slice(0, 5).map(([id, ic, key]) =>
    `<button class="${active === id ? 'on' : ''}" onclick="go('${id}')"><span>${ic}</span>${esc(t(key))}</button>`).join('');
}

function go(id) {
  active = id;
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === 'view-' + id));
  buildNav();
  document.body.classList.remove('drawer');
  $('main').scrollTop = 0;
  if (id === 'editor') renderEditor();
  if (id === 'gui') renderDesign();
  if (id === 'vault') renderVault();
  if (id === 'home') updateStats();
  if (id === 'runner') rnInit();
  if (id === 'paste') psList();
  if (id === 'searcher' && !searcherLoaded) runScriptSearch();
}

$('menuBtn').onclick = () => document.body.classList.toggle('drawer');
$('scrim').onclick = () => document.body.classList.remove('drawer');

// ================= Luau Editor =================
function cur() { return scripts.find(s => s.id === currentId) || scripts[0]; }

function newScript() {
  const s = { id: uid(), name: (settings.lang === 'en' ? 'Script ' : 'سكربت ') + (scripts.length + 1), code: '-- Luau V10\n', updated: Date.now() };
  scripts.unshift(s);
  currentId = s.id;
  persist();
  go('editor');
  toast(settings.lang === 'en' ? 'Created new script' : 'تم إنشاء سكربت جديد');
}

function renderEditor() {
  const s = cur();
  $('scriptSelect').innerHTML = scripts.map(x => `<option value="${x.id}" ${x.id === s.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  $('scriptName').value = s.name;
  $('codeEditor').value = s.code;
  updateCodeStats();
}

function selectScript(id) { currentId = id; renderEditor(); }
function updateScriptName(v) {
  cur().name = v;
  cur().updated = Date.now();
  if ($('scriptSelect').selectedOptions[0]) $('scriptSelect').selectedOptions[0].textContent = v;
  persist();
}
function saveScript() {
  cur().code = $('codeEditor').value;
  cur().updated = Date.now();
  persist();
  toast(settings.lang === 'en' ? 'Saved locally' : 'تم حفظ السكربت محليًا');
}
function updateCodeStats() {
  const v = $('codeEditor').value;
  $('codeStats').textContent = `${v.split('\n').length} ${settings.lang === 'en' ? 'lines' : 'سطر'} · ${v.length} ${settings.lang === 'en' ? 'chars' : 'حرف'}`;
}
$('codeEditor').addEventListener('input', () => {
  cur().code = $('codeEditor').value;
  cur().updated = Date.now();
  persist();
  updateCodeStats();
});
function insertText(txt) {
  const a = $('codeEditor'), p = a.selectionStart;
  a.setRangeText(txt, p, a.selectionEnd, 'end');
  a.focus();
  a.dispatchEvent(new Event('input'));
}
function copyCode() {
  navigator.clipboard?.writeText($('codeEditor').value)
    .then(() => toast(settings.lang === 'en' ? 'Copied' : 'تم النسخ'))
    .catch(() => toast(settings.lang === 'en' ? 'Copy failed' : 'تعذر النسخ', 'warn'));
}
function exportScript() { const s = cur(); download((s.name || 'script') + '.txt', s.code); }
function download(name, text, mime = 'text/plain') {
  const b = new Blob([text], { type: mime + ';charset=utf-8' });
  const u = URL.createObjectURL(b), a = document.createElement('a');
  a.href = u; a.download = name; a.click(); URL.revokeObjectURL(u);
}
function beautifyLuau(code) {
  const lines = code.split('\n');
  let depth = 0;
  const out = [];
  for (const line of lines) {
    const t = line.trim();
    if (!t) { out.push(''); continue; }
    if (/^(end\b|until\b|else\b|elseif\b|\})/.test(t)) depth = Math.max(0, depth - 1);
    out.push('    '.repeat(depth) + t);
    if ((/\b(then|do)\s*$/.test(t) || /\bfunction\b[^)]*\)\s*$/.test(t) || /^repeat\b/.test(t) || /\{\s*$/.test(t)) && !/\bend\b/.test(t)) {
      depth++;
    }
  }
  return out.join('\n');
}
function formatCode() {
  $('codeEditor').value = (typeof IBDeob !== 'undefined') ? IBDeob.beautify($('codeEditor').value) : beautifyLuau($('codeEditor').value);
  $('codeEditor').dispatchEvent(new Event('input'));
  toast(settings.lang === 'en' ? 'Formatted' : 'تم تنسيق الكود');
}
function inspectFromEditor() {
  $('inspectInput').value = $('codeEditor').value;
  go('dumper');
  runInspector();
}
function runFromEditor() {
  rnReady = true;
  $('rnCode').value = $('codeEditor').value;
  go('runner');
  rnRun();
}
$('scriptImport').onchange = async e => {
  for (const f of e.target.files) {
    if (/\.(rbxl|rbxmx|rbxlx)$/i.test(f.name)) {
      toast(settings.lang === 'en' ? '.rbxl/.rbxmx files are not supported' : 'ملفات .rbxl و .rbxmx غير مدعومة', 'err');
      continue;
    }
    const code = await f.text();
    scripts.unshift({ id: uid(), name: f.name.replace(/\.(lua|luau|txt)$/i, ''), code, updated: Date.now() });
  }
  currentId = scripts[0].id;
  persist();
  renderEditor();
  toast(settings.lang === 'en' ? 'Imported' : 'تم الاستيراد');
};

function updateStats() {
  const lines = scripts.reduce((n, s) => n + s.code.split('\n').length, 0);
  $('statScripts').textContent = scripts.length;
  $('statLines').textContent = lines;
  $('statVault').textContent = localVault.length + publicVault.length;
  $('statElements').textContent = design.elements.length;
  $('recentScripts').innerHTML = scripts.slice(0, 5).map(s =>
    `<div class="item" style="cursor:pointer" onclick="currentId='${s.id}';go('editor')"><div><div class="tt">${esc(s.name)}</div><small class="muted">${s.code.split('\n').length} ${settings.lang === 'en' ? 'lines' : 'سطر'}</small></div></div>`
  ).join('') || `<div class="empty">${settings.lang === 'en' ? 'No scripts yet' : 'لا توجد سكربتات'}</div>`;
}

// ================= Script Inspector & Extractor (TXT/LUA/LUAU ONLY) =================
$('inspectFile').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  if (/\.(rbxl|rbxmx|rbxlx)$/i.test(f.name)) {
    toast(settings.lang === 'en' ? 'Rejected: .rbxl and .rbxmx are not accepted' : 'مرفوض: لا يقبل ملفات .rbxl أو .rbxmx', 'err');
    e.target.value = '';
    return;
  }
  if (!/\.(txt|lua|luau)$/i.test(f.name)) {
    toast(settings.lang === 'en' ? 'Choose .txt, .lua, or .luau only' : 'اختر ملف .txt أو .lua أو .luau فقط', 'warn');
    e.target.value = '';
    return;
  }
  $('inspectInput').value = await f.text();
  runInspector();
};


// ---- Inspector helpers ----
function extractNotifications(code) {
  const out = [];
  const re = /(SendNotification|MakeNotification|Notify|Notification)["']?\s*[\(:,]?\s*\(?\s*(?:["'][^"']*["']\s*,\s*)?(?=\{)/g;
  let m;
  while ((m = re.exec(code)) && out.length < 40) {
    const start = code.indexOf('{', m.index);
    if (start < 0) continue;
    let depth = 0, i = start;
    for (; i < code.length && i < start + 1500; i++) {
      if (code[i] === '{') depth++;
      else if (code[i] === '}') { depth--; if (!depth) break; }
    }
    const body = code.slice(start, i + 1);
    const field = names => {
      for (const n of names) {
        const r = new RegExp('\\b' + n + '\\s*=\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|\'((?:[^\'\\\\]|\\\\.)*)\'|(\\d+(?:\\.\\d+)?))');
        const x = body.match(r);
        if (x) return x[1] ?? x[2] ?? x[3];
      }
      return '';
    };
    const n = {
      kind: m[1],
      line: code.slice(0, m.index).split('\n').length,
      title: field(['Title', 'Name', 'title']),
      text: field(['Text', 'Content', 'Description', 'text', 'content']),
      image: field(['Icon', 'Image', 'icon', 'image']),
      time: field(['Duration', 'Time', 'duration', 'time'])
    };
    if (n.title || n.text || n.image) out.push(n);
  }
  return out;
}
function detectLibs(code) {
  const libs = [['Orion', /Orion/i], ['Rayfield', /Rayfield/i], ['Kavo', /Kavo|KavoLibrary/i], ['Fluent', /Fluent/i], ['Obsidian/Linoria', /Obsidian|Linoria/i], ['WindUI', /WindUI/i], ['Venyx', /Venyx/i], ['Luna', /Luna/i]];
  return libs.filter(([, r]) => r.test(code)).map(x => x[0]);
}
function keySystemHints(code) {
  const hits = [];
  if (/key\s*system|KeySystem|GetKey|get\s*key|checkkey|verifykey|script\.key|loadstring\s*\(.*key/i.test(code)) hits.push('يبدو أن السكربت يطلب مفتاحاً (Key System)');
  if (/discord\.gg|linkvertise|work\.ink|lootlabs|pastedrop/i.test(code)) hits.push('روابط مفتاح/إعلانات (Discord / Linkvertise ...)');
  return hits;
}
function syntaxContext(code, msg) {
  const m = String(msg).match(/سطر\s*(\d+)/);
  if (!m) return '';
  const ln = +m[1], lines = code.split('\n');
  const from = Math.max(1, ln - 2), to = Math.min(lines.length, ln + 2);
  let o = '';
  for (let i = from; i <= to; i++) o += (i === ln ? '>> ' : '   ') + i + ' | ' + lines[i - 1].slice(0, 120) + '\n';
  return o;
}
function runFromInspector() {
  $('rnCode').value = $('inspectInput').value;
  rnReady = true; go('runner'); rnRun();
}

function runInspector() {
  const code = $('inspectInput').value;
  if (!code.trim()) {
    toast(settings.lang === 'en' ? 'Paste a script or select a file first' : 'الصق السكربت أو اختر ملفاً أولاً', 'warn');
    return;
  }
  if (/^\s*<roblox\b/i.test(code)) {
    toast(settings.lang === 'en' ? 'Roblox XML (.rbxmx/.rbxlx) is not accepted' : 'ملفات Roblox XML (.rbxmx/.rbxlx) غير مقبولة', 'err');
    return;
  }

  // 1. Luau syntax validation via IBLuau.parse
  let syntaxStatus = { ok: true, msg: settings.lang === 'en' ? 'Valid Luau syntax' : 'بناء Luau سليم بدون أخطاء نحوية' };
  try {
    if (typeof IBLuau !== 'undefined') IBLuau.parse(code);
  } catch (err) {
    syntaxStatus = { ok: false, msg: err.message || String(err) };
  }

  // 2. Extract Remotes
  const remotes = [...new Set(
    (code.match(/[A-Za-z_][\w.:]*\s*(?::\s*(?:FireServer|InvokeServer|FireAllClients|FireClient|InvokeClient)\b|\.\s*(?:OnServerEvent|OnClientEvent|OnServerInvoke|OnClientInvoke)\b)/g) || [])
      .concat(code.match(/Instance\.new\(\s*["']Remote(?:Event|Function)["']\s*\)/g) || [])
  )];

  // 3. Extract Object Paths & Services
  const paths = [...new Set(
    (code.match(/(?:game\s*:\s*GetService\s*\(\s*["'][^"']+["']\s*\)|(?:workspace|script|Players|CoreGui|ReplicatedStorage|StarterGui)(?:[.:][A-Za-z_]\w*|\[\s*["'][^"']+["']\s*\])+)/g) || [])
  )];

  // 4. Extract URLs & Asset IDs
  const urls = [...new Set(
    (code.match(/https?:\/\/[^\s"'`)<>]+|rbxassetid:\/\/\d+/gi) || [])
  )];

  // 5. Security Warnings
  const dangerRules = [
    [/\bloadstring\s*\(/g, 'loadstring()', 'تنفيذ كود ديناميكي من نص (Dynamic code execution)'],
    [/\bgetgenv\s*\(/g, 'getgenv()', 'وصول لبيئة Executor عامة (Executor global environment)'],
    [/\bhookfunction\b|\bhookmetamethod\b|\bnewcclosure\b/g, 'hookfunction / hookmetamethod', 'تعديل أو اعتراض الدوال (Function/Metamethod hooking)'],
    [/HttpService.*?(?:GetAsync|PostAsync|RequestAsync)|http\.request|syn\.request|request\s*\(/gs, 'HttpService / HTTP Request', 'طلب شبكة خارجي قد يرسل بيانات (External HTTP request)'],
    [/DataStore.*?(?:SetAsync|UpdateAsync|RemoveAsync|IncrementAsync)/gs, 'DataStore Write', 'تعديل بيانات محفوظة في DataStore'],
    [/:Kick\s*\(/g, ':Kick()', 'طرد اللاعب من الخادم (Player Kick)'],
    [/TeleportService.*?(?:Teleport|TeleportAsync|TeleportToPlaceInstance)/gs, 'TeleportService', 'نقل اللاعب إلى مكان/لعبة أخرى (Place Teleport)']
  ];
  const warnings = [];
  for (const [re, label, desc] of dangerRules) {
    const matches = code.match(re);
    if (matches && matches.length) warnings.push({ label, desc, count: matches.length });
  }

  const notifs = extractNotifications(code);
  const libs = detectLibs(code);
  const keyHints = keySystemHints(code);
  const ctx = syntaxStatus.ok ? '' : syntaxContext(code, syntaxStatus.msg);
  const linesCount = code.split('\n').length;
  lastInspectReport = [
    '=== IB ADVANCED TOOLKIT V10 — SCRIPT INSPECTION REPORT ===',
    `Lines: ${linesCount} | Chars: ${code.length}`,
    `Syntax: ${syntaxStatus.ok ? 'OK' : 'ERROR - ' + syntaxStatus.msg}`,
    '',
    `[Remotes (${remotes.length})]`,
    ...(remotes.length ? remotes : ['None']),
    '',
    `[URLs & Assets (${urls.length})]`,
    ...(urls.length ? urls : ['None']),
    '',
    `[Notifications (${notifs.length})]`,
    ...(notifs.length ? notifs.map(n => `- L${n.line} ${n.kind}: ${n.title} | ${n.text} | ${n.image} | ${n.time}`) : ['None']),
    '',
    `[UI Libraries] ${libs.join(', ') || 'None'}`,
    ...(keyHints.length ? ['[Key System]', ...keyHints] : []),
    '',
    `[Object Paths (${paths.length})]`,
    ...(paths.length ? paths : ['None']),
    '',
    `[Security Warnings (${warnings.length})]`,
    ...(warnings.length ? warnings.map(w => `- ${w.label} (${w.count}x): ${w.desc}`) : ['None'])
  ].join('\n');

  $('inspectResults').innerHTML = `
    <div class="card">
      <h3>${settings.lang === 'en' ? 'Syntax & Summary' : 'فحص البناء والملخص'}</h3>
      <div class="note ${syntaxStatus.ok ? 'ok' : 'err'}" style="margin-bottom:10px">
        <b>${syntaxStatus.ok ? '✅ ' : '❌ '}</b>${esc(syntaxStatus.msg)}
      </div>
      ${ctx ? `<pre class="code" style="max-height:130px;margin-bottom:8px">${esc(ctx)}</pre>` : ''}
      <p class="small muted">${settings.lang === 'en' ? 'Lines' : 'الأسطر'}: <b>${linesCount}</b> · ${settings.lang === 'en' ? 'Chars' : 'الأحرف'}: <b>${code.length}</b></p>
      <h4 style="margin-top:10px">${settings.lang === 'en' ? 'Security Warnings' : 'تحذيرات الأمان'} (${warnings.length})</h4>
      <div class="list" style="margin-top:6px">
        ${warnings.map(w => `<div class="item"><div><div class="tt"><span class="badge b-WARNING">${esc(w.label)}</span> ×${w.count}</div><small class="muted">${esc(w.desc)}</small></div></div>`).join('') || `<div class="note ok">${settings.lang === 'en' ? 'No dangerous patterns detected.' : 'لم يتم رصد أنماط خطيرة معروفة.'}</div>`}
      </div>
    </div>
    <div class="card">
      <h3>🔔 ${settings.lang === 'en' ? 'Notifications' : 'الإشعارات داخل السكربت'} (${notifs.length})</h3>
      <div class="list" style="margin-top:6px">
        ${notifs.map(n => { const src = imgSrc(robloxImage(n.image)); return `<div class="item" style="display:flex;gap:10px;align-items:center">${src ? `<img src="${esc(src)}" style="width:44px;height:44px;border-radius:8px;object-fit:cover" onerror="this.remove()">` : (n.image ? '<span>🖼</span>' : '')}<div><div class="tt"><b>${esc(n.title || n.kind)}</b></div><div class="small">${esc(n.text)}</div><small class="muted">سطر ${n.line} · ${esc(n.kind)}${n.time ? ' · ' + esc(n.time) + 's' : ''}${n.image ? ' · ' + esc(n.image) : ''}</small></div></div>`; }).join('') || `<div class="note">${settings.lang === 'en' ? 'No notifications found.' : 'لا توجد إشعارات في هذا السكربت.'}</div>`}
      </div>
      ${libs.length ? `<p class="small" style="margin-top:8px">🧩 ${esc(libs.join(' · '))}</p>` : ''}
      ${keyHints.map(h => `<div class="note warn" style="margin-top:6px">🔑 ${esc(h)}</div>`).join('')}
      <div class="row" style="margin-top:8px"><button class="btn sm pri" onclick="runFromInspector()">▶ شغّل في المشغّل</button></div>
    </div>
    <div class="card">
      <h3>${settings.lang === 'en' ? 'Extracted Remotes, Paths & URLs' : 'الريموتات والمسارات والروابط المستخرجة'}</h3>
      <h4>Remotes (${remotes.length})</h4>
      <pre class="code" style="max-height:130px;margin:4px 0 10px">${esc(remotes.join('\n') || (settings.lang === 'en' ? 'None' : 'لا يوجد'))}</pre>
      <h4>URLs & Asset IDs (${urls.length})</h4>
      <pre class="code" style="max-height:110px;margin:4px 0 10px">${esc(urls.join('\n') || (settings.lang === 'en' ? 'None' : 'لا يوجد'))}</pre>
      <h4>${settings.lang === 'en' ? 'Object Paths' : 'مسارات الكائنات'} (${paths.length})</h4>
      <pre class="code" style="max-height:130px;margin-top:4px">${esc(paths.join('\n') || (settings.lang === 'en' ? 'None' : 'لا يوجد'))}</pre>
    </div>
  `;
}

function downloadInspect() {
  if (!lastInspectReport) return toast(settings.lang === 'en' ? 'Run inspection first' : 'شغّل الفحص أولاً', 'warn');
  download('IB_Inspect_Report.txt', lastInspectReport);
}

function openInspectInEditor() {
  const code = $('inspectInput').value;
  if (!code.trim()) return;
  scripts.unshift({ id: uid(), name: 'Inspected_' + (scripts.length + 1), code, updated: Date.now() });
  currentId = scripts[0].id;
  persist();
  go('editor');
}

// ================= Script Decoder & Key Encryptor =================
$('cryptoFile').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  if (/\.(rbxl|rbxmx|rbxlx)$/i.test(f.name)) {
    toast(settings.lang === 'en' ? '.rbxl/.rbxmx not supported' : 'ملفات .rbxl/.rbxmx غير مدعومة', 'err');
    return;
  }
  $('cryptoInput').value = await f.text();
};

// IB V11: كل أدوات الفك تعمل على «النتيجة» إن وُجدت (حتى لا يُعاد تنسيق الجزء غير المفكوك)
function cryptoSource() {
  const out = $('cryptoOutput').value;
  return out.trim() ? out : $('cryptoInput').value;
}
function cryptoShowReport(lines) {
  const el = $('deobReport');
  if (!el) return;
  el.style.display = lines.length ? 'block' : 'none';
  el.textContent = lines.join('\n');
}
function cryptoChain() {
  const o = $('cryptoOutput').value;
  if (!o.trim()) return toast(settings.lang === 'en' ? 'No output yet' : 'لا توجد نتيجة بعد', 'warn');
  $('cryptoInput').value = o;
  toast(settings.lang === 'en' ? 'Output moved to input' : 'تم نقل النتيجة إلى المُدخل');
}
async function cryptoDeobFull() {
  const src = cryptoSource();
  if (!src.trim()) return toast(settings.lang === 'en' ? 'Enter text first' : 'أدخل النص أولاً', 'warn');
  if (typeof IBDeob === 'undefined') return toast('deob.js missing', 'err');
  toast(settings.lang === 'en' ? 'Working…' : 'جارٍ الفك…');
  try {
    const peel = ibPeelAll(src);
    const { code, report } = await IBDeob.deobfuscate(peel.code, {});
    if (peel.layers) report.steps.unshift('فك تشفير IB (' + peel.layers + ' طبقة)');
    $('cryptoOutput').value = code;
    const lines = [];
    const chosen = $('deobType') ? $('deobType').value : 'auto';
    lines.push('النوع المكتشف: ' + (report.signatures.length ? report.signatures.join(', ') : 'غير معروف') + (chosen !== 'auto' ? '  | المختار: ' + chosen : ''));
    report.steps.forEach(s => lines.push('• ' + s));
    report.warnings.forEach(w => lines.push(w));
    report.indicators.webhooks.forEach(u => lines.push('🔗 Webhook: ' + u));
    if (report.indicators.urls.length) lines.push('🌐 روابط: ' + report.indicators.urls.slice(0, 8).join(' , '));
    cryptoShowReport(lines);
    toast(settings.lang === 'en' ? 'Done' : 'تم');
  } catch (e) {
    toast('Error: ' + (e && e.message || e), 'err');
  }
}

function cryptoDecode() {
  const src = cryptoSource().trim();
  if (!src) return toast(settings.lang === 'en' ? 'Enter text to decode' : 'أدخل النص أولاً', 'warn');
  let out = src; const notes = [];
  const pe = ibPeelAll(out);
  if (pe.layers) { out = pe.code; notes.push('فك تشفير IB (' + pe.layers + ' طبقة)'); }
  if (typeof IBDeob !== 'undefined') {
    const b = IBDeob.decodeBlob(out);
    if (b.steps.length) { out = b.text; notes.push('فك: ' + b.steps.join(' → ')); }
    const st = IBDeob.staticDeobfuscate(out, {});
    if (st.code !== out) { out = st.code; notes.push(...st.log); }
  }
  $('cryptoOutput').value = out;
  cryptoShowReport(notes);
  toast(out !== src ? (settings.lang === 'en' ? 'Decoded successfully' : 'تم فك الترميز بنجاح') : (settings.lang === 'en' ? 'Nothing static to decode — try Full' : 'لا يوجد ترميز ثابت — جرّب «فك شامل»'));
}

function cryptoBeautify() {
  const src = cryptoSource();
  if (!src.trim()) return;
  const r = (typeof IBDeob !== 'undefined') ? IBDeob.beautify(src) : beautifyLuau(src);
  $('cryptoOutput').value = r;
  toast(r === src ? (settings.lang === 'en' ? 'Already formatted' : 'منسّق مسبقاً') : (settings.lang === 'en' ? 'Beautified' : 'تم تنسيق وترتيب الكود'));
}

// ---- IB obfuscation v2 (Executor-safe): rolling key XOR, بدون bit32 إجباري، مع pcall وطباعة الخطأ ----
function ibObfuscate(plain) {
  const bytes = new TextEncoder().encode(plain);
  const key = Array.from({ length: 8 }, () => 1 + Math.floor(Math.random() * 254));
  const enc = bytes.map((b, i) => (b ^ key[i % key.length] ^ ((i * 7 + 13) & 255)) & 255);
  const chunks = [];
  for (let i = 0; i < enc.length; i += 2000) chunks.push(Array.from(enc.slice(i, i + 2000), b => '\\' + b).join(''));
  return [
    '-- IB Obfuscated v2 (Executor)',
    'local _K={' + key.join(',') + '}',
    'local _D={' + chunks.map(c => '"' + c + '"').join(',') + '}',
    'local _x=(bit32 and bit32.bxor) or (bit and bit.bxor) or function(a,b) local r,p=0,1 while a>0 or b>0 do local x,y=a%2,b%2 if x~=y then r=r+p end a=(a-x)/2 b=(b-y)/2 p=p*2 end return r end',
    'local _o,_n={},0',
    'for _,_c in ipairs(_D) do for _i=1,#_c do local _p=_n',
    '_n=_n+1 _o[_n]=string.char(_x(_x(string.byte(_c,_i),_K[_p%#_K+1]),(_p*7+13)%256)) end end',
    'local _f,_e=(loadstring or load)(table.concat(_o))',
    'if not _f then warn("IB decode error: "..tostring(_e)) return end',
    'return _f(...)'
  ].join('\n');
}
// فك تشفير IB (v1 و v2) محلياً بدون تشغيل
function ibDeobIB(src) {
  let m = src.match(/local _k=(\d+)\s*local _d=\{([\d,\s]+)\}/);
  if (m) { const k = +m[1]; return new TextDecoder().decode(Uint8Array.from(m[2].split(',').filter(x => x.trim()).map(x => (+x) ^ k))); }
  m = src.match(/local _K=\{([\d,\s]+)\}\s*local _D=\{([\s\S]*?)\}\s*local _x=/);
  if (!m) return null;
  const key = m[1].split(',').map(Number);
  const parts = [...m[2].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(x => x[1]);
  const out = [];
  let n = 0;
  for (const p of parts) for (const d of p.match(/\\(\d{1,3})/g) || []) { out.push(((+d.slice(1)) ^ key[n % key.length] ^ ((n * 7 + 13) & 255)) & 255); n++; }
  return new TextDecoder().decode(Uint8Array.from(out));
}
function ibPeelAll(src) {
  let cur = src, layers = 0, r;
  while (layers < 8 && (r = ibDeobIB(cur))) { cur = r; layers++; }
  return { code: cur, layers };
}
function cryptoObfuscate() {
  const plain = $('cryptoInput').value;
  if (!plain.trim()) return toast(settings.lang === 'en' ? 'Enter Luau code to obfuscate' : 'أدخل كود Luau أولاً', 'warn');
  $('cryptoOutput').value = ibObfuscate(plain);
  toast(settings.lang === 'en' ? 'Obfuscated! Ready to run in Executor' : 'تم التشفير! جاهز للتشغيل على الـ Executor');
}

function runCryptoInRunner() {
  const out = $('cryptoOutput').value;
  if (!out.trim()) return toast(settings.lang === 'en' ? 'No output to run' : 'لا توجد نتيجة لتشغيلها', 'warn');
  rnReady = true;
  $('rnCode').value = out;
  go('runner');
  rnRun();
}

function openCryptoInEditor() {
  const out = $('cryptoOutput').value;
  if (!out.trim()) return toast(settings.lang === 'en' ? 'No output to open' : 'لا توجد نتيجة لفتحها', 'warn');
  scripts.unshift({ id: uid(), name: 'Crypto_' + (scripts.length + 1), code: out, updated: Date.now() });
  currentId = scripts[0].id;
  persist();
  go('editor');
}

function copyCrypto() {
  navigator.clipboard?.writeText($('cryptoOutput').value).then(() => toast(settings.lang === 'en' ? 'Copied' : 'تم النسخ'));
}
function downloadCrypto() {
  if ($('cryptoOutput').value) download('IB_Crypto_Result.txt', $('cryptoOutput').value);
}

// ================= GUI Designer =================
const defaults = {
  Frame: { w: 180, h: 100, bg: '#17233d', text: '' },
  TextLabel: { w: 180, h: 42, bg: '#000000', text: 'نص جديد', tc: '#ffffff' },
  TextButton: { w: 150, h: 44, bg: '#1767b9', text: 'زر جديد', tc: '#ffffff' },
  TextBox: { w: 180, h: 42, bg: '#101a30', text: '', ph: 'اكتب هنا' },
  ImageLabel: { w: 120, h: 100, bg: '#18243b', image: '' },
  ImageButton: { w: 90, h: 70, bg: '#18243b', image: '' },
  ScrollingFrame: { w: 200, h: 150, bg: '#111b30', text: '' }
};

function setCanvasSize(v) {
  const box = $('customSizeBox');
  if (v === 'custom') {
    if (box) box.style.display = 'flex';
    $('customW').value = design.width;
    $('customH').value = design.height;
    return;
  }
  const [w, h] = v.split('x').map(Number);
  design.width = w; design.height = h;
  renderDesign(); persist();
}
function applyCustomCanvasSize() {
  const w = Math.max(120, Math.min(2400, +$('customW').value || 600));
  const h = Math.max(120, Math.min(2400, +$('customH').value || 300));
  design.width = w; design.height = h;
  renderDesign(); persist();
  toast((settings.lang === 'en' ? 'Canvas set to ' : 'تم ضبط الأبعاد: ') + w + '×' + h);
}
function addElement(type) {
  if (['UICorner', 'UIStroke', 'UIGradient', 'UIPadding', 'UIListLayout', 'UIGridLayout'].includes(type)) {
    if (!selected) { toast(settings.lang === 'en' ? 'Select an element first' : 'حدد عنصرًا أولاً', 'warn'); return; }
    selected.modifiers = selected.modifiers || [];
    selected.modifiers.push(type);
    renderDesign(); persist(); toast('+ ' + type);
    return;
  }
  const d = defaults[type] || defaults.Frame;
  const el = { id: uid(), type, name: type + '_' + (design.elements.length + 1), x: 24 + design.elements.length * 7, y: 28 + design.elements.length * 7, w: d.w, h: d.h, bg: d.bg, text: d.text || '', tc: d.tc || '#ffffff', ph: d.ph || '', image: d.image || '', radius: 8, visible: true, script: '' };
  design.elements.push(el); selected = el; renderDesign(); persist();
}

function imgSrc(v) {
  v = String(v || '').trim();
  if (!v) return '';
  if (/^data:|^https?:\/\//i.test(v) && !/roblox\.com\/(asset|library)/i.test(v)) return v;
  const m = v.match(/(\d{5,})/);
  return m ? apiBase + '/api/asset?id=' + m[1] : '';
}
function robloxImage(v) {
  v = String(v || '').trim();
  if (/^\d{5,}$/.test(v)) return 'rbxassetid://' + v;
  return v;
}

function renderDesign() {
  $('designName').value = design.name;
  const presetVal = design.width + 'x' + design.height;
  const sel = $('canvasSize');
  if ([...sel.options].some(o => o.value === presetVal)) sel.value = presetVal;
  else sel.value = 'custom';
  if ($('customW')) $('customW').value = design.width;
  if ($('customH')) $('customH').value = design.height;
  const c = $('designCanvas');
  c.style.width = design.width + 'px'; c.style.height = design.height + 'px';
  c.innerHTML = '';
  design.elements.forEach(el => {
    if (!el.visible) return;
    const n = document.createElement('div');
    n.className = 'gui-el' + (selected?.id === el.id ? ' selected' : '');
    n.style.cssText = `left:${el.x}px;top:${el.y}px;width:${el.w}px;height:${el.h}px;background:${el.bg};color:${el.tc};border-radius:${el.radius}px;font-size:${el.fontSize || 16}px;opacity:${el.opacity ?? 1};z-index:${el.z || 1}`;
    if (el.type === 'TextLabel' || el.type === 'TextButton' || el.type === 'TextBox') n.textContent = el.text || el.ph || el.type;
    else if (el.type === 'ImageLabel' || el.type === 'ImageButton') { const src = imgSrc(el.image); if (src) n.style.backgroundImage = `url("${src}")`; n.style.backgroundSize = 'contain'; n.style.backgroundRepeat = 'no-repeat'; n.style.backgroundPosition = 'center'; n.textContent = src ? '' : 'IMG'; }
    else n.textContent = el.type === 'Frame' ? '' : el.type;
    n.dataset.id = el.id;
    n.addEventListener('pointerdown', e => startDrag(e, el, n));
    n.addEventListener('click', e => { e.stopPropagation(); if (selected?.id !== el.id) { selected = el; renderDesign(); } });
    if (selected?.id === el.id) {
      const h = document.createElement('i'); h.className = 'resize';
      h.addEventListener('pointerdown', e => startResize(e, el, n));
      n.append(h);
    }
    c.append(n);
  });
  const cRes = document.createElement('div');
  cRes.title = 'Drag to resize menu';
  cRes.style.cssText = 'position:absolute;right:2px;bottom:2px;width:18px;height:18px;border-radius:50%;background:var(--a1);border:2px solid #05070f;cursor:nwse-resize;z-index:99;touch-action:none;box-shadow:0 0 10px var(--a1)';
  cRes.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    const sx = e.clientX, sy = e.clientY, ow = design.width, oh = design.height;
    const mv = ev => {
      design.width = Math.max(120, Math.min(2400, Math.round(ow + (ev.clientX - sx))));
      design.height = Math.max(120, Math.min(2400, Math.round(oh + (ev.clientY - sy))));
      c.style.width = design.width + 'px';
      c.style.height = design.height + 'px';
      if ($('customW')) $('customW').value = design.width;
      if ($('customH')) $('customH').value = design.height;
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      persist(); renderDesign();
    };
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  });
  c.append(cRes);
  c.style.transform = `translate(${design.mx || 0}px, ${design.my || 0}px)`;
  const mv0 = document.createElement('div');
  mv0.textContent = '✥'; mv0.title = 'Drag menu';
  mv0.style.cssText = 'position:absolute;left:2px;top:2px;width:26px;height:26px;border-radius:50%;background:var(--a1);color:#05070f;display:flex;align-items:center;justify-content:center;cursor:move;z-index:99;touch-action:none;font-size:15px;user-select:none';
  mv0.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    const sx = e.clientX, sy = e.clientY, ox = design.mx || 0, oy = design.my || 0;
    try { mv0.setPointerCapture(e.pointerId); } catch {}
    mv0.onpointermove = ev => { design.mx = Math.round(ox + ev.clientX - sx); design.my = Math.round(oy + ev.clientY - sy); c.style.transform = `translate(${design.mx}px, ${design.my}px)`; };
    mv0.onpointerup = mv0.onpointercancel = () => { mv0.onpointermove = null; persist(); };
  });
  c.append(mv0);
  c.onclick = e => { if (e.target === c) { selected = null; renderDesign(); } };
  if (!design.elements.length) {
    const hint = document.createElement('div');
    hint.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;gap:10px;align-items:center;justify-content:center;color:#9fb0d0;font-size:14px;text-align:center;padding:12px';
    hint.innerHTML = '<div>اللوحة فارغة — أضف عنصراً من الأزرار بالأعلى</div>';
    const tb = document.createElement('button');
    tb.className = 'btn sm pri'; tb.textContent = '✨ قائمة جاهزة';
    tb.addEventListener('click', e => { e.stopPropagation(); addTemplate(); });
    hint.append(tb); c.append(hint);
  }
  renderProps(); renderLayers();
}

function canvasScale() { return ($('designCanvas').getBoundingClientRect().width / design.width) || 1; }
function startDrag(e, el, node) {
  if (e.target.classList.contains('resize')) return;
  e.preventDefault(); e.stopPropagation();
  const wasSelected = selected?.id === el.id;
  selected = el;
  document.querySelectorAll('#designCanvas .gui-el').forEach(x => x.classList.toggle('selected', x === node));
  if (!node.querySelector(':scope > .resize')) {
    const h = document.createElement('i'); h.className = 'resize';
    h.addEventListener('pointerdown', ev => startResize(ev, el, node));
    node.append(h);
  }
  if (!wasSelected) { renderProps(); renderLayers(); }
  const sx = e.clientX, sy = e.clientY, ox = el.x, oy = el.y, scale = canvasScale();
  try { node.setPointerCapture(e.pointerId); } catch {}
  let moved = false;
  const move = ev => {
    moved = true;
    el.x = Math.max(0, Math.round(ox + (ev.clientX - sx) / scale));
    el.y = Math.max(0, Math.round(oy + (ev.clientY - sy) / scale));
    node.style.left = el.x + 'px'; node.style.top = el.y + 'px';
  };
  const end = () => {
    node.removeEventListener('pointermove', move); node.removeEventListener('pointerup', end); node.removeEventListener('pointercancel', end);
    if (moved) { persist(); renderProps(); }
  };
  node.addEventListener('pointermove', move); node.addEventListener('pointerup', end); node.addEventListener('pointercancel', end);
}

function startResize(e, el, node) {
  e.preventDefault(); e.stopPropagation();
  const sx = e.clientX, sy = e.clientY, ow = el.w, oh = el.h, scale = canvasScale();
  const handle = e.currentTarget;
  try { handle.setPointerCapture(e.pointerId); } catch {}
  const move = ev => {
    el.w = Math.max(12, Math.round(ow + (ev.clientX - sx) / scale));
    el.h = Math.max(12, Math.round(oh + (ev.clientY - sy) / scale));
    node.style.width = el.w + 'px'; node.style.height = el.h + 'px';
  };
  const end = () => {
    handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', end); handle.removeEventListener('pointercancel', end);
    persist(); renderProps();
  };
  handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
}

function addTemplate() {
  const mk = (type, name, x, y, w, h, bg, text, extra) => Object.assign({ id: uid(), type, name, x, y, w, h, bg, text: text || '', tc: '#ffffff', ph: '', image: '', radius: 10, visible: true, script: '' }, extra || {});
  design.elements.push(
    mk('Frame', 'Main', 20, 20, Math.min(design.width - 40, 260), Math.min(design.height - 40, 200), '#230c10', '', { radius: 14 }),
    mk('TextLabel', 'Title', 34, 26, 160, 36, '#230c10', 'MY MENU', { fontSize: 18, z: 2 }),
    mk('TextButton', 'Button1', 34, 74, 230, 44, '#cd2637', 'زر', { z: 2 }),
    mk('TextButton', 'Toggle', 34, 128, 230, 44, '#3a3f50', 'Toggle: OFF', { z: 2 })
  );
  selected = design.elements[0]; renderDesign(); persist();
}

function renderProps() {
  const p = $('properties');
  if (!selected) { $('selectedType').textContent = '-'; p.textContent = settings.lang === 'en' ? 'Select an element on Canvas.' : 'اختر عنصرًا من Canvas.'; return; }
  $('selectedType').textContent = selected.type;
  const fields = [['name', 'Name', 'text'], ['x', 'X', 'number'], ['y', 'Y', 'number'], ['w', 'W', 'number'], ['h', 'H', 'number'], ['bg', 'BG', 'color'], ['tc', 'TextColor', 'color'], ['text', 'Text', 'text'], ['fontSize', 'TextSize', 'number'], ['radius', 'Radius', 'number'], ['opacity', 'Opacity', 'number'], ['z', 'ZIndex', 'number']];
  p.innerHTML = '<div class="prop-grid">' + fields.map(([k, l, tp]) => {
    if ((k === 'tc' || k === 'text' || k === 'fontSize') && !/^Text/.test(selected.type)) return '';
    return `<label>${l}<input type="${tp}" data-prop="${k}" value="${esc(selected[k] ?? (k === 'opacity' ? 1 : k === 'z' ? 1 : ''))}" ${k === 'opacity' ? 'min="0" max="1" step="0.05"' : ''}></label>`;
  }).join('') + `<label class="wide">Image / URL<input data-prop="image" value="${esc(selected.image || '')}"></label><label class="wide">Placeholder<input data-prop="ph" value="${esc(selected.ph || '')}"></label><label class="wide"><input type="checkbox" data-prop="visible" ${selected.visible ? 'checked' : ''}> Visible</label></div>`;
  p.querySelectorAll('[data-prop]').forEach(i => i.addEventListener('change', () => {
    const k = i.dataset.prop;
    selected[k] = i.type === 'checkbox' ? i.checked : (i.type === 'number' ? Number(i.value) : i.value);
    persist(); renderDesign();
  }));
}

function renderLayers() {
  $('layers').innerHTML = design.elements.map(el =>
    `<div class="layer-row ${selected?.id === el.id ? 'active' : ''}" onclick="selectLayer('${el.id}')"><span>${esc(el.name)} <small class="muted">${el.type}</small></span><button class="btn sm" onclick="event.stopPropagation();deleteLayer('${el.id}')">×</button></div>`
  ).join('') || `<div class="empty">-</div>`;
}

function selectLayer(id) { selected = design.elements.find(x => x.id === id); renderDesign(); }
function deleteLayer(id) { design.elements = design.elements.filter(x => x.id !== id); if (selected?.id === id) selected = null; renderDesign(); persist(); }
function deleteSelected() { if (selected) deleteLayer(selected.id); }
function duplicateSelected() { if (!selected) return; const c = { ...selected, id: uid(), name: selected.name + '_copy', x: selected.x + 12, y: selected.y + 12 }; design.elements.push(c); selected = c; renderDesign(); persist(); }
function toggleScriptDrawer() { $('scriptDrawer').classList.toggle('open'); $('elementScript').value = selected?.script || ''; }
function saveElementScript() { if (!selected) return; selected.script = $('elementScript').value; persist(); toast('Saved'); }
function saveDesign() { persist(); toast(settings.lang === 'en' ? 'Design saved' : 'تم حفظ التصميم'); }
function hexRGB(h) { h = String(h || '#ffffff').replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join(''); const n = parseInt(h, 16); return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [255, 255, 255]; }

function genLua() {
  const W = design.width, H = design.height, mx = design.mx || 0, my = design.my || 0;
  const out = ['-- IB ADVANCED TOOLKIT V12 — GUI Export', 'local Players = game:GetService("Players")',
    'local parentGui = (gethui and gethui()) or Players.LocalPlayer:WaitForChild("PlayerGui")',
    'local screenGui = Instance.new("ScreenGui")', `screenGui.Name = ${JSON.stringify(design.name)}`, 'screenGui.ResetOnSpawn = false', 'screenGui.Parent = parentGui', '',
    '-- القائمة الرئيسية (قابلة للسحب بالجوال والماوس)',
    'local main = Instance.new("Frame")', 'main.Name = "Main"', `main.Size = UDim2.fromOffset(${W}, ${H})`,
    `main.Position = UDim2.new(0.5, ${Math.round(-W / 2 + mx)}, 0.5, ${Math.round(-H / 2 + my)})`,
    'main.BackgroundColor3 = Color3.fromRGB(17, 24, 42)', 'main.BorderSizePixel = 0', 'main.Active = true', 'main.ClipsDescendants = true', 'main.Parent = screenGui', '',
    'do local UIS = game:GetService("UserInputService") local drag, start, orig',
    '  main.InputBegan:Connect(function(i) if i.UserInputType == Enum.UserInputType.MouseButton1 or i.UserInputType == Enum.UserInputType.Touch then drag = true start = i.Position orig = main.Position',
    '    i.Changed:Connect(function() if i.UserInputState == Enum.UserInputState.End then drag = false end end) end end)',
    '  UIS.InputChanged:Connect(function(i) if drag and (i.UserInputType == Enum.UserInputType.MouseMovement or i.UserInputType == Enum.UserInputType.Touch) then',
    '    local d = i.Position - start main.Position = UDim2.new(orig.X.Scale, orig.X.Offset + d.X, orig.Y.Scale, orig.Y.Offset + d.Y) end end) end', ''];
  const post = [];
  for (const el of design.elements) {
    const v = 'el_' + el.id.replace(/[^a-z0-9]/gi, '');
    const cls = ['Frame', 'TextLabel', 'TextButton', 'TextBox', 'ImageLabel', 'ImageButton', 'ScrollingFrame'].includes(el.type) ? el.type : 'Frame';
    out.push(`local ${v} = Instance.new("${cls}")`, `${v}.Name = ${JSON.stringify(el.name)}`, `${v}.Position = UDim2.fromOffset(${el.x}, ${el.y})`, `${v}.Size = UDim2.fromOffset(${el.w}, ${el.h})`, `${v}.BackgroundColor3 = Color3.fromRGB(${hexRGB(el.bg).join(', ')})`, `${v}.BorderSizePixel = 0`, `${v}.Visible = ${el.visible ? 'true' : 'false'}`);
    if (/^Text/.test(cls)) out.push(`${v}.Text = ${JSON.stringify(el.text || '')}`, `${v}.TextColor3 = Color3.fromRGB(${hexRGB(el.tc).join(', ')})`, `${v}.TextSize = ${Number(el.fontSize) || 16}`);
    if (cls === 'TextBox') out.push(`${v}.PlaceholderText = ${JSON.stringify(el.ph || '')}`, `${v}.ClearTextOnFocus = false`);
    if (cls === 'ImageLabel' || cls === 'ImageButton') out.push(`${v}.Image = ${JSON.stringify(robloxImage(el.image))}`);
    if (el.radius) out.push(`local corner_${v} = Instance.new("UICorner")`, `corner_${v}.CornerRadius = UDim.new(0, ${el.radius})`, `corner_${v}.Parent = ${v}`);
    (el.modifiers || []).forEach((m, k) => { if (m === 'UICorner' && el.radius) return; out.push(`local m${k}_${v} = Instance.new("${m}")`, `m${k}_${v}.Parent = ${v}`); });
    out.push(`${v}.Parent = main`, '');
    const sc = (el.script || '').trim();
    if (sc) {
      const click = /Button$/.test(cls);
      post.push(`-- script: ${el.name}`, click ? `${v}.MouseButton1Click:Connect(function()` : 'task.spawn(function()', sc, 'end)', '');
    }
  }
  return out.concat(post).join('\n');
}
function exportGui() { download((design.name || 'IB_GUI') + '.lua.txt', genLua()); }
$('referenceImage').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  refData = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
  $('referenceBox').innerHTML = `<img id="refPreview" src="${refData}">`;
  toggleReference($('showReference').checked);
};
function toggleReference(v) { $('designCanvas').style.backgroundImage = v && refData ? `url("${refData}")` : ''; }
function applyRefUrl(v) {
  v = String(v || ($('refUrl') ? $('refUrl').value : '')).trim();
  if (!v) return toast('اكتب Roblox Image ID أو رابط الصورة', 'warn');
  const src = imgSrc(v);
  if (!src) return toast('ID أو رابط غير صالح', 'err');
  refData = src;
  $('referenceBox').innerHTML = `<img id="refPreview" src="${esc(src)}" onerror="this.replaceWith(document.createTextNode('تعذر تحميل الصورة'))">`;
  $('showReference').checked = true;
  toggleReference(true);
}
function referencePrompt() {
  const v = prompt('ضع Roblox Image ID (مثال 121559441445555) أو رابط صورة.\nاتركه فارغاً لرفع ملف من الجوال:');
  if (v === null) return;
  if (v.trim()) { if ($('refUrl')) $('refUrl').value = v.trim(); applyRefUrl(v); } else $('referenceImage').click();
}

// ================= Script Vault =================
function saveVault(publish) {
  const name = $('vaultName').value.trim(), code = $('vaultCode').value.trim();
  if (!name || !code) return toast(settings.lang === 'en' ? 'Enter name and code' : 'أدخل الاسم والكود', 'warn');
  const imageFile = $('vaultImage').files[0];
  const add = img => {
    const item = { id: uid(), name, author: $('vaultAuthor').value || 'User', description: $('vaultDescription').value, code, image: img || '', category: $('vaultCategory').value, created: Date.now() };
    localVault.unshift(item); persist(); renderVault();
    if (publish) publishItem(item); else toast(settings.lang === 'en' ? 'Saved locally' : 'تم الحفظ محليًا');
  };
  if (imageFile) { const fr = new FileReader(); fr.onload = () => add(fr.result); fr.readAsDataURL(imageFile); } else add('');
}
async function publishItem(item) {
  try {
    const r = await fetch(apiBase + '/api/scripts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(item) });
    if (!r.ok) throw Error();
    toast(settings.lang === 'en' ? 'Published' : 'تم النشر');
  } catch { toast(settings.lang === 'en' ? 'Server offline' : 'تعذر الاتصال بالخادم', 'err'); }
}
async function loadPublicVault() {
  try {
    const r = await fetch(apiBase + '/api/scripts');
    if (!r.ok) throw Error();
    publicVault = await r.json();
    $('vaultMode').textContent = `${publicVault.length} Public`;
    renderVault();
  } catch { $('vaultMode').textContent = 'Offline'; }
}
function renderVault() {
  const q = ($('vaultSearch').value || '').toLowerCase();
  const all = [...localVault.map(x => ({ ...x, local: true })), ...publicVault.map(x => ({ ...x, public: true }))]
    .filter(x => (x.name + x.description + x.author + x.category).toLowerCase().includes(q));
  $('vaultList').innerHTML = all.map(x =>
    `<article class="vault-card">${x.image ? `<img src="${x.image}">` : ''}<div class="row wrap" style="justify-content:space-between"><b>${esc(x.name)}</b><span class="pill">${esc(x.category || 'General')}</span></div><p class="small muted">${esc(x.description || '')} · ${esc(x.author || '')}</p><pre>${esc(x.code)}</pre><div class="row wrap"><button class="btn sm" onclick="copyVault('${x.id}')">${esc(t('btn_copy'))}</button><button class="btn sm" onclick="openVault('${x.id}')">${esc(t('btn_open_editor'))}</button>${x.local ? `<button class="btn sm dng" onclick="deleteVault('${x.id}')">${esc(t('btn_delete'))}</button>` : ''}</div></article>`
  ).join('') || `<div class="empty">-</div>`;
}
function copyVault(id) { const x = [...localVault, ...publicVault].find(v => v.id === id); if (x) navigator.clipboard?.writeText(x.code).then(() => toast('Copied')); }
function openVault(id) { const x = [...localVault, ...publicVault].find(v => v.id === id); if (!x) return; scripts.unshift({ id: uid(), name: x.name, code: x.code, updated: Date.now() }); currentId = scripts[0].id; persist(); go('editor'); }
function deleteVault(id) { localVault = localVault.filter(x => x.id !== id); persist(); renderVault(); }
function prefillVault() { $('vaultName').value = cur().name; $('vaultCode').value = cur().code; }
function downloadVaultBackup() { download('IB-script-vault.json', JSON.stringify(localVault, null, 2), 'application/json'); }

// ================= Backup & Backend =================
function backupAll() { download('IB-Toolkit-V10-Backup.json', JSON.stringify({ scripts, design, localVault, apiBase, settings }, null, 2), 'application/json'); }
$('backupFile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    scripts = d.scripts || scripts; design = d.design || design; localVault = d.localVault || localVault; apiBase = d.apiBase || apiBase;
    if (d.settings) { settings = { ...DEFAULT_SETTINGS, ...d.settings }; saveSettings(); applySettings(); }
    persist(); renderEditor(); renderDesign(); renderVault();
    toast(settings.lang === 'en' ? 'Backup restored' : 'تم استيراد النسخة');
  } catch { toast('Invalid JSON', 'err'); }
};
function clearLocalData() {
  if (!confirm(settings.lang === 'en' ? 'Clear all local scripts and designs?' : 'سيتم حذف السكربتات والتصاميم المحلية. هل أنت متأكد؟')) return;
  localStorage.removeItem('ib_scripts'); localStorage.removeItem('ib_design'); localStorage.removeItem('ib_vault');
  scripts = []; localVault = []; design = defaultDesign(); loadState(); persist(); go('home');
}
function saveApiBase(v) { apiBase = v.trim().replace(/\/$/, ''); localStorage.setItem('ib_api', apiBase); }
async function checkBackend() {
  saveApiBase($('apiBase').value);
  try {
    const r = await fetch(apiBase + '/api/health');
    if (!r.ok) throw Error();
    const d = await r.json();
    $('apiResult').textContent = 'OK · ' + d.name;
    $('backendStatus').textContent = t('server_ok');
    $('serverState').textContent = t('server_ok');
    await loadPublicVault();
  } catch {
    $('apiResult').textContent = t('local_mode');
    $('backendStatus').textContent = t('local_mode');
    $('serverState').textContent = t('local_mode');
  }
}

// ================= Luau Runner V10 =================
const RN_SAMPLE = `-- IB ADVANCED TOOLKIT V10 Interactive Demo
local CoreGui = game:GetService("CoreGui")
local TweenService = game:GetService("TweenService")

local screen = Instance.new("ScreenGui", CoreGui)
screen.Name = "DemoV10"

local card = Instance.new("Frame", screen)
card.Size = UDim2.new(0.9, 0, 0, 260)
card.Position = UDim2.new(0.05, 0, 0, 20)
card.BackgroundColor3 = Color3.fromRGB(16, 24, 48)

local corner = Instance.new("UICorner", card)
corner.CornerRadius = UDim.new(0, 14)

local stroke = Instance.new("UIStroke", card)
stroke.Color = Color3.fromRGB(0, 240, 255)
stroke.Thickness = 2

local title = Instance.new("TextLabel", card)
title.Size = UDim2.new(1, -20, 0, 42)
title.Position = UDim2.fromOffset(10, 10)
title.BackgroundTransparency = 1
title.Text = "CoreGui + Connect + TweenService"
title.TextColor3 = Color3.fromRGB(0, 240, 255)
title.TextSize = 18

local input = Instance.new("TextBox", card)
input.Size = UDim2.new(1, -24, 0, 40)
input.Position = UDim2.fromOffset(12, 65)
input.BackgroundColor3 = Color3.fromRGB(10, 16, 32)
input.TextColor3 = Color3.new(1, 1, 1)
input.PlaceholderText = "اكتب اسمك هنا..."

local btn = Instance.new("TextButton", card)
btn.Size = UDim2.new(1, -24, 0, 46)
btn.Position = UDim2.fromOffset(12, 120)
btn.BackgroundColor3 = Color3.fromRGB(0, 140, 255)
btn.Text = "اضغطني (Connect)"
btn.TextColor3 = Color3.new(1, 1, 1)
btn.TextSize = 16
Instance.new("UICorner", btn).CornerRadius = UDim.new(0, 10)

local count = 0
btn.MouseButton1Click:Connect(function()
  count += 1
  local nm = input.Text ~= "" and input.Text or "Guest"
  btn.Text = \`أهلاً {nm}! الضغطات: {count}\`
  TweenService:Create(btn, TweenInfo.new(0.25), {
    BackgroundColor3 = Color3.fromRGB(43, 200, 154)
  }):Play()
  print("Button clicked!", nm, count)
end)

print("Ready! Tap the button or type in TextBox.")
`;

let rnReady = false;
function rnInit() {
  if (rnReady) return;
  rnReady = true;
  $('rnCode').value = RN_SAMPLE;
}

function rnRun() {
  const out = $('rnOut');
  rnClearNotes();
  if (typeof IBLuau === 'undefined') {
    out.textContent = '❌ luau-runner.js missing';
    return;
  }
  const updateLogs = logs => { out.textContent = logs.join('\n'); };
  const r = IBLuau.run($('rnCode').value, {
    host: $('rnPreview'),
    width: +$('rnW').value || 380,
    height: +$('rnH').value || 540,
    placeId: +($('rnPlaceId')?.value || 0),
    lenient: $('rnLenient') ? $('rnLenient').checked : true,
    fetchText: rnFetchText,
    onNotify: rnNotify,
    onLog: updateLogs,
    onDone: res => {
      const lines = res.logs.slice();
      lines.push(res.error ? '❌ ' + res.error : '✅ Done');
      out.textContent = lines.join('\n');
    }
  });
  if (r.error) {
    out.textContent = [...r.logs, '❌ ' + r.error].join('\n');
  }
}


// ---- Runner helpers: HttpGet via local proxy, notifications, URL/file loading ----
const rnCache = new Map();
async function rnFetchText(url) {
  if (rnCache.has(url)) return rnCache.get(url);
  const r = await fetch(apiBase + '/api/fetch?url=' + encodeURIComponent(url));
  if (!r.ok) {
    let msg = 'HTTP ' + r.status;
    try { msg = (await r.json()).error || msg; } catch {}
    throw new Error(msg);
  }
  const t = await r.text();
  rnCache.set(url, t);
  return t;
}
function rnClearNotes() {
  const box = $('rnNotes');
  if (box) box.innerHTML = '<div class="small muted">🔔 الإشعارات</div>';
}
function rnNotify(n) {
  const box = $('rnNotes');
  if (!box) return;
  const card = document.createElement('div');
  card.style.cssText = 'display:flex;gap:8px;align-items:center;padding:8px;border-radius:10px;border:1px solid var(--accent,#3b82f6);background:rgba(255,255,255,.05)';
  const m = String(n.icon || '').match(/(\d{5,})/);
  const src = /^https?:/i.test(n.icon || '') ? n.icon : (m ? apiBase + '/api/asset?id=' + m[1] : '');
  if (src) {
    const im = document.createElement('img');
    im.src = src; im.style.cssText = 'width:36px;height:36px;border-radius:8px;object-fit:cover';
    im.onerror = () => im.remove();
    card.appendChild(im);
  }
  const tx = document.createElement('div');
  const b = document.createElement('b'); b.textContent = n.title || 'Notice';
  const p = document.createElement('div'); p.className = 'small'; p.textContent = n.text || '';
  tx.append(b, p); card.appendChild(tx);
  box.appendChild(card);
  setTimeout(() => card.remove(), Math.max(3, n.duration || 5) * 1000 + 4000);
}
function rnExtractUrl(txt) {
  const m = String(txt).match(/https?:\/\/[^\s"')]+/);
  return m ? m[0] : String(txt).trim();
}
async function rnLoadUrl(runNow) {
  const raw = $('rnUrl').value.trim();
  if (!raw) return toast('الصق الرابط أولاً', 'warn');
  try {
    $('rnOut').textContent = '⏳ تحميل ' + raw + ' ...';
    $('rnCode').value = await rnFetchText(rnExtractUrl(raw));
    if (runNow) rnRun(); else $('rnOut').textContent = '✅ تم التحميل (' + $('rnCode').value.length + ' حرف)';
  } catch (e) {
    $('rnOut').textContent = '❌ ' + e.message + '\nتأكد أن الموقع يعمل عبر server.py وأن الجهاز متصل بالإنترنت.';
  }
}
$('rnFile').onchange = async e => {
  const f = e.target.files[0];
  if (!f) return;
  $('rnCode').value = await f.text();
  $('rnOut').textContent = '✅ تم فتح ' + f.name;
  e.target.value = '';
};

window.rnPreset = function rnPreset(v) {
  if (v === 'custom') { $('rnW').focus(); return; }
  const [w, h] = v.split('x');
  $('rnW').value = w; $('rnH').value = h;
}

function rnStop() {
  if (typeof IBLuau !== 'undefined' && IBLuau.stop) IBLuau.stop();
  toast(settings.lang === 'en' ? 'Stopped' : 'تم إيقاف المحاكي');
}

function rnClear() {
  if (typeof IBLuau !== 'undefined' && IBLuau.stop) IBLuau.stop();
  $('rnPreview').innerHTML = '';
  $('rnOut').textContent = '';
}


// ================= Script Searcher (Multi-Source) =================
let searcherLoaded = false;
let searchFilter = 'Keyless';
let searchResultsData = [];

function setSearchFilter(f, btn) {
  searchFilter = f;
  document.querySelectorAll('[data-sfilter]').forEach(b => b.classList.toggle('on', b === btn));
  runScriptSearch();
}

async function runScriptSearch() {
  searcherLoaded = true;
  const q = ($('searcherQuery').value || '').trim() || 'Universal';
  const box = $('searcherResults');
  box.innerHTML = `<div class="empty">${settings.lang === 'en' ? 'Searching multiple sources…' : 'جارٍ البحث في المصادر…'}</div>`;
  $('searcherCount').textContent = '';

  let items = [];
  let sourcesUsed = [];

  // 1. Try server.py proxy first (handles ScriptBlox + RScripts + Trending without CORS)
  try {
    const r = await fetch(`${apiBase}/api/script-search?q=${encodeURIComponent(q)}&filter=${encodeURIComponent(searchFilter)}&sort=${$('searcherSort')?.value || 'updated'}&age=${$('searcherAge')?.value || 'all'}&pages=${$('searcherPages')?.value || 3}`);
    if (r.ok) {
      const d = await r.json();
      if (d && Array.isArray(d.scripts)) {
        items = d.scripts;
        sourcesUsed = d.sources || [];
      }
    }
  } catch {}

  // 2. Direct browser fallback if server.py proxy wasn't available
  if (!items.length) {
    const urls = [
      ['ScriptBlox', `https://scriptblox.com/api/script/search?q=${encodeURIComponent(q)}&page=1&max=30`],
      ['RScripts', `https://rscripts.net/api/v2/scripts?page=1&q=${encodeURIComponent(q)}`]
    ];
    const seen = new Set();
    for (const [srcName, url] of urls) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const data = await res.json();
        const arr = data.scripts || data.result?.scripts || data.data || [];
        if (arr.length) sourcesUsed.push(srcName);
        for (const x of arr) {
          const title = String(x.title || x.name || 'Script').trim();
          let code = String(x.script || x.rawScript || x.code || '').trim();
          if (!code && x._id) code = `loadstring(game:HttpGet('https://scriptblox.com/api/script/raw/${x._id}'))()`;
          if (!code) continue;
          const sig = title.toLowerCase() + '_' + code.slice(0, 32);
          if (seen.has(sig)) continue;
          seen.add(sig);
          const hasKey = Boolean(x.key || x.keySystem);
          const verified = Boolean(x.verified);
          if (searchFilter === 'Keyless' && hasKey) continue;
          if (searchFilter === 'Verified' && !verified) continue;
          items.push({
            id: x._id || x.id || sig,
            title,
            game: typeof x.game === 'object' ? (x.game?.name || 'Universal') : (x.game || 'Universal'),
            key: hasKey, verified, views: Number(x.views || 0), source: srcName, code
          });
        }
      } catch {}
    }
  }

  searchResultsData = items;
  $('searcherSources').textContent = sourcesUsed.length ? sourcesUsed.join(' · ') : 'ScriptBlox · RScripts';
  $('searcherCount').textContent = `${items.length} ${settings.lang === 'en' ? 'results' : 'نتيجة'}`;

  if (!items.length) {
    box.innerHTML = `<div class="empty">${settings.lang === 'en' ? 'No results found. Make sure server.py is running or try another keyword.' : 'لم يتم العثور على نتائج. تأكد من تشغيل server.py أو جرّب كلمة بحث أخرى.'}</div>`;
    return;
  }

  box.innerHTML = items.map((s, idx) => `
    <article class="vault-card">
      <div class="row wrap" style="justify-content:space-between">
        <b>${esc(s.title)}</b>
        <span class="pill">${esc(s.source || 'API')}</span>
      </div>
      <p class="small muted">
        ${esc(s.game)} · ${s.key ? '<span class="badge b-WARNING">Key</span>' : '<span class="badge b-OK">Keyless</span>'}
        ${s.verified ? ' <span class="badge b-INFO">✓ Verified</span>' : ''}${s.ageDays >= 0 ? ' · ' + s.ageDays + (settings.lang === 'en' ? ' days old' : ' يوم') : ''}
      </p>
      <pre>${esc(s.code.slice(0, 320))}${s.code.length > 320 ? '\n...' : ''}</pre>
      <div class="row wrap">
        <button class="btn sm pri" onclick="runSearchScript(${idx})">▶ ${settings.lang === 'en' ? 'Run' : 'تشغيل'}</button>
        <button class="btn sm" onclick="openSearchScript(${idx})">⌨ ${settings.lang === 'en' ? 'Editor' : 'المحرر'}</button>
        <button class="btn sm" onclick="copySearchScript(${idx})">📋 ${esc(t('btn_copy'))}</button>
        <button class="btn sm" onclick="saveSearchToVault(${idx})">★</button>
      </div>
    </article>
  `).join('');
}

function runSearchScript(idx) {
  const s = searchResultsData[idx];
  if (!s) return;
  rnReady = true;
  $('rnCode').value = s.code;
  go('runner');
  rnRun();
}
function openSearchScript(idx) {
  const s = searchResultsData[idx];
  if (!s) return;
  scripts.unshift({ id: uid(), name: s.title, code: s.code, updated: Date.now() });
  currentId = scripts[0].id;
  persist();
  go('editor');
}
function copySearchScript(idx) {
  const s = searchResultsData[idx];
  if (s) navigator.clipboard?.writeText(s.code).then(() => toast(settings.lang === 'en' ? 'Copied' : 'تم النسخ'));
}
function saveSearchToVault(idx) {
  const s = searchResultsData[idx];
  if (!s) return;
  localVault.unshift({ id: uid(), name: s.title, author: s.source || 'Search', description: s.game, code: s.code, image: '', category: 'أخرى', created: Date.now() });
  persist();
  toast(settings.lang === 'en' ? 'Saved to Vault' : 'تم الحفظ في الحافظ');
}

// ================= Init =================
function init() {
  loadSettings();
  loadState();
  applySettings();
  renderEditor();
  renderDesign();
  renderVault();
  updateStats();
  $('apiBase').value = apiBase;
  checkBackend();
}
init();


// ================= Paste (loadstring) =================
let psId = '';
const psBase = () => (apiBase || location.origin).replace(/\/$/, '');
async function psSave() {
  const code = $('psCode').value;
  if (!code.trim()) return toast('الصق النص أولاً', 'warn');
  try {
    const r = await fetch(apiBase + '/api/paste', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: psId, title: $('psTitle').value, code }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error || r.status);
    psId = j.id;
    const raw = psBase() + '/raw/' + j.id;
    $('psRaw').value = raw;
    $('psLoad').value = 'loadstring(game:HttpGet("' + raw + '"))()';
    $('psResult').style.display = '';
    toast('تم الحفظ'); psList();
  } catch (e) { toast('❌ ' + e.message, 'err'); }
}
function psNew() { psId = ''; $('psCode').value = ''; $('psTitle').value = ''; $('psResult').style.display = 'none'; }
function psCopy(id) { navigator.clipboard?.writeText($(id).value).then(() => toast('تم النسخ')); }
function psTest() { $('rnCode').value = $('psCode').value; go('runner'); rnRun(); }
async function psOpen(id) {
  const r = await fetch(apiBase + '/raw/' + id);
  $('psCode').value = await r.text(); psId = id;
  $('psRaw').value = psBase() + '/raw/' + id;
  $('psLoad').value = 'loadstring(game:HttpGet("' + $('psRaw').value + '"))()';
  $('psResult').style.display = '';
}
async function psList() {
  try {
    const l = await (await fetch(apiBase + '/api/pastes')).json();
    $('psList').innerHTML = l.map(x => `<button class="btn sm" style="text-align:start" onclick="psOpen('${x.id}')">${esc(x.title)} · ${x.size}B · ${x.id}</button>`).join('') || '<span class="small muted">—</span>';
  } catch { $('psList').textContent = '—'; }
}
$('psFile').onchange = async e => { const f = e.target.files[0]; if (f) { $('psCode').value = await f.text(); $('psTitle').value = f.name; } e.target.value = ''; };
