#!/usr/bin/env node
// Drives the real app in phone-sized browsers. Usage is in ../SKILL.md, or run it with no arguments.
//
// `launch` starts a throwaway Supabase in Docker and leaves one background process running. That
// process owns the Next.js server and the browser, and takes the other commands over a socket, so
// each phone keeps its state between commands.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

const script = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(script), "../../../..");
const outputDir = path.join(root, ".verify");
const runFile = path.join(outputDir, "run.json");
const DEFAULT_SECONDS = 10;
const DEFAULT_PHONE = "me";
// Only what Strut uses, as in scripts/e2e.sh.
const UNUSED_SERVICES =
  "studio,storage-api,imgproxy,edge-runtime,logflare,vector,mailpit,postgres-meta,supavisor";

const usage = `control.mjs [--phone <name>] <command>
  launch [--solo]            start a local database, build the app, start it and open it on one phone
                             (--solo skips the database, so Crew is switched off)
  doctor                     read-only check that this run is worth driving
  open [path]                open a page, / if left out
  reload                     reload the page, as when a phone drops it from memory
  fresh                      swap this phone for a new one with nothing saved, and open /
  click <name>               tap a button, link or switch by its exact name
  fill <label> <text>        type in a field, replacing what is there
  select <label> <option>    choose from a list
  see <text> [seconds]       wait until the exact text is on the screen (${DEFAULT_SECONDS} seconds if left out)
  gone <text> [seconds]      wait until the exact text is not on the screen
  walk                       print the walk on the screen now, or null
  join-code                  print the crew's join code from the screen
  heard                      print every beep, spoken line and vibration so far
  screen-lock                print whether the app is asking the phone to stay awake
  saved                      print what the app keeps on this phone, without sign-in tokens
  ready-offline              wait until the app has saved itself for use with no connection
  signal off|on              cut or restore this phone's connection
  database                   print the crews and members in the local database
  shot <feature>/<name>      save a screenshot, the accessibility tree and the state as evidence
  cleanup                    stop what launch started; evidence stays`;

const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const readRun = () => (fs.existsSync(runFile) ? JSON.parse(fs.readFileSync(runFile, "utf8")) : null);
const writeRun = (run) => fs.writeFileSync(runFile, JSON.stringify(run, null, 2));

// Everything that goes into the build or the database, so a run from older code is noticed.
const sourceHash = () => {
  const hash = createHash("sha256");
  const add = (name) => {
    const full = path.join(root, name);
    // The build writes this folder itself.
    if (!fs.existsSync(full) || name === "src/app/.well-known") return;
    if (fs.statSync(full).isDirectory()) {
      for (const child of fs.readdirSync(full).sort()) add(path.join(name, child));
    } else {
      hash.update(name).update(fs.readFileSync(full));
    }
  };
  [
    "src",
    "workflows",
    "public",
    "supabase/config.toml",
    "supabase/migrations",
    "package.json",
    "pnpm-lock.yaml",
    "next.config.ts",
    "postcss.config.mjs",
  ].forEach(add);
  return hash.digest("hex");
};

// A process id can be reused, so a process counts as ours only if its start time matches too.
const startedAt = (pid) => {
  const { stdout } = spawnSync("ps", ["-o", "stat=,lstart=", "-p", String(pid)], { encoding: "utf8" });
  const [state, ...time] = stdout.trim().split(/\s+/);
  // "Z" is a process that has stopped but is still listed.
  return !state || state.startsWith("Z") ? null : time.join(" ");
};
const isOurs = ({ pid, started }) => started !== null && startedAt(pid) === started;

const send = (socket, message) =>
  new Promise((resolve, reject) => {
    const request = http.request({ socketPath: socket, method: "POST", path: "/" }, (response) => {
      let body = "";
      response.on("data", (chunk) => (body += chunk));
      response.on("end", () => resolve(JSON.parse(body)));
    });
    request.on("error", reject);
    request.end(JSON.stringify(message));
  });

