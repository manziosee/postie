import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getCookie, setCookie } from "hono/cookie";
import { secureHeaders } from "hono/secure-headers";
import { writeDraft } from "./agent/letters.ts";
import { brain, limits, modelReady, NotConnected } from "./agent/model.ts";
import { ask, explainIn, filePath, improveDraft, mailboxDir, sniff, takeIn } from "./agent/tasks.ts";
import { config, keysOnThisMachine, ROOT } from "./config.ts";
import * as deepgram from "./connectors/deepgram.ts";
import { connection, ConnectorError, isConnected, PROVIDERS } from "./connectors/gateway.ts";
import { realToday } from "./dates.ts";
import { docsPage, docsScript, openapi } from "./openapi.ts";
import { NotFound, PostOffice, Refused } from "./postoffice.ts";
import { isLanguage } from "./translations.ts";
import type { DraftRow } from "./types.ts";

type Env = { Variables: { mailbox: string } };

/** A daily ceiling on calls that cost money, shared by all demo visitors. */
class DailyBudget {
  private day = "";
  private used = 0;
  constructor(private readonly limit: number) {}
  take() {
    const today = realToday();
    if (today !== this.day) [this.day, this.used] = [today, 0];
    if (config.mode === "demo" && this.used >= this.limit) throw new Refused("The demo has reached its limit for today. Please try again tomorrow.");
    this.used++;
  }
}

/** Counts tries from one internet address in a day. Kept in memory only, never written down. */
class PerAddress {
  private day = "";
  private readonly seen = new Map<string, number>();
  take(address: string) {
    const today = realToday();
    if (today !== this.day) { this.day = today; this.seen.clear(); }
    const used = this.seen.get(address) ?? 0;
    if (used >= config.uploadsPerAddress) throw new Refused("Too many letters have come from your internet connection today. Please try again tomorrow.");
    this.seen.set(address, used + 1);
  }
}

/** Fly.io writes these headers. In a list, only the last entry was added by the nearest proxy; a visitor can invent the others. */
const addressOf = (c: Context) => c.req.header("fly-client-ip") ?? c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "unknown";

const text = (value: unknown, max: number, name: string) => {
  if (typeof value !== "string" || !value.trim()) throw new Refused(`${name} is empty.`);
  if (value.length > max) throw new Refused(`${name} is too long.`);
  return value;
};

