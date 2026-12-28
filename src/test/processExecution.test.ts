// @vitest-environment node
import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import * as safe from "../../.agents/skills/impeccable/scripts/lib/safe-exec.mjs";
import { browserOpenCommand, openSystemBrowser } from "../../.agents/skills/impeccable/scripts/lib/open-system-browser.mjs";
import { buildChildEnv } from "../../scripts/safe-env.mjs";

const root = path.resolve(__dirname, "../..");
const TREES = [".agents", ".claude", ".github"].map((t) => path.join(root, t, "skills/impeccable/scripts"));

const HOSTILE = [
  "; rm -rf /", "&& id", "|| id", "| cat /etc/passwd", "$(id)", "`id`", "${IFS}id", "> /tmp/pwn",
  "< /etc/passwd", "a\nb", "a\rb", "a\0b", "'quoted'", '"dq"', "\\", "*", "?", "~", "!", "#c",
  "(sub)", "{a,b}", "a&b", "a|b", "a;b", "--flag=1 && id",
];

describe("parseAllowlistedCommand", () => {
  it("accepts plain allowlisted commands as argv", () => {
    expect(safe.parseAllowlistedCommand("npm run typecheck")).toEqual({ command: "npm", args: ["run", "typecheck"] });
    expect(safe.parseAllowlistedCommand("node scripts/check.mjs --strict")).toEqual({
      command: "node", args: ["scripts/check.mjs", "--strict"],
    });
  });

  it.each(HOSTILE)("rejects hostile fragment %j anywhere in the command", (bad) => {
    expect(() => safe.parseAllowlistedCommand(`npm run ${bad}`)).toThrow();
    expect(() => safe.parseAllowlistedCommand(`npm ${bad}`)).toThrow();
    expect(() => safe.parseAllowlistedCommand(bad)).toThrow();
  });

  it("rejects non-allowlisted executables, empty, oversized and non-string input", () => {
    for (const bad of ["rm -rf x", "sh -c id", "/bin/sh", "curl http://x", "", " ", "npm  run", "a ".repeat(40) + "b"]) {
      expect(() => safe.parseAllowlistedCommand(bad)).toThrow();
    }
    expect(() => safe.parseAllowlistedCommand("npm " + "a".repeat(600))).toThrow();
    for (const bad of [null, undefined, 1, {}, ["npm"]]) expect(() => safe.parseAllowlistedCommand(bad)).toThrow();
  });
});

describe("value validators", () => {
  it("validateModelName allows model ids and rejects flags / metacharacters", () => {
    expect(safe.validateModelName("gpt-5.1-codex:high")).toBe("gpt-5.1-codex:high");
    for (const bad of ["--sandbox", "-x", "a b", "a;b", "$(id)", "", "x".repeat(65), ...HOSTILE]) {
      expect(() => safe.validateModelName(bad)).toThrow();
    }
  });

  it("validateEffort is a closed set (blocks config injection via the quoted -c value)", () => {
    expect(safe.validateEffort(undefined)).toBe("low");
    expect(safe.validateEffort("HIGH")).toBe("high");
    for (const bad of ['low" -c sandbox_mode="danger', 'x"', "high\n", ...HOSTILE]) {
      expect(() => safe.validateEffort(bad)).toThrow();
    }
  });

  it("validateLoopbackHttpUrl returns a normalized href with quotes percent-encoded", () => {
    expect(safe.validateLoopbackHttpUrl('http://127.0.0.1/"x')).not.toContain('"');
  });

  it("validateLoopbackHttpUrl accepts only loopback http(s)", () => {
    expect(safe.validateLoopbackHttpUrl("http://127.0.0.1:8400/x?a=1")).toContain("127.0.0.1:8400");
    for (const bad of [
      "file:///etc/passwd", "javascript:alert(1)", "http://evil.example/", "http://127.0.0.1.evil.example/",
      "http://u:p@127.0.0.1/", "http://127.0.0.1/ & calc", "http://127.0.0.1/\ncalc", "calc", "",
    ]) {
      expect(() => safe.validateLoopbackHttpUrl(bad)).toThrow();
    }
  });
});