// Held open together, so no port is given out twice.
const freePorts = async (count) => {
  const servers = await Promise.all(
    Array.from(
      { length: count },
      () =>
        new Promise((resolve) => {
          const server = net.createServer().listen(0, "127.0.0.1", () => resolve(server));
        }),
    ),
  );
  const ports = servers.map((server) => server.address().port);
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
  return ports;
};

const supabase = (args, options) => {
  const installed = spawnSync("supabase", ["--version"]).status === 0;
  const [command, first] = installed ? ["supabase", []] : ["npx", ["-y", "supabase"]];
  return execFileSync(command, [...first, ...args], { cwd: root, encoding: "utf8", ...options });
};

// A copy of the project's Supabase folder under its own name and ports. It can't touch a local
// Supabase that is already running for this repo, and cleanup can delete all of its data.
async function startDatabase(run) {
  const workdir = path.join(run.scratch, "database");
  for (const name of ["config.toml", "migrations"]) {
    fs.cpSync(path.join(root, "supabase", name), path.join(workdir, "supabase", name), { recursive: true });
  }
  const configFile = path.join(workdir, "supabase/config.toml");
  const config = fs.readFileSync(configFile, "utf8");
  const portLine = /^(\w*port) = \d+$/gm;
  const ports = await freePorts(config.match(portLine).length);
  fs.writeFileSync(
    configFile,
    config
      .replace(/^project_id = .*$/m, `project_id = "${run.databaseProject}"`)
      .replace(portLine, (_, name) => `${name} = ${ports.pop()}`),
  );
  supabase(["start", "--workdir", workdir, "-x", UNUSED_SERVICES], { stdio: ["ignore", "ignore", "inherit"] });
  const status = JSON.parse(supabase(["status", "--workdir", workdir, "-o", "json"], { stdio: ["ignore", "pipe", "ignore"] }));
  return { url: status.API_URL, key: status.PUBLISHABLE_KEY ?? status.ANON_KEY };
}

// A checkout can hold real keys in .env files. A variable that is already set wins over those files,
// so every one of them is set to nothing, and the build can only know the local database.
const safeEnv = (database) => {
  const env = { ...process.env };
  const names = [
    "NEXT_PUBLIC_VAPID_PUBLIC_KEY",
    "VAPID_PRIVATE_KEY",
    "VAPID_SUBJECT",
    "SUPABASE_SECRET_KEY",
  ];
  for (const file of [".env", ".env.local", ".env.production", ".env.production.local"]) {
    const full = path.join(root, file);
    if (!fs.existsSync(full)) continue;
    for (const [, name] of fs.readFileSync(full, "utf8").matchAll(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*[=:]/gm)) names.push(name);
  }
  for (const name of names) env[name] = "";
  env.NEXT_PUBLIC_SUPABASE_URL = database?.url ?? "";
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = database?.key ?? "";
  return env;
};

