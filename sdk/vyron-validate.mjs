// Built from sdk/validate.ts: npx esbuild sdk/validate.ts --bundle --platform=node --format=esm --outfile=sdk/vyron-validate.mjs

// sdk/validate.ts
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

// src/studio/expr.ts
var NAMES = {
  time: "",
  hour: "",
  minute: "",
  second: "",
  day: "",
  month: "",
  year: "",
  weekday: "",
  date: "",
  cpu: "system.cpu",
  ram: "system.ram",
  gpu: "system.gpu",
  disk: "system.storage",
  down: "system.net",
  up: "system.net",
  battery: "system.battery",
  charging: "system.battery"
};
var num = (v) => typeof v === "number" ? v : typeof v === "boolean" ? Number(v) : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null;
var say = (v) => v === null ? "\u2014" : String(v);
var math = (fn) => (args) => {
  const n = args.map(num);
  if (!n.length || n.some((x) => x === null)) return null;
  const out = fn(...n);
  return Number.isFinite(out) ? out : null;
};
var FUNCTIONS = {
  min: math(Math.min),
  max: math(Math.max),
  round: math((v, places = 0) => Math.round(v * 10 ** places) / 10 ** places),
  floor: math(Math.floor),
  ceil: math(Math.ceil),
  abs: math(Math.abs),
  pad: ([v = null, width = 2]) => say(v).padStart(Math.min(12, Math.max(0, num(width) ?? 2)), "0"),
  upper: ([v = null]) => say(v).toUpperCase(),
  lower: ([v = null]) => say(v).toLowerCase(),
  size: ([v = null]) => {
    const n = num(v);
    if (n === null) return null;
    return n >= 2 ** 30 ? `${(n / 2 ** 30).toFixed(1)} GB` : n >= 2 ** 20 ? `${(n / 2 ** 20).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;
  }
};
var LEVELS = [["||"], ["&&"], ["==", "!="], ["<", ">", "<=", ">="], ["+", "-"], ["*", "/", "%"]];
var TOKEN = /\s*(?:(\d+(?:\.\d+)?)|'([^']*)'|"([^"]*)"|(var\.[A-Za-z_]\w{0,23}|[A-Za-z_]\w{0,23})|(\|\||&&|==|!=|<=|>=|[-+*/%<>!?:(),]))/y;
var MAX_EXPRESSION = 200;
function parse(source) {
  if (source.length > MAX_EXPRESSION) throw new Error("The expression is too long.");
  const tokens = [];
  TOKEN.lastIndex = 0;
  const text = source.trimEnd();
  while (TOKEN.lastIndex < text.length) {
    const at = TOKEN.lastIndex;
    const m = TOKEN.exec(text);
    if (!m) throw new Error(`Cannot read "${text.slice(at).trim().slice(0, 12)}".`);
    if (m[1] !== void 0) tokens.push(["number", m[1]]);
    else if (m[2] !== void 0) tokens.push(["text", m[2]]);
    else if (m[3] !== void 0) tokens.push(["text", m[3]]);
    else if (m[4] !== void 0) tokens.push(["word", m[4]]);
    else tokens.push(["sign", m[5]]);
  }
  let i = 0;
  let depth = 0;
  const sign = (s) => tokens[i]?.[0] === "sign" && tokens[i][1] === s;
  const need = (s) => {
    if (!sign(s)) throw new Error(`"${s}" is missing.`);
    i++;
  };
  const whole = () => {
    if (++depth > 24) throw new Error("The expression is nested too deeply.");
    let node2 = level(0);
    if (sign("?")) {
      i++;
      const a = whole();
      need(":");
      node2 = { k: "if", c: node2, a, b: whole() };
    }
    depth--;
    return node2;
  };
  const level = (n) => {
    if (n === LEVELS.length) return single();
    let node2 = level(n + 1);
    while (tokens[i]?.[0] === "sign" && LEVELS[n].includes(tokens[i][1])) {
      const o = tokens[i++][1];
      node2 = { k: "op", o, a: node2, b: level(n + 1) };
    }
    return node2;
  };
  const single = () => {
    const t = tokens[i++];
    if (!t) throw new Error("The expression stops too early.");
    const [kind, word] = t;
    if (kind === "number") return { k: "value", v: Number(word) };
    if (kind === "text") return { k: "value", v: word };
    if (kind === "sign") {
      if (word === "!" || word === "-") {
        if (++depth > 24) throw new Error("The expression is nested too deeply.");
        const a = single();
        depth--;
        return { k: word === "!" ? "not" : "neg", a };
      }
      if (word === "(") {
        const node2 = whole();
        need(")");
        return node2;
      }
      throw new Error(`"${word}" is not expected here.`);
    }
    if (word === "true" || word === "false") return { k: "value", v: word === "true" };
    if (word.startsWith("var.")) return { k: "var", n: word.slice(4) };
    if (sign("(")) {
      if (!Object.hasOwn(FUNCTIONS, word)) throw new Error(`There is no function "${word}".`);
      i++;
      const a = [];
      if (!sign(")")) {
        do
          a.push(whole());
        while (sign(",") && ++i);
      }
      need(")");
      return { k: "call", f: word, a };
    }
    if (!Object.hasOwn(NAMES, word)) throw new Error(`There is no value "${word}". Your own values are written var.${word}.`);
    return { k: "name", n: word };
  };
  const node = whole();
  if (i < tokens.length) throw new Error(`"${tokens[i][1]}" is not expected here.`);
  return node;
}
var inBraces = (text) => [...text.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]);
function namesIn(source) {
  const names = [];
  const vars = [];
  const walk = (n) => {
    if (n.k === "name") names.push(n.n);
    else if (n.k === "var") vars.push(n.n);
    else if (n.k === "call") n.a.forEach(walk);
    else if (n.k === "not" || n.k === "neg") walk(n.a);
    else if (n.k === "op") [n.a, n.b].forEach(walk);
    else if (n.k === "if") [n.c, n.a, n.b].forEach(walk);
  };
  walk(parse(source));
  return { names, vars };
}

// src/studio/format.ts
var FORMAT = "vyron.widget";
var VERSION = 1;
var ELEMENT_TYPES = ["text", "image", "icon", "button", "shape", "graph", "progress", "clock", "toggle", "slider", "use"];
var PERMISSIONS = {
  "system.cpu": ["Read how busy the processor is", "\u0642\u0631\u0627\u0621\u0629 \u0627\u0646\u0634\u063A\u0627\u0644 \u0627\u0644\u0645\u0639\u0627\u0644\u062C"],
  "system.ram": ["Read how much memory is in use", "\u0642\u0631\u0627\u0621\u0629 \u0627\u0633\u062A\u062E\u062F\u0627\u0645 \u0627\u0644\u0630\u0627\u0643\u0631\u0629"],
  "system.gpu": ["Read how busy the graphics card is", "\u0642\u0631\u0627\u0621\u0629 \u0627\u0646\u0634\u063A\u0627\u0644 \u0643\u0631\u062A \u0627\u0644\u0634\u0627\u0634\u0629"],
  "system.storage": ["Read how full the drive is", "\u0642\u0631\u0627\u0621\u0629 \u0627\u0645\u062A\u0644\u0627\u0621 \u0627\u0644\u0642\u0631\u0635"],
  "system.net": ["Read network traffic totals", "\u0642\u0631\u0627\u0621\u0629 \u062D\u062C\u0645 \u062D\u0631\u0643\u0629 \u0627\u0644\u0634\u0628\u0643\u0629"],
  "system.battery": ["Read the battery level", "\u0642\u0631\u0627\u0621\u0629 \u0645\u0633\u062A\u0648\u0649 \u0627\u0644\u0628\u0637\u0627\u0631\u064A\u0629"],
  media: ["Press the play, next and previous keys", "\u0627\u0644\u0636\u063A\u0637 \u0639\u0644\u0649 \u0623\u0632\u0631\u0627\u0631 \u0627\u0644\u062A\u0634\u063A\u064A\u0644 \u0648\u0627\u0644\u062A\u0627\u0644\u064A \u0648\u0627\u0644\u0633\u0627\u0628\u0642"]
};
var ICONS = ["star", "heart", "sun", "moon", "cloud", "bell", "clock", "calendar", "check", "plus", "minus", "play", "pause", "next", "prev", "cpu", "memory", "disk", "wifi", "battery", "music", "folder", "home", "zap", "flag", "coffee", "book", "leaf"];
var LIMIT = { elements: 80, vars: 20, image: 3e5, file: 2e6, depth: 3, parts: 6 };
var ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
var NAME = /^[A-Za-z_]\w{0,23}$/;
var HEX = /^#[0-9a-f]{6}$/i;
var PICTURE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
var isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
var FIELDS = {
  text: ["text", "size", "align", "bold", "color"],
  image: ["src", "radius", "alpha"],
  icon: ["icon", "color", "action"],
  button: ["text", "size", "color", "radius", "alpha", "action"],
  shape: ["shape", "color", "radius", "alpha"],
  graph: ["value", "color", "max"],
  progress: ["value", "color", "style", "max"],
  clock: ["face", "seconds", "hour24", "color", "size"],
  toggle: ["var", "text", "color"],
  slider: ["var", "min", "max", "color"],
  use: ["component"]
};
function check(raw) {
  const errors = [];
  const warnings = [];
  const bad = (at, message) => void errors.push({ at, message });
  if (!isObject(raw)) return { def: null, errors: [{ at: "", message: "A widget is a JSON object." }], warnings };
  if (raw.format !== FORMAT) bad("format", `"format" must be "${FORMAT}".`);
  if (raw.version !== VERSION) bad("version", `This VYRON reads version ${VERSION}.`);
  const known = ["format", "version", "id", "name", "author", "license", "description", "width", "height", "permissions", "vars", "elements"];
  for (const key of Object.keys(raw)) if (!known.includes(key)) warnings.push({ at: key, message: "This field is not part of the format and is dropped." });
  const words = (key, max, required = false) => {
    const v = raw[key];
    if (v === void 0 || v === "") {
      if (required) bad(key, "This is needed.");
      return "";
    }
    if (typeof v !== "string" || v.length > max) {
      bad(key, `Text of at most ${max} letters.`);
      return "";
    }
    return v;
  };
  const number = (v, at, min, max, fallback) => {
    if (v === void 0) return fallback;
    if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) {
      bad(at, `A number from ${min} to ${max}.`);
      return fallback;
    }
    return Math.round(v * 100) / 100;
  };
  const id = words("id", 40, true);
  if (id && !ID.test(id)) bad("id", "Small letters, numbers and dashes, 2 to 40.");
  const permissions = [];
  if (raw.permissions !== void 0 && !Array.isArray(raw.permissions)) bad("permissions", "A list.");
  for (const p of Array.isArray(raw.permissions) ? raw.permissions : []) {
    if (typeof p !== "string" || !Object.hasOwn(PERMISSIONS, p)) bad("permissions", `Unknown permission "${String(p).slice(0, 30)}".`);
    else if (!permissions.includes(p)) permissions.push(p);
  }
  const vars = {};
  if (raw.vars !== void 0 && !isObject(raw.vars)) bad("vars", "An object of names and starting values.");
  const entries = isObject(raw.vars) ? Object.entries(raw.vars) : [];
  if (entries.length > LIMIT.vars) bad("vars", `At most ${LIMIT.vars} values.`);
  for (const [name, v] of entries.slice(0, LIMIT.vars)) {
    if (!NAME.test(name) || name === "__proto__") bad(`vars.${name.slice(0, 24)}`, "A name of letters, numbers and _.");
    else if (!(typeof v === "boolean" || typeof v === "number" && Number.isFinite(v) || typeof v === "string" && v.length <= 200)) bad(`vars.${name}`, "A number, true or false, or short text.");
    else vars[name] = v;
  }
  const used = /* @__PURE__ */ new Set();
  const expression = (source, at) => {
    if (source.length > MAX_EXPRESSION) return bad(at, "The expression is too long.");
    try {
      const found = namesIn(source);
      for (const n of found.names) {
        const needs = NAMES[n];
        if (needs) {
          used.add(needs);
          if (!permissions.includes(needs)) bad(at, `"${n}" needs the permission "${needs}".`);
        }
      }
      for (const v of found.vars) if (!Object.hasOwn(vars, v)) bad(at, `var.${v} is not listed in "vars".`);
    } catch (e) {
      bad(at, e.message);
    }
  };
  if (!Array.isArray(raw.elements)) bad("elements", "A list of elements.");
  const list = Array.isArray(raw.elements) ? raw.elements : [];
  if (list.length > LIMIT.elements) bad("elements", `At most ${LIMIT.elements} elements.`);
  const ids = /* @__PURE__ */ new Set();
  const elements = [];
  list.slice(0, LIMIT.elements).forEach((item, i) => {
    const at = `elements[${i}]`;
    if (!isObject(item)) return bad(at, "An object.");
    const type = item.type;
    if (!ELEMENT_TYPES.includes(type)) return bad(`${at}.type`, `Unknown element "${String(item.type).slice(0, 20)}".`);
    const eid = typeof item.id === "string" && /^[\w-]{1,24}$/.test(item.id) && !ids.has(item.id) ? item.id : `e${i + 1}-${type}`;
    ids.add(eid);
    const out = {
      id: eid,
      type,
      x: number(item.x, `${at}.x`, -720, 720, 0),
      y: number(item.y, `${at}.y`, -640, 640, 0),
      w: number(item.w, `${at}.w`, 1, 720, 80),
      h: number(item.h, `${at}.h`, 1, 640, 40)
    };
    const fields = FIELDS[type];
    for (const key of Object.keys(item)) if (!["id", "type", "x", "y", "w", "h", "show", ...fields].includes(key)) warnings.push({ at: `${at}.${key}`, message: `"${type}" has no such setting; it is dropped.` });
    if (item.show !== void 0 && item.show !== "") {
      if (typeof item.show !== "string") bad(`${at}.show`, "An expression.");
      else {
        out.show = item.show;
        expression(item.show, `${at}.show`);
      }
    }
    const has = (key) => fields.includes(key) && item[key] !== void 0 && item[key] !== "";
    if (has("color")) typeof item.color === "string" && HEX.test(item.color) ? out.color = item.color : bad(`${at}.color`, "A colour such as #ffc4d8.");
    if (has("alpha")) out.alpha = number(item.alpha, `${at}.alpha`, 0, 100, 100);
    if (has("radius")) out.radius = number(item.radius, `${at}.radius`, 0, 400, 0);
    if (has("size")) out.size = number(item.size, `${at}.size`, 6, 200, 14);
    if (has("min")) out.min = number(item.min, `${at}.min`, -1e12, 1e12, 0);
    if (has("max")) out.max = number(item.max, `${at}.max`, -1e12, 1e12, 100);
    for (const key of ["bold", "seconds", "hour24"]) if (has(key)) out[key] = item[key] === true;
    if (has("align")) out.align = item.align === "center" || item.align === "end" ? item.align : "start";
    if (has("shape")) out.shape = item.shape === "circle" || item.shape === "line" ? item.shape : "rect";
    if (has("style")) out.style = item.style === "ring" ? "ring" : "bar";
    if (has("face")) out.face = item.face === "analog" ? "analog" : "digital";
    if (has("icon")) ICONS.includes(item.icon) ? out.icon = item.icon : bad(`${at}.icon`, "Not one of the built-in icons.");
    if (has("text")) {
      if (typeof item.text !== "string" || item.text.length > 500) bad(`${at}.text`, "Text of at most 500 letters.");
      else {
        out.text = item.text;
        for (const source of inBraces(item.text)) expression(source, `${at}.text`);
      }
    }
    if (has("src")) {
      if (typeof item.src !== "string" || item.src.length > LIMIT.image || !PICTURE.test(item.src)) bad(`${at}.src`, "A PNG, JPEG or WebP picture kept inside the widget, under 220 KB. Web addresses and file paths are not allowed.");
      else out.src = item.src;
    }
    if (fields.includes("value")) {
      if (typeof item.value !== "string" || !item.value) bad(`${at}.value`, "An expression, for example cpu.");
      else {
        out.value = item.value;
        expression(item.value, `${at}.value`);
      }
    }
    if (fields.includes("var")) {
      if (typeof item.var !== "string" || !Object.hasOwn(vars, item.var)) bad(`${at}.var`, 'The name of one of the widget\u2019s "vars".');
      else out.var = item.var;
    }
    if (fields.includes("component")) {
      if (typeof item.component !== "string" || !ID.test(item.component)) bad(`${at}.component`, "The id of a component.");
      else if (item.component === id) bad(`${at}.component`, "A component cannot contain itself.");
      else out.component = item.component;
    }
    if (fields.includes("action") && item.action !== void 0) {
      const a = item.action;
      const target = isObject(a) && typeof a.var === "string" && Object.hasOwn(vars, a.var) ? a.var : "";
      if (!isObject(a)) bad(`${at}.action`, 'An object such as {"do":"add","var":"count","by":1}.');
      else if (a.do === "media" && (a.key === "prev" || a.key === "play" || a.key === "next")) {
        out.action = { do: "media", key: a.key };
        used.add("media");
        if (!permissions.includes("media")) bad(`${at}.action`, 'Media keys need the permission "media".');
      } else if (a.do === "add" && target) out.action = { do: "add", var: target, by: number(a.by, `${at}.action.by`, -1e9, 1e9, 1) };
      else if (a.do === "toggle" && target) out.action = { do: "toggle", var: target };
      else if (a.do === "set" && target && typeof a.value === "string") {
        out.action = { do: "set", var: target, value: a.value };
        expression(a.value, `${at}.action.value`);
      } else bad(`${at}.action`, '"do" is add, set, toggle or media, and "var" is one of the widget\u2019s "vars".');
    }
    elements.push(out);
  });
  for (const p of permissions) if (!used.has(p)) warnings.push({ at: "permissions", message: `"${p}" is asked for but not used.` });
  if (elements.filter((e) => e.type === "use").length > LIMIT.parts) bad("elements", `At most ${LIMIT.parts} components inside one widget.`);
  const def = {
    format: FORMAT,
    version: VERSION,
    id,
    name: words("name", 40, true),
    author: words("author", 40),
    license: words("license", 40),
    description: words("description", 300),
    width: number(raw.width, "width", 120, 720, 260),
    height: number(raw.height, "height", 90, 640, 160),
    permissions,
    vars,
    elements
  };
  let inside = 0;
  const safe = { ...def, elements: def.elements.filter((e) => e.type !== "use" || ++inside <= LIMIT.parts) };
  return { def: errors.length ? null : def, partial: safe, errors, warnings };
}

// sdk/validate.ts
var failed = false;
var say2 = (line) => process.stdout.write(line + "\n");
for (const file of process.argv.slice(2)) {
  let raw;
  try {
    const text = readFileSync(file, "utf8");
    if (text.length > 4e6) throw new Error("larger than 4 MB");
    raw = JSON.parse(text);
  } catch (error) {
    say2(`${file}: ${error.message}`);
    failed = true;
    continue;
  }
  const widgets = raw?.format === "vyron.package" ? Array.isArray(raw.components) ? raw.components : [] : [raw];
  const problems = [];
  if (raw?.format === "vyron.package") {
    const { sha256, signature, ...content } = raw;
    if (createHash("sha256").update(JSON.stringify(content)).digest("hex") !== sha256) problems.push("sha256: does not match the content");
  }
  for (const widget of widgets) {
    const result = check(widget);
    problems.push(...result.errors.map((p) => `${widget?.id ?? "?"} ${p.at}: ${p.message}`));
    result.warnings.forEach((p) => say2(`${file}: warning: ${p.at}: ${p.message}`));
  }
  problems.forEach((p) => say2(`${file}: ${p}`));
  if (!problems.length) say2(`${file}: OK`);
  failed ||= problems.length > 0;
}
if (process.argv.length < 3) {
  say2("Use: node sdk/vyron-validate.mjs widget.json package.vyronpkg");
  failed = true;
}
process.exit(failed ? 1 : 0);