describe("browser launcher", () => {
  it("never goes through cmd.exe or a shell, per platform", () => {
    const url = "http://127.0.0.1:4000/?a=1&b=2";
    for (const platform of ["darwin", "win32", "linux"]) {
      const { command, args } = browserOpenCommand(url, { platform });
      expect(command).not.toMatch(/cmd|sh$/i);
      expect(args).toContain(url);
      expect(args).not.toContain("/c");
    }
  });

  it("refuses hostile URLs without spawning anything", () => {
    let spawned = 0;
    const spawnImpl = () => { spawned++; return { on() {}, unref() {} }; };
    for (const bad of ["http://127.0.0.1:1&calc", "http://evil.example", "x; id", "file:///etc/passwd"]) {
      expect(openSystemBrowser(bad, { platform: "win32", spawnImpl })).toBe(false);
    }
    expect(spawned).toBe(0);
  });
});

describe("hostile strings stay data in a real child process", () => {
  it("runFile hands every metacharacter string to the child verbatim, as one argv element", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "exec-"));
    try {
      const argv = [...HOSTILE.filter((h) => !h.includes("\0")), `; touch ${dir}/pwned`, `$(touch ${dir}/pwned2)`, `\`touch ${dir}/pwned3\``];
      const res = safe.runFile(process.execPath, ["-e", "process.stdout.write(JSON.stringify(process.argv.slice(1)))", ...argv]);
      expect(res.status).toBe(0);
      expect(JSON.parse(res.stdout)).toEqual(argv);
      for (const f of ["pwned", "pwned2", "pwned3"]) expect(existsSync(path.join(dir, f))).toBe(false);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it("runFile never enables a shell, even if the caller asks", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "exec-"));
    try {
      const res = safe.runFile("echo", [`x; touch ${dir}/pwned`], { shell: true });
      expect(res.stdout.trim()).toBe(`x; touch ${dir}/pwned`);
      expect(existsSync(path.join(dir, "pwned"))).toBe(false);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it("rejects NUL bytes and non-string args", () => {
    expect(() => safe.runFile("echo", ["a\0b"])).toThrow();
    expect(() => safe.runFile("echo", [1 as unknown as string])).toThrow();
  });

  it("scrubs secrets from the child environment", () => {
    const prev = { a: process.env.SUPABASE_SERVICE_ROLE_KEY, b: process.env.GITHUB_TOKEN };
    process.env.SUPABASE_SERVICE_ROLE_KEY = "svc-secret";
    process.env.GITHUB_TOKEN = "gh-secret";
    try {
      const code = "process.stdout.write(JSON.stringify([process.env.SUPABASE_SERVICE_ROLE_KEY, process.env.GITHUB_TOKEN, !!process.env.PATH]))";
      expect(JSON.parse(safe.runFile(process.execPath, ["-e", code]).stdout)).toEqual([null, null, true]);
      const viaScript = execFileSync(process.execPath, ["-e", code], { env: buildChildEnv(process.env, { NODE_ENV: "development" }) });
      expect(JSON.parse(viaScript.toString())).toEqual([null, null, true]);
      expect(buildChildEnv({ PATH: "/bin", VISUAL_X: "1", SECRET: "s" }, {})).toEqual({ PATH: "/bin", VISUAL_X: "1" });
    } finally {
      for (const [k, v] of [["SUPABASE_SERVICE_ROLE_KEY", prev.a], ["GITHUB_TOKEN", prev.b]] as const) {
        if (v === undefined) delete process.env[k]; else process.env[k] = v;
      }
    }
  });
});

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === ".git" || name === "dist") continue;
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (/\.(mjs|js|cjs|ts|tsx)$/.test(name) && !/modern-screenshot|\.umd\./.test(name)) out.push(full);
  }
  return out;
}