async function launch(solo) {
  if (readRun()) fail("This checkout already has a run. Use it (doctor), or end it (cleanup) first.");
  if (!solo && spawnSync("docker", ["info"], { stdio: "ignore" }).status !== 0) {
    fail("Docker isn't running, and Crew needs it for a local database. Start Docker, or use launch --solo.");
  }

  const id = new Date().toISOString().replace(/[:.]/g, "-");
  const evidence = path.join(outputDir, "evidence", id);
  fs.mkdirSync(evidence, { recursive: true });
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "verify-strut-"));
  const run = {
    id,
    evidence,
    scratch,
    socket: path.join(scratch, "control.sock"),
    databaseProject: solo ? null : `strut-verify-${randomBytes(4).toString("hex")}`,
    commit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim(),
    sourceHash: sourceHash(),
    processes: [],
  };
  // Written before anything starts, so cleanup works after a launch that broke half-way.
  writeRun(run);

  try {
    if (!fs.existsSync(path.join(root, "node_modules"))) {
      execFileSync("pnpm", ["install", "--frozen-lockfile"], { cwd: root, stdio: "inherit" });
    }
    const database = solo ? null : await startDatabase(run);
    const env = safeEnv(database);
    execFileSync("pnpm", ["build"], { cwd: root, stdio: "inherit", env });
    run.buildId = fs.readFileSync(path.join(root, ".next/BUILD_ID"), "utf8").trim();
    run.databaseUrl = database?.url ?? null;
    [run.port] = await freePorts(1);
    writeRun(run);

    const log = fs.openSync(path.join(evidence, "app.log"), "a");
    const keeper = spawn(process.execPath, [script, "keep-running", JSON.stringify(run)], {
      cwd: root,
      detached: true,
      env,
      stdio: ["ignore", log, log, "ipc"],
    });
    run.processes.push({ name: "keeper", pid: keeper.pid, started: startedAt(keeper.pid) });
    writeRun(run);

    await new Promise((resolve, reject) => {
      const broken = () => reject(new Error(fs.readFileSync(path.join(evidence, "app.log"), "utf8")));
      const timer = setTimeout(broken, 60_000);
      keeper.on("exit", broken);
      keeper.on("message", (message) => {
        if (message.server) {
          run.processes.push(message.server);
          writeRun(run);
        }
        if (message.ready) {
          clearTimeout(timer);
          keeper.off("exit", broken);
          resolve();
        }
      });
    });
    keeper.disconnect();
    keeper.unref();
  } catch (error) {
    console.error(error.message);
    await cleanup();
    fail("Launch failed. The reason is above.");
  }
  console.log(`Ready at http://127.0.0.1:${run.port}${solo ? " without Crew" : ""}\nEvidence: ${evidence}`);
}

// Every address of a Supabase project that ended up in the code sent to the browser.
const hostedDatabasesInBuild = () => {
  const found = new Set();
  const dir = path.join(root, ".next/static");
  for (const name of fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }) : []) {
    if (!name.endsWith(".js")) continue;
    const text = fs.readFileSync(path.join(dir, name), "utf8");
    for (const [host] of text.matchAll(/[a-z0-9]{20}\.supabase\.co\b/g)) found.add(host);
  }
  return found;
};

async function doctor() {
  const run = readRun();
  if (!run) fail("No run in this checkout. Start one with launch.");
  const checks = {};
  for (const name of ["keeper", "server"]) {
    const found = run.processes.find((item) => item.name === name);
    checks[`${name} process is running`] = Boolean(found && isOurs(found));
  }
  const get = (where) => fetch(`http://127.0.0.1:${run.port}${where}`).catch(() => null);
  const html = (await (await get("/"))?.text()) ?? "";
  checks["port serves Strut"] = html.includes("<title>Strut</title>");
  checks["port serves the build from launch"] = Boolean(run.buildId) && html.includes(run.buildId);
  checks["code has not changed since launch"] = sourceHash() === run.sourceHash;
  checks["build knows no hosted database"] = hostedDatabasesInBuild().size === 0;
  const health = await (await get("/api/health"))?.json().catch(() => null);
  if (run.databaseProject) checks["local database answers"] = health?.database === "ok";
  else checks["no database, as asked with --solo"] = health?.database === "not-configured";
  const browser = await send(run.socket, { command: "doctor", args: [] }).catch(() => null);
  checks["browser answers"] = browser?.ok === true;
  checks["pages have no errors"] = browser?.result?.errors.length === 0;

  for (const [name, ok] of Object.entries(checks)) console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  for (const error of browser?.result?.errors ?? []) console.log(`     ${error}`);
  for (const line of browser?.result?.refused ?? []) console.log(`note the database refused ${line}`);
  console.log(`commit ${run.commit}, port ${run.port}, evidence ${run.evidence}`);
  if (Object.values(checks).includes(false)) process.exit(1);
}

