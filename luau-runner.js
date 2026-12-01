/* IB Luau Runner V10
 * مفسّر Luau متقدم يعمل داخل المتصفح بدون eval ودون الوصول إلى window أو fetch.
 * يدعم: pcall/xpcall/error/assert, coroutine, metatables, varargs (...), select, unpack,
 * string/table/math/os/bit32, require, loadstring, Type Checking, String Interpolation,
 * Vector3, Vector2, CFrame, Ray, Rect, NumberRange, NumberSequence, ColorSequence,
 * CoreGui, TweenService, UserInputService, RunService, HttpService (مقيد), MarketplaceService,
 * Connect / MouseButton1Click / Activated / InputBegan / InputEnded / Changed / ChildAdded / AncestryChanged,
 * UIStroke, UIGradient, UIPadding, UIListLayout, UIGridLayout, UIScale, ViewportFrame, CanvasGroup,
 * TextBox التفاعلي، واللمس والسحب على الجوال.
 */
(function (global) {
  'use strict';

  class LuaError extends Error {
    constructor(msg, line, raw) {
      const m = line ? ('سطر ' + line + ': ' + msg) : String(msg);
      super(m);
      this.name = 'LuaError';
      this.line = line || 0;
      this.raw = raw !== undefined ? raw : m;
    }
  }

  class YieldSignal {
    constructor(type, payload) {
      this.type = type; // 'coroutine' | 'wait'
      this.payload = payload;
    }
  }

  // ================= Lexer =================
  const KW = new Set([
    'and', 'break', 'do', 'else', 'elseif', 'end', 'false', 'for', 'function', 'if', 'in',
    'local', 'nil', 'not', 'or', 'repeat', 'return', 'then', 'true', 'until', 'while'
  ]);
  const OPS = ['...', '..=', '..', '::', '->', '==', '~=', '<=', '>=', '//', '+=', '-=', '*=', '/=', '%='];
  const SINGLE = '+-*/%^#<>=(){}[];:,.?|&';

  function lex(src) {
    const toks = [];
    let i = 0, line = 1;
    const n = src.length;
    const fail = m => { throw new LuaError(m, line); };

    function readEscape(idx) {
      const ch = src[idx];
      const map = { a: '\x07', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\', '"': '"', "'": "'", '`': '`', '{': '{', '}': '}' };
      if (ch in map) return [map[ch], idx + 1];
      if (ch === 'x' && /^[0-9a-fA-F]{2}/.test(src.slice(idx + 1, idx + 3))) {
        return [String.fromCharCode(parseInt(src.slice(idx + 1, idx + 3), 16)), idx + 3];
      }
      if (ch === 'u' && src[idx + 1] === '{') {
        const end = src.indexOf('}', idx + 2);
        if (end > idx + 2) {
          const cp = parseInt(src.slice(idx + 2, end), 16);
          if (!isNaN(cp)) return [String.fromCodePoint(cp), end + 1];
        }
      }
      if (/[0-9]/.test(ch)) {
        const m = /^[0-9]{1,3}/.exec(src.slice(idx, idx + 3));
        return [String.fromCharCode(Number(m[0]) & 255), idx + m[0].length];
      }
      if (ch === '\n') { line++; return ['\n', idx + 1]; }
      if (ch === '\r') {
        if (src[idx + 1] === '\n') { line++; return ['\n', idx + 2]; }
        line++; return ['\n', idx + 1];
      }
      return [ch ?? '', idx + 1];
    }

    while (i < n) {
      const c = src[i];
      if (c === '\n') { line++; i++; continue; }
      if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }

      // Comments
      if (src.startsWith('--', i)) {
        const m = /^--\[(=*)\[/.exec(src.slice(i, i + 64));
        if (m) {
          const close = ']' + m[1] + ']';
          const j = src.indexOf(close, i + m[0].length);
          if (j < 0) fail('تعليق طويل غير مغلق');
          line += (src.slice(i, j).match(/\n/g) || []).length;
          i = j + close.length;
        } else {
          while (i < n && src[i] !== '\n') i++;
        }
        continue;
      }

      // Long strings [[...]] or [=[...]=]
      if (c === '[') {
        const lm = /^\[(=*)\[/.exec(src.slice(i, i + 64));
        if (lm) {
          const close = ']' + lm[1] + ']';
          let start = i + lm[0].length;
          if (src[start] === '\r' && src[start + 1] === '\n') { start += 2; line++; }
          else if (src[start] === '\n') { start++; line++; }
          const j = src.indexOf(close, start);
          if (j < 0) fail('نص طويل غير مغلق');
          const content = src.slice(start, j);
          line += (content.match(/\n/g) || []).length;
          toks.push({ t: 'str', v: content, line });
          i = j + close.length;
          continue;
        }
      }

      // Quoted strings
      if (c === '"' || c === "'") {
        let j = i + 1, s = '';
        while (j < n && src[j] !== c) {
          if (src[j] === '\n') fail('نص غير مغلق');
          if (src[j] === '\\') {
            const [ch, nj] = readEscape(j + 1);
            s += ch; j = nj;
          } else {
            s += src[j++];
          }
        }
        if (j >= n) fail('نص غير مغلق');
        toks.push({ t: 'str', v: s, line });
        i = j + 1;
        continue;
      }

      // Backtick string interpolation: `text {expr} text`
      if (c === '`') {
        const startLine = line;
        let j = i + 1;
        const parts = [];
        let buf = '';
        while (j < n && src[j] !== '`') {
          if (src[j] === '\n') { line++; buf += '\n'; j++; continue; }
          if (src[j] === '\\') {
            const [ch, nj] = readEscape(j + 1);
            buf += ch; j = nj; continue;
          }
          if (src[j] === '{') {
            if (buf.length) { parts.push({ kind: 'str', v: buf }); buf = ''; }
            j++;
            let depth = 1, exprSrc = '';
            while (j < n && depth > 0) {
              const ch = src[j];
              if (ch === '\n') line++;
              if (ch === '"' || ch === "'") {
                const q = ch; exprSrc += q; j++;
                while (j < n && src[j] !== q) {
                  if (src[j] === '\\') { exprSrc += src[j] + (src[j + 1] || ''); j += 2; }
                  else { exprSrc += src[j++]; }
                }
                if (j < n) { exprSrc += src[j++]; }
                continue;
              }
              if (ch === '{') depth++;
              else if (ch === '}') { depth--; if (depth === 0) { j++; break; } }
              exprSrc += ch;
              j++;
            }
            if (depth !== 0) fail('تعبير غير مغلق داخل النص المنسّق');
            parts.push({ kind: 'expr', toks: lex(exprSrc) });
            continue;
          }
          buf += src[j++];
        }
        if (j >= n) fail('نص منسّق (`) غير مغلق');
        if (buf.length || !parts.length) parts.push({ kind: 'str', v: buf });
        toks.push({ t: 'interp', parts, line: startLine });
        i = j + 1;
        continue;
      }

      // Numbers (hex, binary, underscores, floats)
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
        const m = /^(0[xX][0-9a-fA-F_]+|0[bB][01_]+|(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][+-]?\d[\d_]*)?)/.exec(src.slice(i, i + 100));
        const raw = m[0].replace(/_/g, '');
        const num = raw.startsWith('0b') || raw.startsWith('0B') ? parseInt(raw.slice(2), 2) : Number(raw);
        toks.push({ t: 'num', v: num, line });
        i += m[0].length;
        continue;
      }

      // Identifiers & keywords
      const w = /^[A-Za-z_]\w*/.exec(src.slice(i, i + 256));
      if (w) {
        const word = w[0];
        toks.push(KW.has(word) ? { t: word, v: word, line } : { t: 'name', v: word, line });
        i += word.length;
        continue;
      }

      const op = OPS.find(o => src.startsWith(o, i)) || (SINGLE.includes(c) ? c : null);
      if (!op) fail('رمز غير معروف: ' + c);
      toks.push({ t: 'op', v: op, line });
      i += op.length;
    }
    toks.push({ t: 'eof', v: '<eof>', line });
    return toks;
  }

  // ================= Parser =================
  const BIN = {
    'or': [1, 1], 'and': [2, 2],
    '<': [3, 3], '>': [3, 3], '<=': [3, 3], '>=': [3, 3], '~=': [3, 3], '==': [3, 3],
    '..': [5, 4], '+': [6, 6], '-': [6, 6],
    '*': [7, 7], '/': [7, 7], '//': [7, 7], '%': [7, 7],
    '^': [10, 9]
  };

  function parseTokens(T) {
    let p = 0;
    const at = v => { const t = T[p]; return t.t === v || (t.t === 'op' && t.v === v); };
    const eat = v => { if (at(v)) { p++; return true; } return false; };
    const expect = v => { if (!eat(v)) throw new LuaError("متوقع '" + v + "'", T[p].line); };
    const name = () => {
      if (T[p].t !== 'name') throw new LuaError('متوقع اسم', T[p].line);
      return T[p++].v;
    };

    // Parse & validate Luau type annotations cleanly (supports unions, intersections, generics, tables, functions, typeof)
    function parseTypeAtom() {
      eat('...');
      if (at('nil') || at('true') || at('false') || T[p].t === 'str') { p++; return; }
      if (eat('(')) {
        if (!at(')')) {
          do {
            if (T[p].t === 'name' && T[p + 1]?.t === 'op' && T[p + 1].v === ':') { p += 2; }
            if (eat('...')) { parseTypeExpr(); break; }
            parseTypeExpr();
          } while (eat(','));
        }
        expect(')');
        if (eat('->')) parseTypeExpr();
        return;
      }
      if (eat('{')) {
        while (!at('}') && !at('eof')) {
          if (eat('[')) { parseTypeExpr(); expect(']'); expect(':'); parseTypeExpr(); }
          else if (T[p].t === 'name' && T[p + 1]?.t === 'op' && T[p + 1].v === ':') { p += 2; parseTypeExpr(); }
          else { parseTypeExpr(); }
          if (!eat(',') && !eat(';')) break;
        }
        expect('}');
        return;
      }
      if (T[p].t === 'name') {
        const nm = T[p++].v;
        if (nm === 'typeof' && eat('(')) {
          let d = 1;
          while (d > 0 && !at('eof')) {
            if (eat('(')) d++; else if (eat(')')) d--; else p++;
          }
          return;
        }
        while (eat('.')) name();
        if (eat('<')) {
          let d = 1;
          while (d > 0 && !at('eof')) {
            if (eat('<')) d++; else if (eat('>')) d--; else p++;
          }
        }
      }
    }

    function parseTypeExpr() {
      eat('|'); eat('&');
      parseTypeAtom();
      eat('?');
      while (at('|') || at('&')) { p++; parseTypeAtom(); eat('?'); }
      if (eat('->')) parseTypeExpr();
    }

    const skipType = () => { if (eat(':')) parseTypeExpr(); };
    const skipGenerics = () => {
      if (at('<')) {
        let d = 0;
        do {
          if (eat('<')) d++;
          else if (eat('>')) d--;
          else if (at('eof')) break;
          else p++;
        } while (d > 0);
      }
    };
    const ends = () => at('end') || at('else') || at('elseif') || at('until') || at('eof');

    function block() {
      const body = [];
      while (!ends()) {
        if (at('return')) {
          const line = T[p].line; p++;
          let exprs = [];
          if (!ends() && !at(';')) exprs = exprlist();
          eat(';');
          body.push({ k: 'return', exprs, line });
          break;
        }
        const s = stat();
        if (s) body.push(s);
      }
      return body;
    }

    function stat() {
      const line = T[p].line;
      if (eat(';')) return null;

      // Luau contextual: export type Foo = ... / type Foo = ...
      if ((T[p].t === 'name' && T[p].v === 'export' && T[p + 1]?.t === 'name' && T[p + 1].v === 'type') ||
          (T[p].t === 'name' && T[p].v === 'type' && T[p + 1]?.t === 'name' && (T[p + 2]?.v === '=' || T[p + 2]?.v === '<'))) {
        if (T[p].v === 'export') p++;
        p++; // 'type'
        name();
        skipGenerics();
        expect('=');
        parseTypeExpr();
        eat(';');
        return null;
      }

      // Luau contextual: continue
      if (T[p].t === 'name' && T[p].v === 'continue') {
        const nxt = T[p + 1];
        if (!nxt || (nxt.v !== '=' && nxt.v !== '(' && nxt.v !== '.' && nxt.v !== ':' && nxt.v !== '[' && nxt.v !== ',')) {
          p++;
          return { k: 'continue', line };
        }
      }

      if (eat('if')) {
        const clauses = [];
        const c = expr(); expect('then'); clauses.push({ cond: c, body: block() });
        let els = null;
        for (;;) {
          if (eat('elseif')) { const c2 = expr(); expect('then'); clauses.push({ cond: c2, body: block() }); }
          else if (eat('else')) { els = block(); expect('end'); break; }
          else { expect('end'); break; }
        }
        return { k: 'if', clauses, els, line };
      }
      if (eat('while')) { const cond = expr(); expect('do'); const body = block(); expect('end'); return { k: 'while', cond, body, line }; }
      if (eat('do')) { const body = block(); expect('end'); return { k: 'do', body, line }; }
      if (eat('repeat')) { const body = block(); expect('until'); const cond = expr(); return { k: 'repeat', body, cond, line }; }
      if (eat('for')) {
        const n1 = name(); skipType();
        if (eat('=')) {
          const start = expr(); expect(','); const stop = expr();
          let step = null; if (eat(',')) step = expr();
          expect('do'); const body = block(); expect('end');
          return { k: 'fornum', name: n1, start, stop, step, body, line };
        }
        const names = [n1];
        while (eat(',')) { names.push(name()); skipType(); }
        expect('in'); const exprs = exprlist(); expect('do');
        const body = block(); expect('end');
        return { k: 'forin', names, exprs, body, line };
      }
      if (eat('function')) {
        let fname = name();
        let target = { k: 'var', name: fname, line };
        let isMethod = false;
        while (at('.') || at(':')) {
          const sep = T[p].v; p++;
          const key = name();
          fname += sep + key;
          target = { k: 'index', obj: target, key: { k: 'const', v: key }, line };
          if (sep === ':') { isMethod = true; break; }
        }
        const f = funcBody(isMethod, fname);
        return { k: 'assign', targets: [target], exprs: [f], line };
      }
      if (eat('local')) {
        if (eat('function')) {
          const nm = name();
          return { k: 'localfn', name: nm, f: funcBody(false, nm), line };
        }
        const names = [];
        do { names.push(name()); skipType(); } while (eat(','));
        let exprs = [];
        if (eat('=')) exprs = exprlist();
        return { k: 'local', names, exprs, line };
      }
      if (eat('break')) return { k: 'break', line };

      const e = suffixed();
      if (at('=') || at(',')) {
        const targets = [e];
        while (eat(',')) targets.push(suffixed());
        expect('=');
        const exprs = exprlist();
        for (const t of targets) if (t.k !== 'var' && t.k !== 'index') throw new LuaError('هدف إسناد غير صالح', line);
        return { k: 'assign', targets, exprs, line };
      }
      const c = T[p];
      if (c.t === 'op' && ['+=', '-=', '*=', '/=', '%=', '..='].includes(c.v)) {
        p++;
        const op = c.v === '..=' ? '..' : c.v[0];
        return { k: 'compound', target: e, op, rhs: expr(), line };
      }
      if (e.k !== 'call' && e.k !== 'mcall') throw new LuaError('تعبير غير صالح كجملة', line);
      return { k: 'exprstat', e, line };
    }

    function funcBody(isMethod, fname) {
      const line = T[p].line;
      skipGenerics();
      expect('(');
      const params = isMethod ? ['self'] : [];
      let hasVararg = false;
      if (!at(')')) {
        do {
          if (eat('...')) {
            skipType();
            hasVararg = true;
            break;
          }
          params.push(name());
          skipType();
        } while (eat(','));
      }
      expect(')');
      if (at(':')) { p++; parseTypeExpr(); }
      const body = block();
      expect('end');
      return { k: 'func', params, hasVararg, body, line, name: fname || 'anonymous' };
    }

    function exprlist() {
      const list = [expr()];
      while (eat(',')) list.push(expr());
      return list;
    }

    function expr(limit = 0) {
      let left;
      const t = T[p];
      if (t.t === 'not' || (t.t === 'op' && (t.v === '-' || t.v === '#'))) {
        p++;
        left = { k: 'un', op: t.t === 'not' ? 'not' : t.v, e: expr(8), line: t.line };
      } else {
        left = simple();
      }
      // Luau type assertion: expr :: Type
      while (at('::')) { p++; parseTypeExpr(); }

      for (;;) {
        const o = T[p];
        const key = (o.t === 'op' || o.t === 'and' || o.t === 'or') ? o.v : null;
        const pr = key && BIN[key];
        if (!pr || pr[0] <= limit) break;
        p++;
        const right = expr(pr[1]);
        left = { k: 'bin', op: key, a: left, b: right, line: o.line };
      }
      return left;
    }

    function simple() {
      const t = T[p], line = t.line;
      if (t.t === 'num' || t.t === 'str') { p++; return { k: 'const', v: t.v, line }; }
      if (t.t === 'interp') {
        p++;
        const parts = t.parts.map(pt => pt.kind === 'str'
          ? { kind: 'str', v: pt.v }
          : { kind: 'expr', e: parseSubExpr(pt.toks) });
        return { k: 'interp', parts, line };
      }
      if (t.t === 'nil') { p++; return { k: 'const', v: undefined, line }; }
      if (t.t === 'true') { p++; return { k: 'const', v: true, line }; }
      if (t.t === 'false') { p++; return { k: 'const', v: false, line }; }
      if (t.t === 'op' && t.v === '...') { p++; return { k: 'vararg', line }; }
      if (t.t === 'function') { p++; return funcBody(false, 'anonymous'); }
      if (t.t === 'if') {
        // Luau if-expression: if cond then a elseif c2 then b else c
        p++;
        const clauses = [];
        const c = expr(); expect('then'); clauses.push({ cond: c, val: expr() });
        while (eat('elseif')) {
          const c2 = expr(); expect('then'); clauses.push({ cond: c2, val: expr() });
        }
        expect('else');
        const els = expr();
        return { k: 'ifexpr', clauses, els, line };
      }
      if (at('{')) return tablecons();
      return suffixed();
    }

    function primary() {
      const t = T[p];
      if (t.t === 'name') { p++; return { k: 'var', name: t.v, line: t.line }; }
      if (eat('(')) { const e = expr(); expect(')'); return { k: 'paren', e, line: t.line }; }
      throw new LuaError('تعبير غير متوقع: ' + t.v, t.line);
    }

    function callArgs() {
      const t = T[p];
      if (t.t === 'str') { p++; return [{ k: 'const', v: t.v }]; }
      if (at('{')) return [tablecons()];
      expect('(');
      let args = [];
      if (!at(')')) args = exprlist();
      expect(')');
      return args;
    }

    function suffixed() {
      let e = primary();
      for (;;) {
        const line = T[p].line;
        if (eat('.')) e = { k: 'index', obj: e, key: { k: 'const', v: name() }, line };
        else if (eat('[')) { const key = expr(); expect(']'); e = { k: 'index', obj: e, key, line }; }
        else if (eat(':')) { const m = name(); e = { k: 'mcall', obj: e, name: m, args: callArgs(), line }; }
        else if (at('(') || at('str') || at('{')) e = { k: 'call', fn: e, args: callArgs(), line };
        else return e;
      }
    }

    function tablecons() {
      const line = T[p].line;
      expect('{');
      const items = [];
      while (!at('}')) {
        if (eat('[')) { const k = expr(); expect(']'); expect('='); items.push({ kind: 'kv', k, v: expr() }); }
        else if (T[p].t === 'name' && T[p + 1]?.t === 'op' && T[p + 1].v === '=') {
          const k = name(); p++;
          items.push({ kind: 'kv', k: { k: 'const', v: k }, v: expr() });
        } else items.push({ kind: 'pos', v: expr() });
        if (!eat(',') && !eat(';')) break;
      }
      expect('}');
      return { k: 'table', items, line };
    }

    function parseSubExpr(subToks) {
      const savedT = T, savedP = p;
      const ast = parseTokens(subToks);
      // parseTokens parses a block; for expression we want single expr
      void savedT; void savedP;
      return ast;
    }

    // Special mode if called for sub-expression:
    if (T._exprOnly) {
      const e = expr();
      if (!at('eof')) throw new LuaError('تعبير غير مكتمل', T[p].line);
      return e;
    }

    const ast = block();
    if (!at('eof')) throw new LuaError('نهاية غير متوقعة: ' + T[p].v, T[p].line);
    return ast;
  }

  function parse(src) {
    const T = lex(src);
    // Patch interp expressions cleanly
    function fixInterp(toks) {
      for (const tk of toks) {
        if (tk.t === 'interp') {
          for (const pt of tk.parts) {
            if (pt.kind === 'expr') {
              pt.toks._exprOnly = true;
              fixInterp(pt.toks);
            }
          }
        }
      }
    }
    fixInterp(T);
    // Custom parseSubExpr via _exprOnly flag
    return parseTokens(T);
  }

  // Override parseTokens's sub-expr handling cleanly:
  // Actually let's make parseTokens check T._exprOnly directly (already in place above!).

  // ================= Runtime values =================
  class Env {
    constructor(p, varargs) {
      this.v = new Map();
      this.p = p;
      this.varargs = varargs || [];
    }
  }

  class LTable {
    constructor() {
      this.h = new Map();
      this.mt = null;
    }
    len() {
      let n = 0;
      while (this.h.has(n + 1)) n++;
      return n;
    }
  }

  class LFunc {
    constructor(node, env) {
      this.node = node;
      this.env = env;
    }
  }

  class LCoroutine {
    constructor(fn, runtimeCall) {
      this.fn = fn;
      this.status = 'suspended'; // suspended | running | normal | dead
      this.gen = null;
      this.runtimeCall = runtimeCall;
    }
  }

  class V {
    constructor(type, f) {
      this.type = type;
      Object.assign(this, f);
    }
  }

  const UD = (sx, ox, sy, oy) => new V('UDim2', { sx, ox, sy, oy, X: new V('UDim', { sx, ox, Scale: sx, Offset: ox }), Y: new V('UDim', { sx: sy, ox: oy, Scale: sy, Offset: oy }) });
  const RGB = (r, g, b) => new V('Color3', { r: Math.round(r), g: Math.round(g), b: Math.round(b), R: r / 255, G: g / 255, B: b / 255 });
  const V2 = (x, y) => new V('Vector2', { x, y, X: x, Y: y, Magnitude: Math.hypot(x, y) });
  const V3 = (x, y, z) => {
    const mag = Math.hypot(x, y, z);
    return new V('Vector3', { x, y, z, X: x, Y: y, Z: z, Magnitude: mag });
  };

  function makeCFrame(m) {
    // m is 12-element [x, y, z, r00, r01, r02, r10, r11, r12, r20, r21, r22]
    const [x, y, z, r00, r01, r02, r10, r11, r12, r20, r21, r22] = m;
    return new V('CFrame', {
      m,
      X: x, Y: y, Z: z,
      Position: V3(x, y, z),
      p: V3(x, y, z),
      LookVector: V3(-r02, -r12, -r22),
      RightVector: V3(r00, r10, r20),
      UpVector: V3(r01, r11, r21)
    });
  }

  function defaults(cls) {
    const d = {
      Name: cls, ClassName: cls, Visible: true,
      Position: UD(0, 0, 0, 0), Size: UD(0, 100, 0, 100),
      AnchorPoint: V2(0, 0), Rotation: 0, ClipsDescendants: false, AutomaticSize: 'None',
      BackgroundColor3: RGB(163, 162, 165), BackgroundTransparency: 0,
      BorderSizePixel: 1, BorderColor3: RGB(27, 42, 53),
      ZIndex: 1, LayoutOrder: 0, Active: false, Selectable: false
    };
    if (/^(TextLabel|TextButton|TextBox)$/.test(cls) || /^Image(Label|Button)$/.test(cls)) {
      Object.assign(d, {
        Text: '', TextColor3: RGB(0, 0, 0), TextTransparency: 0, TextSize: 14, Font: 'SourceSans',
        TextXAlignment: 'Center', TextYAlignment: 'Center', TextWrapped: false, TextScaled: false, RichText: false
      });
    }
    if (cls === 'TextBox') { d.PlaceholderText = ''; d.PlaceholderColor3 = RGB(178, 178, 178); d.ClearTextOnFocus = true; }
    if (/^Image(Label|Button)$/.test(cls)) { d.Image = ''; d.ImageColor3 = RGB(255, 255, 255); d.ImageTransparency = 0; }
    if (cls === 'ScrollingFrame') { d.CanvasSize = UD(0, 0, 0, 0); d.ScrollBarThickness = 8; d.ScrollingEnabled = true; }
    if (cls === 'CanvasGroup') { d.GroupTransparency = 0; d.GroupColor3 = RGB(255, 255, 255); }
    if (cls === 'UICorner') d.CornerRadius = new V('UDim', { sx: 0, ox: 0, Scale: 0, Offset: 0 });
    if (cls === 'UIStroke') { d.Thickness = 1; d.Color = RGB(0, 0, 0); d.Transparency = 0; d.ApplyStrokeMode = 'Contextual'; }
    if (cls === 'UIGradient') { d.Color = new V('ColorSequence', { keypoints: [{ t: 0, c: RGB(255, 255, 255) }, { t: 1, c: RGB(255, 255, 255) }] }); d.Rotation = 0; d.Transparency = 0; d.Offset = V2(0, 0); }
    if (cls === 'UIPadding') { const z = new V('UDim', { sx: 0, ox: 0, Scale: 0, Offset: 0 }); d.PaddingTop = z; d.PaddingBottom = z; d.PaddingLeft = z; d.PaddingRight = z; }
    if (cls === 'UIListLayout') { d.FillDirection = 'Vertical'; d.Padding = new V('UDim', { sx: 0, ox: 0, Scale: 0, Offset: 0 }); d.HorizontalAlignment = 'Left'; d.VerticalAlignment = 'Top'; d.SortOrder = 'LayoutOrder'; }
    if (cls === 'UIGridLayout') { d.CellSize = UD(0, 100, 0, 100); d.CellPadding = UD(0, 5, 0, 5); d.FillDirection = 'Horizontal'; d.SortOrder = 'LayoutOrder'; }
    if (cls === 'UIScale') { d.Scale = 1; }
    if (cls === 'ScreenGui') { d.Enabled = true; d.ResetOnSpawn = true; d.DisplayOrder = 0; }
    return d;
  }

  class RBXSignal {
    constructor(rt, name) {
      this._rt = rt;
      this._name = name || 'Signal';
      this._conns = [];
    }
    Connect(fn) {
      const conn = { Connected: true, _fn: fn, Disconnect: () => { conn.Connected = false; this._conns = this._conns.filter(c => c !== conn); } };
      conn.disconnect = conn.Disconnect;
      this._conns.push(conn);
      return conn;
    }
    Once(fn) {
      let conn;
      conn = this.Connect((...args) => {
        conn.Disconnect();
        return this._rt.invokeCallback(fn, args);
      });
      return conn;
    }
    Fire(...args) {
      const list = this._conns.slice();
      for (const c of list) {
        if (c.Connected) this._rt.invokeCallback(c._fn, args);
      }
    }
  }

  class Inst {
    constructor(cls, rt) {
      this.cls = cls;
      this._rt = rt;
      this.props = Object.assign(Object.create(null), defaults(cls));
      this.kids = [];
      this.parent = null;
      this.attrs = new Map();
      this._signals = new Map();
      this._propSignals = new Map();
      this._dom = null;
      this._updateDom = null;
    }
    getSignal(name) {
      if (!this._signals.has(name)) this._signals.set(name, new RBXSignal(this._rt, name));
      return this._signals.get(name);
    }
    getPropSignal(prop) {
      if (!this._propSignals.has(prop)) this._propSignals.set(prop, new RBXSignal(this._rt, prop + 'Changed'));
      return this._propSignals.get(prop);
    }
  }

  // ================= Lua Pattern Matcher Helper =================
  function luaPatToJS(pat) {
    let out = '', i = 0;
    const classes = {
      a: '[A-Za-z]', c: '[\\x00-\\x1f\\x7f]', d: '[0-9]', l: '[a-z]',
      p: '[!-/:-@\\[-`{-~]', s: '[\\s]', u: '[A-Z]', w: '[A-Za-z0-9]', x: '[0-9A-Fa-f]',
      A: '[^A-Za-z]', D: '[^0-9]', L: '[^a-z]', S: '[^\\s]', U: '[^A-Z]', W: '[^A-Za-z0-9]'
    };
    while (i < pat.length) {
      const c = pat[i];
      if (c === '%' && i + 1 < pat.length) {
        const nx = pat[i + 1];
        out += classes[nx] || ('\\' + nx);
        i += 2;
      } else if (c === '\\') {
        out += '\\\\'; i++;
      } else {
        out += c; i++;
      }
    }
    return out;
  }

  // ================= Interpreter =================
  function createRuntime(out, sessionCtrl) {
    let steps = 0;
    const MAX_STEPS = 3e6;
    const tick = () => { if (++steps > MAX_STEPS) throw new LuaError('تجاوز الحد المسموح من الخطوات (ربما حلقة لا نهائية)'); };
    const G = new Env(null);
    let currentCoroutine = null;
    const activeTimers = new Set();
    const activeRafs = new Set();

    const truthy = v => v !== undefined && v !== null && v !== false;
    const tostr = v => {
      if (v === undefined || v === null) return 'nil';
      if (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') return String(v);
      if (v instanceof Inst) return String(v.props.Name);
      if (v instanceof LTable) {
        if (v.mt && v.mt.h.has('__tostring')) {
          const r = runSync(callGen(v.mt.h.get('__tostring'), [v], 0));
          return String(r[0] ?? '');
        }
        return 'table';
      }
      if (v instanceof V) {
        if (v.type === 'Vector3') return `${v.x}, ${v.y}, ${v.z}`;
        if (v.type === 'Vector2') return `${v.x}, ${v.y}`;
        if (v.type === 'Color3') return `${(v.r / 255).toFixed(2)}, ${(v.g / 255).toFixed(2)}, ${(v.b / 255).toFixed(2)}`;
        if (v.type === 'UDim2') return `{${v.sx}, ${v.ox}}, {${v.sy}, ${v.oy}}`;
        return v.type;
      }
      if (v instanceof LCoroutine) return 'thread';
      return 'function';
    };
    const tonum = (v, line) => {
      if (typeof v === 'number') return v;
      if (typeof v === 'string' && v.trim() !== '' && !isNaN(+v)) return +v;
      throw new LuaError('قيمة ليست رقماً: ' + tostr(v), line);
    };
    const findEnv = (env, name) => { for (let e = env; e; e = e.p) if (e.v.has(name)) return e; return null; };
    const mk = o => { const t = new LTable(); for (const k of Object.keys(o)) t.h.set(k, o[k]); return t; };
    const n = (v, d = 0) => (v === undefined ? d : tonum(v));

    const rtObj = {
      invokeCallback: (fn, args) => {
        if (sessionCtrl && sessionCtrl.aborted) return [];
        try {
          return runAsyncAware(callGen(fn, args || [], 0));
        } catch (e) {
          out.warn('خطأ في حدث: ' + (e instanceof LuaError ? e.message : e?.message));
          return [];
        }
      }
    };

    // ---- Instances & Services ----
    function reparent(o, par) {
      if (!(o instanceof Inst)) return;
      const oldParent = o.parent;
      if (oldParent) {
        oldParent.kids = oldParent.kids.filter(c => c !== o);
        if (oldParent._signals.has('ChildRemoved')) oldParent._signals.get('ChildRemoved').Fire(o);
      }
      o.parent = par instanceof Inst ? par : null;
      if (o.parent) {
        o.parent.kids.push(o);
        if (o.parent._signals.has('ChildAdded')) o.parent._signals.get('ChildAdded').Fire(o);
        if (o.parent._dom && typeof o._syncAttach === 'function') o._syncAttach();
      } else if (o._dom && o._dom.parentNode) {
        o._dom.remove();
      }
      if (o._signals.has('AncestryChanged')) o._signals.get('AncestryChanged').Fire(o, o.parent);
    }

    const services = {};
    const game = new Inst('DataModel', rtObj);
    game.props.PlaceId = 0;
    game.props.GameId = 0;
    game.props.JobId = 'ib-sandbox-v10';
    game.props.Loaded = game.getSignal('Loaded');
    game.props.IsLoaded = () => true;
    game.props.HttpGet = (_s, url) => new YieldSignal('http', String(url));
    game.props.HttpGetAsync = game.props.HttpGet;
    ['Players', 'ReplicatedStorage', 'RunService', 'Workspace', 'StarterGui', 'CoreGui',
     'TweenService', 'UserInputService', 'HttpService', 'MarketplaceService', 'Lighting', 'Debris', 'SoundService', 'GuiService', 'TextService'].forEach(name => {
      const s = new Inst(name, rtObj);
      services[name] = s;
      reparent(s, game);
    });

    const camera = new Inst('Camera', rtObj);
    camera.props.Name = 'Camera';
    camera.props.ViewportSize = V2((sessionCtrl && sessionCtrl.vw) || 600, (sessionCtrl && sessionCtrl.vh) || 300);
    camera.props.FieldOfView = 70;
    reparent(camera, services.Workspace);
    services.Workspace.props.CurrentCamera = camera;
    const player = new Inst('Player', rtObj);
    player.props.Name = 'LocalPlayer';
    player.props.DisplayName = 'Player';
    player.props.UserId = 1;
    const playerGui = new Inst('PlayerGui', rtObj);
    reparent(playerGui, player);
    services.Players.props.LocalPlayer = player;
    services.Players.props.PlayerAdded = services.Players.getSignal('PlayerAdded');
    services.Players.props.PlayerRemoving = services.Players.getSignal('PlayerRemoving');
    player.props.CharacterAdded = player.getSignal('CharacterAdded');
    player.props.CharacterRemoving = player.getSignal('CharacterRemoving');
    services.Players.props.GetPlayers = () => { const t = new LTable(); t.h.set(1, player); return t; };

    // CoreGui methods
    services.CoreGui.props.GetCore = () => undefined;
    services.CoreGui.props.SetCore = (_s, nm, data) => {
      if (nm === 'SendNotification' && data instanceof LTable) {
        out.log('🔔 [' + (data.h.get('Title') || 'Notice') + '] ' + (data.h.get('Text') || ''));
        if (out.notify) out.notify({ title: String(data.h.get('Title') || 'Notice'), text: String(data.h.get('Text') || ''), icon: data.h.get('Icon') ? String(data.h.get('Icon')) : '', duration: Number(data.h.get('Duration')) || 5 });
      }
      return [];
    };
    services.StarterGui.props.SetCore = services.CoreGui.props.SetCore;
    services.StarterGui.props.GetCore = () => undefined;
    services.StarterGui.props.SetCoreGuiEnabled = () => [];
    services.CoreGui.props.SetCoreGuiEnabled = () => [];

    // RunService signals & loop
    const rsHeartbeat = services.RunService.getSignal('Heartbeat');
    const rsRenderStepped = services.RunService.getSignal('RenderStepped');
    const rsStepped = services.RunService.getSignal('Stepped');
    services.RunService.props.Heartbeat = rsHeartbeat;
    services.RunService.props.RenderStepped = rsRenderStepped;
    services.RunService.props.Stepped = rsStepped;
    services.RunService.props.IsClient = () => true;
    services.RunService.props.IsServer = () => false;
    services.RunService.props.IsStudio = () => true;
    const renderBindings = new Map();
    services.RunService.props.BindToRenderStep = (_s, name, _prio, fn) => { renderBindings.set(name, fn); };
    services.RunService.props.UnbindFromRenderStep = (_s, name) => { renderBindings.delete(name); };

    // UserInputService
    const uis = services.UserInputService;
    uis.props.InputBegan = uis.getSignal('InputBegan');
    uis.props.InputEnded = uis.getSignal('InputEnded');
    uis.props.InputChanged = uis.getSignal('InputChanged');
    uis.props.TouchTap = uis.getSignal('TouchTap');
    uis.props.TouchStarted = uis.getSignal('TouchStarted');
    uis.props.TouchMoved = uis.getSignal('TouchMoved');
    uis.props.TouchEnded = uis.getSignal('TouchEnded');
    uis.props.TouchEnabled = true;
    uis.props.KeyboardEnabled = true;
    uis.props.MouseEnabled = true;
    const pressedKeys = new Set();
    let mousePos = V2(0, 0);
    uis.props.IsKeyDown = (_s, key) => pressedKeys.has(String(key));
    uis.props.GetMouseLocation = () => mousePos;

    // TweenService
    services.TweenService.props.Create = (_s, inst, info, propsTbl) => {
      const dur = Math.max(0.01, info?.Time ?? info?.time ?? 0.5);
      const completed = new RBXSignal(rtObj, 'Completed');
      let cancelled = false, rafId = 0;
      const tw = new Inst('Tween', rtObj);
      tw.props.Completed = completed;
      tw.props.PlaybackState = 'Begin';
      tw.props.Play = () => {
        if (!(inst instanceof Inst) || !(propsTbl instanceof LTable)) return;
        cancelled = false;
        tw.props.PlaybackState = 'Playing';
        const startVals = {};
        const targets = {};
        for (const [k, v] of propsTbl.h.entries()) {
          startVals[k] = inst.props[k];
          targets[k] = v;
        }
        const t0 = performance.now();
        const stepTween = now => {
          if (cancelled || (sessionCtrl && sessionCtrl.aborted)) return;
          const alpha = Math.min(1, (now - t0) / (dur * 1000));
          const ease = alpha < 0.5 ? 2 * alpha * alpha : 1 - Math.pow(-2 * alpha + 2, 2) / 2;
          for (const k of Object.keys(targets)) {
            const a = startVals[k], b = targets[k];
            if (typeof a === 'number' && typeof b === 'number') {
              inst.props[k] = a + (b - a) * ease;
            } else if (a instanceof V && b instanceof V && a.type === 'UDim2' && b.type === 'UDim2') {
              inst.props[k] = UD(
                a.sx + (b.sx - a.sx) * ease, a.ox + (b.ox - a.ox) * ease,
                a.sy + (b.sy - a.sy) * ease, a.oy + (b.oy - a.oy) * ease
              );
            } else if (a instanceof V && b instanceof V && a.type === 'Color3' && b.type === 'Color3') {
              inst.props[k] = RGB(
                a.r + (b.r - a.r) * ease, a.g + (b.g - a.g) * ease, a.b + (b.b - a.b) * ease
              );
            } else if (alpha >= 1) {
              inst.props[k] = b;
            }
          }
          if (inst._updateDom) inst._updateDom();
          else if (inst.parent && inst.parent._updateDom && /^UI/.test(inst.cls)) inst.parent._updateDom();
          if (alpha < 1) {
            rafId = requestAnimationFrame(stepTween);
            activeRafs.add(rafId);
          } else {
            tw.props.PlaybackState = 'Completed';
            completed.Fire('Completed');
          }
        };
        rafId = requestAnimationFrame(stepTween);
        activeRafs.add(rafId);
      };
      tw.props.Pause = () => { cancelled = true; cancelAnimationFrame(rafId); tw.props.PlaybackState = 'Paused'; };
      tw.props.Cancel = () => { cancelled = true; cancelAnimationFrame(rafId); tw.props.PlaybackState = 'Cancelled'; };
      return tw;
    };

    // HttpService (sandboxed)
    function jsToLua(v) {
      if (v === null || v === undefined) return undefined;
      if (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') return v;
      if (Array.isArray(v)) {
        const t = new LTable();
        v.forEach((x, i) => t.h.set(i + 1, jsToLua(x)));
        return t;
      }
      if (typeof v === 'object') {
        const t = new LTable();
        for (const k of Object.keys(v)) t.h.set(k, jsToLua(v[k]));
        return t;
      }
      return undefined;
    }
    function luaToJs(v) {
      if (v === undefined || v === null) return null;
      if (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') return v;
      if (v instanceof LTable) {
        const len = v.len();
        if (len > 0 && v.h.size === len) {
          const arr = [];
          for (let i = 1; i <= len; i++) arr.push(luaToJs(v.h.get(i)));
          return arr;
        }
        const obj = {};
        for (const [k, val] of v.h.entries()) obj[String(k)] = luaToJs(val);
        return obj;
      }
      return tostr(v);
    }
    services.HttpService.props.JSONEncode = (_s, v) => JSON.stringify(luaToJs(v));
    services.HttpService.props.JSONDecode = (_s, s) => jsToLua(JSON.parse(String(s)));
    services.HttpService.props.UrlEncode = (_s, s) => encodeURIComponent(String(s));
    services.HttpService.props.GenerateGUID = (_s, wrap = true) => {
      const g = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });
      return wrap ? `{${g}}` : g;
    };
    services.HttpService.props.GetAsync = (_s, url) => {
      out.log('[HttpService Sandbox] GetAsync: ' + url);
      return JSON.stringify({ simulated: true, url: String(url), status: 200 });
    };
    services.HttpService.props.PostAsync = (_s, url, data) => {
      out.log('[HttpService Sandbox] PostAsync: ' + url);
      return JSON.stringify({ simulated: true, url: String(url), received: String(data || '').slice(0, 120) });
    };
    services.HttpService.props.RequestAsync = (_s, req) => {
      const url = req instanceof LTable ? req.h.get('Url') : '';
      out.log('[HttpService Sandbox] RequestAsync: ' + url);
      return mk({ Success: true, StatusCode: 200, StatusMessage: 'OK (Simulated)', Body: '{"simulated":true}' });
    };

    // MarketplaceService (mock data)
    const mp = services.MarketplaceService;
    mp.props.PromptProductPurchaseFinished = mp.getSignal('PromptProductPurchaseFinished');
    mp.props.PromptGamePassPurchaseFinished = mp.getSignal('PromptGamePassPurchaseFinished');
    mp.props.GetProductInfo = (_s, id) => mk({
      Name: 'Demo Item #' + id, Description: 'عنصر تجريبي في المحاكي',
      PriceInRobux: 100, AssetId: Number(id) || 0, IsForSale: true
    });
    mp.props.UserOwnsGamePassAsync = () => true;
    mp.props.PlayerOwnsAsset = () => true;
    mp.props.PromptProductPurchase = (_s, plr, id) => {
      out.log('[MarketplaceService] طلب شراء تجريبي #' + id);
      mp.props.PromptProductPurchaseFinished.Fire(plr?.props?.UserId || 1, id, true);
    };
    mp.props.PromptGamePassPurchase = (_s, plr, id) => {
      out.log('[MarketplaceService] طلب شراء GamePass تجريبي #' + id);
      mp.props.PromptGamePassPurchaseFinished.Fire(plr, id, true);
    };

    // Debris
    services.Debris.props.AddItem = (_s, item, lifetime = 10) => {
      const ms = Math.max(0, Number(lifetime) * 1000);
      const tid = setTimeout(() => { activeTimers.delete(tid); if (item instanceof Inst) reparent(item, null); }, ms);
      activeTimers.add(tid);
    };

    const EVENT_NAMES = new Set([
      'Changed', 'ChildAdded', 'ChildRemoved', 'AncestryChanged',
      'MouseButton1Click', 'MouseButton1Down', 'MouseButton1Up', 'Activated',
      'MouseEnter', 'MouseLeave', 'FocusLost', 'Focused', 'InputBegan', 'InputEnded', 'InputChanged'
    ]);

    function cloneInst(src) {
      const c = new Inst(src.cls, rtObj);
      Object.assign(c.props, src.props);
      for (const [k, v] of src.attrs.entries()) c.attrs.set(k, v);
      for (const k of src.kids) reparent(cloneInst(k), c);
      return c;
    }

    const METHODS = Object.assign(Object.create(null), {
      Destroy: s => { reparent(s, null); },
      ClearAllChildren: s => { s.kids.slice().forEach(k => reparent(k, null)); },
      Clone: s => cloneInst(s),
      IsA: (s, cls) => {
        if (s.cls === cls) return true;
        if (cls === 'GuiObject' && /^(Frame|TextLabel|TextButton|TextBox|ImageLabel|ImageButton|ScrollingFrame|ViewportFrame|CanvasGroup)$/.test(s.cls)) return true;
        if (cls === 'GuiButton' && /^(TextButton|ImageButton)$/.test(s.cls)) return true;
        if (cls === 'BasePart' && /^(Part|MeshPart|WedgePart)$/.test(s.cls)) return true;
        if (cls === 'Instance') return true;
        return false;
      },
      FindFirstChild: (s, nm, rec) => {
        const direct = s.kids.find(c => c.props.Name === nm);
        if (direct || !rec) return direct;
        for (const k of s.kids) { const r = METHODS.FindFirstChild(k, nm, true); if (r) return r; }
        return undefined;
      },
      FindFirstChildOfClass: (s, cls) => s.kids.find(c => c.cls === cls),
      FindFirstChildWhichIsA: (s, cls) => s.kids.find(c => METHODS.IsA(c, cls)),
      FindFirstAncestor: (s, nm) => { let cur = s.parent; while (cur) { if (cur.props.Name === nm) return cur; cur = cur.parent; } return undefined; },
      FindFirstAncestorOfClass: (s, cls) => { let cur = s.parent; while (cur) { if (cur.cls === cls) return cur; cur = cur.parent; } return undefined; },
      WaitForChild: (s, nm) => s.kids.find(c => c.props.Name === nm),
      GetChildren: s => { const t = new LTable(); s.kids.forEach((c, i) => t.h.set(i + 1, c)); return t; },
      GetDescendants: s => {
        const t = new LTable(); let idx = 1;
        const walk = node => { for (const k of node.kids) { t.h.set(idx++, k); walk(k); } };
        walk(s); return t;
      },
      IsFocused: s => !!(s._dom && typeof document !== 'undefined' && document.activeElement && s._dom.contains(document.activeElement)),
      CaptureFocus: s => { const i = s._dom && s._dom.querySelector && s._dom.querySelector('input'); if (i) i.focus(); return []; },
      ReleaseFocus: s => { const i = s._dom && s._dom.querySelector && s._dom.querySelector('input'); if (i) i.blur(); return []; },
      GetAttribute: (s, k) => s.attrs.get(String(k)),
      SetAttribute: (s, k, v) => { s.attrs.set(String(k), v); },
      GetAttributes: s => { const t = new LTable(); for (const [k, v] of s.attrs.entries()) t.h.set(k, v); return t; },
      GetPropertyChangedSignal: (s, prop) => s.getPropSignal(String(prop)),
      GetService: (_s, nm) => {
        if (services[nm]) return services[nm];
        const s = new Inst(nm, rtObj);
        services[nm] = s;
        reparent(s, game);
        return s;
      }
    });

    const softSeen = new Map();
    function softWarn(kind, msg) {
      const n = (softSeen.get(msg) || 0) + 1;
      softSeen.set(msg, n);
      if (n === 1 && softSeen.size <= 25 && out && out.warn) out.warn(msg.replace(/^⚠ /, ''));
    }
    function index(o, k) {
      if (o instanceof LTable) {
        if (o.h.has(k)) return o.h.get(k);
        if (o.mt && o.mt.h.has('__index')) {
          const idx = o.mt.h.get('__index');
          if (typeof idx === 'function' || idx instanceof LFunc) {
            return runSync(callGen(idx, [o, k], 0))[0];
          }
          return index(idx, k);
        }
        return undefined;
      }
      if (o instanceof Inst) {
        if (k === 'Parent') return o.parent || undefined;
        if (EVENT_NAMES.has(k)) return o.getSignal(k);
        if (k in o.props) return o.props[k];
        if (k in METHODS) return METHODS[k];
        return o.kids.find(c => c.props.Name === k);
      }
      if (o instanceof RBXSignal) {
        if (k === 'Connect' || k === 'connect') return (_s, fn) => o.Connect(fn);
        if (k === 'Once') return (_s, fn) => o.Once(fn);
        if (k === 'Fire') return (_s, ...a) => o.Fire(...a);
        return undefined;
      }
      if (o instanceof V) {
        if (k in o) return o[k];
        if (o.type === 'Vector3') {
          if (k === 'Unit') { const m = o.Magnitude || 1; return V3(o.x / m, o.y / m, o.z / m); }
          if (k === 'Dot') return (_s, b) => o.x * b.x + o.y * b.y + o.z * b.z;
          if (k === 'Cross') return (_s, b) => V3(o.y * b.z - o.z * b.y, o.z * b.x - o.x * b.z, o.x * b.y - o.y * b.x);
          if (k === 'Lerp') return (_s, b, a) => V3(o.x + (b.x - o.x) * a, o.y + (b.y - o.y) * a, o.z + (b.z - o.z) * a);
        }
        if (o.type === 'Vector2') {
          if (k === 'Unit') { const m = o.Magnitude || 1; return V2(o.x / m, o.y / m); }
          if (k === 'Lerp') return (_s, b, a) => V2(o.x + (b.x - o.x) * a, o.y + (b.y - o.y) * a);
        }
        if (o.type === 'Color3') {
          if (k === 'Lerp') return (_s, b, a) => RGB(o.r + (b.r - o.r) * a, o.g + (b.g - o.g) * a, o.b + (b.b - o.b) * a);
          if (k === 'ToHSV') return () => {
            const r = o.r / 255, g = o.g / 255, b = o.b / 255, max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
            let h = 0; const s = max === 0 ? 0 : d / max;
            if (max !== min) {
              if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
              else if (max === g) h = (b - r) / d + 2;
              else h = (r - g) / d + 4;
              h /= 6;
            }
            return [h, s, max];
          };
        }
        if (o.type === 'CFrame') {
          if (k === 'GetComponents') return () => o.m;
          if (k === 'Inverse') return () => {
            const [x, y, z, r00, r01, r02, r10, r11, r12, r20, r21, r22] = o.m;
            const nx = -(r00 * x + r10 * y + r20 * z);
            const ny = -(r01 * x + r11 * y + r21 * z);
            const nz = -(r02 * x + r12 * y + r22 * z);
            return makeCFrame([nx, ny, nz, r00, r10, r20, r01, r11, r21, r02, r12, r22]);
          };
          if (k === 'Lerp') return (_s, b, a) => makeCFrame(o.m.map((v, i) => v + (b.m[i] - v) * a));
          if (k === 'ToWorldSpace') return (_s, cf) => mulCF(o, cf);
          if (k === 'ToObjectSpace') return (_s, cf) => mulCF(index(o, 'Inverse')(), cf);
        }
        if (o.type === 'Ray') {
          if (k === 'Unit') { const d = index(o.Direction, 'Unit'); return new V('Ray', { Origin: o.Origin, Direction: d }); }
          if (k === 'ClosestPoint') return (_s, pt) => {
            const dir = index(o.Direction, 'Unit');
            const t = Math.max(0, (pt.x - o.Origin.x) * dir.x + (pt.y - o.Origin.y) * dir.y + (pt.z - o.Origin.z) * dir.z);
            return V3(o.Origin.x + dir.x * t, o.Origin.y + dir.y * t, o.Origin.z + dir.z * t);
          };
          if (k === 'Distance') return (_s, pt) => {
            const cp = index(o, 'ClosestPoint')(o, pt);
            return Math.hypot(pt.x - cp.x, pt.y - cp.y, pt.z - cp.z);
          };
        }
        return undefined;
      }
      if (typeof o === 'string') return strLib.h.get(k);
      if (sessionCtrl && sessionCtrl.lenient) {
        softWarn('index', '⚠ [Executor mode] فهرسة قيمة فارغة/غير صالحة: ' + tostr(o) + '.' + String(k) + ' → nil');
        return undefined;
      }
      throw new LuaError('محاولة فهرسة قيمة لا تقبل ذلك (' + tostr(o) + '.' + String(k) + ')');
    }

    function setIndex(o, k, v) {
      if (o instanceof LTable) {
        if (!o.h.has(k) && o.mt && o.mt.h.has('__newindex')) {
          const ni = o.mt.h.get('__newindex');
          if (typeof ni === 'function' || ni instanceof LFunc) {
            runSync(callGen(ni, [o, k, v], 0));
            return;
          }
          setIndex(ni, k, v);
          return;
        }
        if (v === undefined) o.h.delete(k); else o.h.set(k, v);
        return;
      }
      if (o instanceof Inst) {
        if (k === 'Parent') { reparent(o, v); return; }
        o.props[k] = v;
        if (o._updateDom) o._updateDom();
        else if (o.parent && o.parent._updateDom && /^UI/.test(o.cls)) o.parent._updateDom();
        if (o._propSignals.has(k)) o._propSignals.get(k).Fire(v);
        if (o._signals.has('Changed')) o._signals.get('Changed').Fire(k);
        return;
      }
      throw new LuaError('محاولة تعيين قيمة على شيء لا يقبل ذلك');
    }

    function mulCF(a, b) {
      const A = a.m;
      if (b instanceof V && b.type === 'Vector3') {
        return V3(
          A[0] + A[3] * b.x + A[4] * b.y + A[5] * b.z,
          A[1] + A[6] * b.x + A[7] * b.y + A[8] * b.z,
          A[2] + A[9] * b.x + A[10] * b.y + A[11] * b.z
        );
      }
      const B = b.m;
      const r00 = A[3] * B[3] + A[4] * B[6] + A[5] * B[9];
      const r01 = A[3] * B[4] + A[4] * B[7] + A[5] * B[10];
      const r02 = A[3] * B[5] + A[4] * B[8] + A[5] * B[11];
      const r10 = A[6] * B[3] + A[7] * B[6] + A[8] * B[9];
      const r11 = A[6] * B[4] + A[7] * B[7] + A[8] * B[10];
      const r12 = A[6] * B[5] + A[7] * B[8] + A[8] * B[11];
      const r20 = A[9] * B[3] + A[10] * B[6] + A[11] * B[9];
      const r21 = A[9] * B[4] + A[10] * B[7] + A[11] * B[10];
      const r22 = A[9] * B[5] + A[10] * B[8] + A[11] * B[11];
      const nx = A[0] + A[3] * B[0] + A[4] * B[1] + A[5] * B[2];
      const ny = A[1] + A[6] * B[0] + A[7] * B[1] + A[8] * B[2];
      const nz = A[2] + A[9] * B[0] + A[10] * B[1] + A[11] * B[2];
      return makeCFrame([nx, ny, nz, r00, r01, r02, r10, r11, r12, r20, r21, r22]);
    }

    // ---- Calls (Generator-based for full coroutine & wait support) ----
    function descE(e) {
      if (!e) return '?';
      if (e.k === 'var') return e.name;
      if (e.k === 'index') return descE(e.obj) + '.' + (e.key && e.key.k === 'const' ? e.key.v : '[…]');
      if (e.k === 'call') return descE(e.fn) + '()';
      if (e.k === 'mcall') return descE(e.obj) + ':' + e.name + '()';
      return '?';
    }
    function* callGen(f, args, line, desc) {
      tick();
      if (typeof f === 'function') {
        const r = f(...args);
        if (r && typeof r.next === 'function') {
          return yield* r;
        }
        if (r instanceof YieldSignal) {
          const resumed = yield r;
          return Array.isArray(resumed) ? resumed : [resumed];
        }
        return Array.isArray(r) ? r : [r];
      }
      if (f instanceof LFunc) {
        const varargs = args.slice(f.node.params.length);
        const env = new Env(f.env, varargs);
        for (let i = 0; i < f.node.params.length; i++) {
          env.v.set(f.node.params[i], args[i]);
        }
        const sig = yield* execBlock(f.node.body, env);
        return sig && sig.ret ? sig.ret : [];
      }
      if (f instanceof LTable && f.mt && f.mt.h.has('__call')) {
        return yield* callGen(f.mt.h.get('__call'), [f, ...args], line);
      }
      if (sessionCtrl && sessionCtrl.lenient) {
        softWarn('call', '⚠ [Executor mode] دالة غير موجودة في المحاكي: ' + (desc || '?') + ' (سطر ' + (line || '?') + ') → تم تجاهله');
        return [];
      }
      throw new LuaError('محاولة استدعاء قيمة ليست دالة', line);
    }

    function* evalMulti(e, env) {
      if (e.k === 'call') {
        const f = yield* evalE(e.fn, env);
        const args = yield* evalList(e.args, env, -1);
        return yield* callGen(f, args, e.line, descE(e.fn));
      }
      if (e.k === 'mcall') {
        const o = yield* evalE(e.obj, env);
        const f = index(o, e.name);
        const args = yield* evalList(e.args, env, -1);
        return yield* callGen(f, [o, ...args], e.line, descE(e.obj) + ':' + e.name);
      }
      if (e.k === 'vararg') {
        return env.varargs.slice();
      }
      return [yield* evalE(e, env)];
    }

    function* evalList(exprs, env, cnt) {
      const outArr = [];
      for (let i = 0; i < exprs.length; i++) {
        const e = exprs[i];
        if (i === exprs.length - 1 && (e.k === 'call' || e.k === 'mcall' || e.k === 'vararg')) {
          const res = yield* evalMulti(e, env);
          for (const r of res) outArr.push(r);
        } else {
          outArr.push(yield* evalE(e, env));
        }
      }
      if (cnt >= 0) {
        while (outArr.length < cnt) outArr.push(undefined);
        return outArr.slice(0, cnt);
      }
      return outArr;
    }

    function metaBin(mm, a, b) {
      const mt = (a instanceof LTable && a.mt) || (b instanceof LTable && b.mt);
      if (mt && mt.h.has(mm)) return runSync(callGen(mt.h.get(mm), [a, b], 0))[0];
      return undefined;
    }

    function arith(op, a, b, line) {
      // Vector3 / Vector2 / CFrame / UDim2 arithmetic
      if (a instanceof V || b instanceof V) {
        if (a?.type === 'Vector3' && b?.type === 'Vector3') {
          if (op === '+') return V3(a.x + b.x, a.y + b.y, a.z + b.z);
          if (op === '-') return V3(a.x - b.x, a.y - b.y, a.z - b.z);
          if (op === '*') return V3(a.x * b.x, a.y * b.y, a.z * b.z);
          if (op === '/') return V3(a.x / b.x, a.y / b.y, a.z / b.z);
        }
        if (a?.type === 'Vector3' && typeof b === 'number') {
          if (op === '*') return V3(a.x * b, a.y * b, a.z * b);
          if (op === '/') return V3(a.x / b, a.y / b, a.z / b);
        }
        if (typeof a === 'number' && b?.type === 'Vector3' && op === '*') return V3(a * b.x, a * b.y, a * b.z);
        if (a?.type === 'Vector2' && b?.type === 'Vector2') {
          if (op === '+') return V2(a.x + b.x, a.y + b.y);
          if (op === '-') return V2(a.x - b.x, a.y - b.y);
          if (op === '*') return V2(a.x * b.x, a.y * b.y);
          if (op === '/') return V2(a.x / b.x, a.y / b.y);
        }
        if (a?.type === 'Vector2' && typeof b === 'number') {
          if (op === '*') return V2(a.x * b, a.y * b);
          if (op === '/') return V2(a.x / b, a.y / b);
        }
        if (a?.type === 'CFrame' && b?.type === 'CFrame' && op === '*') return mulCF(a, b);
        if (a?.type === 'CFrame' && b?.type === 'Vector3' && op === '*') return mulCF(a, b);
        if (a?.type === 'CFrame' && b?.type === 'Vector3' && (op === '+' || op === '-')) {
          const s = op === '+' ? 1 : -1;
          const m = a.m.slice(); m[0] += s * b.x; m[1] += s * b.y; m[2] += s * b.z;
          return makeCFrame(m);
        }
        if (a?.type === 'UDim2' && b?.type === 'UDim2') {
          if (op === '+') return UD(a.sx + b.sx, a.ox + b.ox, a.sy + b.sy, a.oy + b.oy);
          if (op === '-') return UD(a.sx - b.sx, a.ox - b.ox, a.sy - b.sy, a.oy - b.oy);
        }
      }
      const mmMap = { '+': '__add', '-': '__sub', '*': '__mul', '/': '__div', '//': '__idiv', '%': '__mod', '^': '__pow' };
      if ((a instanceof LTable || b instanceof LTable) && mmMap[op]) {
        const res = metaBin(mmMap[op], a, b);
        if (res !== undefined) return res;
      }
      const x = tonum(a, line), y = tonum(b, line);
      switch (op) {
        case '+': return x + y;
        case '-': return x - y;
        case '*': return x * y;
        case '/': return x / y;
        case '//': return Math.floor(x / y);
        case '%': return x - Math.floor(x / y) * y;
        case '^': return x ** y;
      }
      throw new LuaError('عملية غير معروفة: ' + op, line);
    }

    function* binop(e, env) {
      const op = e.op;
      if (op === 'and') { const a = yield* evalE(e.a, env); return truthy(a) ? (yield* evalE(e.b, env)) : a; }
      if (op === 'or') { const a = yield* evalE(e.a, env); return truthy(a) ? a : (yield* evalE(e.b, env)); }
      const a = yield* evalE(e.a, env), b = yield* evalE(e.b, env);
      switch (op) {
        case '==': {
          if (a === b) return true;
          if (a instanceof LTable && b instanceof LTable && a.mt && a.mt.h.has('__eq')) {
            return truthy(metaBin('__eq', a, b));
          }
          if (a instanceof V && b instanceof V && a.type === b.type && a.type === 'Vector3') {
            return a.x === b.x && a.y === b.y && a.z === b.z;
          }
          return false;
        }
        case '~=': return !(a === b);
        case '..': {
          if (a instanceof LTable || b instanceof LTable) {
            const mt = (a instanceof LTable && a.mt) || (b instanceof LTable && b.mt);
            if (mt && mt.h.has('__concat')) return metaBin('__concat', a, b);
          }
          return tostr(a) + tostr(b);
        }
        case '<': case '>': case '<=': case '>=': {
          if (a instanceof LTable || b instanceof LTable) {
            const mm = (op === '<' || op === '>') ? '__lt' : '__le';
            const mt = (a instanceof LTable && a.mt) || (b instanceof LTable && b.mt);
            if (mt && mt.h.has(mm)) {
              const res = op === '>' ? metaBin(mm, b, a) : op === '>=' ? metaBin(mm, b, a) : metaBin(mm, a, b);
              return truthy(res);
            }
          }
          const ok = (typeof a === 'number' && typeof b === 'number') || (typeof a === 'string' && typeof b === 'string');
          if (!ok) throw new LuaError('مقارنة غير صالحة', e.line);
          return op === '<' ? a < b : op === '>' ? a > b : op === '<=' ? a <= b : a >= b;
        }
        default: return arith(op, a, b, e.line);
      }
    }

    function* evalE(e, env) {
      tick();
      switch (e.k) {
        case 'const': return e.v;
        case 'vararg': return env.varargs[0];
        case 'interp': {
          let s = '';
          for (const pt of e.parts) {
            if (pt.kind === 'str') s += pt.v;
            else s += tostr(yield* evalE(pt.e, env));
          }
          return s;
        }
        case 'ifexpr': {
          for (const c of e.clauses) {
            if (truthy(yield* evalE(c.cond, env))) return yield* evalE(c.val, env);
          }
          return yield* evalE(e.els, env);
        }
        case 'var': {
          const f = findEnv(env, e.name);
          return f ? f.v.get(e.name) : undefined;
        }
        case 'paren': return yield* evalE(e.e, env);
        case 'index': return index(yield* evalE(e.obj, env), yield* evalE(e.key, env));
        case 'call': case 'mcall': return (yield* evalMulti(e, env))[0];
        case 'func': return new LFunc(e, env);
        case 'table': {
          const t = new LTable();
          let i = 1;
          for (let idx = 0; idx < e.items.length; idx++) {
            const it = e.items[idx];
            if (it.kind === 'kv') {
              const k = yield* evalE(it.k, env);
              const v = yield* evalE(it.v, env);
              if (v !== undefined) t.h.set(k, v);
            } else if (idx === e.items.length - 1 && (it.v.k === 'call' || it.v.k === 'mcall' || it.v.k === 'vararg')) {
              const vals = yield* evalMulti(it.v, env);
              for (const v of vals) { if (v !== undefined) t.h.set(i, v); i++; }
            } else {
              const v = yield* evalE(it.v, env);
              if (v !== undefined) t.h.set(i, v);
              i++;
            }
          }
          return t;
        }
        case 'un': {
          const v = yield* evalE(e.e, env);
          if (e.op === 'not') return !truthy(v);
          if (e.op === '-') {
            if (v instanceof V && v.type === 'Vector3') return V3(-v.x, -v.y, -v.z);
            if (v instanceof V && v.type === 'Vector2') return V2(-v.x, -v.y);
            if (v instanceof LTable && v.mt && v.mt.h.has('__unm')) return metaBin('__unm', v, v);
            return -tonum(v, e.line);
          }
          if (e.op === '#') {
            if (typeof v === 'string') return v.length;
            if (v instanceof LTable) {
              if (v.mt && v.mt.h.has('__len')) return metaBin('__len', v, v);
              return v.len();
            }
            throw new LuaError('الطول يعمل على النصوص والجداول فقط', e.line);
          }
          break;
        }
        case 'bin': return yield* binop(e, env);
      }
      throw new LuaError('تعبير غير معروف', e.line);
    }

    function* assignTo(t, v, env) {
      if (t.k === 'var') {
        const f = findEnv(env, t.name);
        (f || G).v.set(t.name, v);
        return;
      }
      const obj = yield* evalE(t.obj, env);
      const key = yield* evalE(t.key, env);
      setIndex(obj, key, v);
    }

    // ---- Statements ----
    function* execBlock(body, env) {
      for (const s of body) {
        const sig = yield* exec(s, env);
        if (sig) return sig;
      }
      return null;
    }

    function* sub(body, env) {
      return yield* execBlock(body, new Env(env, env.varargs));
    }

    function* exec(s, env) {
      tick();
      switch (s.k) {
        case 'local': {
          const vals = yield* evalList(s.exprs, env, s.names.length);
          s.names.forEach((nm, i) => env.v.set(nm, vals[i]));
          return null;
        }
        case 'localfn':
          env.v.set(s.name, undefined);
          env.v.set(s.name, new LFunc(s.f, env));
          return null;
        case 'assign': {
          const vals = yield* evalList(s.exprs, env, s.targets.length);
          for (let i = 0; i < s.targets.length; i++) {
            yield* assignTo(s.targets[i], vals[i], env);
          }
          return null;
        }
        case 'compound': {
          const cur = yield* evalE(s.target, env);
          const rhs = yield* evalE(s.rhs, env);
          const nv = s.op === '..' ? (tostr(cur) + tostr(rhs)) : arith(s.op, cur, rhs, s.line);
          yield* assignTo(s.target, nv, env);
          return null;
        }
        case 'exprstat': yield* evalMulti(s.e, env); return null;
        case 'if': {
          for (const c of s.clauses) {
            if (truthy(yield* evalE(c.cond, env))) return yield* sub(c.body, env);
          }
          if (s.els) return yield* sub(s.els, env);
          return null;
        }
        case 'while': {
          while (truthy(yield* evalE(s.cond, env))) {
            tick();
            const sig = yield* sub(s.body, env);
            if (sig) { if (sig.brk) break; if (sig.cont) continue; return sig; }
          }
          return null;
        }
        case 'repeat': {
          for (;;) {
            tick();
            const e2 = new Env(env, env.varargs);
            const sig = yield* execBlock(s.body, e2);
            if (sig) { if (sig.brk) break; if (sig.cont) continue; return sig; }
            if (truthy(yield* evalE(s.cond, e2))) break;
          }
          return null;
        }
        case 'do': return yield* sub(s.body, env);
        case 'fornum': {
          const a = tonum(yield* evalE(s.start, env), s.line);
          const b = tonum(yield* evalE(s.stop, env), s.line);
          const st = s.step ? tonum(yield* evalE(s.step, env), s.line) : 1;
          if (st === 0) throw new LuaError('خطوة الحلقة لا يمكن أن تكون صفراً', s.line);
          for (let i = a; st > 0 ? i <= b : i >= b; i += st) {
            tick();
            const e2 = new Env(env, env.varargs);
            e2.v.set(s.name, i);
            const sig = yield* execBlock(s.body, e2);
            if (sig) { if (sig.brk) break; if (sig.cont) continue; return sig; }
          }
          return null;
        }
        case 'forin': {
          const list = yield* evalList(s.exprs, env, 3);
          let [f, state, ctl] = list;
          // Generalized iteration in Luau: `for k, v in tbl do`
          if (f instanceof LTable && typeof f !== 'function') {
            const tbl = f;
            const keys = [...tbl.h.keys()];
            let idx = 0;
            f = () => {
              if (idx >= keys.length) return [undefined];
              const k = keys[idx++];
              return [k, tbl.h.get(k)];
            };
            state = tbl; ctl = undefined;
          }
          for (;;) {
            const rs = yield* callGen(f, [state, ctl], s.line);
            if (rs[0] === undefined) break;
            ctl = rs[0];
            const e2 = new Env(env, env.varargs);
            s.names.forEach((nm, i) => e2.v.set(nm, rs[i]));
            const sig = yield* execBlock(s.body, e2);
            if (sig) { if (sig.brk) break; if (sig.cont) continue; return sig; }
          }
          return null;
        }
        case 'break': return { brk: true };
        case 'continue': return { cont: true };
        case 'return': return { ret: yield* evalList(s.exprs, env, -1) };
      }
      throw new LuaError('جملة غير معروفة', s.line);
    }

    // Stepper helpers
    function runSync(gen) {
      let step = gen.next();
      while (!step.done) {
        if (step.value instanceof YieldSignal) {
          step = gen.next([]);
        } else {
          step = gen.next();
        }
      }
      return step.value;
    }

    function runAsyncAware(gen, onDone, onErr) {
      function advance(val, thrown) {
        if (sessionCtrl && sessionCtrl.aborted) return;
        let step;
        try {
          step = thrown ? gen.throw(thrown) : gen.next(val);
        } catch (e) {
          if (onErr) onErr(e);
          else out.warn('خطأ غير معالج: ' + (e instanceof LuaError ? e.message : e?.message));
          return;
        }
        if (step.done) {
          if (onDone) onDone(step.value);
          return;
        }
        const sig = step.value;
        if (sig instanceof YieldSignal && sig.type === 'wait') {
          const ms = Math.min(5000, Math.max(0, (Number(sig.payload) || 0) * 1000));
          const tid = setTimeout(() => {
            activeTimers.delete(tid);
            advance([ms / 1000]);
          }, ms);
          activeTimers.add(tid);
        } else if (sig instanceof YieldSignal && sig.type === 'http') {
          const url = String(sig.payload);
          out.log('🌐 HttpGet: ' + url);
          if (!sessionCtrl || !sessionCtrl.fetchText) { advance([''], new LuaError('HttpGet غير متاح (شغّل الموقع عبر server.py)')); return; }
          Promise.resolve(sessionCtrl.fetchText(url)).then(
            txt => advance([txt]),
            err => advance(undefined, new LuaError('HttpGet فشل: ' + (err && err.message || err) + ' (' + url + ')'))
          );
        } else {
          advance([]);
        }
      }
      advance();
    }

    // ---- Globals & Standard Libraries ----
    const set = (k, v) => G.v.set(k, v);
    const scriptInst = new Inst('Script', rtObj);
    reparent(scriptInst, services.Workspace);

    set('game', game);
    set('workspace', services.Workspace);
    set('script', scriptInst);
    const gTbl = new LTable(); gTbl.h = G.v;
    set('_G', gTbl);
    const sharedTbl = new LTable();
    set('shared', sharedTbl);
    const genvTbl = new LTable();
    set('getgenv', () => genvTbl);
    set('getrenv', () => genvTbl);
    set('gethui', () => services.CoreGui);
    set('cloneref', x => x);
    const httpReq = function* (req) {
      const url = req instanceof LTable ? String(req.h.get('Url') || req.h.get('url') || '') : '';
      let body = '', ok = true, code = 200;
      try { body = (yield new YieldSignal('http', url)) [0]; } catch (e) { ok = false; code = 0; body = String(e && e.message || e); }
      return [mk({ Success: ok, StatusCode: code, StatusMessage: ok ? 'OK' : 'ERR', Body: body })];
    };
    ['request', 'http_request'].forEach(nm => set(nm, httpReq));
    set('identifyexecutor', () => ['IB_Luau_V10', '10.0']);
    set('getexecutorname', () => 'IB_Luau_V10');
    set('setclipboard', txt => {
      try { if (typeof navigator !== 'undefined' && navigator.clipboard) navigator.clipboard.writeText(String(txt)); } catch {}
      out.log('[Clipboard] ' + String(txt).slice(0, 80));
      return [];
    });
    const vfs = new Map();
    set('writefile', (nm, content) => { vfs.set(String(nm), String(content)); return []; });
    set('readfile', nm => vfs.get(String(nm)) || '');
    set('isfile', nm => vfs.has(String(nm)));
    set('delfile', nm => { vfs.delete(String(nm)); return []; });
    set('isfolder', () => false);
    set('makefolder', () => []);
    set('listfiles', () => new LTable());

    // buffer library (byte buffers)
    const mkBuf = n => ({ __buf: true, u: new Uint8Array(Math.max(0, n | 0)) });
    const dv = b => new DataView(b.u.buffer, b.u.byteOffset, b.u.byteLength);
    const bufLib = {
      create: n => mkBuf(n),
      len: b => b.u.length,
      fromstring: str => { const b = mkBuf(str.length); for (let i = 0; i < str.length; i++) b.u[i] = str.charCodeAt(i) & 255; return b; },
      tostring: b => { let r = ''; for (const x of b.u) r += String.fromCharCode(x); return r; },
      readu8: (b, o) => b.u[o], writeu8: (b, o, v) => { b.u[o] = v; return []; },
      readi8: (b, o) => dv(b).getInt8(o), writei8: (b, o, v) => { dv(b).setInt8(o, v); return []; },
      readu16: (b, o) => dv(b).getUint16(o, true), writeu16: (b, o, v) => { dv(b).setUint16(o, v, true); return []; },
      readi16: (b, o) => dv(b).getInt16(o, true), writei16: (b, o, v) => { dv(b).setInt16(o, v, true); return []; },
      readu32: (b, o) => dv(b).getUint32(o, true), writeu32: (b, o, v) => { dv(b).setUint32(o, v >>> 0, true); return []; },
      readi32: (b, o) => dv(b).getInt32(o, true), writei32: (b, o, v) => { dv(b).setInt32(o, v | 0, true); return []; },
      readf32: (b, o) => dv(b).getFloat32(o, true), writef32: (b, o, v) => { dv(b).setFloat32(o, v, true); return []; },
      readf64: (b, o) => dv(b).getFloat64(o, true), writef64: (b, o, v) => { dv(b).setFloat64(o, v, true); return []; },
      copy: (t, to, s2, so, cnt) => { const n2 = cnt === undefined ? s2.u.length - (so || 0) : cnt; t.u.set(s2.u.subarray(so || 0, (so || 0) + n2), to || 0); return []; },
      fill: (b, o, v, cnt) => { b.u.fill(v, o, cnt === undefined ? undefined : o + cnt); return []; }
    };
    set('buffer', mk(bufLib));
    set('Instance', mk({
      new: (cls, parent) => {
        if (typeof cls !== 'string') throw new LuaError('اسم الكلاس يجب أن يكون نصاً');
        const inst = new Inst(cls, rtObj);
        if (parent instanceof Inst) reparent(inst, parent);
        return inst;
      }
    }));

    set('UDim2', mk({
      new: (a, b, c, d) => UD(n(a), n(b), n(c), n(d)),
      fromOffset: (x, y) => UD(0, n(x), 0, n(y)),
      fromScale: (x, y) => UD(n(x), 0, n(y), 0)
    }));
    set('UDim', mk({ new: (s, o) => new V('UDim', { sx: n(s), ox: n(o), Scale: n(s), Offset: n(o) }) }));
    set('Vector2', mk({ new: (x, y) => V2(n(x), n(y)), zero: V2(0, 0), one: V2(1, 1) }));
    set('Vector3', mk({
      new: (x, y, z) => V3(n(x), n(y), n(z)),
      zero: V3(0, 0, 0), one: V3(1, 1, 1),
      xAxis: V3(1, 0, 0), yAxis: V3(0, 1, 0), zAxis: V3(0, 0, 1)
    }));
    set('CFrame', mk({
      new: (x, y, z) => {
        if (x instanceof V && x.type === 'Vector3') {
          if (y instanceof V && y.type === 'Vector3') return services._lookAt(x, y);
          return makeCFrame([x.x, x.y, x.z, 1, 0, 0, 0, 1, 0, 0, 0, 1]);
        }
        return makeCFrame([n(x), n(y), n(z), 1, 0, 0, 0, 1, 0, 0, 0, 1]);
      },
      Angles: (rx, ry, rz) => {
        const cx = Math.cos(n(rx)), sx = Math.sin(n(rx));
        const cy = Math.cos(n(ry)), sy = Math.sin(n(ry));
        const cz = Math.cos(n(rz)), sz = Math.sin(n(rz));
        return makeCFrame([
          0, 0, 0,
          cy * cz, -cy * sz, sy,
          cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy,
          sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy
        ]);
      },
      fromEulerAnglesXYZ: (rx, ry, rz) => G.v.get('CFrame').h.get('Angles')(rx, ry, rz),
      lookAt: (pos, target) => services._lookAt(pos, target),
      identity: makeCFrame([0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1])
    }));
    services._lookAt = (pos, target) => {
      const fx = target.x - pos.x, fy = target.y - pos.y, fz = target.z - pos.z;
      const fl = Math.hypot(fx, fy, fz) || 1;
      const zx = -fx / fl, zy = -fy / fl, zz = -fz / fl;
      let xx = 0 * zz - 1 * zy, xy = 1 * zx - 0 * zz, xz = 0 * zy - 0 * zx;
      const xl = Math.hypot(xx, xy, xz) || 1;
      xx /= xl; xy /= xl; xz /= xl;
      const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
      return makeCFrame([pos.x, pos.y, pos.z, xx, yx, zx, xy, yy, zy, xz, yz, zz]);
    };

    set('Rect', mk({ new: (a, b, c, d) => new V('Rect', { Min: V2(n(a), n(b)), Max: V2(n(c), n(d)), Width: n(c) - n(a), Height: n(d) - n(b) }) }));
    set('NumberRange', mk({ new: (mn, mx) => new V('NumberRange', { Min: n(mn), Max: mx === undefined ? n(mn) : n(mx) }) }));
    set('NumberSequenceKeypoint', mk({ new: (t, v, e = 0) => new V('NumberSequenceKeypoint', { Time: n(t), Value: n(v), Envelope: n(e) }) }));
    set('NumberSequence', mk({ new: a => new V('NumberSequence', { Keypoints: a }) }));
    set('ColorSequenceKeypoint', mk({ new: (t, c) => new V('ColorSequenceKeypoint', { Time: n(t), Value: c, t: n(t), c }) }));
    set('ColorSequence', mk({
      new: (a, b) => {
        if (a instanceof V && a.type === 'Color3') {
          const c2 = b instanceof V ? b : a;
          return new V('ColorSequence', { keypoints: [{ t: 0, c: a }, { t: 1, c: c2 }] });
        }
        const kp = [];
        if (a instanceof LTable) {
          for (let i = 1; i <= a.len(); i++) {
            const p = a.h.get(i);
            kp.push({ t: p.Time ?? p.t ?? 0, c: p.Value ?? p.c ?? RGB(255, 255, 255) });
          }
        }
        return new V('ColorSequence', { keypoints: kp.length ? kp : [{ t: 0, c: RGB(255, 255, 255) }] });
      }
    }));
    set('Ray', mk({ new: (o, d) => new V('Ray', { Origin: o || V3(0, 0, 0), Direction: d || V3(0, 0, -1) }) }));
    set('TweenInfo', mk({
      new: (time = 1, style = 'Quad', dir = 'Out', repeat = 0, reverses = false, delay = 0) =>
        new V('TweenInfo', { Time: n(time, 1), EasingStyle: style, EasingDirection: dir, RepeatCount: n(repeat), Reverses: !!reverses, DelayTime: n(delay) })
    }));
    set('Color3', mk({
      new: (r, g, b) => RGB(n(r) * 255, n(g) * 255, n(b) * 255),
      fromRGB: (r, g, b) => RGB(n(r), n(g), n(b)),
      fromHSV: (h, s, v) => {
        const i = Math.floor(n(h) * 6), f = n(h) * 6 - i, p = n(v) * (1 - n(s)), q = n(v) * (1 - f * n(s)), t = n(v) * (1 - (1 - f) * n(s));
        const [r, g, b] = [[n(v), t, p], [q, n(v), p], [p, n(v), t], [p, q, n(v)], [t, p, n(v)], [n(v), p, q]][((i % 6) + 6) % 6];
        return RGB(r * 255, g * 255, b * 255);
      },
      fromHex: hex => {
        const h = String(hex).replace('#', '');
        const x = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16) || 0;
        return RGB((x >> 16) & 255, (x >> 8) & 255, x & 255);
      }
    }));
    set('BrickColor', mk({ new: nm => new V('BrickColor', { Name: String(nm), Color: RGB(163, 162, 165) }) }));

    const enumOf = names => {
      const t = mk(Object.fromEntries(names.map(x => [x, x])));
      const mt = new LTable();
      mt.h.set('__index', (_t, k) => String(k));
      t.mt = mt;
      return t;
    };
    const enumTbl = mk({
      Font: enumOf(['Gotham', 'GothamBold', 'GothamSemibold', 'GothamMedium', 'GothamBlack', 'SourceSans', 'SourceSansBold', 'Arcade', 'Fantasy', 'Legacy', 'Code', 'SciFi', 'Cartoon', 'Roboto', 'Ubuntu', 'FredokaOne']),
      TextXAlignment: enumOf(['Left', 'Center', 'Right']),
      TextYAlignment: enumOf(['Top', 'Center', 'Bottom']),
      ZIndexBehavior: enumOf(['Global', 'Sibling']),
      ScaleType: enumOf(['Stretch', 'Slice', 'Tile', 'Fit', 'Crop']),
      SizeConstraint: enumOf(['RelativeXY', 'RelativeXX', 'RelativeYY']),
      TextTruncate: enumOf(['None', 'AtEnd', 'SplitWord']),
      ScrollingDirection: enumOf(['X', 'Y', 'XY']),
      FillDirection: enumOf(['Horizontal', 'Vertical']),
      HorizontalAlignment: enumOf(['Left', 'Center', 'Right']),
      VerticalAlignment: enumOf(['Top', 'Center', 'Bottom']),
      SortOrder: enumOf(['LayoutOrder', 'Name']),
      EasingStyle: enumOf(['Linear', 'Sine', 'Back', 'Quad', 'Quart', 'Quint', 'Bounce', 'Elastic', 'Exponential', 'Circular', 'Cubic']),
      EasingDirection: enumOf(['In', 'Out', 'InOut']),
      AutomaticSize: enumOf(['None', 'X', 'Y', 'XY']),
      ApplyStrokeMode: enumOf(['Contextual', 'Border']),
      UserInputType: enumOf(['MouseButton1', 'MouseButton2', 'Touch', 'Keyboard', 'MouseMovement']),
      KeyCode: enumOf(['W', 'A', 'S', 'D', 'E', 'Q', 'F', 'R', 'Space', 'Return', 'Escape', 'LeftShift', 'Tab', 'One', 'Two', 'Three'])
    });
    const enumRootMt = new LTable();
    enumRootMt.h.set('__index', (_t, k) => enumOf([String(k)]));
    enumTbl.mt = enumRootMt;
    set('Enum', enumTbl);

    set('print', (...a) => { out.log(a.map(tostr).join('\t')); return []; });
    set('warn', (...a) => { out.warn(a.map(tostr).join(' ')); return []; });
    set('error', (msg, _lvl) => { throw new LuaError(tostr(msg), 0, msg); });
    set('assert', (v, msg, ...rest) => {
      if (!truthy(v)) throw new LuaError(msg !== undefined ? tostr(msg) : 'assertion failed!', 0, msg ?? 'assertion failed!');
      return [v, msg, ...rest];
    });
    set('tostring', v => tostr(v));
    set('tonumber', (v, base) => {
      if (base !== undefined) {
        const parsed = parseInt(String(v).trim(), tonum(base));
        return isNaN(parsed) ? undefined : parsed;
      }
      return typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' && !isNaN(+v) ? +v : undefined);
    });
    set('typeof', v => v === undefined ? 'nil' : v instanceof V ? v.type : v instanceof Inst ? 'Instance' : v instanceof RBXSignal ? 'RBXScriptSignal' : typeof v === 'boolean' ? 'boolean' : typeof v === 'number' ? 'number' : typeof v === 'string' ? 'string' : v instanceof LTable ? (v.__proxy ? 'userdata' : 'table') : v instanceof LCoroutine ? 'thread' : 'function');
    set('type', v => v === undefined ? 'nil' : typeof v === 'boolean' ? 'boolean' : typeof v === 'number' ? 'number' : typeof v === 'string' ? 'string' : v instanceof LTable ? (v.__proxy ? 'userdata' : 'table') : v instanceof Inst ? 'userdata' : v instanceof LCoroutine ? 'thread' : 'function');

    set('pcall', function* (fn, ...args) {
      try {
        const res = yield* callGen(fn, args, 0);
        return [true, ...res];
      } catch (e) {
        return [false, e instanceof LuaError ? e.raw : (e?.message || 'error')];
      }
    });
    set('xpcall', function* (fn, handler, ...args) {
      try {
        const res = yield* callGen(fn, args, 0);
        return [true, ...res];
      } catch (e) {
        const errObj = e instanceof LuaError ? e.raw : (e?.message || 'error');
        try {
          const hres = yield* callGen(handler, [errObj], 0);
          return [false, ...hres];
        } catch (e2) {
          return [false, 'error in error handling'];
        }
      }
    });

    set('setmetatable', (t, mt) => {
      if (!(t instanceof LTable)) throw new LuaError('setmetatable تحتاج جدولاً');
      if (t.mt && t.mt.h.has('__metatable')) throw new LuaError('cannot change a protected metatable');
      t.mt = mt instanceof LTable ? mt : null;
      return t;
    });
    set('getmetatable', t => {
      if (t instanceof LTable && t.mt) return t.mt.h.has('__metatable') ? t.mt.h.get('__metatable') : t.mt;
      return undefined;
    });
    set('rawget', (t, k) => (t instanceof LTable ? t.h.get(k) : undefined));
    set('rawset', (t, k, v) => { if (t instanceof LTable) { if (v === undefined) t.h.delete(k); else t.h.set(k, v); } return t; });
    set('rawequal', (a, b) => a === b);
    set('rawlen', v => (typeof v === 'string' ? v.length : v instanceof LTable ? v.len() : 0));
    set('next', (t, k) => {
      if (!(t instanceof LTable)) throw new LuaError('next تحتاج جدولاً');
      const keys = [...t.h.keys()];
      if (k === undefined) return keys.length ? [keys[0], t.h.get(keys[0])] : [undefined];
      const idx = keys.indexOf(k);
      if (idx < 0 || idx + 1 >= keys.length) return [undefined];
      const nk = keys[idx + 1];
      return [nk, t.h.get(nk)];
    });

    set('select', (idx, ...args) => {
      if (idx === '#') return args.length;
      const i = tonum(idx);
      const start = i < 0 ? Math.max(0, args.length + i) : Math.max(0, i - 1);
      return args.slice(start);
    });
    const unpackFn = (t, i = 1, j) => {
      if (!(t instanceof LTable)) return [];
      const end = j !== undefined ? tonum(j) : t.len();
      const outArr = [];
      for (let k = tonum(i); k <= end; k++) outArr.push(t.h.get(k));
      return outArr;
    };
    set('unpack', unpackFn);

    set('pairs', t => {
      if (!(t instanceof LTable)) throw new LuaError('pairs تحتاج جدولاً');
      const keys = [...t.h.keys()];
      let i = 0;
      return [() => {
        if (i >= keys.length) return [undefined];
        const k = keys[i++];
        return [k, t.h.get(k)];
      }, t, undefined];
    });
    set('ipairs', t => {
      if (!(t instanceof LTable)) throw new LuaError('ipairs تحتاج جدولاً');
      return [(_s, i) => {
        const k = i + 1, v = t.h.get(k);
        return v === undefined ? [undefined] : [k, v];
      }, t, 0];
    });

    // Safe local loadstring / load & require
    const loadFn = src => {
      try {
        const ast = parse(String(src));
        return new LFunc({ k: 'func', params: [], hasVararg: true, body: ast, line: 1, name: 'loadstring' }, G);
      } catch (e) {
        return [undefined, e instanceof LuaError ? e.message : String(e)];
      }
    };
    // IB V11: capture every loadstring/load payload (dynamic unwrapping of obfuscators)
    const capFn = function* (src, ...rest) {
      if (typeof src === 'string') {
        if (sessionCtrl.captured) sessionCtrl.captured.push(src);
        out.log('📦 loadstring captured: ' + src.length + ' chars');
        if (sessionCtrl.onCapture) { try { sessionCtrl.onCapture(src); } catch (e) {} }
      } else if (src && typeof src !== 'string') {
        // load(function) form: concatenate pieces
        let acc = '';
        for (let n = 0; n < 100000; n++) {
          const r = yield* callGen(src, [], 0);
          const piece = r && r[0];
          if (piece === undefined || piece === '') break;
          acc += String(piece);
        }
        src = acc;
        if (sessionCtrl.captured) sessionCtrl.captured.push(src);
      }
      const lr = loadFn(src);
      return Array.isArray(lr) ? lr : [lr];
    };
    set('loadstring', capFn);
    set('load', capFn);
    // IB V11: executor / Lua 5.1 environment compatibility (VM-based obfuscators need these)
    set('_ENV', gTbl);
    set('getfenv', () => gTbl);
    set('setfenv', f => f);
    set('newproxy', addmt => {
      const px = new LTable();
      px.__proxy = true;
      if (addmt) px.mt = new LTable();
      return px;
    });
    set('getrawmetatable', t => (t instanceof LTable ? (t.mt || undefined) : undefined));
    set('setrawmetatable', (t, mt) => { if (t instanceof LTable) t.mt = mt instanceof LTable ? mt : null; return t; });
    set('setreadonly', () => []);
    set('isreadonly', () => false);
    set('make_writeable', () => []);
    set('make_readonly', () => []);
    set('islclosure', () => true);
    set('iscclosure', () => false);
    set('newcclosure', f => f);
    set('checkcaller', () => true);
    set('hookfunction', (f, g) => f);
    set('hookmetamethod', (o, m, g) => g);
    set('clonefunction', f => f);
    set('getnamecallmethod', () => 'Call');
    set('setnamecallmethod', () => []);
    set('getgc', () => new LTable());
    set('getinstances', () => new LTable());
    set('getnilinstances', () => new LTable());
    set('getconnections', () => new LTable());
    set('fireclickdetector', () => []);
    set('fireproximityprompt', () => []);
    set('firetouchinterest', () => []);
    set('firesignal', () => []);
    set('queue_on_teleport', () => []);
    set('syn', (function () { const t = new LTable(); t.h.set('request', httpReq); t.h.set('protect_gui', () => []); return t; })());
    set('is_synapse_function', () => false);
    set('isrbxactive', () => true);
    set('mouse1click', () => []);
    set('keypress', () => []);
    set('keyrelease', () => []);
    set('getcustomasset', x => 'rbxasset://' + String(x));
    set('getsynasset', x => 'rbxasset://' + String(x));
    set('appendfile', (nm, c) => { vfs.set(String(nm), (vfs.get(String(nm)) || '') + String(c)); return []; });
    set('loadfile', nm => loadFn(vfs.get(String(nm)) || ''));
    set('dofile', () => []);
    set('base64_encode', s => (typeof btoa !== 'undefined' ? btoa(String(s)) : ''));
    set('base64_decode', s => { try { return atob(String(s)); } catch (e) { return ''; } });
    set('crypt', (function () {
      const t = new LTable();
      const b = new LTable();
      b.h.set('encode', s => (typeof btoa !== 'undefined' ? btoa(String(s)) : ''));
      b.h.set('decode', s => { try { return atob(String(s)); } catch (e) { return ''; } });
      t.h.set('base64', b); t.h.set('base64encode', b.h.get('encode')); t.h.set('base64decode', b.h.get('decode'));
      return t;
    })());

    const moduleCache = new Map();
    set('require', function* (mod) {
      if (typeof mod === 'string') {
        if (moduleCache.has(mod)) return moduleCache.get(mod);
        throw new LuaError('الوحدة غير موجودة في المحاكي: ' + mod);
      }
      if (mod instanceof Inst) {
        if (moduleCache.has(mod)) return moduleCache.get(mod);
        const src = mod.props.Source || '';
        const fn = loadFn(src);
        if (Array.isArray(fn)) throw new LuaError(fn[1]);
        const res = yield* callGen(fn, [], 0);
        const val = res[0];
        moduleCache.set(mod, val);
        return val;
      }
      throw new LuaError('require تقبل ModuleScript أو اسم وحدة محلية');
    });

    // Coroutines
    const coLib = mk({
      create: fn => new LCoroutine(fn, callGen),
      resume: (co, ...args) => {
        if (!(co instanceof LCoroutine)) throw new LuaError('coroutine.resume تحتاج coroutine');
        if (co.status === 'dead') return [false, 'cannot resume dead coroutine'];
        if (!co.gen) co.gen = callGen(co.fn, args, 0);
        const prev = currentCoroutine;
        currentCoroutine = co;
        co.status = 'running';
        try {
          let step = co.gen.next(args);
          while (!step.done) {
            if (step.value instanceof YieldSignal && step.value.type === 'coroutine') {
              co.status = 'suspended';
              currentCoroutine = prev;
              return [true, ...(step.value.payload || [])];
            }
            step = co.gen.next([]);
          }
          co.status = 'dead';
          currentCoroutine = prev;
          return [true, ...(step.value || [])];
        } catch (e) {
          co.status = 'dead';
          currentCoroutine = prev;
          return [false, e instanceof LuaError ? e.raw : (e?.message || 'error')];
        }
      },
      yield: (...args) => new YieldSignal('coroutine', args),
      wrap: fn => {
        const co = new LCoroutine(fn, callGen);
        return (...args) => {
          const res = coLib.h.get('resume')(co, ...args);
          if (!res[0]) throw new LuaError(tostr(res[1]));
          return res.slice(1);
        };
      },
      status: co => (co instanceof LCoroutine ? co.status : 'dead'),
      running: () => [currentCoroutine, currentCoroutine !== null],
      isyieldable: () => currentCoroutine !== null,
      close: co => { if (co instanceof LCoroutine) { co.status = 'dead'; co.gen = null; } return [true]; }
    });
    set('coroutine', coLib);

    // Time & Task
    const tStart = performance.now();
    set('tick', () => Date.now() / 1000);
    set('time', () => (performance.now() - tStart) / 1000);
    set('elapsedTime', () => (performance.now() - tStart) / 1000);
    set('wait', (sec = 0) => new YieldSignal('wait', sec));
    set('task', mk({
      wait: (sec = 0) => new YieldSignal('wait', sec),
      spawn: (f, ...a) => { runAsyncAware(callGen(f, a, 0)); return []; },
      defer: (f, ...a) => {
        const tid = setTimeout(() => { activeTimers.delete(tid); runAsyncAware(callGen(f, a, 0)); }, 0);
        activeTimers.add(tid);
        return [];
      },
      delay: (sec, f, ...a) => {
        const tid = setTimeout(() => { activeTimers.delete(tid); runAsyncAware(callGen(f, a, 0)); }, Math.max(0, n(sec) * 1000));
        activeTimers.add(tid);
        return [];
      }
    }));

    // os library
    set('os', mk({
      time: () => Math.floor(Date.now() / 1000),
      clock: () => (performance.now() - tStart) / 1000,
      difftime: (t2, t1) => tonum(t2) - tonum(t1),
      date: (fmt = '%c', ts) => {
        const d = ts !== undefined ? new Date(tonum(ts) * 1000) : new Date();
        if (fmt === '*t') return mk({ year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate(), hour: d.getHours(), min: d.getMinutes(), sec: d.getSeconds(), wday: d.getDay() + 1 });
        return d.toISOString();
      }
    }));

    // bit32
    set('bit32', mk({
      band: (...a) => a.reduce((acc, x) => (acc & (tonum(x) >>> 0)) >>> 0, 0xffffffff),
      bor: (...a) => a.reduce((acc, x) => (acc | (tonum(x) >>> 0)) >>> 0, 0),
      bxor: (...a) => a.reduce((acc, x) => (acc ^ (tonum(x) >>> 0)) >>> 0, 0),
      bnot: x => (~(tonum(x) >>> 0)) >>> 0,
      lshift: (x, disp) => ((tonum(x) >>> 0) << tonum(disp)) >>> 0,
      rshift: (x, disp) => (tonum(x) >>> 0) >>> tonum(disp),
      arshift: (x, disp) => (tonum(x) >> tonum(disp)) >>> 0,
      btest: (...a) => a.reduce((acc, x) => (acc & (tonum(x) >>> 0)) >>> 0, 0xffffffff) !== 0
    }));

    // math
    set('math', mk({
      floor: x => Math.floor(tonum(x)), ceil: x => Math.ceil(tonum(x)),
      abs: x => Math.abs(tonum(x)), sqrt: x => Math.sqrt(tonum(x)),
      sin: x => Math.sin(tonum(x)), cos: x => Math.cos(tonum(x)), tan: x => Math.tan(tonum(x)),
      asin: x => Math.asin(tonum(x)), acos: x => Math.acos(tonum(x)), atan: x => Math.atan(tonum(x)),
      atan2: (y, x) => Math.atan2(tonum(y), tonum(x)),
      deg: x => tonum(x) * (180 / Math.PI), rad: x => tonum(x) * (Math.PI / 180),
      exp: x => Math.exp(tonum(x)), log: (x, b) => b === undefined ? Math.log(tonum(x)) : Math.log(tonum(x)) / Math.log(tonum(b)),
      log10: x => Math.log10(tonum(x)), pow: (x, y) => Math.pow(tonum(x), tonum(y)),
      fmod: (x, y) => tonum(x) % tonum(y),
      modf: x => { const v = tonum(x); const i = Math.trunc(v); return [i, v - i]; },
      clamp: (x, mn, mx) => Math.min(Math.max(tonum(x), tonum(mn)), tonum(mx)),
      round: x => Math.round(tonum(x)),
      sign: x => Math.sign(tonum(x)),
      min: (...a) => Math.min(...a.map(x => tonum(x))), max: (...a) => Math.max(...a.map(x => tonum(x))),
      random: (a, b) => {
        if (a === undefined) return Math.random();
        const lo = b === undefined ? 1 : tonum(a), hi = b === undefined ? tonum(a) : tonum(b);
        return Math.floor(Math.random() * (hi - lo + 1)) + lo;
      },
      randomseed: () => [],
      huge: Infinity, pi: Math.PI
    }));

    // string
    const strLib = mk({
      len: s => String(s).length,
      upper: s => String(s).toUpperCase(),
      lower: s => String(s).toLowerCase(),
      reverse: s => String(s).split('').reverse().join(''),
      rep: (s, c, sep = '') => {
        const cnt = Math.max(0, tonum(c));
        return cnt === 0 ? '' : Array(cnt).fill(String(s)).join(String(sep));
      },
      sub: (s, i, j) => {
        const str = String(s), len = str.length;
        let si = tonum(i), sj = j === undefined ? len : tonum(j);
        if (si < 0) si = len + si + 1;
        if (sj < 0) sj = len + sj + 1;
        si = Math.max(1, si); sj = Math.min(len, sj);
        return si > sj ? '' : str.slice(si - 1, sj);
      },
      byte: (s, i = 1, j) => {
        const str = String(s), len = str.length;
        let si = tonum(i), sj = j === undefined ? si : tonum(j);
        if (si < 0) si = len + si + 1;
        if (sj < 0) sj = len + sj + 1;
        const outArr = [];
        for (let k = Math.max(1, si); k <= Math.min(len, sj); k++) outArr.push(str.charCodeAt(k - 1));
        return outArr;
      },
      char: (...codes) => String.fromCharCode(...codes.map(c => tonum(c) & 255)),
      find: (s, pat, init = 1, plain = false) => {
        const str = String(s);
        let idx = tonum(init);
        if (idx < 0) idx = Math.max(1, str.length + idx + 1);
        const sub = str.slice(idx - 1);
        if (plain) {
          const p = sub.indexOf(String(pat));
          return p < 0 ? [undefined] : [idx + p, idx + p + String(pat).length - 1];
        }
        const re = new RegExp(luaPatToJS(String(pat)));
        const m = re.exec(sub);
        if (!m) return [undefined];
        return [idx + m.index, idx + m.index + m[0].length - 1, ...m.slice(1)];
      },
      match: (s, pat, init = 1) => {
        const str = String(s);
        let idx = tonum(init);
        if (idx < 0) idx = Math.max(1, str.length + idx + 1);
        const m = new RegExp(luaPatToJS(String(pat))).exec(str.slice(idx - 1));
        if (!m) return [undefined];
        return m.length > 1 ? m.slice(1) : [m[0]];
      },
      gmatch: (s, pat) => {
        const re = new RegExp(luaPatToJS(String(pat)), 'g');
        const matches = [...String(s).matchAll(re)];
        let i = 0;
        return () => {
          if (i >= matches.length) return [undefined];
          const m = matches[i++];
          return m.length > 1 ? m.slice(1) : [m[0]];
        };
      },
      gsub: (s, pat, repl, max) => {
        const str = String(s);
        const re = new RegExp(luaPatToJS(String(pat)), 'g');
        let count = 0;
        const limit = max === undefined ? Infinity : tonum(max);
        const res = str.replace(re, (...args) => {
          if (count >= limit) return args[0];
          count++;
          if (typeof repl === 'string') return repl.replace(/%(\d)/g, (_, d) => args[Number(d)] ?? '');
          if (typeof repl === 'function' || repl instanceof LFunc) {
            const r = runSync(callGen(repl, [args[0]], 0));
            return r[0] !== undefined ? tostr(r[0]) : args[0];
          }
          if (repl instanceof LTable) {
            const v = repl.h.get(args[0]);
            return v !== undefined ? tostr(v) : args[0];
          }
          return args[0];
        });
        return [res, count];
      },
      split: (s, sep = ',') => {
        const t = new LTable();
        String(s).split(String(sep)).forEach((part, idx) => t.h.set(idx + 1, part));
        return t;
      },
      format: (f, ...a) => {
        let idx = 0;
        return String(f).replace(/%([0-9.\-]*[dsfxXcq])/g, (_, spec) => {
          const v = a[idx++];
          const type = spec.slice(-1);
          if (type === 'd') return String(Math.trunc(tonum(v)));
          if (type === 'x') return (Math.trunc(tonum(v)) >>> 0).toString(16);
          if (type === 'X') return (Math.trunc(tonum(v)) >>> 0).toString(16).toUpperCase();
          if (type === 'f') {
            const pm = /\.(\d+)f$/.exec(spec);
            const dec = pm ? Number(pm[1]) : 6;
            return tonum(v).toFixed(dec);
          }
          if (type === 'q') return JSON.stringify(tostr(v));
          return tostr(v);
        });
      }
    });
    set('string', strLib);

    // table
    set('table', mk({
      insert: (t, ...args) => {
        if (args.length === 1) { t.h.set(t.len() + 1, args[0]); return []; }
        const pos = tonum(args[0]), cnt = t.len();
        for (let i = cnt; i >= pos; i--) t.h.set(i + 1, t.h.get(i));
        t.h.set(pos, args[1]);
        return [];
      },
      remove: (t, pos) => {
        const cnt = t.len();
        if (!cnt) return [undefined];
        const p = pos === undefined ? cnt : tonum(pos);
        const v = t.h.get(p);
        for (let i = p; i < cnt; i++) t.h.set(i, t.h.get(i + 1));
        t.h.delete(cnt);
        return [v];
      },
      concat: (t, sep = '', i = 1, j) => {
        const end = j !== undefined ? tonum(j) : t.len();
        const arr = [];
        for (let k = tonum(i); k <= end; k++) arr.push(tostr(t.h.get(k)));
        return arr.join(String(sep));
      },
      sort: (t, cmp) => {
        const len = t.len(), arr = [];
        for (let i = 1; i <= len; i++) arr.push(t.h.get(i));
        arr.sort((a, b) => {
          if (cmp) {
            const r1 = runSync(callGen(cmp, [a, b], 0))[0];
            if (truthy(r1)) return -1;
            const r2 = runSync(callGen(cmp, [b, a], 0))[0];
            return truthy(r2) ? 1 : 0;
          }
          return a < b ? -1 : a > b ? 1 : 0;
        });
        arr.forEach((v, idx) => t.h.set(idx + 1, v));
        return [];
      },
      find: (t, val, init = 1) => {
        const len = t.len();
        for (let i = tonum(init); i <= len; i++) if (t.h.get(i) === val) return i;
        return undefined;
      },
      clear: t => { t.h.clear(); return []; },
      clone: t => { const nt = new LTable(); for (const [k, v] of t.h.entries()) nt.h.set(k, v); nt.mt = t.mt; return nt; },
      pack: (...args) => { const t = new LTable(); args.forEach((v, i) => t.h.set(i + 1, v)); t.h.set('n', args.length); return t; },
      unpack: unpackFn,
      create: (cnt, val) => { const t = new LTable(); if (val !== undefined) for (let i = 1; i <= tonum(cnt); i++) t.h.set(i, val); return t; },
      maxn: t => { let mx = 0; for (const k of t.h.keys()) if (typeof k === 'number' && k > mx) mx = k; return mx; },
      getn: t => t.len()
    }));

    function startRunServiceLoop() {
      let last = performance.now();
      function frame(now) {
        if (sessionCtrl && sessionCtrl.aborted) return;
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        if (rsStepped._conns.length) rsStepped.Fire(dt, dt);
        if (rsRenderStepped._conns.length) rsRenderStepped.Fire(dt);
        if (renderBindings.size) {
          for (const fn of renderBindings.values()) rtObj.invokeCallback(fn, [dt]);
        }
        if (rsHeartbeat._conns.length) rsHeartbeat.Fire(dt);
        if (rsStepped._conns.length || rsRenderStepped._conns.length || rsHeartbeat._conns.length || renderBindings.size) {
          const id = requestAnimationFrame(frame);
          activeRafs.add(id);
        }
      }
      if (rsStepped._conns.length || rsRenderStepped._conns.length || rsHeartbeat._conns.length || renderBindings.size) {
        const id = requestAnimationFrame(frame);
        activeRafs.add(id);
      }
    }

    return {
      playerGui,
      coreGui: services.CoreGui,
      uis,
      pressedKeys,
      setMousePos: (x, y) => { mousePos = V2(x, y); },
      setPlaceId: id => { game.props.PlaceId = id; game.props.GameId = id; },
      startRunServiceLoop,
      cleanup: () => {
        activeTimers.forEach(id => clearTimeout(id));
        activeTimers.clear();
        activeRafs.forEach(id => cancelAnimationFrame(id));
        activeRafs.clear();
      },
      run: (ast, onDone, onErr) => runAsyncAware(execBlock(ast, G), onDone, onErr)
    };
  }

  // ================= Renderer =================
  const GUI_RE = /(Frame|Label|Button|TextBox|ViewportFrame|CanvasGroup)$/;
  const XA = { Left: 'flex-start', Center: 'center', Right: 'flex-end' };
  const YA = { Top: 'flex-start', Center: 'center', Bottom: 'flex-end' };
  const rgba = (c, a) => 'rgba(' + (c?.r ?? 0) + ',' + (c?.g ?? 0) + ',' + (c?.b ?? 0) + ',' + a + ')';

  function ensureStyle() {
    if (document.getElementById('lr-style')) return;
    const st = document.createElement('style');
    st.id = 'lr-style';
    st.textContent =
      '.lr-stage{position:relative;overflow:hidden;background:#070b17;border-radius:12px;box-shadow:0 0 0 1px #1d2a4a;max-width:100%;touch-action:manipulation;user-select:none}' +
      '.lr-el{position:absolute;box-sizing:border-box;display:flex;min-width:0}' +
      '.lr-el>span{white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%;pointer-events:none}' +
      '.lr-btn{cursor:pointer;transition:filter .12s,transform .08s;touch-action:manipulation}.lr-btn:active{filter:brightness(1.2);transform:scale(.98)}' +
      '.lr-input{width:100%;height:100%;border:0;background:transparent;outline:none;padding:2px 6px;box-sizing:border-box}' +
      '.lr-scroll{display:block!important;overflow:auto!important;scrollbar-width:thin;scrollbar-color:#2fb6ff #0d1528;-webkit-overflow-scrolling:touch;touch-action:pan-x pan-y}' +
      '.lr-scroll::-webkit-scrollbar{width:8px;height:8px}' +
      '.lr-scroll::-webkit-scrollbar-thumb{background:#2fb6ff;border-radius:8px}' +
      '.lr-scroll::-webkit-scrollbar-track{background:#0d1528;border-radius:8px}' +
      '.lr-inner{position:relative;flex:none}';
    document.head.appendChild(st);
  }

  function applyLayoutToContainer(inst, container, w, h) {
    const listLayout = inst.kids.find(k => k.cls === 'UIListLayout');
    const gridLayout = inst.kids.find(k => k.cls === 'UIGridLayout');
    const pad = inst.kids.find(k => k.cls === 'UIPadding');
    if (pad) {
      const pt = (pad.props.PaddingTop?.ox || 0) + (pad.props.PaddingTop?.sx || 0) * h;
      const pb = (pad.props.PaddingBottom?.ox || 0) + (pad.props.PaddingBottom?.sx || 0) * h;
      const pl = (pad.props.PaddingLeft?.ox || 0) + (pad.props.PaddingLeft?.sx || 0) * w;
      const pr = (pad.props.PaddingRight?.ox || 0) + (pad.props.PaddingRight?.sx || 0) * w;
      container.style.padding = `${pt}px ${pr}px ${pb}px ${pl}px`;
    }
    if (listLayout) {
      container.style.display = 'flex';
      container.style.flexDirection = listLayout.props.FillDirection === 'Horizontal' ? 'row' : 'column';
      const gap = (listLayout.props.Padding?.ox || 0) + (listLayout.props.Padding?.sx || 0) * h;
      container.style.gap = gap + 'px';
      container.style.alignItems = listLayout.props.FillDirection === 'Horizontal'
        ? (YA[listLayout.props.VerticalAlignment] || 'flex-start')
        : (XA[listLayout.props.HorizontalAlignment] || 'flex-start');
      container.style.justifyContent = listLayout.props.FillDirection === 'Horizontal'
        ? (XA[listLayout.props.HorizontalAlignment] || 'flex-start')
        : (YA[listLayout.props.VerticalAlignment] || 'flex-start');
    } else if (gridLayout) {
      container.style.display = 'grid';
      const cw = (gridLayout.props.CellSize?.ox || 100) + (gridLayout.props.CellSize?.sx || 0) * w;
      const ch = (gridLayout.props.CellSize?.oy || 100) + (gridLayout.props.CellSize?.sy || 0) * h;
      const gx = (gridLayout.props.CellPadding?.ox || 5) + (gridLayout.props.CellPadding?.sx || 0) * w;
      const gy = (gridLayout.props.CellPadding?.oy || 5) + (gridLayout.props.CellPadding?.sy || 0) * h;
      container.style.gridTemplateColumns = `repeat(auto-fill, ${cw}px)`;
      container.style.gridAutoRows = `${ch}px`;
      container.style.gap = `${gy}px ${gx}px`;
    }
    return !!(listLayout || gridLayout);
  }

  function drawNode(inst, parentEl, pw, ph, inLayout = false) {
    if (!GUI_RE.test(inst.cls)) return;
    const p = inst.props;
    const el = document.createElement('div');
    el.className = 'lr-el' + (/Button$/.test(inst.cls) ? ' lr-btn' : '');
    el.dataset.cls = inst.cls;
    inst._dom = el;

    let textSpan = null, inputEl = null, imgLabel = null;
    if (/^(TextLabel|TextButton)$/.test(inst.cls)) {
      textSpan = document.createElement('span');
      el.appendChild(textSpan);
    } else if (inst.cls === 'TextBox') {
      inputEl = document.createElement('input');
      inputEl.className = 'lr-input';
      inputEl.type = 'text';
      inputEl.addEventListener('input', () => {
        p.Text = inputEl.value;
        if (inst._propSignals.has('Text')) inst._propSignals.get('Text').Fire(p.Text);
        if (inst._signals.has('Changed')) inst._signals.get('Changed').Fire('Text');
      });
      inputEl.addEventListener('focus', () => {
        if (p.ClearTextOnFocus) { p.Text = ''; inputEl.value = ''; }
        if (inst._signals.has('Focused')) inst._signals.get('Focused').Fire();
      });
      inputEl.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
          inputEl.blur();
          if (inst._signals.has('FocusLost')) inst._signals.get('FocusLost').Fire(true);
        }
      });
      inputEl.addEventListener('blur', () => {
        if (inst._signals.has('FocusLost')) inst._signals.get('FocusLost').Fire(false);
      });
      el.appendChild(inputEl);
    } else if (/^Image(Label|Button)$/.test(inst.cls)) {
      imgLabel = document.createElement('span');
      imgLabel.style.opacity = '.75';
      imgLabel.style.fontSize = '11px';
      el.appendChild(imgLabel);
    }

    // Per-element InputBegan/Ended/Changed (hover, touch, mouse) for libs that listen on frames
    const fireInput = (sig, e, type) => {
      const sg = inst._signals.get(sig);
      if (!sg) return;
      // Roblox: Input.Position = إحداثيات الشاشة (وليس نسبة للعنصر). النسبي للعنصر كان يسبب اهتزاز/اختفاء القائمة عند السحب
      const stg = el.closest('.lr-stage');
      const r = (stg || el).getBoundingClientRect();
      const io = new Inst('InputObject', inst._rt);
      io.props.UserInputType = type;
      io.props.KeyCode = 'Unknown';
      io.props.UserInputState = sig === 'InputBegan' ? 'Begin' : sig === 'InputEnded' ? 'End' : 'Change';
      io.props.Position = V3(Math.round(e.clientX - r.left), Math.round(e.clientY - r.top), 0);
      sg.Fire(io, false);
    };
    el.addEventListener('pointerdown', e => {
      // التقاط المؤشر ليستمر السحب حتى لو خرج الإصبع من الإطار (مثل Roblox)
      if (inst._signals.has('InputChanged') && e.target === el) { try { el.setPointerCapture(e.pointerId); } catch (_) {} }
      fireInput('InputBegan', e, e.pointerType === 'touch' ? 'Touch' : 'MouseButton1');
    });
    el.addEventListener('pointerup', e => fireInput('InputEnded', e, e.pointerType === 'touch' ? 'Touch' : 'MouseButton1'));
    el.addEventListener('pointermove', e => fireInput('InputChanged', e, e.pointerType === 'touch' ? 'Touch' : 'MouseMovement'));
    el.addEventListener('pointerenter', e => fireInput('InputBegan', e, 'MouseMovement'));
    el.addEventListener('pointerleave', e => fireInput('InputEnded', e, 'MouseMovement'));

    // Button & touch/pointer interactions
    if (/Button$/.test(inst.cls) || p.Active) {
      el.addEventListener('pointerdown', e => {
        e.stopPropagation();
        if (inst._signals.has('MouseButton1Down')) inst._signals.get('MouseButton1Down').Fire(e.clientX, e.clientY);
      });
      el.addEventListener('pointerup', e => {
        e.stopPropagation();
        if (inst._signals.has('MouseButton1Up')) inst._signals.get('MouseButton1Up').Fire(e.clientX, e.clientY);
      });
      el.addEventListener('click', e => {
        e.stopPropagation();
        if (inst._signals.has('MouseButton1Click')) inst._signals.get('MouseButton1Click').Fire();
        if (inst._signals.has('Activated')) inst._signals.get('Activated').Fire();
      });
      el.addEventListener('pointerenter', () => {
        if (inst._signals.has('MouseEnter')) inst._signals.get('MouseEnter').Fire();
      });
      el.addEventListener('pointerleave', () => {
        if (inst._signals.has('MouseLeave')) inst._signals.get('MouseLeave').Fire();
      });
    }

    let inner = null;
    if (inst.cls === 'ScrollingFrame') {
      el.classList.add('lr-scroll');
      inner = document.createElement('div');
      inner.className = 'lr-inner';
      el.appendChild(inner);
    }

    const updateDom = () => {
      const w = Math.max(0, p.Size.sx * pw + p.Size.ox);
      const h = Math.max(0, p.Size.sy * ph + p.Size.oy);
      const x = p.Position.sx * pw + p.Position.ox;
      const y = p.Position.sy * ph + p.Position.oy;
      const ap = p.AnchorPoint || { x: 0, y: 0 };

      el.style.display = p.Visible === false ? 'none' : (inst.cls === 'ScrollingFrame' ? 'block' : 'flex');
      el.style.position = inLayout ? 'relative' : 'absolute';
      if (!inLayout) {
        el.style.left = x + 'px';
        el.style.top = y + 'px';
      }
      el.style.width = p.AutomaticSize === 'X' || p.AutomaticSize === 'XY' ? 'auto' : (w + 'px');
      el.style.height = p.AutomaticSize === 'Y' || p.AutomaticSize === 'XY' ? 'auto' : (h + 'px');
      el.style.zIndex = String(p.ZIndex | 0);
      el.style.order = String(p.LayoutOrder | 0);
      el.style.overflow = p.ClipsDescendants ? 'hidden' : 'visible';

      const uiScale = inst.kids.find(k => k.cls === 'UIScale');
      const sc = uiScale ? (uiScale.props.Scale ?? 1) : 1;
      const rot = p.Rotation || 0;
      const tx = -ap.x * 100, ty = -ap.y * 100;
      el.style.transform = `translate(${tx}%, ${ty}%) rotate(${rot}deg) scale(${sc})`;
      el.style.transformOrigin = `${ap.x * 100}% ${ap.y * 100}%`;

      if (inst.cls === 'CanvasGroup') el.style.opacity = String(1 - (p.GroupTransparency || 0));

      // Background & UIGradient
      const grad = inst.kids.find(k => k.cls === 'UIGradient');
      if (grad && grad.props.Color?.keypoints?.length >= 2) {
        const stops = grad.props.Color.keypoints.map(kp => `${rgba(kp.c, 1 - (p.BackgroundTransparency || 0))} ${Math.round(kp.t * 100)}%`).join(', ');
        el.style.background = `linear-gradient(${(grad.props.Rotation || 0) + 90}deg, ${stops})`;
      } else {
        el.style.background = rgba(p.BackgroundColor3, 1 - (p.BackgroundTransparency || 0));
      }

      // UICorner
      const corner = inst.kids.find(k => k.cls === 'UICorner');
      if (corner) {
        const r = corner.props.CornerRadius;
        el.style.borderRadius = Math.max(0, r.ox + r.sx * Math.min(w, h)) + 'px';
      } else {
        el.style.borderRadius = '0px';
      }

      // UIStroke
      const stroke = inst.kids.find(k => k.cls === 'UIStroke');
      if (stroke) {
        const stA = 1 - (stroke.props.Transparency || 0);
        el.style.border = `${stroke.props.Thickness || 1}px solid ${rgba(stroke.props.Color, stA)}`;
      } else if (p.BorderSizePixel > 0 && !corner) {
        el.style.border = `${p.BorderSizePixel}px solid ${rgba(p.BorderColor3, 1)}`;
      } else {
        el.style.border = 'none';
      }

      if (textSpan) {
        el.style.justifyContent = XA[p.TextXAlignment] || 'center';
        el.style.alignItems = YA[p.TextYAlignment] || 'center';
        textSpan.textContent = p.Text == null ? '' : String(p.Text);
        textSpan.style.color = rgba(p.TextColor3, 1 - (p.TextTransparency || 0));
        textSpan.style.fontSize = (p.TextSize || 14) + 'px';
        textSpan.style.fontFamily = /Code/.test(p.Font) ? 'monospace' : 'system-ui,sans-serif';
        textSpan.style.whiteSpace = p.TextWrapped ? 'pre-wrap' : 'pre';
      }

      if (inputEl) {
        inputEl.value = p.Text == null ? '' : String(p.Text);
        inputEl.placeholder = p.PlaceholderText == null ? '' : String(p.PlaceholderText);
        inputEl.style.color = rgba(p.TextColor3, 1 - (p.TextTransparency || 0));
        inputEl.style.fontSize = (p.TextSize || 14) + 'px';
        inputEl.style.textAlign = p.TextXAlignment === 'Left' ? 'left' : p.TextXAlignment === 'Right' ? 'right' : 'center';
      }

      if (imgLabel) {
        const img = String(p.Image || '');
        let src = '';
        if (/^https?:\/\//i.test(img)) src = img;
        else if (/^(rbxassetid:\/\/|rbxasset:\/\/|https?:\/\/www\.roblox\.com\/asset\/?\?id=)?(\d{5,})$/i.test(img.replace(/^.*[?=\/](\d{5,})$/, '$1'))) {
          const m = img.match(/(\d{5,})/); if (m) src = '/api/asset?id=' + m[1];
        }
        if (src) {
          imgLabel.style.cssText = 'position:absolute;inset:0;pointer-events:none;border-radius:inherit;background:center/contain no-repeat url("' + src.replace(/["()\\]/g, '') + '");opacity:' + (1 - (p.ImageTransparency || 0));
          imgLabel.textContent = '';
        } else if (img) {
          imgLabel.textContent = '🖼️ ' + img.slice(0, 16);
        } else {
          imgLabel.textContent = 'صورة';
        }
      }

      if (inner) {
        const cs = p.CanvasSize;
        const cw = Math.max(w, cs.sx * w + cs.ox);
        const ch = Math.max(h, cs.sy * h + cs.oy);
        inner.style.width = cw + 'px';
        inner.style.height = ch + 'px';
        applyLayoutToContainer(inst, inner, cw, ch);
      } else {
        applyLayoutToContainer(inst, el, w, h);
      }
      // الإصلاح: UIListLayout/Grid يفرض display:flex فيتجاهل Visible=false وتتراكم الصفحات
      if (p.Visible === false) el.style.display = 'none';
      // سحب أصلي لـ Draggable (يظهر الإطار فوق الباقي أثناء السحب)
      if (p.Draggable && !el._ibDrag) {
        el._ibDrag = true;
        el.style.touchAction = 'none';
        let sx = 0, sy = 0, ox = 0, oy = 0, on = false;
        el.addEventListener('pointerdown', e => {
          if (e.target.closest && e.target.closest('input,textarea')) return;
          on = true; sx = e.clientX; sy = e.clientY;
          ox = el.offsetLeft; oy = el.offsetTop;
          try { el.setPointerCapture(e.pointerId); } catch (_) {}
          el.style.zIndex = String((p.ZIndex | 0) + 1000);
        });
        el.addEventListener('pointermove', e => {
          if (!on) return;
          const nx = ox + e.clientX - sx, ny = oy + e.clientY - sy;
          el.style.left = nx + 'px'; el.style.top = ny + 'px';
          p.Position = UD(0, nx, 0, ny);
        });
        const end = () => { on = false; el.style.zIndex = String(p.ZIndex | 0); };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
      }
    };

    inst._updateDom = updateDom;
    updateDom();

    const container = inner || el;
    const isLayout = inst.kids.some(k => k.cls === 'UIListLayout' || k.cls === 'UIGridLayout');
    const w = Math.max(0, p.Size.sx * pw + p.Size.ox);
    const h = Math.max(0, p.Size.sy * ph + p.Size.oy);
    inst.kids.forEach(k => drawNode(k, container, w, h, isLayout));

    inst._syncAttach = () => {
      if (inst.parent && inst.parent._dom) {
        const target = inst.parent._dom.querySelector(':scope > .lr-inner') || inst.parent._dom;
        if (!el.parentNode) target.appendChild(el);
      }
    };

    parentEl.appendChild(el);
  }

  function render(rt, host, W, H) {
    ensureStyle();
    const stage = document.createElement('div');
    stage.className = 'lr-stage';
    stage.style.width = W + 'px';
    stage.style.height = H + 'px';
    stage.tabIndex = 0;

    // Wire UserInputService DOM events (Mouse, Keyboard, Touch)
    const makeInputObj = (type, keyCode, pos) => {
      const inp = new Inst('InputObject', rt);
      inp.props.UserInputType = type;
      inp.props.KeyCode = keyCode || 'Unknown';
      inp.props.Position = V3(pos?.x || 0, pos?.y || 0, 0);
      return inp;
    };
    const relPos = e => {
      const r = stage.getBoundingClientRect();
      const cx = e.touches ? e.touches[0].clientX : e.clientX;
      const cy = e.touches ? e.touches[0].clientY : e.clientY;
      return { x: Math.round(cx - r.left), y: Math.round(cy - r.top) };
    };

    stage.addEventListener('pointerdown', e => {
      const p = relPos(e);
      rt.setMousePos(p.x, p.y);
      const t = e.pointerType === 'touch' ? 'Touch' : 'MouseButton1';
      rt.uis.props.InputBegan.Fire(makeInputObj(t, null, p), false);
      if (e.pointerType === 'touch') rt.uis.props.TouchStarted.Fire(makeInputObj('Touch', null, p), false);
    });
    stage.addEventListener('pointermove', e => {
      const p = relPos(e);
      rt.setMousePos(p.x, p.y);
      rt.uis.props.InputChanged.Fire(makeInputObj('MouseMovement', null, p), false);
    });
    stage.addEventListener('pointerup', e => {
      const p = relPos(e);
      const t = e.pointerType === 'touch' ? 'Touch' : 'MouseButton1';
      rt.uis.props.InputEnded.Fire(makeInputObj(t, null, p), false);
      if (e.pointerType === 'touch') {
        rt.uis.props.TouchEnded.Fire(makeInputObj('Touch', null, p), false);
        rt.uis.props.TouchTap.Fire([V2(p.x, p.y)], false);
      }
    });
    stage.addEventListener('keydown', e => {
      const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
      rt.pressedKeys.add(k);
      rt.uis.props.InputBegan.Fire(makeInputObj('Keyboard', k, { x: 0, y: 0 }), false);
    });
    stage.addEventListener('keyup', e => {
      const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
      rt.pressedKeys.delete(k);
      rt.uis.props.InputEnded.Fire(makeInputObj('Keyboard', k, { x: 0, y: 0 }), false);
    });

    const mountRoot = (rootInst, baseZ) => {
      rootInst._dom = stage;
      rootInst.kids.forEach(c => {
        if (c.cls === 'ScreenGui') {
          if (c.props.Enabled === false) return;
          c._dom = stage;
          c.kids.forEach(k => drawNode(k, stage, W, H, false));
        } else {
          drawNode(c, stage, W, H, false);
        }
      });
      void baseZ;
    };

    mountRoot(rt.playerGui, 1);
    mountRoot(rt.coreGui, 1000);
    host.replaceChildren(stage);
  }

  // ================= Public API =================
  let activeSession = null;

  function stop() {
    if (activeSession) {
      activeSession.aborted = true;
      if (activeSession.rt) activeSession.rt.cleanup();
      activeSession = null;
    }
  }

  function run(code, opts) {
    stop();
    opts = opts || {};
    const sessionCtrl = { captured: [], onCapture: opts.onCapture, aborted: false, rt: null, lenient: opts.lenient !== false, fetchText: opts.fetchText, vw: opts.width || 600, vh: opts.height || 300 };
    activeSession = sessionCtrl;

    const logs = [];
    let error = null;
    const rt = createRuntime({
      log: s => { logs.push(s); if (opts.onLog) opts.onLog(logs); },
      warn: s => { logs.push('⚠ ' + s); if (opts.onLog) opts.onLog(logs); },
      notify: n => { if (opts.onNotify) opts.onNotify(n); }
    }, sessionCtrl);
    if (opts.placeId) rt.setPlaceId(Number(opts.placeId) || 0);
    sessionCtrl.rt = rt;

    try {
      const ast = parse(code);
      let rendered = false;
      const ensureRender = () => {
        if (!rendered && opts.host) {
          rendered = true;
          render(rt, opts.host, opts.width || 400, opts.height || 560);
        }
      };
      rt.run(ast, () => {
        ensureRender();
        rt.startRunServiceLoop();
        if (opts.onDone) opts.onDone({ logs, error });
      }, e => {
        ensureRender();
        error = e instanceof LuaError ? e.message : 'خطأ داخلي: ' + (e && e.message);
        if (opts.onDone) opts.onDone({ logs, error });
      });
      ensureRender();
    } catch (e) {
      error = e instanceof LuaError ? e.message : 'خطأ داخلي: ' + (e && e.message);
    }
    return { logs, error, stop, captured: sessionCtrl.captured };
  }

  global.IBLuau = { run, stop, parse, lex, LuaError };
})(typeof window !== 'undefined' ? window : globalThis);
