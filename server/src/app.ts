import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { secureHeaders } from "hono/secure-headers";
import { lookAtContract, lookForScam, writeDraft } from "./agent/letters.ts";
import { brain, limits, modelReady, NotConnected } from "./agent/model.ts";
import { AVATARS } from "./avatars.ts";
import { findSample, QUESTIONS, sampleFile, sampleShelf, type QuestionId } from "./showcase.ts";
import { Accounts, digest, newToken, type User } from "./accounts.ts";
import { ask, explainIn, filePath, improveDraft, mailboxDir, seenBefore, sniff, takeIn, takeInText } from "./agent/tasks.ts";
import { config, keysOnThisMachine, ROOT } from "./config.ts";
import * as deepgram from "./connectors/deepgram.ts";
import { connection, ConnectorError, isConnected, PROVIDERS } from "./connectors/gateway.ts";
import { dashboard } from "./dashboard.ts";
import { realToday } from "./dates.ts";
import { Mail } from "./mail.ts";
import { openapi } from "./openapi.ts";
import { carol, insights, markRead, quickReplies, radio, weekly } from "./insights.ts";
import { quoteIsInLetter } from "./logic.ts";
import { Alerts } from "./alerts.ts";
import { Chat, cleanState, cleanTurns } from "./chat.ts";
import { checkContract } from "./contract.ts";
import { askToPayInParts, help } from "./help.ts";
import { practiseCall } from "./practice.ts";
import { checkMessage } from "./scam.ts";
import * as telegramApi from "./connectors/telegram.ts";
import { Telegram } from "./telegram.ts";
import { SAMPLE_TRANSLATIONS } from "./translations.ts";
import * as agentmail from "./connectors/agentmail.ts";
import { morningRound } from "./round.ts";
import { NotFound, PostOffice, Refused } from "./postoffice.ts";
import { isLanguage } from "./translations.ts";
import type { DraftRow } from "./types.ts";

type Env = { Variables: { mailbox: string; user: User | undefined } };
const SESSION = "postie-session", SHARED_FOR_DAYS = 14;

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