async function cleanup() {
  const run = readRun();
  if (!run) return console.log("Nothing to clean up.");
  await send(run.socket, { command: "stop", args: [] }).catch(() => {});
  const running = () => run.processes.filter(isOurs);
  for (let i = 0; i < 50 && running().length; i++) await new Promise((resolve) => setTimeout(resolve, 100));
  for (const { pid } of running()) process.kill(pid, "SIGKILL");
  const workdir = path.join(run.scratch, "database");
  if (run.databaseProject && fs.existsSync(workdir)) {
    try {
      supabase(["stop", "--no-backup", "--workdir", workdir], { stdio: ["ignore", "ignore", "inherit"] });
    } catch {
      // The run is kept, so cleanup can be tried again.
      fail(`The local database ${run.databaseProject} didn't stop. Check that Docker is running, then run cleanup again.`);
    }
  }
  fs.rmSync(run.scratch, { recursive: true, force: true });
  fs.rmSync(runFile);
  console.log(`Stopped. Evidence kept in ${run.evidence}`);
}

async function drive(phone, command, args) {
  const run = readRun();
  if (!run) fail("No run in this checkout. Start one with launch.");
  const reply = await send(run.socket, { phone, command, args }).catch((error) => fail(`${error.message}. Run doctor.`));
  // The transcript pairs every action with what it led to.
  fs.appendFileSync(
    path.join(run.evidence, "transcript.jsonl"),
    `${JSON.stringify({ at: new Date().toISOString(), phone, command, args, ...reply })}\n`,
  );
  if (!reply.ok) fail(`FAIL ${phone}: ${command} ${args.join(" ")}\n${reply.error}`);
  if (!("result" in reply)) console.log("ok");
  else console.log(typeof reply.result === "string" ? reply.result : JSON.stringify(reply.result, null, 2));
}

// Runs in every page. Sound, speech and vibration still happen and are only noted down. A headless
// browser has no screen to keep on, so the wake lock is a stand-in that counts what the app asks for.
const watchThePhone = () => {
  const note = (cue) =>
    void window.verifyHeard({
      ...cue,
      timer: document.querySelector("[role=timer]")?.getAttribute("aria-label") ?? null,
    });
  const wrap = (owner, name, cueOf) => {
    const original = owner[name];
    owner[name] = function (...args) {
      note(cueOf.call(this, ...args));
      return original.apply(this, args);
    };
  };
  wrap(OscillatorNode.prototype, "start", function () {
    return { beep: this.frequency.value, sound: this.context.state };
  });
  wrap(SpeechSynthesis.prototype, "speak", (utterance) => ({ say: utterance.text }));
  wrap(Navigator.prototype, "vibrate", (pattern) => ({ vibrate: pattern }));

  window.verifyScreenLocks = 0;
  Object.defineProperty(navigator, "wakeLock", {
    value: {
      request: async () => {
        window.verifyScreenLocks += 1;
        return { release: async () => void (window.verifyScreenLocks -= 1) };
      },
    },
  });
};