const body = async (c: Context) => ((await c.req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;

export function createApp(office: PostOffice) {
  const app = new Hono<Env>();
  const uploads = new DailyBudget(config.demoUploadsPerDay);
  const addresses = new PerAddress();
  const thinking = new DailyBudget(200);
  const voice = new DailyBudget(300);

  app.use(secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"], imgSrc: ["'self'", "data:", "blob:"], mediaSrc: ["'self'", "blob:"],
      styleSrc: ["'self'", "'unsafe-inline'"], fontSrc: ["'self'", "data:"], objectSrc: ["'none'"], frameAncestors: ["'none'"],
      scriptSrc: ["'self'", "'wasm-unsafe-eval'"], // the PDF reader in the browser decodes scans with WebAssembly
    },
  }));

  app.onError((error, c) => {
    if (error instanceof NotFound) return c.json({ error: "Not found." }, 404);
    if (error instanceof Refused) return c.json({ error: error.message }, 400);
    if (error instanceof NotConnected) return c.json({ error: config.mode === "demo" ? "Postie can only read the sample letters here." : "Postie can't reach the service that reads letters. Your letter was not sent anywhere." }, 503);
    if (error instanceof ConnectorError && error.status === 413) return c.json({ error: "That letter is too long for Postie. Try fewer pages." }, 400);
    if (error instanceof ConnectorError && error.status === 429 && error.retryAfter > 120) {
      console.error(error.message);
      return c.json({ error: `Postie has used up its free reading for now. Please try again in about ${Math.ceil(error.retryAfter / 60)} minutes. The sample letters still work.` }, 503);
    }
    const busy = error.name === "TimeoutError" || (error instanceof ConnectorError && [429, 502, 503, 504].includes(error.status));
    if (busy) {
      console.error(error.message);
      return c.json({ error: "Postie's helper is busy right now. Please try again in a minute." }, 503);
    }
    console.error(error);
    return c.json({ error: "Something went wrong. Please try again." }, 500);
  });

  app.get("/api/health", (c) => c.json({ ok: true, version: config.version }));

  app.get("/api/openapi.json", (c) => c.json(openapi));
  app.get("/api/docs", (c) => c.html(docsPage));
  app.get("/api/docs/start.js", (c) => c.body(docsScript, 200, { "content-type": "text/javascript" }));
  const swagger = path.dirname(createRequire(import.meta.url).resolve("swagger-ui-dist/package.json"));
  for (const [file, type] of [["swagger-ui.css", "text/css"], ["swagger-ui-bundle.js", "text/javascript"]] as const) {
    app.get(`/api/docs/${file}`, async (c) => c.body(await fs.readFile(path.join(swagger, file), "utf8"), 200, { "content-type": type, "cache-control": "public, max-age=86400" }));
  }

  app.use("/api/*", bodyLimit({ maxSize: config.maxUploadBytes + 100_000, onError: (c) => c.json({ error: "That is larger than 10 MB." }, 413) }));

  const clearExpired = async () => {
    for (const id of office.expiredMailboxes(config.demoLifetimeHours)) {
      office.deleteMailbox(id);
      await fs.rm(mailboxDir(id), { recursive: true, force: true });
    }
  };

  app.use("/api/*", async (c, next) => {
    if (config.mode === "personal") {
      if (!office.mailbox("me")) office.createMailbox("me", false);
      c.set("mailbox", "me");
    } else {
      await clearExpired();
      let box = office.mailbox(getCookie(c, "postie"));
      if (!box) {
        box = office.createMailbox();
        setCookie(c, "postie", box.id, {
          httpOnly: true, sameSite: "Lax", path: "/", maxAge: config.demoLifetimeHours * 3600,
          secure: c.req.header("x-forwarded-proto") === "https",
        });
      }
      c.set("mailbox", box.id);
    }
    await next();
  });

  app.get("/api/state", (c) => c.json(office.overview(c.var.mailbox)));

  app.get("/api/diary", (c) => c.json(office.diary(c.var.mailbox)));

  app.get("/api/status", async (c) => {
    const connectors = await Promise.all(PROVIDERS.map(connection));
    return c.json({
      connectors: connectors.map(({ provider, status }) => ({ provider, status })),
      brain: await brain(),
      canRead: await modelReady(),
      ...(await limits()),
      canSpeak: connectors.some((x) => x.provider === "deepgram" && x.status === "connected"),
      keysHere: keysOnThisMachine().length,
    });
  });

  app.get("/api/cases/:id", (c) => c.json(office.caseDetail(c.var.mailbox, c.req.param("id"))));
  app.post("/api/cases/:id/done", (c) => (office.markDone(c.var.mailbox, c.req.param("id")), c.json({ ok: true })));
  app.post("/api/cases/:id/solve", (c) => (office.setSolved(c.var.mailbox, c.req.param("id"), true), c.json({ ok: true })));
  app.post("/api/cases/:id/reopen", (c) => (office.setSolved(c.var.mailbox, c.req.param("id"), false), c.json({ ok: true })));

  app.post("/api/cases/:id/reply", async (c) => {
    const row = office.ownCase(c.var.mailbox, c.req.param("id"));
    if (row.is_scam) throw new Refused("Postie does not write to likely scams.");
    const purpose = text((await body(c)).purpose, 500, "What you want to say");
    thinking.take();
    const draft = await writeDraft(office.lettersOf(row.id), purpose);
    office.addDraft(row.id, "reply", draft, "You asked for this letter.", office.today(c.var.mailbox));
    return c.json({ ok: true });
  });

  app.put("/api/drafts/:id", async (c) => {
    office.updateDraft(c.var.mailbox, c.req.param("id"), text((await body(c)).body, 6000, "The letter"));
    return c.json({ ok: true });
  });
  app.post("/api/drafts/:id/sent", async (c) => {
    office.markSent(c.var.mailbox, c.req.param("id"), text((await body(c)).body, 6000, "The letter"));
    return c.json({ ok: true });
  });
  app.post("/api/drafts/:id/dismiss", (c) => (office.dismissDraft(c.var.mailbox, c.req.param("id")), c.json({ ok: true })));

  app.post("/api/samples/:id/open", (c) => c.json(office.openSample(c.var.mailbox, c.req.param("id"))));

  app.post("/api/letters", async (c) => {
    if (!(await modelReady())) throw new NotConnected();
    const { pages: most, pdf } = await limits();
    const form = await c.req.parseBody({ all: true });
    if (config.mode === "demo" && form.consent !== "yes") throw new Refused("Please read and accept how your letter is handled first.");
    const files = [form.letter].flat().filter((f) => f instanceof File);
    if (!files.length) throw new Refused("Choose a photo or a PDF.");
    if (files.length > most) throw new Refused(`Postie can read up to ${most} photos of one letter.`);
    const pages = await Promise.all(files.map(async (file) => {
      const bytes = Buffer.from(await file.arrayBuffer()), mime = sniff(bytes);
      if (!mime) throw new Refused("Postie can read PDF, JPEG, PNG and WebP files.");
      return { bytes, mime };
    }));
    if (!pdf && pages.some((p) => p.mime === "application/pdf")) throw new Refused("Here Postie reads photos. Its website turns a PDF into photos for you.");
    if (pages.length > 1 && pages.some((p) => p.mime === "application/pdf")) throw new Refused("Add one PDF, or several photos of one letter.");
    if (config.mode === "demo" && office.mailbox(c.var.mailbox)!.uploads >= config.uploadsPerMailbox) {
      throw new Refused(`The demo reads up to ${config.uploadsPerMailbox} of your own letters.`);
    }
    if (config.mode === "demo") addresses.take(addressOf(c));
    uploads.take();
    const result = await takeIn(office, c.var.mailbox, pages, files[0]!.name);
    office.countUpload(c.var.mailbox); // a letter that could not be read doesn't count against the visitor
    return c.json(result);
  });

  app.get("/api/letters", (c) => c.json(office.allLetters(c.var.mailbox)));

  app.get("/api/letters/:id/file", async (c) => {
    const letter = office.letter(c.var.mailbox, c.req.param("id"));
    const n = Number(c.req.query("page") ?? 1);
    const mime = n === 1 ? letter.mime : office.extraPages(letter.id).find((p) => p.n === n)?.mime;
    if (!mime) throw new NotFound();
    const bytes = await fs.readFile(filePath({ ...letter, mime }, n)).catch(() => { throw new NotFound(); });
    return c.body(new Uint8Array(bytes), 200, { "content-type": mime, "cache-control": "private, no-store" });
  });

  app.post("/api/letters/:id/translate", async (c) => {
    const letter = office.letter(c.var.mailbox, c.req.param("id")), { language } = await body(c);
    if (!isLanguage(language)) throw new Refused("Postie explains letters in English, French, Swahili and Kinyarwanda.");
    if (letter.direction !== "in") throw new Refused("Only letters you received have an explanation.");
    if (letter.source !== "sample" && !office.translation(letter.id, language)) thinking.take();
    const { explanation, next_step } = await explainIn(office, letter, language);
    return c.json({ explanation, nextStep: next_step });
  });

  app.post("/api/letters/:id/belongs", async (c) =>
    c.json({ caseId: office.answerSuggestion(c.var.mailbox, c.req.param("id"), (await body(c)).yes === true) }));

  app.post("/api/ask", async (c) => {
    const question = text((await body(c)).question, 500, "Your question");
    if (await modelReady()) thinking.take();
    return c.json(await ask(office, c.var.mailbox, question));
  });

  app.post("/api/speak", async (c) => {
    const { text: given, language = "en" } = await body(c), words = text(given, 2500, "The text");
    if (language !== "en" && language !== "fr") throw new Refused("Postie has a voice for English and French only.");
    if (!(await isConnected("deepgram"))) return c.json({ error: "Deepgram is not connected." }, 503);
    voice.take();
    return c.body(new Uint8Array(await deepgram.speak(words, language)), 200, { "content-type": "audio/mpeg" });
  });

  app.post("/api/transcribe", async (c) => {
    if (!(await isConnected("deepgram"))) return c.json({ error: "Deepgram is not connected." }, 503);
    const mime = c.req.header("content-type") ?? "";
    if (!mime.startsWith("audio/")) throw new Refused("That is not a recording.");
    voice.take();
    return c.json({ text: await deepgram.transcribe(await c.req.arrayBuffer(), mime) });
  });

  // Demo only: a clock you can move, and a clean start.
  app.post("/api/skip", async (c) => {
    if (config.mode !== "demo") throw new Refused("Dates are real in personal mode.");
    const days = Number((await body(c)).days);
    if (!Number.isInteger(days) || days < 1 || days > 60) throw new Refused("Skip between 1 and 60 days.");
    office.skip(c.var.mailbox, days);
    const drafts = office.db.all<DraftRow>("SELECT d.* FROM drafts d JOIN cases k ON k.id = d.case_id WHERE k.mailbox_id = ? AND d.status = 'pending' AND d.kind = 'follow_up'", c.var.mailbox);
    if (drafts.length && (await modelReady())) {
      thinking.take();
      await Promise.all(drafts.map((d) => improveDraft(office, d)));
    }
    return c.json(office.overview(c.var.mailbox));
  });

  app.post("/api/reset", async (c) => {
    if (config.mode !== "demo") throw new Refused("Only the demo can be reset.");
    office.resetMailbox(c.var.mailbox);
    await fs.rm(mailboxDir(c.var.mailbox), { recursive: true, force: true });
    return c.json(office.overview(c.var.mailbox));
  });

  app.all("/api/*", (c) => c.json({ error: "Not found." }, 404));

  const pdfjs = path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
  app.use("/pdfjs/*", serveStatic({ root: path.relative(process.cwd(), pdfjs), rewriteRequestPath: (p) => p.replace(/^\/pdfjs/, "") }));

  const dist = path.relative(process.cwd(), path.join(ROOT, "web/dist")) || ".";
  app.use("/*", serveStatic({ root: dist }));
  return app;
}
