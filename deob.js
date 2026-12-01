/* IB Deob V11 — فك ترميز وتنسيق Luau
 * - lexer حقيقي (لا يلمس النصوص ولا التعليقات)
 * - طي العمليات الحسابية الثابتة، فك \ddd و \xHH، string.char، دمج النصوص
 * - كشف نوع التشفير (WeAreDevs, MoonSec, Luraph, IronBrew, Prometheus, ...)
 * - فك ديناميكي: تشغيل السكربت داخل المحاكي والتقاط loadstring + الروابط
 * - منسّق آمن: يتحقق أن التوكنات لم تتغيّر، وإلا يُرجع الأصل
 */
(function (global) {
  'use strict';

  // ================= Lexer =================
  const KEYWORDS = new Set(['and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'goto', 'if', 'in', 'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while']);
  const OPS3 = ['...', '..=', '//=', '<<=', '>>='];
  const OPS2 = ['==', '~=', '<=', '>=', '..', '//', '+=', '-=', '*=', '/=', '%=', '^=', '::', '->', '<<', '>>'];

  function longBracket(src, i) {
    // returns level or -1 if src[i] starts [=*[
    if (src[i] !== '[') return -1;
    let j = i + 1, lvl = 0;
    while (src[j] === '=') { lvl++; j++; }
    return src[j] === '[' ? lvl : -1;
  }

  function tokenize(src) {
    const toks = [];
    const n = src.length;
    let i = 0;
    // shebang
    if (src.startsWith('#!')) { while (i < n && src[i] !== '\n') i++; }
    while (i < n) {
      const c = src[i];
      if (c === ' ' || c === '\t' || c === '\r' || c === '\n' || c === '\f' || c === '\v') { i++; continue; }
      const start = i;
      // comments
      if (c === '-' && src[i + 1] === '-') {
        const lvl = longBracket(src, i + 2);
        if (lvl >= 0) {
          const close = ']' + '='.repeat(lvl) + ']';
          const e = src.indexOf(close, i + 4 + lvl);
          i = e < 0 ? n : e + close.length;
        } else {
          while (i < n && src[i] !== '\n') i++;
        }
        toks.push({ t: 'comment', v: src.slice(start, i), s: start, e: i });
        continue;
      }
      // long strings
      if (c === '[') {
        const lvl = longBracket(src, i);
        if (lvl >= 0) {
          const close = ']' + '='.repeat(lvl) + ']';
          const e = src.indexOf(close, i + 2 + lvl);
          i = e < 0 ? n : e + close.length;
          const raw = src.slice(start, i);
          let body = raw.slice(2 + lvl, raw.length - (2 + lvl));
          if (body[0] === '\r') body = body.slice(1);
          if (body[0] === '\n') body = body.slice(1);
          toks.push({ t: 'string', v: raw, val: body, long: true, s: start, e: i });
          continue;
        }
      }
      // strings
      if (c === '"' || c === "'" || c === '`') {
        i++;
        let val = '';
        while (i < n && src[i] !== c) {
          if (src[i] === '\\') {
            i++;
            const d = src[i];
            if (d === 'n') { val += '\n'; i++; }
            else if (d === 't') { val += '\t'; i++; }
            else if (d === 'r') { val += '\r'; i++; }
            else if (d === 'a') { val += '\x07'; i++; }
            else if (d === 'b') { val += '\b'; i++; }
            else if (d === 'f') { val += '\f'; i++; }
            else if (d === 'v') { val += '\v'; i++; }
            else if (d === '\n') { val += '\n'; i++; }
            else if (d === '\r') { val += '\n'; i++; if (src[i] === '\n') i++; }
            else if (d === 'x') { val += String.fromCharCode(parseInt(src.substr(i + 1, 2), 16) || 0); i += 3; }
            else if (d === 'z') { i++; while (i < n && /\s/.test(src[i])) i++; }
            else if (d === 'u' && src[i + 1] === '{') {
              const e = src.indexOf('}', i);
              const cp = parseInt(src.slice(i + 2, e), 16) || 0;
              // UTF-8 bytes as chars (Lua strings are byte strings)
              val += unescape(encodeURIComponent(String.fromCodePoint(cp)));
              i = e + 1;
            }
            else if (d >= '0' && d <= '9') {
              let k = 0, num = '';
              while (k < 3 && src[i] >= '0' && src[i] <= '9') { num += src[i]; i++; k++; }
              val += String.fromCharCode(parseInt(num, 10) & 255);
            }
            else { val += d; i++; }
          } else { val += src[i]; i++; }
        }
        i++; // closing quote
        toks.push({ t: 'string', v: src.slice(start, i), val, s: start, e: i });
        continue;
      }
      // numbers
      if ((c >= '0' && c <= '9') || (c === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
        let m;
        const rest = src.slice(i, i + 80);
        if ((m = /^0[xX][0-9a-fA-F_]+(\.[0-9a-fA-F]*)?([pP][+-]?\d+)?/.exec(rest))) { /* hex */ }
        else if ((m = /^0[bB][01_]+/.exec(rest))) { /* bin */ }
        else m = /^(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][+-]?\d+)?/.exec(rest);
        const txt = m[0];
        i += txt.length;
        const clean = txt.replace(/_/g, '');
        let num;
        if (/^0[xX]/.test(clean) && !/[.pP]/.test(clean)) num = parseInt(clean, 16);
        else if (/^0[bB]/.test(clean)) num = parseInt(clean.slice(2), 2);
        else num = Number(clean);
        toks.push({ t: 'number', v: txt, val: num, s: start, e: i });
        continue;
      }
      // identifiers / keywords
      if (/[A-Za-z_\u0080-\uffff]/.test(c)) {
        while (i < n && /[A-Za-z0-9_\u0080-\uffff]/.test(src[i])) i++;
        const w = src.slice(start, i);
        toks.push({ t: KEYWORDS.has(w) ? 'kw' : 'name', v: w, s: start, e: i });
        continue;
      }
      // operators
      const t3 = src.substr(i, 3), t2 = src.substr(i, 2);
      let op;
      if (OPS3.includes(t3)) op = t3; else if (OPS2.includes(t2)) op = t2; else op = c;
      i += op.length;
      toks.push({ t: 'op', v: op, s: start, e: i });
    }
    return toks;
  }

  // ================= String emit =================
  function quoteLua(val) {
    let out = '"';
    for (let k = 0; k < val.length; k++) {
      const ch = val[k], code = val.charCodeAt(k);
      if (ch === '"') out += '\\"';
      else if (ch === '\\') out += '\\\\';
      else if (ch === '\n') out += '\\n';
      else if (ch === '\r') out += '\\r';
      else if (ch === '\t') out += '\\t';
      else if (code < 32 || code === 127) {
        const next = val[k + 1];
        out += '\\' + (next >= '0' && next <= '9' ? String(code).padStart(3, '0') : String(code));
      }
      else if (code > 255) out += ch; // already unicode text
      else out += ch;
    }
    return out + '"';
  }
  // bytes (latin1 chars) -> try to show as UTF-8 text for readability
  function bytesToText(s) {
    try { return decodeURIComponent(escape(s)); } catch (e) { return s; }
  }
  function isMostlyText(s) {
    let bad = 0;
    for (let k = 0; k < s.length; k++) { const c = s.charCodeAt(k); if (c < 9 || (c > 13 && c < 32) || c === 127) bad++; }
    return s.length === 0 || bad / s.length < 0.1;
  }

  // ================= Passes =================
  function render(toks) {
    // join tokens with minimal safe spacing (used by the transform passes; beautify reformats later)
    let out = '';
    let prev = null;
    for (const t of toks) {
      if (prev) {
        const a = prev.v[prev.v.length - 1], b = t.v[0];
        const wordA = /[A-Za-z0-9_]/.test(a) || prev.t === 'string' && false;
        const wordB = /[A-Za-z0-9_]/.test(b);
        let sp = false;
        if (wordA && wordB) sp = true;
        else if (prev.t === 'comment') sp = true;
        else if (a === '-' && b === '-') sp = true;
        else if (prev.t === 'number' && (b === '.' || t.v === '..')) sp = true;
        else if (prev.t === 'op' && prev.v === '.' && t.t === 'number') sp = true;
        else if (prev.v === '..' && b === '.') sp = true;
        else if (prev.v === '[' && b === '[' || prev.v === '[' && b === '=') sp = true;
        else if (/[<>~=]/.test(a) && b === '=' && prev.t === 'op' && t.t === 'op') sp = true;
        if (sp) out += (prev.t === 'comment' && prev.v.startsWith('--') && !prev.v.startsWith('--[') ? '\n' : ' ');
        else if (prev.t === 'comment' && !/^--\[=*\[/.test(prev.v)) out += '\n';
      }
      out += t.v;
      prev = t;
    }
    return out;
  }

  const isOperandEnd = t => t && (t.t === 'name' || t.t === 'number' || t.t === 'string' ||
    (t.t === 'kw' && (t.v === 'end' || t.v === 'true' || t.v === 'false' || t.v === 'nil')) ||
    (t.t === 'op' && (t.v === ')' || t.v === ']' || t.v === '}' || t.v === '...')));

  // numeric constant folding: evaluate runs like -809198-(-812706) or (715194-715193)
  function foldNumbers(toks) {
    const out = [];
    let changed = 0;
    let i = 0;
    const isNumTok = t => t.t === 'number' || (t.t === 'op' && '+-*/%^()'.includes(t.v) && t.v.length === 1) || (t.t === 'op' && t.v === '//');
    while (i < toks.length) {
      const t = toks[i];
      const prev = out.length ? out[out.length - 1] : null;
      const canStart = !isOperandEnd(prev) && (t.t === 'number' || (t.t === 'op' && (t.v === '(' || t.v === '-' || t.v === '+')));
      if (!canStart) { out.push(t); i++; continue; }
      // collect run
      let j = i, depth = 0, hasOp = false, hasNum = false;
      while (j < toks.length && isNumTok(toks[j])) {
        const v = toks[j];
        if (v.v === '(') depth++;
        else if (v.v === ')') { if (depth === 0) break; depth--; }
        else if (v.t === 'number') hasNum = true;
        else hasOp = true;
        j++;
      }
      // trim: اترك أطول بادئة متوازنة تنتهي برقم أو ')'
      {
        let d2 = 0, lastGood = i;
        for (let q = i; q < j; q++) {
          const tk = toks[q];
          if (tk.t === 'op' && tk.v === '(') d2++;
          else if (tk.t === 'op' && tk.v === ')') d2--;
          if (d2 === 0 && (tk.t === 'number' || (tk.t === 'op' && tk.v === ')'))) lastGood = q + 1;
        }
        j = lastGood;
      }
      if (j <= i) { out.push(t); i++; continue; }
      const run = toks.slice(i, j);
      const nxt = toks[j];
      // 'a ^ b' with following ^ or call-like next tokens: skip risky cases
      const risky = nxt && nxt.t === 'op' && (nxt.v === '(' || nxt.v === '[' || nxt.v === '.' || nxt.v === ':');
      // هل التعبير كله بين قوسين؟
      let wholly = false;
      if (run[0].v === '(' && run[0].t === 'op') {
        let d = 0; wholly = true;
        for (let q = 0; q < run.length; q++) {
          if (run[q].t === 'op' && run[q].v === '(') d++;
          else if (run[q].t === 'op' && run[q].v === ')') { d--; if (d === 0 && q < run.length - 1) { wholly = false; break; } }
        }
        if (d !== 0) wholly = false;
      }
      const ARITH = ['+', '-', '*', '/', '%', '//', '^'];
      const prevBin = prev && ((prev.t === 'op' && ARITH.includes(prev.v)) || (prev.t === 'kw' && prev.v === 'not'));
      const nextBin = nxt && nxt.t === 'op' && ARITH.includes(nxt.v);
      const precOk = wholly || (!prevBin && !nextBin);
      if (hasNum && hasOp && run.length > 1 && !risky && precOk) {
        const val = evalNumRun(run);
        const rawTxt = run.map(x => x.v).join('');
        if (val !== null && !Object.is(val, -0) && !(val < 0 && nxt && nxt.t === 'op' && nxt.v === '^') && String(val) !== rawTxt) {
          const txt = Number.isInteger(val) ? String(val) : String(+val.toPrecision(15));
          // keep negative numbers parenthesized if used as operand of ^ — handled by risky check
          out.push({ t: 'number', v: txt, val, s: run[0].s, e: run[run.length - 1].e });
          changed++;
          i = j;
          continue;
        }
      }
      out.push(t); i++;
    }
    return { toks: out, changed };
  }

  function evalNumRun(run) {
    let p = 0;
    const peek = () => run[p];
    function primary() {
      const t = peek();
      if (!t) throw 0;
      if (t.t === 'number') { p++; return t.val; }
      if (t.v === '(') { p++; const v = expr(0); if (!peek() || peek().v !== ')') throw 0; p++; return v; }
      if (t.v === '-') { p++; return -unaryOperand(); }
      if (t.v === '+') { p++; return unaryOperand(); }
      throw 0;
    }
    function unaryOperand() { return power(primary()); }
    function power(base) {
      if (peek() && peek().v === '^') { p++; const r = unaryOperand(); return Math.pow(base, r); }
      return base;
    }
    const prec = { '+': 1, '-': 1, '*': 2, '/': 2, '%': 2, '//': 2 };
    function expr(minp) {
      let left = power(primary());
      while (peek() && prec[peek().v] !== undefined && prec[peek().v] >= minp && peek().t === 'op') {
        const op = peek().v; p++;
        const right = expr(prec[op] + 1);
        if (op === '+') left += right; else if (op === '-') left -= right; else if (op === '*') left *= right;
        else if (op === '/') left /= right; else if (op === '//') left = Math.floor(left / right);
        else if (op === '%') left = left - Math.floor(left / right) * right;
      }
      return left;
    }
    try {
      const v = expr(0);
      if (p !== run.length || !Number.isFinite(v)) return null;
      if (Math.abs(v) > 9007199254740991) return null;
      return v;
    } catch (e) { return null; }
  }

  // string.char(…) folding, ("lit"):rep? no; "a".."b" merging, normalize strings
  function foldStrings(toks, opts) {
    let changed = 0;
    let out = [];
    // 1) string.char(n,n,n) with all-number args
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.t === 'name' && t.v === 'string' && toks[i + 1] && toks[i + 1].v === '.' && toks[i + 2] && toks[i + 2].v === 'char' && toks[i + 3] && toks[i + 3].v === '(') {
        let j = i + 4, ok = true; const codes = [];
        while (j < toks.length && toks[j].v !== ')') {
          if (toks[j].t === 'number') { codes.push(toks[j].val & 255); j++; if (toks[j] && toks[j].v === ',') j++; }
          else { ok = false; break; }
        }
        if (ok && toks[j] && toks[j].v === ')' && codes.length) {
          const val = String.fromCharCode(...codes);
          out.push({ t: 'string', v: quoteLua(val), val, s: t.s, e: toks[j].e });
          i = j; changed++; continue;
        }
      }
      out.push(t);
    }
    // 2) concat adjacent literals: "a" .. "b"
    toks = out; out = [];
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.t === 'string' && toks[i + 1] && toks[i + 1].v === '..' && toks[i + 2] && toks[i + 2].t === 'string') {
        // only when left side isn't preceded by an operator of higher precedence (^,*,/,+,-,%)
        const before = out[out.length - 1];
        const after = toks[i + 3];
        const hp = x => x && x.t === 'op' && ['^', '*', '/', '%', '+', '-', '//', '#'].includes(x.v) || x && x.t === 'kw' && x.v === 'not';
        if (!hp(before) && !(after && after.t === 'op' && (after.v === '[' || after.v === '(' || after.v === ':' || after.v === '.'))) {
          let val = t.val, j = i;
          while (toks[j + 1] && toks[j + 1].v === '..' && toks[j + 2] && toks[j + 2].t === 'string') { val += toks[j + 2].val; j += 2; }
          out.push({ t: 'string', v: quoteLua(val), val, s: t.s, e: toks[j].e });
          i = j; changed++; continue;
        }
      }
      out.push(t);
    }
    // 3) normalize every escaped string literal to a readable form
    if (opts && opts.normalize !== false) {
      for (const t of out) {
        if (t.t === 'string' && !t.long && /\\(\d|x|u\{|z)/.test(t.v)) {
          const nv = quoteLua(t.val);
          if (nv !== t.v) { t.v = nv; changed++; }
        }
      }
    }
    return { toks: out, changed };
  }

  // loadstring("literal")() unwrapping  → returns inner source if found
  function findLiteralLoadstring(toks) {
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.t === 'name' && (t.v === 'loadstring' || t.v === 'load')) {
        let j = i + 1;
        const paren = toks[j] && toks[j].v === '(';
        if (paren) j++;
        if (toks[j] && toks[j].t === 'string') {
          const lit = toks[j];
          let k = j + 1;
          if (paren) { if (!toks[k] || toks[k].v !== ')') continue; k++; }
          // must be called immediately: ( ) or used with return
          const called = toks[k] && toks[k].v === '(' && toks[k + 1] && toks[k + 1].v === ')';
          if (called && lit.val.length > 8) return { start: t.s, end: toks[k + 1].e, code: lit.val };
        }
      }
    }
    return null;
  }

  // ================= Detection =================
  const SIGNATURES = [
    { id: 'wearedevs', name: 'WeAreDevs', kind: 'vm', re: /wearedevs\.net\/obfuscator|^--\[\[ v\d+\.\d+\.\d+ https:\/\/wearedevs/i, alt: s => /return\(function\(\.\.\.\)local \w+=\{"[^"]*"[,;]/.test(s.slice(0, 400)) },
    { id: 'moonsec3', name: 'MoonSec V3', kind: 'vm', re: /MoonSec|moonsec/i, alt: s => /This file was protected with MoonSec/i.test(s) },
    { id: 'luraph', name: 'Luraph', kind: 'vm', re: /Luraph|lura\.ph/i, alt: s => /LPH[!~$]/.test(s) || /^--\[\[.{0,40}(v1[45]\.\d)/.test(s) },
    { id: 'ironbrew2', name: 'IronBrew 2', kind: 'vm', re: /IronBrew|Ironbrew/i, alt: s => /\bStk\b.*\bInstr\b|Upvalues.*Instr/.test(s.slice(0, 20000)) },
    { id: 'prometheus', name: 'Prometheus', kind: 'vm', re: /Prometheus/i, alt: s => /This Script is Part of the Prometheus Obfuscator/i.test(s) },
    { id: 'hercules', name: 'Hercules', kind: 'mixed', re: /Hercules/i },
    { id: 'ironveil', name: 'Ironveil', kind: 'vm', re: /Ironveil|IronVeil/i },
    { id: 'psu', name: 'PSU', kind: 'vm', re: /\bPSU\b|PSU_Obfuscator|psu\.dev/i },
    { id: 'xhider', name: 'XHider', kind: 'mixed', re: /XHider/i },
    { id: 'fuscator77', name: '77fuscator', kind: 'mixed', re: /77fuscator/i },
    { id: 'cypher', name: 'Cypher', kind: 'mixed', re: /Cypher/i },
    { id: 'galactic', name: 'Galactic', kind: 'mixed', re: /Galactic/i },
    { id: 'goofy', name: 'Goofyscator', kind: 'mixed', re: /Goofyscator|Goofyscator/i },
    { id: 'clyde', name: 'Clyde Protection', kind: 'mixed', re: /Clyde/i },
    { id: 'moonveil', name: 'MoonVeil 2.x', kind: 'vm', re: /MoonVeil/i },
    { id: 'luaobf', name: 'LuaObfuscator.com', kind: 'mixed', re: /luaobfuscator\.com/i, alt: s => /LuaObfuscator\.com/.test(s) },
    { id: 'boronide', name: 'Boronide', kind: 'vm', re: /Boronide/i },
    { id: 'synapsexen', name: 'Synapse Xen', kind: 'vm', re: /Synapse Xen/i },
    { id: 'ib', name: 'IB Toolkit (XOR)', kind: 'wrapper', re: /IB V\d+ Obfuscated/i }
  ];

  function detect(src) {
    const found = [];
    for (const sg of SIGNATURES) {
      if (sg.re.test(src.slice(0, 4000)) || (sg.alt && sg.alt(src))) found.push(sg);
    }
    // generic fingerprints
    const hex = (src.match(/\\x[0-9a-fA-F]{2}/g) || []).length;
    const dec = (src.match(/\\\d{2,3}/g) || []).length;
    const numFold = (src.match(/\d{4,}\s*[-+]\s*\(?-?\d{4,}/g) || []).length;
    const hasLoad = /\bloadstring\b|\bload\s*\(/.test(src);
    const hasVM = /getfenv|newproxy|setmetatable.*\bunpack\b/.test(src.slice(0, 3000)) || /return\(function\(\.\.\.\)/.test(src.slice(0, 600));
    return { sigs: found, stats: { hexEscapes: hex, decEscapes: dec, mathNoise: numFold, usesLoadstring: hasLoad, vmLike: hasVM, length: src.length } };
  }

  // ================= Static pipeline =================
  function staticDeobfuscate(src, opts) {
    opts = opts || {};
    const log = [];
    let cur = src;
    for (let round = 0; round < 8; round++) {
      let toks = tokenize(cur);
      let total = 0;
      let r = foldNumbers(toks); toks = r.toks; total += r.changed;
      if (r.changed) log.push(`طي حسابي: ${r.changed}`);
      r = foldStrings(toks, opts); toks = r.toks; total += r.changed;
      if (r.changed) log.push(`دمج/فك نصوص: ${r.changed}`);
      let next = total ? render(toks) : cur;
      // unwrap loadstring("literal")()
      const ls = findLiteralLoadstring(tokenize(next));
      if (ls) {
        log.push('تم استخراج الكود من loadstring("…")()');
        next = next.slice(0, ls.start) + '\n' + ls.code + '\n' + next.slice(ls.end);
        total++;
      }
      if (!total) break;
      cur = next;
    }
    return { code: cur, log };
  }

  // ================= Dynamic (sandbox) =================
  function dynamicUnwrap(src, opts) {
    opts = opts || {};
    return new Promise(resolve => {
      if (typeof global.IBLuau === 'undefined') return resolve({ ok: false, error: 'luau-runner.js غير محمّل', captured: [], urls: [] });
      const urls = [];
      const captured = [];
      let done = false;
      const finish = (extra) => {
        if (done) return; done = true;
        try { global.IBLuau.stop(); } catch (e) {}
        resolve(Object.assign({ ok: true, captured, urls }, extra || {}));
      };
      const timeout = setTimeout(() => finish({ timedOut: true }), opts.timeoutMs || 6000);
      let logsRef = [];
      const r = global.IBLuau.run(src, {
        width: 380, height: 540, lenient: true,
        fetchText: u => { urls.push(String(u)); return Promise.resolve(''); }, // لا شبكة فعلية أثناء الفك
        onCapture: s => captured.push(s),
        onNotify: () => {},
        onLog: l => { logsRef = l; },
        onDone: res => { clearTimeout(timeout); setTimeout(() => finish({ error: res.error, logs: res.logs }), opts.settleMs || 300); }
      });
      if (r && r.error) { clearTimeout(timeout); finish({ error: r.error, logs: r.logs }); }
    });
  }

  function extractIndicators(text) {
    const out = { webhooks: [], urls: [], assets: [] };
    const seen = new Set();
    (text.match(/https?:\/\/[^\s"'\\)<>\]]+/g) || []).forEach(u => {
      if (seen.has(u)) return; seen.add(u);
      if (/discord(app)?\.com\/api\/webhooks\//i.test(u)) out.webhooks.push(u); else out.urls.push(u);
    });
    (text.match(/rbxassetid:\/\/\d+/g) || []).forEach(a => { if (!out.assets.includes(a)) out.assets.push(a); });
    return out;
  }

  // ================= Generic encodings =================
  function tryBase64(s) {
    const t = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (t.length < 12 || !/^[A-Za-z0-9+/]+={0,2}$/.test(t)) return null;
    try {
      const bin = atob(t + '='.repeat((4 - t.length % 4) % 4));
      if (!isMostlyText(bin)) return null;
      return bytesToText(bin);
    } catch (e) { return null; }
  }
  function tryHex(s) {
    const t = s.replace(/[\s,]|0x/gi, '');
    if (t.length < 8 || t.length % 2 || !/^[0-9a-fA-F]+$/.test(t)) return null;
    let bin = ''; for (let i = 0; i < t.length; i += 2) bin += String.fromCharCode(parseInt(t.substr(i, 2), 16));
    return isMostlyText(bin) ? bytesToText(bin) : null;
  }
  function tryBinary(s) {
    const t = s.trim();
    if (!/^([01]{8}[\s,]*)+$/.test(t)) return null;
    const bin = t.match(/[01]{8}/g).map(b => String.fromCharCode(parseInt(b, 2))).join('');
    return isMostlyText(bin) ? bytesToText(bin) : null;
  }
  function tryDecimalList(s) {
    const t = s.trim();
    if (!/^\{?\s*(\d{1,3}\s*[,;]\s*){7,}\d{1,3}\s*\}?$/.test(t)) return null;
    const nums = t.match(/\d+/g).map(Number);
    if (nums.some(x => x > 255)) return null;
    const bin = String.fromCharCode(...nums);
    return isMostlyText(bin) ? bytesToText(bin) : null;
  }
  function tryUrl(s) { if (!/%[0-9A-Fa-f]{2}/.test(s)) return null; try { return decodeURIComponent(s); } catch (e) { return null; } }
  function rot13(s) { return s.replace(/[A-Za-z]/g, c => String.fromCharCode((c <= 'Z' ? 90 : 122) >= (c = c.charCodeAt(0) + 13) ? c : c - 26)); }
  function looksLikeLua(s) { return /\b(local|function|end|then|game|print|return|loadstring)\b/.test(s) && isMostlyText(s); }

  // لو كان النص كله blob (ليس Lua) جرّب فكه بعدة طرق
  function decodeBlob(s) {
    const steps = [];
    let cur = s;
    for (let k = 0; k < 6; k++) {
      let nxt = null, how = '';
      if ((nxt = tryDecimalList(cur))) how = 'قائمة أرقام';
      else if ((nxt = tryBinary(cur))) how = 'Binary';
      else if ((nxt = tryHex(cur))) how = 'Hex';
      else if ((nxt = tryUrl(cur))) how = 'URL';
      else if ((nxt = tryBase64(cur))) how = 'Base64';
      if (nxt === null || nxt === cur) break;
      steps.push(how); cur = nxt;
      if (looksLikeLua(cur)) break;
    }
    return { text: cur, steps };
  }

  // ================= Safe beautifier =================
  const BINOPS = new Set(['+', '-', '*', '/', '//', '%', '^', '..', '==', '~=', '<', '>', '<=', '>=', '=', '+=', '-=', '*=', '/=', '%=', '^=', '..=', '//=', '->', '&', '|', '~']);

  function beautify(src, opts) {
    opts = opts || {};
    const indentUnit = opts.indent || '    ';
    const toks = tokenize(src);
    if (!toks.length) return src;
    const lines = [];
    let cur = '';
    let depth = 0;
    let prev = null;      // previous significant token
    const stack = [];     // block stack entries: 'block' | 'brace' | 'paren' | 'fparen'
    let lineDepth = 0;
    let pendingFuncParams = 0; // number of '(' after function that are param lists
    let afterFunction = false;
    let braceLineLen = 0;
    const MAXLINE = opts.maxLine || 110;

    const flush = () => {
      if (cur.trim() !== '' || cur === '') { /* push even empty? only non-empty */ }
      if (cur !== '') lines.push(indentUnit.repeat(Math.max(0, lineDepth)) + cur);
      cur = '';
    };
    const newline = (d) => { flush(); lineDepth = d; };
    const inBrace = () => stack.length && stack[stack.length - 1] === 'brace';
    const inParen = () => stack.some(x => x === 'paren' || x === 'fparen');

    for (let idx = 0; idx < toks.length; idx++) {
      const t = toks[idx];
      const v = t.v;

      if (t.t === 'comment') {
        if (cur !== '' && !t.v.startsWith('--[')) { cur += ' ' + v; flush(); lineDepth = depth; }
        else { if (cur !== '') newline(depth); cur = v; if (v.startsWith('--') && !/^--\[=*\[/.test(v)) newline(depth); else { cur = v; } }
        continue;
      }

      // dedent keywords
      let preNewline = false, preDepth = depth;
      if (t.t === 'kw' && (v === 'end' || v === 'until')) {
        const top = stack.length ? stack[stack.length - 1] : null;
        if (top === 'block' || top === 'repeat') { stack.pop(); depth = Math.max(0, depth - 1); }
        preNewline = true; preDepth = depth;
      } else if (t.t === 'kw' && (v === 'else' || v === 'elseif')) {
        preNewline = true; preDepth = Math.max(0, depth - 1);
      } else if (t.t === 'op' && v === '}') {
        // handled below
      }

      // statement-start detection (newline before)
      const stmtStart = (() => {
        if (!prev) return false;
        if (inParen() || inBrace()) {
          // inside a function body that lives inside parens/braces: statements still need breaks.
          // we only break when we are directly inside a block (top of stack is block/repeat)
          const top = stack[stack.length - 1];
          if (top !== 'block' && top !== 'repeat') return false;
        }
        if (t.t === 'kw' && ['local', 'if', 'for', 'while', 'repeat', 'return', 'break', 'goto', 'do'].includes(v)) {
          // 'do' directly after while/for header is consumed; handled: do counts as stmt start only if prev is operand-end
          if (v === 'do' && !isOperandEnd(prev) && !(prev.t === 'op' && prev.v === ';')) return false;
          if (v === 'do') return false; // 'do' after header stays on same line; standalone 'do' rare
          return true;
        }
        if (t.t === 'kw' && v === 'function') return isOperandEnd(prev) || (prev.t === 'op' && prev.v === ';');
        if (t.t === 'name' || (t.t === 'op' && v === ';' === false && false)) {
          if (isOperandEnd(prev)) return true;
          if (prev.t === 'op' && prev.v === ';') return true;
          if (prev.t === 'kw' && ['then', 'else', 'do', 'repeat'].includes(prev.v)) return true;
          return false;
        }
        if (t.t === 'op' && v === '(' && prev.t === 'op' && prev.v === ';') return true;
        return false;
      })();

      if (preNewline) { newline(preDepth); }
      else if (stmtStart) { newline(depth); }
      else if (prev && prev.t === 'kw' && ['then', 'else', 'do', 'repeat'].includes(prev.v) && stack.length && (stack[stack.length - 1] === 'block' || stack[stack.length - 1] === 'repeat')) {
        newline(depth);
      } else if (prev && prev.t === 'op' && prev.v === ';' && !inBrace() && !inParen()) {
        newline(depth);
      } else if (prev && prev.t === 'op' && prev.v === ')' && prev.fparen) {
        // after function parameter list: body starts on new line
        newline(depth);
      }

      if (cur === '' && lineDepth !== depth && !preNewline) lineDepth = depth;

      // spacing
      let sp = '';
      if (cur !== '' && prev) {
        const a = prev, b = t;
        const aWord = a.t === 'name' || a.t === 'kw' || a.t === 'number' || a.t === 'string';
        const bWord = b.t === 'name' || b.t === 'kw' || b.t === 'number' || b.t === 'string';
        // unary context
        const prevOperandEnd = isOperandEnd(a);
        const unaryA = a.t === 'op' && (a.v === '-' || a.v === '#' || a.v === '~') && a.unary;
        if (b.t === 'op' && (b.v === ',' || b.v === ';' || b.v === ')' || b.v === ']' || b.v === '.' || b.v === ':' || b.v === '}' && false)) sp = '';
        else if (a.t === 'op' && (a.v === '(' || a.v === '[' || a.v === '.' || a.v === ':' || a.v === '#')) sp = '';
        else if (unaryA) sp = '';
        else if (a.t === 'op' && a.v === '{') sp = (b.t === 'op' && b.v === '}') ? '' : ' ';
        else if (b.t === 'op' && b.v === '}') sp = (a.t === 'op' && a.v === '{') ? '' : ' ';
        else if (b.t === 'op' && b.v === '(' ) sp = (prevOperandEnd && !(a.t === 'kw' && a.v === 'end') && a.t !== 'kw' || a.t === 'op' && (a.v === ')' || a.v === ']' || a.v === '}')) ? '' : (a.t === 'kw' ? ' ' : (BINOPS.has(a.v) || a.v === ',' ? ' ' : ''));
        else if (b.t === 'op' && b.v === '[') sp = (prevOperandEnd && a.t !== 'kw') ? '' : ' ';
        else if (b.t === 'string' && a.t === 'name' && false) sp = '';
        else if (b.t === 'op' && b.v === '{' && (a.t === 'name' || a.t === 'op' && (a.v === ')' || a.v === ']')) && false) sp = '';
        else if (aWord && bWord) sp = ' ';
        else if (a.t === 'op' && a.v === ',') sp = ' ';
        else if (BINOPS.has(a.v) && a.t === 'op' || b.t === 'op' && BINOPS.has(b.v) && !b.unary) sp = ' ';
        else if (a.t === 'op' && (a.v === ')' || a.v === ']' || a.v === '}') && bWord) sp = ' ';
        else if (aWord && b.t === 'op' && b.v === '{') sp = ' ';
        else sp = '';
        // two words/numbers must never fuse
        if (!sp && /[A-Za-z0-9_]$/.test(a.v) && /^[A-Za-z0-9_]/.test(b.v)) sp = ' ';
        if (!sp && /^[-]$/.test(a.v) && /^-/.test(b.v)) sp = ' ';
      }
      // mark unary ops
      if (t.t === 'op' && (v === '-' || v === '#' || v === '~' || v === '+')) {
        t.unary = !isOperandEnd(prev);
      }

      // long-line wrapping inside tables/arg lists
      if (cur !== '' && (inBrace()) && prev && prev.t === 'op' && prev.v === ',' && (cur.length + v.length) > MAXLINE) {
        const bd = depth + stack.filter(x => x === 'brace').length;
        flush(); lineDepth = bd; sp = '';
      }

      cur += sp + v;

      // push/pop structure
      if (t.t === 'kw') {
        if (v === 'function') { stack.push('block'); depth++; afterFunction = true; pendingFuncParams++; }
        else if (v === 'do') {
          // 'do' of while/for → block; standalone do → block
          stack.push('block'); depth++;
        }
        else if (v === 'then') {
          // 'then' of if: opener was 'if'. we push on 'if' to keep elseif/else aligned
        }
        else if (v === 'if') { stack.push('block'); depth++; }
        else if (v === 'repeat') { stack.push('repeat'); depth++; }
      } else if (t.t === 'op') {
        if (v === '(') {
          if (afterFunction || (prev && prev.t === 'kw' && prev.v === 'function')) { stack.push('fparen'); }
          else stack.push('paren');
          afterFunction = false;
        } else if (v === ')') {
          const top = stack.pop();
          if (top === 'fparen') t.fparen = true;
        } else if (v === '{') { stack.push('brace'); }
        else if (v === '}') { if (stack.length && stack[stack.length - 1] === 'brace') stack.pop(); }
        else if (v === '[' ) { stack.push('paren'); }
        else if (v === ']') { if (stack.length && stack[stack.length - 1] === 'paren') stack.pop(); }
      }
      if (t.t === 'name' && afterFunction && false) afterFunction = false;
      // 'for'/'while' consumed 'do' as block; the 'if' pushed block; 'then' nothing. But "elseif" must not push.

      prev = t;
    }
    flush();
    // safety: same token stream?
    const out = lines.join('\n');
    const a = tokenize(src).filter(x => x.t !== 'comment').map(x => x.t + '\u0001' + (x.t === 'string' ? x.val : x.v));
    const b = tokenize(out).filter(x => x.t !== 'comment').map(x => x.t + '\u0001' + (x.t === 'string' ? x.val : x.v));
    if (a.length !== b.length || a.some((x, i) => x !== b[i])) return src; // لا نخرّب الكود
    return out;
  }

  // ================= Full pipeline =================
  async function deobfuscate(src, opts) {
    opts = opts || {};
    const report = { steps: [], signatures: [], indicators: null, warnings: [] };
    let cur = src;
    const det = detect(src);
    report.signatures = det.sigs.map(s => s.name);
    report.stats = det.stats;
    const isVM = det.sigs.some(s => s.kind === 'vm') || det.stats.vmLike;

    // 0) blob (not Lua)?
    if (!looksLikeLua(src) || /^[A-Za-z0-9+/=\s]+$/.test(src.trim())) {
      const b = decodeBlob(src);
      if (b.steps.length) { cur = b.text; report.steps.push('فك blob: ' + b.steps.join(' → ')); }
    }

    // 1) static
    const st = staticDeobfuscate(cur, opts);
    if (st.code !== cur) { cur = st.code; report.steps.push(...st.log); }

    // 2) dynamic (loadstring capture) — يتكرر طالما ظهرت طبقات جديدة
    if (opts.dynamic !== false && (isVM || det.stats.usesLoadstring || det.sigs.length)) {
      let layers = 0;
      for (let k = 0; k < 6; k++) {
        const dyn = await dynamicUnwrap(cur, opts);
        if (dyn.urls && dyn.urls.length) report.steps.push('روابط HttpGet عند التشغيل: ' + dyn.urls.length);
        report.dynamicUrls = (report.dynamicUrls || []).concat(dyn.urls || []);
        if (!dyn.captured.length) {
          if (k === 0) {
            report.steps.push(isVM
              ? 'السكربت VM مُشفّر ولا يستدعي loadstring؛ لم أستطع استعادة المصدر الأصلي. استخرجت سلوكه (روابط/استدعاءات) بدلاً من ذلك.'
              : 'لا توجد طبقات loadstring إضافية.');
          }
          break;
        }
        // خذ أكبر payload يحتوي كود Lua صالحاً
        const cands = dyn.captured.filter(c => c.length > 20).sort((a, b) => b.length - a.length);
        let picked = null;
        for (const c of cands) { try { global.IBLuau.parse(c); picked = c; break; } catch (e) { /* ليس Lua */ } }
        if (!picked || picked === cur) break;
        cur = picked; layers++;
        report.steps.push(`طبقة #${layers}: تم التقاط الكود المفكوك (${picked.length} حرف)`);
        const st2 = staticDeobfuscate(cur, opts);
        if (st2.code !== cur) { cur = st2.code; report.steps.push(...st2.log); }
      }
    }

    // 3) beautify
    if (opts.beautify !== false) {
      const b = beautify(cur);
      if (b !== cur) { cur = b; report.steps.push('تنسيق آمن للكود'); }
    }
    report.indicators = extractIndicators(cur + '\n' + (report.dynamicUrls || []).join('\n'));
    if (report.indicators.webhooks.length) report.warnings.push('⚠ يحتوي رابط Discord Webhook (قد يُرسل بيانات): ' + report.indicators.webhooks.length);
    return { code: cur, report };
  }

  global.IBDeob = { tokenize, detect, staticDeobfuscate, dynamicUnwrap, deobfuscate, beautify, decodeBlob, extractIndicators, SIGNATURES };
})(typeof window !== 'undefined' ? window : globalThis);