// The background process.
async function keepRunning(run) {
  const { chromium, devices } = await import("@playwright/test");

  const server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(run.port)],
    { cwd: root, stdio: ["ignore", "pipe", "inherit"] },
  );
  await new Promise((resolve, reject) => {
    server.on("exit", (code) => reject(new Error(`The server stopped with code ${code}`)));
    server.stdout.on("data", (chunk) => {
      process.stdout.write(chunk);
      if (String(chunk).includes("Ready in")) resolve();
    });
  });
  process.send({ server: { name: "server", pid: server.pid, started: startedAt(server.pid) } });

  // Claude Code on the web ships its own Chromium; elsewhere Playwright's is used.
  const shipped = "/opt/pw-browsers/chromium";
  const browser = await chromium.launch({
    ...(fs.existsSync(shipped) ? { executablePath: shipped } : {}),
    // The browser can reach this computer and nothing else.
    args: ["--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
  });

  const errors = [];
  // What the database said no to. The app answers some of these with a message, such as for a name
  // that is taken, so they are shown but don't count as errors.
  const refused = [];
  const phones = new Map();
  const newPhone = async (name) => {
    await phones.get(name)?.context.close();
    const context = await browser.newContext({
      ...devices["iPhone 14"],
      defaultBrowserType: undefined,
      baseURL: `http://127.0.0.1:${run.port}`,
    });
    const phone = { context, heard: [], signal: true };
    await context.exposeFunction("verifyHeard", (cue) => {
      phone.heard.push({ at: new Date().toISOString(), ...cue });
    });
    await context.addInitScript(watchThePhone);
    phone.page = await context.newPage();
    phone.page.on("pageerror", (error) => errors.push(`${name}: ${error.message}`));
    phone.page.on("console", (message) => {
      if (message.type() !== "error") return;
      // Failed requests are expected while the signal is cut. Chromium also refuses to vibrate after
      // a reload until the next tap, and says so as an error; an iPhone never vibrates for a web page.
      if (!phone.signal || message.text().startsWith("Blocked call to navigator.vibrate")) return;
      const { url } = message.location();
      const line = `${name}: ${message.text()} ${url}`;
      const isRefusal = run.databaseUrl && url.startsWith(run.databaseUrl) && /status of 4\d\d/.test(line);
      (isRefusal ? refused : errors).push(line);
    });
    phones.set(name, phone);
    await phone.page.goto("/", { waitUntil: "load" });
    return phone;
  };

  const waitMs = (seconds = DEFAULT_SECONDS) => {
    const ms = Number(seconds) * 1000;
    if (!(ms > 0)) throw new Error(`Not a number of seconds: ${seconds}`);
    return ms;
  };
  const text = (page, words) => page.getByText(words, { exact: true }).filter({ visible: true }).first();
  // By role, because a label here can also hold a unit or the list's own options.
  const field = (page, name) =>
    ["textbox", "spinbutton", "combobox"]
      .map((role) => page.getByRole(role, { name, exact: true }))
      .reduce((either, next) => either.or(next));

  const walk = (page) =>
    page.evaluate(() => {
      const timer = document.querySelector("[role=timer]");
      const section = timer?.closest("section");
      if (!section) return null;
      return {
        says: section.querySelector("[role=status]")?.textContent ?? null,
        timer: timer.getAttribute("aria-label"),
        words: section.innerText.split("\n").filter((line) => line.trim() !== ""),
      };
    });
  const saved = (page) =>
    page.evaluate(() =>
      Object.fromEntries(
        Object.entries(localStorage).map(([key, value]) => [key, key.startsWith("sb-") ? "(sign-in, hidden)" : value]),
      ),
    );
  const screenLock = (page) => page.evaluate(() => ({ held: window.verifyScreenLocks }));

  const commands = {
    open: async ({ page }, where = "/") => void (await page.goto(where, { waitUntil: "load" })),
    reload: async ({ page }) => void (await page.reload({ waitUntil: "load" })),
    click: async ({ page }, name) => {
      const options = { name, exact: true };
      // An open dialog covers the page, so only what is in it can be tapped.
      const dialog = page.locator("dialog[open]");
      const within = (await dialog.count()) ? dialog.last() : page;
      const target = within
        .getByRole("button", options)
        .or(within.getByRole("link", options))
        .or(within.getByRole("switch", options));
      await target.click();
    },
    fill: async ({ page }, label, value) => void (await field(page, label).fill(value)),
    select: async ({ page }, label, option) => void (await field(page, label).selectOption({ label: option })),
    see: async ({ page }, words, seconds) => {
      const found = text(page, words);
      await found.waitFor({ timeout: waitMs(seconds) });
      const inView = await found
        .evaluate((element) => {
          const { top, bottom } = element.getBoundingClientRect();
          return bottom > 0 && top < window.innerHeight;
        })
        .catch(() => true);
      return inView ? undefined : "ok, but the walker has to scroll to see it";
    },
    gone: async ({ page }, words, seconds) =>
      void (await text(page, words).waitFor({ state: "hidden", timeout: waitMs(seconds) })),
    walk: ({ page }) => walk(page),
    "join-code": async ({ page }) => (await page.getByLabel(/^Join code/).textContent())?.trim(),
    heard: async ({ heard }) => heard,
    "screen-lock": ({ page }) => screenLock(page),
    saved: ({ page }) => saved(page),
    // The worker takes over the page once everything is saved.
    "ready-offline": async ({ page }) =>
      void (await page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated")),
    signal: async (phone, state) => {
      if (!["on", "off"].includes(state)) throw new Error("Use signal off or signal on");
      phone.signal = state === "on";
      await phone.context.setOffline(!phone.signal);
    },
    database: async () => {
      if (!run.databaseProject) throw new Error("This run has no database (launch --solo).");
      const query = `select coalesce(json_agg(crew order by crew.created_at), '[]') from (
        select code, status, fast_seconds, slow_seconds, rounds, get_ready_seconds, activity, start_at, created_at,
          (select json_agg(json_build_object('nickname', nickname, 'host', user_id = host_id, 'removed', removed) order by joined_at)
           from public.room_members where room_id = rooms.id) as members
        from public.rooms) as crew`;
      const container = `supabase_db_${run.databaseProject}`;
      return JSON.parse(
        execFileSync("docker", ["exec", container, "psql", "-U", "postgres", "-d", "postgres", "-Atc", query], {
          encoding: "utf8",
        }),
      );
    },
    shot: async ({ page, heard }, name) => {
      const file = path.join(run.evidence, name ?? "");
      if (!/^[\w-]+\/[\w-]+$/.test(name ?? "")) throw new Error("Use <feature>/<name>");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      // The phase colours fade in. Endless animations, such as the heartbeat, are not waited for.
      await page.evaluate(() =>
        Promise.allSettled(
          document
            .getAnimations()
            .filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime))
            .map((animation) => animation.finished),
        ),
      );
      await page.screenshot({ path: `${file}.png` });
      fs.writeFileSync(`${file}.aria.txt`, `${await page.locator("body").ariaSnapshot()}\n`);
      const state = {
        path: new URL(page.url()).pathname,
        walk: await walk(page),
        screenLock: await screenLock(page),
        heard,
        saved: await saved(page),
        errors,
        refused,
      };
      fs.writeFileSync(`${file}.json`, `${JSON.stringify(state, null, 2)}\n`);
      return { saved: `${file}.{png,aria.txt,json}` };
    },
  };

  const answer = async ({ phone: name, command, args }) => {
    if (command === "doctor") return { errors, refused };
    if (command === "fresh") return void (await newPhone(name));
    if (!Object.hasOwn(commands, command)) throw new Error(`Unknown command: ${command}`);
    const phone = phones.get(name) ?? (await newPhone(name));
    phone.page.setDefaultTimeout(DEFAULT_SECONDS * 1000);
    return commands[command](phone, ...args);
  };

  const stop = async () => {
    await browser.close().catch(() => {});
    server.removeAllListeners("exit");
    server.kill();
    process.exit(0);
  };
  process.on("SIGTERM", stop);

  http
    .createServer(async (request, response) => {
      let body = "";
      for await (const chunk of request) body += chunk;
      const message = JSON.parse(body);
      if (message.command === "stop") {
        response.end(JSON.stringify({ ok: true }));
        return void response.on("close", stop);
      }
      let reply;
      try {
        reply = { ok: true, result: await answer(message) };
      } catch (error) {
        reply = { ok: false, error: stripVTControlCharacters(error.message) };
      }
      response.end(JSON.stringify(reply));
    })
    .listen(run.socket, async () => {
      await newPhone(DEFAULT_PHONE);
      process.send({ ready: true });
    });
}

let phone = DEFAULT_PHONE;
const words = process.argv.slice(2);
if (words[0] === "--phone") [, phone] = words.splice(0, 2);
const [command, ...args] = words;
if (!command || !phone) console.log(usage);
else if (command === "launch") await launch(args.includes("--solo"));
else if (command === "doctor") await doctor();
else if (command === "cleanup") await cleanup();
else if (command === "keep-running") await keepRunning(JSON.parse(args[0]));
else await drive(phone, command, args);