/** Counts tries by one person or internet address in a day. Kept in memory only, never written down. */
class PerDay {
  private day = "";
  private readonly seen = new Map<string, number>();
  constructor(private readonly most: number, private readonly refusal: string) {}
  take(address: string) {
    const today = realToday();
    if (today !== this.day) { this.day = today; this.seen.clear(); }
    const used = this.seen.get(address) ?? 0;
    if (used >= this.most) throw new Refused(this.refusal);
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
  const addresses = new PerDay(config.uploadsPerAddress, "Too many letters have come from your internet connection today. Please try again tomorrow.");
  const perPerson = new PerDay(config.uploadsPerPersonPerDay, `Postie can read ${config.uploadsPerPersonPerDay} letters a day for you. Please try again tomorrow.`);
  const signUps = new PerDay(8, "Too many accounts were made from your internet connection today. Please try again tomorrow.");
  const logIns = new PerDay(40, "Too many tries. Please try again tomorrow.");
  const perEmail = new PerDay(15, "Too many tries for this email today. Please try again tomorrow.");
  const accounts = new Accounts(office), mail = new Mail(office), telegram = new Telegram(office), alerts = new Alerts(office);
  const resets = new PerDay(3, "Too many tries for this email today. Please try again tomorrow."), resetMails = new PerDay(40, "Postie can't send more emails today. Please try again tomorrow.");
  const alertTests = new PerDay(6, "That's enough tests for today.");
  const thinking = new DailyBudget(200);
  const voice = new DailyBudget(300);
  // Many visitors hear the same sample letters. That audio stays in memory for an hour, so it starts at once and is made only once.
  const spoken = new Map<string, { at: number; audio: Promise<Buffer> }>();
  const speakSample = (key: string, make: () => Promise<Buffer>) => {
    for (const [k, v] of spoken) if (Date.now() - v.at > 3_600_000 || spoken.size > 60) spoken.delete(k);
    const known = spoken.get(key);
    if (known) return known.audio;
    const audio = make();
    spoken.set(key, { at: Date.now(), audio });
    audio.catch(() => spoken.delete(key));
    return audio;
  };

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
  app.get("/api/docs", (c) => c.redirect("/#/api"));

  // Open to everyone, without a mailbox: when did this machine last wake by itself?
  app.get("/api/awake", (c) => c.json(office.awake()));

  // A shared case is opened without a mailbox: the link itself is the key.
  app.get("/api/shared/:token", (c) => c.json(office.shared(digest(c.req.param("token")))));

  // AgentMail calls this the moment an email arrives. The call only says "look now": the email itself is fetched through the connector.
  app.post("/webhook/agentmail", bodyLimit({ maxSize: 2_000_000 }), async (c) => {
    const raw = await c.req.text(), key = await agentmail.hookSecret().catch(() => null);
    if (!key) return c.body(null, 503);
    if (!agentmail.signed(raw, (n) => c.req.header(n), key)) return c.body(null, 401);
    // Answered within AgentMail's 15 seconds. While a reply is awaited, the Sprite stays awake.
    const fine = await Promise.race([mail.arrived().catch(() => false), new Promise<true>((done) => setTimeout(done, 12_000, true))]);
    return c.body(null, fine ? 204 : 503); // 503 makes AgentMail try again later
  });

  app.post("/webhook/telegram", bodyLimit({ maxSize: 1_000_000 }), async (c) => {
    const key = await telegramApi.hookSecret().catch(() => null);
    if (!key) return c.body(null, 503);
    if (!telegramApi.genuine(c.req.header("x-telegram-bot-api-secret-token"), key)) return c.body(null, 401);
    const update = (await c.req.json().catch(() => null)) as telegramApi.Update | null;
    // Telegram waits up to a minute. While it does, the Sprite stays awake.
    if (update?.update_id) await Promise.race([telegram.handle(update).catch((error: Error) => console.error("Telegram:", error.message.slice(0, 200))), new Promise((done) => setTimeout(done, 50_000))]);
    return c.body(null, 200);
  });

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
      const user = accounts.who(getCookie(c, SESSION));
      if (user) {
        c.set("user", user);
        c.set("mailbox", user.mailbox_id);
        return next();
      }
      let box = office.mailbox(getCookie(c, "postie"));
      if (box && office.mode(box.id) !== "demo") box = undefined; // an account opens with its session only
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

  const isDemo = (c: Context<Env>) => office.mode(c.var.mailbox) === "demo";
  const view = (c: Context<Env>) => ({ ...office.overview(c.var.mailbox), avatar: office.db.get<{ name: string }>("SELECT name FROM avatars WHERE mailbox_id = ?", c.var.mailbox)?.name ?? null, account: c.var.user ? { name: c.var.user.name, email: c.var.user.email, role: c.var.user.role } : null });
  const signIn = (c: Context, { token, maxAge }: { token: string; maxAge: number }) =>
    setCookie(c, SESSION, token, { httpOnly: true, sameSite: "Lax", path: "/", maxAge, secure: c.req.header("x-forwarded-proto") === "https" });
  const needsAccount = (c: Context<Env>) => { if (isDemo(c)) throw new Refused("Make your own post office first. The demo keeps nothing."); };
  const publicOnly = () => { if (config.mode === "personal") throw new Refused("This Postie is private already: Fly.io signs you in."); };

  app.get("/api/state", (c) => {
    // Mail is fetched while someone is looking, without making them wait for it.
    if (!isDemo(c)) mail.check(15_000).catch((error: Error) => console.error("Mail:", error.message.slice(0, 200)));
    return c.json(view(c));
  });

  app.post("/api/account", async (c) => {
    publicOnly();
    signUps.take(addressOf(c));
    signIn(c, await accounts.register(await body(c)));
    return c.json({ ok: true });
  });
  app.put("/api/account", async (c) => {
    if (!c.var.user) throw new Refused("Log in first.");
    accounts.update(c.var.user, await body(c));
    return c.json({ ok: true });
  });
  app.delete("/api/account", async (c) => {
    if (!c.var.user) throw new Refused("Log in first.");
    perEmail.take(c.var.user.email);
    await accounts.remove(c.var.user, (await body(c)).password);
    await fs.rm(mailboxDir(c.var.user.mailbox_id), { recursive: true, force: true });
    deleteCookie(c, SESSION, { path: "/" });
    return c.json({ ok: true });
  });
  app.put("/api/avatar", async (c) => {
    needsAccount(c);
    const { avatar } = await body(c);
    if (avatar === null) office.db.run("DELETE FROM avatars WHERE mailbox_id = ?", c.var.mailbox);
    else if (AVATARS.some((name) => name === avatar)) office.db.run("INSERT OR REPLACE INTO avatars VALUES (?, ?)", c.var.mailbox, avatar as string);
    else throw new Refused("Please choose one of the pictures.");
    return c.json({ ok: true });
  });
  app.post("/api/session", async (c) => {
    publicOnly();
    const given = await body(c);
    logIns.take(addressOf(c));
    perEmail.take(String(given.email).trim().toLowerCase().slice(0, 200));
    signIn(c, await accounts.login(given));
    return c.json({ ok: true });
  });
  app.delete("/api/session", (c) => {
    accounts.logout(getCookie(c, SESSION));
    deleteCookie(c, SESSION, { path: "/" });
    return c.json({ ok: true });
  });

  app.post("/api/password/forgot", async (c) => {
    publicOnly();
    const email = String((await body(c)).email ?? "").trim().toLowerCase().slice(0, 200);
    if (!config.publicUrl || !(await isConnected("agentmail"))) throw new Refused("Postie can't send email here, so a password can't be reset.");
    logIns.take(addressOf(c)); resets.take(email);
    const found = accounts.startReset(email);
    if (found) {
      // Past the daily cap nothing is sent, and nothing in the answer tells whether the address is known.
      try { resetMails.take("all"); } catch { console.error("No reset email was sent: the daily limit is reached."); return c.json({ ok: true }); }
      // Not awaited, so an unknown address is answered just as quickly.
      void agentmail.sendMail(found.email, "Choose a new Postie password", `Hello ${found.name},\n\nOpen this link within an hour to choose a new password:\n\n${config.publicUrl}/#/reset/${found.token}\n\nIf you didn't ask for this, you can ignore it. Your password stays the same.\n\nPostie`).catch((error: Error) => console.error("A reset email failed:", error.message.slice(0, 200)));
    }
    return c.json({ ok: true });
  });
  app.post("/api/password/reset", async (c) => {
    publicOnly();
    logIns.take(addressOf(c));
    signIn(c, await accounts.finishReset(await body(c)));
    return c.json({ ok: true });
  });

  const nameOf = (c: Context<Env>) => c.var.user?.name ?? null, firstName = (c: Context<Env>) => nameOf(c)?.split(" ")[0] ?? null;
  app.get("/api/insights", (c) => c.json(insights(office, c.var.mailbox)));
  app.post("/api/notices/read", async (c) => {
    const { ids } = await body(c);
    markRead(office, c.var.mailbox, Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string").slice(0, 100) : null);
    return c.json({ ok: true });
  });
  app.get("/api/radio", (c) => {
    const asked = Number(c.req.query("hour") ?? NaN);
    return c.json(radio(office, c.var.mailbox, firstName(c), Number.isInteger(asked) && asked >= 0 && asked < 24 ? asked : new Date().getHours()));
  });
  app.get("/api/weekly", (c) => c.json(weekly(office, c.var.mailbox, firstName(c))));

  app.get("/api/carol", (c) => c.json(carol(office, c.var.mailbox)));

  app.get("/api/telegram", async (c) => c.json(await telegram.status(c.var.mailbox)));
  app.post("/api/telegram", async (c) => {
    needsAccount(c);
    if (!(await isConnected("telegram"))) throw new Refused("Telegram isn't switched on here yet.");
    telegram.start(c.var.mailbox);
    return c.json(await telegram.status(c.var.mailbox));
  });
  app.delete("/api/telegram", (c) => (telegram.stop(c.var.mailbox), c.json({ ok: true })));

  app.get("/api/alerts", (c) => c.json(alerts.status(c.var.mailbox)));
  app.post("/api/alerts", async (c) => {
    needsAccount(c);
    alerts.add(c.var.mailbox, await body(c));
    return c.json(alerts.status(c.var.mailbox));
  });
  app.delete("/api/alerts", async (c) => (alerts.remove(c.var.mailbox, (await body(c)).endpoint), c.json(alerts.status(c.var.mailbox))));
  app.post("/api/alerts/test", async (c) => {
    needsAccount(c);
    alertTests.take(c.var.mailbox);
    return c.json({ sent: await alerts.test(c.var.mailbox) });
  });

  app.get("/api/dashboard", (c) => c.json(dashboard(office, c.var.mailbox)));

  app.get("/api/mail", async (c) => c.json(await mail.status(c.var.mailbox)));
  app.post("/api/mail", async (c) => {
    needsAccount(c);
    if (!(await isConnected("agentmail"))) throw new Refused("Email isn't switched on here yet.");
    mail.start(c.var.mailbox, (await body(c)).email);
    return c.json(await mail.status(c.var.mailbox));
  });
  app.put("/api/mail", async (c) => {
    mail.setReminders(c.var.mailbox, (await body(c)).reminders === true);
    return c.json(await mail.status(c.var.mailbox));
  });
  app.delete("/api/mail", async (c) => {
    const { email } = await body(c);
    mail.stop(c.var.mailbox, typeof email === "string" ? email : undefined);
    return c.json(await mail.status(c.var.mailbox));
  });
  app.post("/api/mail/check", async (c) => {
    needsAccount(c);
    await mail.check(8_000);
    return c.json(await mail.status(c.var.mailbox));
  });

  app.post("/api/round", async (c) => c.json(await morningRound(office, mail, c.var.mailbox)));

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
      open: config.mode === "demo",
    });
  });

  /** Box and Pinecone in the open demo, with invented letters only. In a private Postie they work on your own mail instead. */
  const openOnly = async (provider: "box" | "pinecone") => {
    if (config.mode !== "demo") throw new Refused("This is part of the public demo.");
    if (!(await isConnected(provider))) throw new NotConnected();
  };
  app.get("/api/showcase/pinecone", async (c) => {
    const asked = c.req.query("question") ?? "";
    if (!Object.hasOwn(QUESTIONS, asked)) throw new Refused(`Please choose one of the questions: ${Object.keys(QUESTIONS).join(", ")}.`);
    await openOnly("pinecone");
    return c.json(await findSample(asked as QuestionId));
  });
  app.get("/api/showcase/box", async (c) => { await openOnly("box"); return c.json(await sampleShelf()); });
  app.get("/api/showcase/box/:id", async (c) => {
    await openOnly("box");
    const text = await sampleFile(c.req.param("id"));
    if (text === null) throw new NotFound();
    return c.json({ text });
  });

  app.get("/api/cases/:id", (c) => c.json(office.caseDetail(c.var.mailbox, c.req.param("id"))));
  app.post("/api/cases/:id/done", (c) => (office.markDone(c.var.mailbox, c.req.param("id")), c.json({ ok: true })));
  app.post("/api/cases/:id/solve", (c) => (office.setSolved(c.var.mailbox, c.req.param("id"), true), c.json({ ok: true })));
  app.post("/api/cases/:id/reopen", (c) => (office.setSolved(c.var.mailbox, c.req.param("id"), false), c.json({ ok: true })));

  app.get("/api/cases/:id/memory", async (c) => c.json(await seenBefore(office, c.var.mailbox, c.req.param("id"))));
  app.post("/api/cases/:id/share", (c) => {
    const token = newToken(), expires = office.share(c.var.mailbox, c.req.param("id"), digest(token), SHARED_FOR_DAYS);
    return c.json({ path: `/#/shared/${token}`, expires: new Date(expires).toISOString() });
  });
  app.delete("/api/cases/:id/share", (c) => (office.unshare(c.var.mailbox, c.req.param("id")), c.json({ ok: true })));

  const repliesFor = (c: Context<Env>, id: string) => quickReplies(office, c.var.mailbox, id, nameOf(c), [c.var.user?.email, ...mail.links(c.var.mailbox).map((l) => l.email)].filter((e): e is string => Boolean(e)));
  app.get("/api/cases/:id/replies", (c) => c.json(repliesFor(c, c.req.param("id"))));
  app.post("/api/cases/:id/replied", async (c) => {
    const id = c.req.param("id"), given = await body(c), written = text(given.body, 6000, "Your reply"), option = repliesFor(c, id).options.find((o) => o.id === given.option);
    if (!option) throw new Refused("Please choose one of the replies.");
    office.recordReply(c.var.mailbox, id, written, option);
    return c.json({ ok: true });
  });

  app.get("/api/cases/:id/help", (c) => c.json(help(office, c.var.mailbox, c.req.param("id"))));
  app.post("/api/cases/:id/tick", async (c) => {
    const { item, done } = await body(c);
    office.tick(c.var.mailbox, c.req.param("id"), text(item, 80, "The item"), done === true);
    return c.json({ ok: true });
  });
  app.post("/api/cases/:id/plan", async (c) => {
    const { monthly, first } = await body(c);
    return c.json(askToPayInParts(office, c.var.mailbox, c.req.param("id"), monthly, first));
  });

  app.post("/api/cases/:id/call", async (c) => {
    const { said = [] } = await body(c);
    if (!Array.isArray(said) || said.length > 8) throw new Refused("That call is too long. Please start again.");
    return c.json(practiseCall(office, c.var.mailbox, c.req.param("id"), said.map((s) => text(s, 500, "What you said"))));
  });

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

  app.post("/api/samples/emails", (c) => (office.openEmails(c.var.mailbox), c.json(view(c))));
  app.post("/api/samples/:id/open", (c) => c.json(office.openSample(c.var.mailbox, c.req.param("id"))));

  /** Who may still have something read today. */
  const allow = (c: Context<Env>) => {
    if (c.var.user) perPerson.take(c.var.user.id);
    else if (config.mode === "demo") addresses.take(addressOf(c));
  };

  // The first look is done by rules on this machine. Only a closer look, which the reader asks for, goes to the model. Neither is kept.
  app.post("/api/check", async (c) => {
    const given = await body(c), message = text(given.text, 5_000, "The message");
    if (given.closer !== true) return c.json(checkMessage(message));
    if (!(await modelReady())) throw new NotConnected();
    if (config.mode === "demo" && given.consent !== "yes") throw new Refused("Please accept how your message is handled first.");
    allow(c);
    thinking.take();
    const seen = checkMessage(message), found = await lookForScam(message), clues = found.clues.filter((x) => quoteIsInLetter(x.quote, message)).slice(0, 5);
    // The rules can't be talked out of what they found.
    const verdict = seen.verdict === "scam" || (found.verdict === "scam" && clues.length) ? "scam" : clues.length || seen.clues.length ? "careful" : "unknown";
    return c.json({ verdict, by: "ai", clues: clues.length ? clues : seen.clues });
  });

  // The same two steps for a contract: rules first, and an AI only when asked. The text is not kept.
  app.post("/api/contract", async (c) => {
    const given = await body(c), contract = text(given.text, 20_000, "The contract"), seen = checkContract(contract);
    if (given.closer !== true) return c.json(seen);
    if (!(await modelReady())) throw new NotConnected();
    if (config.mode === "demo" && given.consent !== "yes") throw new Refused("Please accept how your contract is handled first.");
    allow(c);
    thinking.take();
    const more = (await lookAtContract(contract)).clues.filter((x) => quoteIsInLetter(x.quote, contract) && !seen.clues.some((s) => quoteIsInLetter(x.quote, s.quote) || quoteIsInLetter(s.quote, x.quote)));
    return c.json({ ...seen, by: "ai", clues: [...seen.clues, ...more.slice(0, 8).map((x, i) => ({ ...x, id: `ai${i}` }))] });
  });

  app.post("/api/letters/text", async (c) => {
    if (!(await modelReady())) throw new NotConnected();
    const given = await body(c), message = text(given.text, 9_000, "The message");
    if (config.mode === "demo" && given.consent !== "yes") throw new Refused("Please read and accept how your letter is handled first.");
    if (isDemo(c) && office.mailbox(c.var.mailbox)!.uploads >= config.uploadsPerMailbox) throw new Refused(`The demo reads up to ${config.uploadsPerMailbox} of your own letters.`);
    allow(c);
    uploads.take();
    const { caseId, letterId } = (await takeInText(office, c.var.mailbox, message)) as { caseId: string; letterId: string };
    office.countUpload(c.var.mailbox);
    return c.json({ caseId, letterId });
  });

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
    if (isDemo(c) && office.mailbox(c.var.mailbox)!.uploads >= config.uploadsPerMailbox) {
      throw new Refused(`The demo reads up to ${config.uploadsPerMailbox} of your own letters.`);
    }
    allow(c);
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
    if (!isLanguage(language)) throw new Refused("Postie explains letters in English, French, Spanish, Portuguese, Indonesian, Swahili and Kinyarwanda.");
    if (letter.direction !== "in") throw new Refused("Only letters you received have an explanation.");
    if (!(letter.source === "sample" && SAMPLE_TRANSLATIONS[letter.explanation]) && !office.translation(letter.id, language)) thinking.take();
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

  // A conversation. Most of it is answered by our own code; only a question about a letter's words asks the reader.
  app.post("/api/chat", async (c) => {
    const given = await body(c), said = typeof given.said === "string" ? given.said.slice(0, 500) : "", hour = Number(given.hour);
    const chat = new Chat(office, c.var.mailbox, firstName(c), Number.isInteger(hour) && hour >= 0 && hour < 24 ? hour : new Date().getHours(), async (question, talk) => {
      if (await modelReady()) thinking.take();
      return ask(office, c.var.mailbox, question, talk);
    });
    return c.json(await chat.reply(said, cleanState(given.state), cleanTurns(given.before)));
  });

  app.post("/api/speak", async (c) => {
    const { text: given, language = "en", voice: who } = await body(c), words = text(given, 2500, "The text");
    if (language !== "en" && language !== "fr" && language !== "es") throw new Refused("Postie has a voice for English, French and Spanish only.");
    if (!(await isConnected("deepgram"))) return c.json({ error: "Deepgram is not connected." }, 503);
    const make = () => { voice.take(); return deepgram.speak(words, who === "clerk" ? "clerk" : language); };
    // Only for someone who has added nothing of their own.
    const shared = isDemo(c) && !office.db.get("SELECT 1 FROM letters WHERE mailbox_id = ? AND source <> 'sample' LIMIT 1", c.var.mailbox);
    const audio = await (shared ? speakSample(digest(`${who === "clerk" ? "clerk" : language} ${words}`), async () => make()) : make());
    return c.body(new Uint8Array(audio), 200, { "content-type": "audio/mpeg" });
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
    if (!isDemo(c)) throw new Refused("Dates are real in your own post office.");
    const days = Number((await body(c)).days);
    if (!Number.isInteger(days) || days < 1 || days > 60) throw new Refused("Skip between 1 and 60 days.");
    office.skip(c.var.mailbox, days);
    const drafts = office.db.all<DraftRow>("SELECT d.* FROM drafts d JOIN cases k ON k.id = d.case_id WHERE k.mailbox_id = ? AND d.status = 'pending' AND d.kind = 'follow_up'", c.var.mailbox);
    if (drafts.length && (await modelReady())) {
      thinking.take();
      await Promise.all(drafts.map((d) => improveDraft(office, d)));
    }
    return c.json(view(c));
  });

  app.post("/api/reset", async (c) => {
    if (!isDemo(c)) throw new Refused("Only the demo can be reset.");
    office.resetMailbox(c.var.mailbox);
    await fs.rm(mailboxDir(c.var.mailbox), { recursive: true, force: true });
    return c.json(view(c));
  });

  app.all("/api/*", (c) => c.json({ error: "Not found." }, 404));

  // Reached only when a phone shares something before its service worker is ready.
  app.post("/share", (c) => c.redirect("/#/connect", 303));

  const pdfjs = path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
  app.use("/pdfjs/*", serveStatic({ root: path.relative(process.cwd(), pdfjs), rewriteRequestPath: (p) => p.replace(/^\/pdfjs/, "") }));

  const dist = path.relative(process.cwd(), path.join(ROOT, "web/dist")) || ".";
  app.use("/*", serveStatic({ root: dist }));
  return app;
}
