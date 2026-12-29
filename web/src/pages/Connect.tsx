import { BellRing, Check, ClipboardPaste, Copy, Inbox, RefreshCw, Share2, Smartphone } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { count, get, niceDate, send, type MailState, type Overview, type Role, type Status } from "../api.ts";
import { Consent, hasAgreed } from "../components/Consent.tsx";
import { Problem } from "../components/ui.tsx";
import { Switch } from "./Account.tsx";

function CopyText({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="btn btn-line !min-h-11 !px-4" onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); }, () => {})}>{done ? <Check size={17} /> : <Copy size={17} />}{done ? "Copied" : "Copy"}</button>;
}
const Step = ({ n, title, done, children }: { n: number; title: string; done?: boolean; children?: React.ReactNode }) => (
  <li className="flex gap-4"><span className={`grid size-9 shrink-0 place-items-center rounded-full font-title text-xl text-white ${done ? "bg-leaf" : "bg-ink"}`}>{done ? <Check size={19} /> : n}</span><div className="min-w-0 flex-1"><h3 className="pt-1.5 text-lg">{title}</h3><div className="mt-1.5 text-soft">{children}</div></div></li>
);

const ALWAYS = `invoice invoices receipt bill payment refund booking reservation itinerary appointment meeting standup "stand-up" interview invitation rescheduled deadline overdue filename:ics "job offer" "offer letter" "your application" recruiter hiring shortlisted freelance collaboration "weekly summary" "weekly report" "monthly report"`;
const ALSO: Record<Role, string> = {
  everyday: `delivery renewal insurance school clinic`,
  developer: `from:notifications@github.com from:uptimerobot.com "is down" "build failed" "deploy failed" "review requested" incident outage "security alert" allowance quota expires "page views"`,
  manager: `approval blocked milestone sprint "action required"`,
  founder: `contract investor "board meeting" signature proposal payroll "page views"`,
};
/** A Gmail search that finds what Postie should see, but never codes and links that open an account. */
const filterFor = (role: Role) => `{${ALWAYS} ${ALSO[role]}} -"verification code" -"security code" -"login code" -"code expires" -"one-time" -"reset your password"`;

const STATUS: Record<string, string> = { queued: "Waiting to be read", reading: "Being read", read: "Read", set_aside: "Set aside", failed: "Couldn't be read" };

