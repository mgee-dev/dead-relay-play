const { strict: assert } = require("node:assert");
const { createServer } = require("node:http");
const { readFile } = require("node:fs/promises");
const { resolve, extname, sep } = require("node:path");
const { chromium, webkit } = require(process.env.DR_PLAYWRIGHT || "playwright");

const [source = ".", pace = "Standard", engine = "edge", count = "4"] =
  process.argv.slice(2);
const root = resolve(source);
const games = Number(count);
assert.ok(["Standard", "Rapid", "Cinematic"].includes(pace));
assert.ok(["edge", "webkit"].includes(engine));
assert.ok(Number.isInteger(games) && games > 0 && games <= 30);
const delay = (ms) => new Promise((done) => setTimeout(done, ms));
const headers = { "access-control-allow-origin": "*" };
const media = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};
const server = createServer(async (req, res) => {
  try {
    const path = resolve(
      root,
      "." + decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname),
    );
    const file = path === root ? resolve(root, "index.html") : path;
    if (!file.startsWith(root + sep)) throw Error("Invalid path");
    const data = await readFile(file);
    res.writeHead(200, {
      "content-type": media[extname(file)] ?? "application/octet-stream",
    });
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
});

async function mockRelay(contexts, latency) {
  const waiting = new Map();
  const stats = { reads: 0, writes: 0, bytes: 0 };
  for (const context of contexts)
    await context.route("https://ppng.io/dr-*", async (route) => {
      await delay(latency);
      const req = route.request(),
        write = req.method() === "POST";
      const key = req.url() + write,
        twin = req.url() + !write;
      const body = req.postDataBuffer();
      stats[write ? "writes" : "reads"]++;
      if (write) stats.bytes += body?.length ?? 0;
      const reply = (body, status = 200) =>
        route.fulfill({ body, status, headers }).catch(() => {});
      const other = waiting.get(twin);
      if (other) {
        waiting.delete(twin);
        await Promise.all([
          reply(write ? "" : other.body),
          other.reply(write ? body : ""),
        ]);
        return;
      }
      const previous = waiting.get(key);
      if (previous) await previous.reply("", 503);
      await new Promise((done) => {
        const entry = {
          body,
          reply: (data, status) =>
            reply(data, status).finally(() => {
              clearTimeout(timer);
              done();
            }),
        };
        waiting.set(key, entry);
        const timer = setTimeout(() => {
          if (waiting.get(key) === entry) waiting.delete(key);
          void entry.reply("", 503);
        }, 850);
      });
    });
  return stats;
}

const op = (p, name) => p.locator('[data-op="' + name + '"]').first();
const heading = (p, name) => p.getByRole("heading", { name, exact: true });
const viewport =
  engine === "webkit"
    ? { width: 390, height: 844 }
    : { width: 1240, height: 1000 };
const waitControls = (p) =>
  p.waitForFunction(
    () => !document.querySelector("main").hasAttribute("aria-busy"),
  );
const untilTurn = async (p, title) => {
  const skip = p.getByRole("button", { name: "Skip introduction" });
  const view = heading(p, title);
  await view.or(skip).first().waitFor();
  if (await skip.isVisible())
    await skip.click({ timeout: 500 }).catch(() => {});
  await view.waitFor();
  await waitControls(p);
};
async function checkpoint(p) {
  return p.evaluate(() =>
    JSON.parse(sessionStorage.getItem("dead-relay.online.match.v2")),
  );
}
async function measureAction(p, target) {
  await p.evaluate(() => {
    globalThis.benchAction = null;
    document.addEventListener(
      "click",
      () => {
        const start = performance.now(),
          hud = document.querySelector("main").firstElementChild;
        let feedback;
        function poll() {
          const main = document.querySelector("main"),
            busy = main.hasAttribute("aria-busy");
          if (busy && feedback === undefined)
            feedback = performance.now() - start;
          if (feedback !== undefined && !busy) {
            globalThis.benchAction = {
              feedback,
              ready: performance.now() - start,
              sameHUD: main.firstElementChild === hud,
            };
            return;
          }
          if (performance.now() - start < 9000) requestAnimationFrame(poll);
        }
        poll();
      },
      { capture: true, once: true },
    );
  });
  await p.locator('.choices [data-id="' + target + '"]').click();
  await p.waitForFunction(() => globalThis.benchAction);
  return p.evaluate(() => globalThis.benchAction);
}
const compact = (result) =>
  Object.fromEntries(
    result.metrics
      .filter(({ name }) =>
        [
          "JSHeapUsedSize",
          "Nodes",
          "JSEventListeners",
          "LayoutCount",
          "LayoutDuration",
          "RecalcStyleCount",
          "RecalcStyleDuration",
          "ScriptDuration",
        ].includes(name),
      )
      .map(({ name, value }) => [name, value]),
  );

