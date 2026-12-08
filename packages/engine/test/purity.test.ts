import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("../src", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? sourceFiles(full) : name.endsWith(".ts") ? [full] : [];
  });
}

/** Убирает комментарии, не трогая строки (в комментариях контракт сам упоминает Date.now() и Math.random()). */
function stripComments(code: string): string {
  let out = "";
  let i = 0;
  let quote: string | null = null;
  while (i < code.length) {
    const ch = code[i]!;
    const next = code[i + 1];
    if (quote) {
      out += ch;
      if (ch === "\\") {
        out += next ?? "";
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === "/" && next === "/") {
      while (i < code.length && code[i] !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < code.length && !(code[i] === "*" && code[i + 1] === "/")) i += 1;
      i += 2;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

const FORBIDDEN: [RegExp, string][] = [
  [/Math\.random/, "Math.random — случайность только через mulberry32(seed)"],
  [/Date\.now/, "Date.now — время только параметром"],
  [/new Date\(\s*\)/, "new Date() без аргументов — время только параметром"],
  [/performance\.now/, "performance.now"],
  [/\bfetch\s*\(/, "сеть"],
  [/\brequire\s*\(/, "require"],
  [/from\s+["']node:/, "модули Node (I/O)"],
  [/\bprocess\./, "process"],
  [/\b(?:localStorage|sessionStorage|indexedDB)\b/, "хранилища браузера"],
  [/\bconsole\./, "console"],
];

describe("чистота движка", () => {
  const files = sourceFiles(SRC);

  it("исходники найдены", () => {
    expect(files.length).toBeGreaterThanOrEqual(15);
  });

  it("в src нет Math.random, Date.now, new Date(), сети и I/O", () => {
    const problems: string[] = [];
    for (const file of files) {
      const code = stripComments(readFileSync(file, "utf8"));
      for (const [re, what] of FORBIDDEN) if (re.test(code)) problems.push(`${file}: ${what}`);
    }
    expect(problems).toEqual([]);
  });

  it("сканер видит запрещённое в коде, но не в комментариях", () => {
    expect(/Math\.random/.test(stripComments("// Math.random()\nconst a = 1;"))).toBe(false);
    expect(/Math\.random/.test(stripComments("/* Date.now() */ const a = Math.random();"))).toBe(true);
    expect(/Date\.now/.test(stripComments('const s = "//"; const t = Date.now();'))).toBe(true);
  });
});