function Email({ data, refresh }: { data: Overview; refresh: () => Promise<void> }) {
  const [mail, setMail] = useState<MailState | null>(null), [error, setError] = useState<string | null>(null), [busy, setBusy] = useState(false), [email, setEmail] = useState(data.account?.email ?? "");
  const load = useCallback(() => get<MailState>("/api/mail").then(setMail, (e: Error) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);
  const run = async (work: () => Promise<MailState>) => { setBusy(true); setError(null); try { setMail(await work()); await refresh(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  const link = mail?.link, to = mail?.address, connected = Boolean(link), proven = Boolean(link?.verified);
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
      if (!proven && now.link?.verified) setWelcome(true);
      void refresh();
    };
    if (!proven) void look();
    const timer = setInterval(() => void look(), proven ? 20_000 : 9_000), back = () => void look();
    document.addEventListener("visibilitychange", back);
    return () => { off = true; clearInterval(timer); document.removeEventListener("visibilitychange", back); };
  }, [connected, proven, refresh]);
  return (
    <section className="card"><div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-xl bg-[#cbdff8]"><Inbox size={24} /></span><h2>Gmail or any other email</h2></div>
      <p className="mt-3 max-w-[62ch] text-soft">Postie has its own address. Your mail is forwarded there, so it never needs your email password. It catches bills, bookings, appointments, meetings and job replies, plus what matters in your work, and sets newsletters aside.</p>
      <div className="mt-4"><Problem>{error}</Problem></div>
      {!mail ? !error && <p role="status" className="mt-4">Asking the mail desk…</p>
        : data.mode === "demo" ? <div className="mt-4 rounded-xl bg-ice p-4"><p>Email needs a post office of your own, because the demo keeps nothing.</p><a href="#/register" className="btn btn-main mt-3">Make mine</a></div>
          : !mail.available ? <p className="mt-4 rounded-xl bg-[#fff0dc] p-4">Email isn't switched on here yet. You can paste a message below for now.</p>
            : !link ? <form className="mt-5 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void run(() => send<MailState>("/api/mail", { email })); }}><div className="flex-1 basis-64"><label htmlFor="mail-address" className="font-semibold">Your email address</label><input id="mail-address" type="email" required className="field mt-1" value={email} onChange={(e) => setEmail(e.target.value)} /></div><button className="btn btn-main" disabled={busy}>Connect</button></form>
              : <>{welcome && proven && <p role="status" className="mt-4 rounded-lg bg-[#c4f0da] p-4 font-medium">Your email is connected. Now let Gmail send the important mail by itself, in step 3.</p>}<ol className="mt-6 grid gap-6">
                <Step n={1} title={link.verified ? `${link.email} is yours` : "Show that the address is yours"} done={link.verified}>{!link.verified && <><p>Send this code from <strong className="text-ink">{link.email}</strong>. The email can be empty.</p><p className="mt-2 font-title text-2xl text-ink">{link.code}</p><div className="mt-3 flex flex-wrap gap-2"><a className="btn btn-main !min-h-11" href={`mailto:${to}?subject=${link.code}`}>Open my email app</a><a className="btn btn-line !min-h-11" target="_blank" rel="noreferrer" href={`https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(to!)}&su=${link.code}`}>Open Gmail</a></div>
                  <div role="status" className="mt-3 flex items-start gap-3 rounded-lg bg-ice p-3 text-ink"><RefreshCw size={17} className="mt-0.5 shrink-0 animate-spin" aria-hidden="true" /><p><strong className="font-semibold">Waiting for your email.</strong> There's nothing to press. This page changes when it arrives.{looks > 6 && <> Still nothing? Check that you sent it from {link.email}, not another account, and that the code is in the subject.</>}</p></div></>}</Step>
                <Step n={2} title="Forward an email to Postie"><p>Forward any message, and it becomes a letter{mail.instant ? " within seconds, even when Postie is closed" : ". Postie looks every hour, and whenever you open it"}.</p><p className="mt-2 flex flex-wrap items-center gap-3"><strong className="break-all text-lg text-ink">{to}</strong><CopyText text={to!} /></p></Step>
                <Step n={3} title="Let Gmail do it by itself"><p>Do this once, on a computer. After that you never have to forward anything.</p>
                  <ol className="mt-2 grid list-[lower-alpha] gap-1.5 pl-5"><li><a className="font-semibold text-dusk underline" target="_blank" rel="noreferrer" href="https://mail.google.com/mail/u/0/#settings/fwdandpop">Open Gmail's forwarding settings</a> and add Postie's address. Gmail then sends Postie a confirmation, and a green box shows up below.</li><li>Leave “Disable forwarding” chosen. The filter sends only what matters.</li><li>In Gmail's search bar, open the filter options. Paste these words into “Has the words” and press “Create filter”.</li><li>Tick “Forward it to”, choose Postie's address, and save.</li></ol>
                  <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-ice p-3 text-ink"><code className="min-w-0 flex-[1_1_16rem] break-words font-mono text-[0.8125rem]">{filterFor(data.account?.role ?? "everyday")}</code><CopyText text={filterFor(data.account?.role ?? "everyday")} /></div>{link.gmailCode?.startsWith("https://") ? <div className="mt-2 flex flex-wrap items-center gap-3 rounded-xl bg-[#c4f0da] p-3 text-ink"><p className="min-w-0 flex-[1_1_16rem]"><strong className="font-semibold">Gmail asks if you agree.</strong> Press the button, then “Confirm” on Google's page. Already done? Go on with step b.</p><a className="btn btn-main !min-h-11" target="_blank" rel="noreferrer" href={link.gmailCode}>Confirm in Gmail</a></div> : link.gmailCode ? <p className="mt-2 flex flex-wrap items-center gap-3 rounded-xl bg-[#c4f0da] p-3 text-ink">Gmail's code is <strong className="font-title text-2xl">{link.gmailCode}</strong><CopyText text={link.gmailCode} /></p> : null}<p className="mt-2">These words fit what you chose under <a className="underline" href="#/settings">Settings</a>. Remove any you don't want to share.</p></Step>
              </ol>
                {link.verified && <div className="mt-6 grid gap-3"><Switch on={link.reminders} label="Morning reminder by email" hint="Only on days when something needs you" disabled={busy} onChange={(reminders) => run(() => send<MailState>("/api/mail", { reminders }, "PUT"))} /></div>}
                <div className="mt-5 flex flex-wrap gap-3">{link.verified && <button type="button" className="btn btn-line" disabled={busy} onClick={() => run(() => send<MailState>("/api/mail/check"))}><RefreshCw size={17} className={busy ? "animate-spin" : ""} />Check for mail</button>}<button type="button" className="btn text-soft hover:underline" disabled={busy} onClick={() => run(async () => { await send("/api/mail", {}, "DELETE"); return get<MailState>("/api/mail"); })}>Disconnect</button></div>
                {mail.items.length > 0 && <ul className="mt-5 divide-y divide-line border-t border-line">{mail.items.map((m, i) => <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3"><span className="min-w-0"><strong className="block truncate font-semibold">{m.subject || "No subject"}</strong><span className="text-soft">{m.sender}, {niceDate(m.date)}</span></span>{m.caseId ? <a className="font-semibold text-dusk underline" href={`#/case/${m.caseId}`}>Open the case</a> : <span className="text-soft">{m.reason ?? STATUS[m.status] ?? m.status}</span>}</li>)}</ul>}
              </>}
    </section>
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
    <div className="wrap"><div className="max-w-5xl"><h1 className="pt-3 text-[clamp(1.672rem,2.96vw,2.16rem)]">Bring your mail <em>to Postie</em></h1><p className="mt-0.5 max-w-[70ch] text-soft">An email or a message becomes a letter: explained, dated and followed until it's settled.</p>
      <div className="mt-7 grid gap-4">
        <Email data={data} refresh={refresh} />
        <Phone />
        <section className="card"><div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-xl bg-[#f7dfa8]"><ClipboardPaste size={24} /></span><h2>Paste a message</h2></div>
          <form onSubmit={(e) => { e.preventDefault(); if (data.mode !== "personal" && !hasAgreed(data.mode)) setAsking(true); else give(); }}><label htmlFor="paste" className="mt-3 block text-soft">Copy the text from an email, WhatsApp or a text message.</label><textarea id="paste" rows={7} maxLength={9000} className="field mt-2 resize-y" value={text} onChange={(e) => setText(e.target.value)} placeholder="Your table for four is confirmed for Friday at 19:30…" /><button className="btn btn-main mt-3" disabled={!text.trim() || !status?.canRead}><BellRing size={18} />Give it to Postie</button>{status && !status.canRead && <p className="mt-2 text-soft">Reading your own mail is off here right now.</p>}</form></section>
      </div>
      {asking && <Consent mode={data.mode} reader={status?.brain ?? null} onClose={() => setAsking(false)} onAgree={() => { setAsking(false); give(); }} />}
      {data.mode === "account" && <p className="mt-6 text-soft">{count(data.cases.length, "case")} in your post office so far.</p>}
    </div></div>
  );
}
