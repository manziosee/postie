import { BellRing, ClipboardPaste, HeartHandshake, MessageCircle, Plus, RefreshCw, Send, Share2, Smartphone, UserPlus, Wand2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { count, get, gmail, niceDate, send, type MailState, type Overview, type Role, type Status, type TelegramState } from "../api.ts";
import { Consent, hasAgreed } from "../components/Consent.tsx";
import { contact, CopyText, gmailSteps, save, type GmailStep } from "../components/GmailSteps.tsx";
import { Problem } from "../components/ui.tsx";
import { useWords } from "../words.ts";
import { Switch } from "./Account.tsx";

const Step = ({ n, title, children }: { n: number; title: string; children?: React.ReactNode }) => (
  <li className="flex gap-4"><span className={`grid size-9 shrink-0 place-items-center rounded-full font-num font-semibold text-xl text-white bg-ink`}>{n}</span><div className="min-w-0 flex-1"><h3 className="pt-1.5 text-lg">{title}</h3><div className="mt-1.5 text-soft">{children}</div></div></li>
);

const STATUS: Record<string, string> = { queued: "Waiting to be read", reading: "Being read", read: "Read", set_aside: "Set aside", failed: "Couldn't be read" };

type Way = "self" | "auto" | "help";
const WAYS: [Way, string, string, typeof Send, string][] = [
  ["self", "I'll send them myself", "Forward a confusing email, like you would to a friend. The easiest way.", Send, "#c4f0da"],
  ["auto", "Do it for me automatically", "Set Gmail up once, on a computer. After that you do nothing.", Wand2, "#cbdff8"],
  ["help", "Ask someone to help me", "Send a simple guide to a son, a daughter or a friend.", HeartHandshake, "#f7dfa8"],
];
const lastWay = (): Way | null => { try { const w = localStorage.getItem("postie-way"); return WAYS.some(([id]) => id === w) ? (w as Way) : null; } catch { return null; } };

function Wizard({ steps, onDone }: { steps: GmailStep[]; onDone: () => void }) {
  const t = useWords(), [at, setAt] = useState(0), head = useRef<HTMLHeadingElement>(null), step = steps[at]!;
  const move = (n: number) => { setAt(n); setTimeout(() => head.current?.focus(), 0); };
  return (
    <div><div className="flex items-center gap-3"><p className="shrink-0 text-[0.875rem] text-soft">Step {at + 1} of {steps.length}</p><div className="flex flex-1 gap-1.5" aria-hidden="true">{steps.map((s, i) => <i key={s.title} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= at ? "bg-post" : "bg-line"}`} />)}</div></div>
      <div key={at} className="drop mt-4 grid items-center gap-5 md:grid-cols-2"><div><h3 ref={head} tabIndex={-1} className="text-xl outline-none">{step.title}</h3><p className="mt-2 text-soft">{step.text}</p></div>{step.picture}</div>
      <div className="mt-4 flex flex-wrap items-center gap-3">{step.action}</div>
      <div className="mt-6 flex justify-between gap-3 border-t border-line pt-4"><button type="button" className="btn btn-line" disabled={!at} onClick={() => move(at - 1)}>{t("Back")}</button><button type="button" className="btn btn-dark" onClick={() => (at === steps.length - 1 ? onDone() : move(at + 1))}>{at === steps.length - 1 ? "I've done it" : t("Next")}</button></div></div>
  );
}

function AskHelp({ role }: { role: Role }) {
  const url = `${location.origin}/#/helper/${role}`, words = `Can you help me set up Postie? It explains confusing mail. This guide shows every step: ${url}`;
  return (
    <div><p className="max-w-[60ch]">Send this guide to someone you trust. It holds the steps and pictures, and nothing about you or your letters.</p>
      <p className="mt-3 break-all rounded-lg bg-ice px-3 py-2.5 font-mono text-[0.875rem]">{url}</p>
      <div className="mt-4 flex flex-wrap gap-2.5"><a className="btn btn-main" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(words)}`}><MessageCircle size={18} />Send by WhatsApp</a><a className="btn btn-line" href={`mailto:?subject=${encodeURIComponent("Can you help me with Postie?")}&body=${encodeURIComponent(words)}`}>Send by email</a><CopyText text={words} label="Copy the message" /></div>
      <p className="mt-4 text-[0.875rem] text-soft">Never give anyone your password. Your helper should sit beside you, or guide you by phone.</p></div>
  );
}

function Email({ data, refresh }: { data: Overview; refresh: () => Promise<void> }) {
  const t = useWords(), role = data.account?.role ?? "everyday";
  const [mail, setMail] = useState<MailState | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false), [email, setEmail] = useState(data.account?.email ?? "");
  const [way, setWay] = useState<Way | null>(lastWay), [finished, setFinished] = useState(false);
  const pick = (next: Way) => { setWay(next); setFinished(false); try { localStorage.setItem("postie-way", next); } catch { /* private window */ } };
  const load = useCallback(() => get<MailState>("/api/mail").then(setMail, (e: Error) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);
  const run = async (work: () => Promise<MailState>) => { setBusy(true); setError(null); try { setMail(await work()); await refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  const links = mail?.links ?? [], link = links.find((l) => !l.verified), good = links.filter((l) => l.verified), to = mail?.address, connected = links.length > 0, proven = !link, [adding, setAdding] = useState(false);
  const [looks, setLooks] = useState(0), [welcome, setWelcome] = useState(false);
  // Email takes a moment to arrive, so the page keeps looking by itself while it's open.
  useEffect(() => {
    if (!connected) return;
    let off = false;
    const look = async () => {
      if (document.hidden) return;
      const now = await send<MailState>("/api/mail/check").catch(() => null);
      if (off || !now) return;
      setMail(now); setLooks((n) => n + 1);
      if (!proven && now.links.every((l) => l.verified)) { setWelcome(true); setAdding(false); }
      void refresh();
    };
    if (!proven) void look();
    const timer = setInterval(() => void look(), proven ? 20_000 : 9_000), back = () => void look();
    document.addEventListener("visibilitychange", back);
    return () => { off = true; clearInterval(timer); document.removeEventListener("visibilitychange", back); };
  }, [connected, proven, refresh]);

  const proof = link && to && (
    <div><h3 className="text-xl">Show that {link.email} is yours</h3><p className="mt-1.5 max-w-[60ch] text-soft">Press the button. An email to Postie opens with everything filled in, and you only press Send.</p>
      <a className="btn btn-main mt-4 !min-h-14 w-full !text-lg sm:w-auto sm:!px-8" target="_blank" rel="noreferrer" href={gmail(to, link.code, "")}><Send size={20} />Open Gmail and press Send</a>
      <p className="mt-3 text-[0.9rem] text-soft">Not Gmail? <a className="font-medium text-dusk underline" href={`mailto:${to}?subject=${link.code}`}>Open your email app</a>, or write to <strong className="break-all text-ink">{to}</strong> with the subject <strong className="text-ink">{link.code}</strong>.</p>
      <div role="status" className="mt-4 flex items-start gap-3 rounded-xl bg-ice p-3.5"><RefreshCw size={17} className="mt-0.5 shrink-0 animate-spin" aria-hidden="true" /><p><strong className="font-semibold">Waiting for your email.</strong> This page changes when it arrives.{looks > 6 && <> Still nothing? Check that you sent it from {link.email}, not another account, and that the code is in the subject.</>}</p></div></div>
  );
  return (
    <section className="card !p-5 sm:!p-6" aria-labelledby="ways"><h2 id="ways">{t("How do you want to send things to Postie?")}</h2>
      <div className="lively mt-4 grid gap-3 md:grid-cols-3" role="group" aria-labelledby="ways">{WAYS.map(([id, title, text, Icon, paper]) => <button key={id} type="button" aria-pressed={way === id} onClick={() => pick(id)} className={`card flex items-start gap-3.5 text-left md:flex-col ${way === id ? "!shadow-[inset_0_0_0_2.5px_var(--color-post)]" : ""}`} style={{ background: paper }}><span className="wiggle grid size-12 shrink-0 place-items-center rounded-xl bg-white/70"><Icon size={24} aria-hidden="true" /></span><span><strong className="block text-lg font-semibold leading-snug">{t(title)}</strong><span className="mt-1 block leading-snug text-ink/80">{t(text)}</span></span></button>)}</div>
      <div className="mt-4"><Problem>{error}</Problem></div>
      {way && <div className="drop mt-2 border-t border-line pt-6">
        {way === "help" ? <AskHelp role={role} />
          : !mail ? !error && <p role="status">Asking the mail desk…</p>
            : data.mode === "demo" ? <div><p>Email needs a post office of your own, because the demo keeps nothing.</p><a href="#/register" className="btn btn-main mt-3">Make mine</a></div>
              : !mail.available || !to ? <p className="rounded-xl bg-[#fff0dc] p-4">Email isn't switched on here yet. You can paste a message below for now.</p>
                : !link && (!good.length || adding) ? <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setWelcome(false); void run(() => send<MailState>("/api/mail", { email })); }}><div className="flex-1 basis-64"><label htmlFor="mail-address" className="font-semibold">{good.length ? "Another email address" : "Your email address"}</label><input id="mail-address" type="email" required className="field mt-1" value={email} onChange={(e) => setEmail(e.target.value)} /></div><button className="btn btn-main" disabled={busy}>Continue</button>{adding && <button type="button" className="btn btn-line" onClick={() => setAdding(false)}>Cancel</button>}</form>
                  : proof || <>
                    {welcome && <p role="status" className="mb-5 rounded-lg bg-[#c4f0da] p-4 font-medium">{good.length > 1 ? `${good.length} addresses are connected.` : "Your email is connected."}</p>}
                    {way === "self" ? <div className="grid items-start gap-6 md:grid-cols-2"><div><h3 className="text-xl">Save Postie as a contact</h3><p className="mt-1.5 text-soft">Then you only have to type “Postie” when you forward something.</p><button type="button" className="btn btn-main mt-4 !min-h-14 w-full !text-lg sm:w-auto sm:!px-8" onClick={() => save("Postie.vcf", "text/vcard", contact(to))}><UserPlus size={20} />Save the contact</button><p className="mt-3 flex flex-wrap items-center gap-3"><strong className="break-all">{to}</strong><CopyText text={to} /></p></div>
                      <div><h3 className="text-xl">Forward anything confusing</h3><ol className="mt-3 grid gap-3">{["Open the email.", "Press Forward.", "Type “Postie” and press Send."].map((x, i) => <li key={x} className="flex items-center gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink font-semibold text-white">{i + 1}</span>{x}</li>)}</ol><p className="mt-4 text-soft">The explanation is here{mail.instant ? " within a minute, even when this page is closed" : " within the hour, or as soon as you open Postie"}.</p></div></div>
                      : finished ? <p role="status" className="rounded-xl bg-[#c4f0da] p-4"><strong className="font-semibold">That's everything.</strong> From now on Gmail sends the important mail by itself. The next one that fits shows up below.</p>
                        : <Wizard steps={gmailSteps({ to, role, code: good.findLast((l) => l.gmailCode)?.gmailCode ?? null, waiting: true })} onDone={() => setFinished(true)} />}</>}
      </div>}
      {connected && mail && <div className="mt-6 grid gap-4 border-t border-line pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-lg">Your email addresses</h3>{good.length > 0 && <button type="button" className="btn btn-line" disabled={busy} onClick={() => run(() => send<MailState>("/api/mail/check"))}><RefreshCw size={17} className={busy ? "animate-spin" : ""} />Check for mail</button>}</div>
        <ul className="grid gap-2">{links.map((l) => <li key={l.email} className="flex flex-wrap items-center gap-x-3 rounded-xl bg-[#f4f5f0] py-1.5 pl-4 pr-1.5"><i className={`size-2.5 shrink-0 rounded-full ${l.verified ? "bg-leaf" : "bg-sun"}`} /><span className="min-w-0 flex-1 basis-40 break-all font-medium">{l.email}</span><span className="text-[0.875rem] text-soft">{l.verified ? "Connected" : "Waiting for your email"}</span><button type="button" aria-label={`Remove ${l.email}`} className="btn !min-h-11 text-soft hover:underline" disabled={busy} onClick={() => run(() => send<MailState>("/api/mail", { email: l.email }, "DELETE"))}>Remove</button></li>)}</ul>
        {proven && good.length < mail.most && !adding && <button type="button" className="btn btn-dark justify-self-start" onClick={() => { setAdding(true); setEmail(""); setWelcome(false); if (!way || way === "help") pick("self"); document.getElementById("ways")?.scrollIntoView({ behavior: "smooth" }); }}><Plus size={18} />Add another email</button>}
        {good.length > 0 && <Switch on={Boolean(mail.reminders)} label="Morning reminder by email" hint={`To ${good[0]!.email}, only on days when something needs you, plus a short letter on Sundays`} disabled={busy} onChange={(reminders) => run(() => send<MailState>("/api/mail", { reminders }, "PUT"))} />}
        {mail.items.length > 0 && <ul className="divide-y divide-line border-t border-line">{mail.items.map((m, i) => <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3"><span className="min-w-0"><strong className="block truncate font-semibold">{m.subject || "No subject"}</strong><span className="text-soft">{m.sender}, {niceDate(m.date)}</span></span>{m.caseId ? <a className="font-semibold text-dusk underline" href={`#/case/${m.caseId}`}>Open the case</a> : <span className="text-soft">{m.reason ?? STATUS[m.status] ?? m.status}</span>}</li>)}</ul>}
      </div>}
    </section>
  );
}

/** Shown only where a Telegram bot has been set up. */
function TelegramChat() {
  const [chat, setChat] = useState<TelegramState | null>(null), [error, setError] = useState<string | null>(null);
  const load = useCallback(() => get<TelegramState>("/api/telegram").then(setChat, () => {}), []);
  useEffect(() => { void load(); }, [load]);
  const pending = Boolean(chat?.link);
  useEffect(() => { if (!pending) return; const wait = setInterval(() => void load(), 4000); return () => clearInterval(wait); }, [pending, load]);
  if (!chat?.available) return null;
  return (
    <section className="card !p-5 sm:!p-6"><h2>Telegram</h2><p className="mt-1.5 max-w-[60ch] text-soft">Postie as a contact. Forward it messages, photos or PDFs, and it answers in the chat.</p><Problem>{error}</Problem>
      <div className="mt-4 flex flex-wrap items-center gap-3">{chat.linked ? <><p className="flex items-center gap-2 font-medium"><i className="size-2.5 rounded-full bg-leaf" />Connected</p>{chat.chat && <a className="btn btn-main" target="_blank" rel="noreferrer" href={chat.chat}>Open the chat</a>}<button type="button" className="btn text-soft hover:underline" onClick={() => void send("/api/telegram", {}, "DELETE").then(load, (e: Error) => setError(e.message))}>Disconnect</button></>
        : chat.link ? <><a className="btn btn-main" target="_blank" rel="noreferrer" href={chat.link}>Open Telegram and press Start</a><p role="status" className="text-soft">Waiting for you to press Start.</p></> : <button type="button" className="btn btn-main" onClick={() => void send<TelegramState>("/api/telegram").then(setChat, (e: Error) => setError(e.message))}>Connect Telegram</button>}</div></section>
  );
}

/** A guide for the son, daughter or friend who sets Postie up. It knows nothing about the person they help. */
export function Helper({ role: given }: { role: string }) {
  const role = (["everyday", "developer", "manager", "founder"] as const).find((r) => r === given) ?? "everyday", [to, setTo] = useState<string | null>(null);
  useEffect(() => { get<MailState>("/api/mail").then((m) => setTo(m.address), () => {}); }, []);
  const steps = gmailSteps({ to: to ?? "Postie's address", role, code: null, waiting: false });
  return (
    <div><div className="mx-auto max-w-4xl px-4 pb-28 pt-8 sm:px-6"><h1 className="text-[clamp(1.596rem,3.36vw,2.436rem)]">Help someone <em>meet Postie</em></h1><p className="mt-3 max-w-[60ch] text-lg text-soft">Someone asked for your help. Postie explains confusing mail and remembers the dates. This takes about ten minutes, beside them at their computer.</p>
      <section className="mt-8 rounded-2xl bg-[#c4f0da] p-5 sm:p-7"><h2 className="text-2xl">The short way</h2><ol className="mt-3 grid list-decimal gap-2 pl-5"><li>Let them <a className="font-semibold underline" href="#/register">open their own post office</a>. They choose the password.</li><li>Under Connect email, choose “I'll send them myself” and follow the two buttons.</li><li>Show them how to forward one email to Postie. That's all they need.</li></ol></section>
      <h2 className="mt-12 text-2xl">So they never have to forward anything</h2><p className="mt-2 text-soft">Do the short way first. Then, in their Gmail:</p>
      <ol className="mt-5 grid gap-4">{steps.map((s, i) => <li key={s.title} className="card !p-5 sm:!p-6"><div className="grid items-center gap-5 md:grid-cols-2"><div><h3 className="text-xl">{i + 1}. {s.title}</h3><p className="mt-2 text-soft">{s.text}</p></div>{s.picture}</div><div className="mt-4 flex flex-wrap items-center gap-3">{s.action}</div></li>)}</ol>
      <section className="mt-8 rounded-2xl bg-ice p-5"><h2 className="text-xl">Before you finish</h2><p className="mt-2">Don't keep their password. Tell them that Postie never pays, never sends letters and never asks for a card number.</p></section>
    </div></div>
  );
}

interface InstallEvent extends Event { prompt: () => Promise<void> }
let ready: InstallEvent | null = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); ready = e as InstallEvent; dispatchEvent(new Event("can-install")); });