(async () => {
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const browser =
    engine === "webkit"
      ? await webkit.launch()
      : await chromium.launch({
          channel: "msedge",
          args:
            process.env.DR_WEBGL === "1" ? ["--enable-unsafe-swiftshader"] : [],
        });
  try {
    const contexts = await Promise.all(
      [0, 1].map(() =>
        browser.newContext({
          viewport,
          hasTouch: engine === "webkit",
        }),
      ),
    );
    const traffic = await mockRelay(contexts, 20);
    const pages = await Promise.all(contexts.map((ctx) => ctx.newPage()));
    const [host, guest] = pages;
    const augmented = await readFile(resolve(root, "game.js"), "utf8");
    const deal = "  deal(r, random, recentOpenings, initial?.hands);";
    const refill = "if (!r.pulses.length) deal(r, random);";
    assert.ok(augmented.includes(deal) && augmented.includes(refill));
    const fixed = augmented
      .replace(deal, deal + "\n  if (r.online) r.pulses = [true, false];")
      .replace(
        refill,
        "if (!r.pulses.length) { deal(r, random); if (r.online) r.pulses = [true, false]; }",
      );
    const relay = (await readFile(resolve(root, "relay.js"), "utf8"))
      .replace("retry: 450", "retry: 55")
      .replace("tick: 2_000", "tick: 150")
      .replace("quiet: 42_000", "quiet: 1800")
      .replace("heartbeat: 18_000", "heartbeat: 450")
      .replace("maxBackoff: 8_000", "maxBackoff: 400");
    const faults = [];
    for (const p of pages) {
      p.on("pageerror", (error) => faults.push(error.message));
      await p.addInitScript(
        ({ pace, reduced, webgl }) => {
          if (!localStorage.options)
            localStorage.options = JSON.stringify({
              "Graphics quality": webgl ? "High" : "Low",
              "Compatibility mode": !webgl,
              "Cinematic round transitions": true,
              "Gameplay pacing": pace,
              "Reduced motion": reduced,
              Master: 0,
              Grain: false,
              CRT: false,
            });
          const frames = [];
          globalThis.benchFrames = frames;
          let last = performance.now();
          const tick = (stamp) => {
            if (frames.length < 15000 && stamp > last)
              frames.push(stamp - last);
            last = stamp;
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        },
        {
          pace,
          reduced: process.env.DR_REDUCED === "1",
          webgl: process.env.DR_WEBGL === "1",
        },
      );
      await p.route(
        (url) => url.pathname.endsWith("/game.js"),
        (route) =>
          route.fulfill({ body: fixed, contentType: "text/javascript" }),
      );
      await p.route(
        (url) => url.pathname.endsWith("/relay.js"),
        (route) =>
          route.fulfill({ body: relay, contentType: "text/javascript" }),
      );
      await p.goto("http://127.0.0.1:" + server.address().port);
      await op(p, "online").click();
    }
    const client =
      engine === "edge" ? await contexts[0].newCDPSession(host) : null;
    if (client) await client.send("Performance.enable");
    const snapshot = async () => {
      if (!client) return null;
      await client.send("HeapProfiler.collectGarbage");
      return compact(await client.send("Performance.getMetrics"));
    };
    const assets = await host.evaluate(() =>
      performance.getEntriesByType("resource").map((asset) => ({
        ms: asset.duration,
        bytes: asset.transferSize,
      })),
    );
    const playerClick = async (actor, action, round) => {
      const target =
        action === "clear"
          ? actor === host
            ? "one"
            : "two"
          : actor === host
            ? "two"
            : "one";
      const row = await measureAction(actor, target);
      actions.push({ action, round, ...row });
    };
    await op(host, "relay").click();
    await host.selectOption("#environment", "dr07");
    await host.selectOption("#starter", "one");
    await host.selectOption("#initial", "0");
    await host.selectOption("#size", "2");
    await host.selectOption("#refill", "0");
    await host.selectOption("#health", "2");
    const revised = (await host.locator("#series-format").count()) > 0;
    await host.locator(".match-form .hot").click();
    const code = (await host.locator("#roomCode").innerText()).replaceAll(
      " ",
      "",
    );
    await guest.locator("#code").fill(code);
    await guest.getByRole("button", { name: "Join game" }).click();
    const launch = async () => {
      if (revised) {
        for (const p of pages) {
          await heading(p, "Relay lobby").waitFor();
          await op(p, "room-ready").click();
        }
        await op(host, "room-start").click();
      }
      await Promise.all([
        untilTurn(host, "Your turn"),
        untilTurn(guest, "Host’s turn"),
      ]);
    };
    await launch();
    const actions = [],
      rematches = [],
      memory = [await snapshot()],
      recovery = [];
    const measureStorage = (page) =>
      page.evaluate(() => {
        const bytes = (storage) =>
          Object.keys(storage).reduce(
            (sum, key) => sum + 2 * (key.length + storage.getItem(key).length),
            0,
          );
        return { local: bytes(localStorage), session: bytes(sessionStorage) };
      });
    const storageStart = await Promise.all(pages.map(measureStorage));
    const firstMatch = (await checkpoint(host)).snapshot.matchId;
    if (process.env.DR_WEBGL === "1")
      await host
        .locator("#scene canvas[data-rendered]")
        .waitFor({ timeout: 12000 });
    for (let n = 0; n < games; n++) {
      if (n === 1) {
        const began = performance.now();
        await guest.reload();
        await untilTurn(guest, "Host’s turn");
        recovery.push(performance.now() - began);
      }
      for (const [offset, actor] of [host, guest, host].entries()) {
        await untilTurn(actor, "Your turn");
        await playerClick(actor, "clear", offset + 1);
        await playerClick(actor, "surge", offset + 1);
      }
      await Promise.all([
        heading(host, "Victory").waitFor(),
        heading(guest, "Defeat").waitFor(),
      ]);
      memory.push(await snapshot());
      if (n + 1 < games) {
        const began = performance.now();
        await op(host, "reset").click();
        await launch();
        rematches.push(performance.now() - began);
      }
    }
    if (games > 1)
      assert.notEqual(firstMatch, (await checkpoint(host)).snapshot.matchId);
    if (revised)
      assert.equal((await checkpoint(host)).experience.session.played, games);
    assert.deepEqual(faults, []);
    const frames = await host.evaluate(() => globalThis.benchFrames);
    const storage = {
      start: storageStart,
      end: await Promise.all(pages.map(measureStorage)),
    };
    console.log(
      JSON.stringify({
        engine,
        pace,
        games,
        revised,
        actions,
        rematches,
        recovery,
        memory,
        traffic,
        frames,
        assets,
        storage,
      }),
    );
    for (const ctx of contexts) await ctx.close();
  } finally {
    await browser.close();
    server.close();
  }
})().catch((error) => {
  console.error(error);
  server.close();
  process.exitCode = 1;
});