describe("source guards", () => {
  const files = [
    ...walk(path.join(root, "scripts")), ...walk(path.join(root, "src")), ...walk(path.join(root, "supabase")),
    ...TREES.flatMap((t) => walk(t)),
  ].filter((f) => !f.endsWith("processExecution.test.ts"));

  it("no shell:true, shell exec(), cmd.exe or sh -c anywhere", () => {
    const offenders: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf8").replace(/^\s*(\/\/|\*|\/\*).*$/gm, "");
      if (/shell\s*:\s*true/.test(src)) offenders.push(`${f}: shell:true`);
      if (/(?<![.\w])(?:execSync|exec)\s*\(\s*[`"'$A-Za-z]/.test(src) && /child_process/.test(src)) offenders.push(`${f}: exec/execSync`);
      if (/cmd\.exe['"]?\s*,\s*\[|['"]\/c['"]|sh\s+-c|bash\s+-c|['"]-c['"]\s*,\s*[`'"]\$/.test(src)) offenders.push(`${f}: shell launcher`);
    }
    expect(offenders).toEqual([]);
  });

  it("child_process is only imported by an explicit allowlist, and Deno/Edge code never spawns", () => {
    const allowed = new Set(["scripts/visual-check.mjs"]);
    const offenders: string[] = [];
    for (const f of files) {
      const rel = path.relative(root, f).split(path.sep).join("/");
      if (!/child_process/.test(readFileSync(f, "utf8"))) continue;
      if (allowed.has(rel) || /^\.(agents|claude|github)\/skills\/impeccable\/scripts\//.test(rel)) continue;
      offenders.push(rel);
    }
    expect(offenders).toEqual([]);
    for (const f of files.filter((x) => x.includes(`${path.sep}supabase${path.sep}`))) {
      expect(readFileSync(f, "utf8")).not.toMatch(/Deno\.(Command|run)\b/);
    }
  });

  it("the three vendored copies of the hardened files are byte-identical", () => {
    for (const rel of ["lib/safe-exec.mjs", "lib/open-system-browser.mjs", "live-copy-edit-agent.mjs", "live-poll.mjs", "lib/is-generated.mjs"]) {
      const [a, ...rest] = TREES.map((t) => readFileSync(path.join(t, rel), "utf8"));
      for (const other of rest) expect(other).toBe(a);
    }
  });

  it("the copy-edit validator no longer uses a shell and goes through the allowlist", () => {
    const src = readFileSync(path.join(TREES[0], "live-copy-edit-agent.mjs"), "utf8");
    expect(src).toContain("parseAllowlistedCommand");
    expect(src).toContain("validateEffort(");
    expect(src).toContain("validateModelName(");
  });

  it("workflows never interpolate untrusted GitHub context into run: steps", () => {
    const dir = path.join(root, ".github/workflows");
    for (const name of readdirSync(dir).filter((n) => /\.ya?ml$/.test(n))) {
      const text = readFileSync(path.join(dir, name), "utf8");
      const lines = text.split("\n");
      lines.forEach((line, i) => {
        if (/^\s*(?:-\s*)?run:/.test(line)) {
          const indent = line.match(/^\s*/)![0].length;
          const block = [line];
          for (let j = i + 1; j < lines.length && (lines[j].trim() === "" || lines[j].match(/^\s*/)![0].length > indent); j++) block.push(lines[j]);
          expect(block.join("\n"), `${name}:${i + 1}`).not.toMatch(/\$\{\{\s*(github\.(event|head_ref|ref_name)|inputs\.|steps\.[^}]*outputs)/);
        }
      });
    }
  });

  it("the gitleaks download is checksum-verified before extraction", () => {
    const text = readFileSync(path.join(root, ".github/workflows/frontend.yml"), "utf8");
    expect(text).not.toMatch(/curl[^\n]*\|\s*tar/);
    expect(text).toMatch(/sha256sum -c/);
  });
});