function Phone() {
  const [can, setCan] = useState(Boolean(ready));
  useEffect(() => { const tell = () => setCan(true); addEventListener("can-install", tell); return () => removeEventListener("can-install", tell); }, []);
  const apple = /iPhone|iPad/.test(navigator.userAgent);
  return (
    <section className="card"><div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-xl bg-[#c4f0da]"><Smartphone size={24} /></span><h2>WhatsApp and your phone</h2></div>
      <p className="mt-3 max-w-[62ch] text-soft">No app can read your WhatsApp chats, and that's a good thing. You choose one message, and send it to Postie.</p>
      <ol className="mt-5 grid gap-5"><Step n={1} title="Put Postie on your home screen"><p>{apple ? "In Safari, tap Share, then “Add to Home Screen”." : "In Chrome, open the menu, then “Add to Home screen” or “Install app”."}</p>{can && <button type="button" className="btn btn-main mt-3 !min-h-11" onClick={() => void ready?.prompt()}>Install Postie</button>}</Step>
        <Step n={2} title={apple ? "Save or copy, then add it here" : "Share from WhatsApp"}><p>{apple ? "iPhones don't let web apps appear in the share list. Save the photo and add it in the post office, or copy the text and paste it below." : <>Open the photo, PDF or message, tap <Share2 size={16} className="inline" aria-label="Share" />, and pick Postie.</>}</p></Step></ol>
    </section>
  );
}

export function Connect({ data, status, refresh, start, onText }: { data: Overview; status: Status | null; refresh: () => Promise<void>; start: string; onText: (text: string) => void }) {
  const [text, setText] = useState(start), [asking, setAsking] = useState(false);
  useEffect(() => { if (start) setText(start); }, [start]);
  const give = () => { onText(text); setText(""); };
  return (
    <div className="wrap"><div className="max-w-5xl"><h1 className="pt-3 text-[clamp(1.404rem,2.486vw,1.814rem)]">Bring your mail <em>to Postie</em></h1><p className="mt-0.5 max-w-[70ch] text-soft">An email or a message becomes a letter: explained, dated and followed until it's settled.</p>
      <div className="mt-7 grid gap-4">
        <Email data={data} refresh={refresh} />
        <TelegramChat />
        <Phone />
        <section className="card"><div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-xl bg-[#f7dfa8]"><ClipboardPaste size={24} /></span><h2>Paste a message</h2></div>
          <form onSubmit={(e) => { e.preventDefault(); if (data.mode !== "personal" && !hasAgreed(data.mode)) setAsking(true); else give(); }}><label htmlFor="paste" className="mt-3 block text-soft">Copy the text from an email, WhatsApp or a text message.</label><textarea id="paste" rows={7} maxLength={9000} className="field mt-2 resize-y" value={text} onChange={(e) => setText(e.target.value)} placeholder="Your table for four is confirmed for Friday at 19:30…" /><button className="btn btn-main mt-3" disabled={!text.trim() || !status?.canRead}><BellRing size={18} />Give it to Postie</button>{status && !status.canRead && <p className="mt-2 text-soft">Reading your own mail is off here right now.</p>}</form></section>
      </div>
      {asking && <Consent mode={data.mode} reader={status?.brain ?? null} onClose={() => setAsking(false)} onAgree={() => { setAsking(false); give(); }} />}
      {data.mode === "account" && <p className="mt-6 text-soft">{count(data.cases.length, "case")} in your post office so far.</p>}
    </div></div>
  );
}
