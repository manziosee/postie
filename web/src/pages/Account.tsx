import { Briefcase, Code2, House, Rocket, Trash2 } from "lucide-react";
import { greets, setGreets } from "../greet.ts";
import { useState, type FormEvent, type ReactNode } from "react";
import { send, type Overview, type Role } from "../api.ts";
import { Bird, Problem, Scene } from "../components/ui.tsx";
import { Avatar } from "../components/Avatar.tsx";
import { AvatarPicker } from "../components/AvatarPicker.tsx";
import { LanguagePicker } from "../components/Language.tsx";
import { setFestive, useFestive } from "../festive.ts";
import { PhoneAlerts } from "../components/PhoneAlerts.tsx";
import { setSimple, useSimple } from "../simple.ts";
import { useWords } from "../words.ts";

const ROLES: [Role, string, string, typeof House][] = [["everyday", "Everyday life", "Deliveries, refunds and official letters", House], ["developer", "Developer", "Reviews, failed builds, outages and security", Code2], ["manager", "Project manager", "Deadlines, approvals and waiting clients", Briefcase], ["founder", "CEO or founder", "Contracts, investors and big customers", Rocket]];

function RolePicker({ value, onChange }: { value: Role; onChange: (r: Role) => void }) {
  return (
    <fieldset><legend className="font-semibold">What should come first?</legend><p className="mt-1 text-[0.875rem] text-soft">Everyone gets bills, bookings, appointments, meetings, stand-ups and job replies. Your choice adds what matters most in your day.</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">{ROLES.map(([id, name, hint, Icon]) => (
        <label key={id} className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 transition-colors has-focus-visible:outline-3 has-focus-visible:outline-sun ${value === id ? "bg-night text-white" : "bg-ice hover:bg-line"}`}><input type="radio" name="role" className="sr-only" checked={value === id} onChange={() => onChange(id)} /><Icon size={21} className="mt-0.5 shrink-0" aria-hidden="true" /><span className="leading-tight"><strong className="block font-semibold">{name}</strong><span className={`text-[0.875rem] ${value === id ? "text-[#c3cfcd]" : "text-soft"}`}>{hint}</span></span></label>))}</div></fieldset>
  );
}

const Desk = ({ title, text, children }: { title: ReactNode; text: string; children: ReactNode }) => (
  <section className="scene"><Scene eager at="50% 70%" /><div className="wrap grid items-center gap-8 pb-28 pt-10 lg:min-h-[44rem] lg:grid-cols-[1fr_minmax(0,28rem)]">
    <div className="max-lg:text-center"><h1 className="text-[clamp(1.596rem,3.234vw,2.661rem)]">{title}</h1><p className="mt-4 max-w-[36ch] text-lg max-lg:mx-auto">{text}</p><Bird className="bob mt-8 w-40 max-lg:hidden" /></div>
    <div className="paper overflow-hidden rounded-2xl"><div className="airmail h-3" />{children}</div>
  </div></section>
);
const Field = ({ id, label, hint, ...rest }: { id: string; label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <div><label htmlFor={id} className="font-semibold">{label}</label><input id={id} name={id} required className="field mt-1" aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />{hint && <p id={`${id}-hint`} className="mt-1 text-[0.875rem] text-soft">{hint}</p>}</div>
);

export function Enter({ making, why, onIn }: { making: boolean; why?: string; onIn: () => Promise<void> }) {
  const [role, setRole] = useState<Role>("everyday"), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const { name, email, password } = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true); setError(null);
    try { await send(making ? "/api/account" : "/api/session", making ? { name, email, password, role } : { email, password }); await onIn(); }
    catch (x) { setError((x as Error).message); setBusy(false); }
  };
  return (
    <Desk title={making ? <>Open your own <em>post office</em></> : <>Welcome <em>back</em></>} text={making ? "Your letters, your dates and your dashboard. Only you can open it." : why ?? "Postie kept everything in its pigeonhole."}>
      <form className="grid gap-4 p-6" onSubmit={submit}>
        {making && <Field id="name" label="Your name" autoComplete="name" maxLength={60} autoFocus />}
        <Field id="email" label="Email" type="email" autoComplete="email" maxLength={200} autoFocus={!making} />
        <Field id="password" label="Password" type="password" autoComplete={making ? "new-password" : "current-password"} minLength={making ? 10 : undefined} maxLength={200} hint={making ? "At least 10 characters" : undefined} />
        {making && <RolePicker value={role} onChange={setRole} />}
        <Problem>{error}</Problem>
        <button className="btn btn-main" disabled={busy}>{busy ? "One moment…" : making ? "Open my post office" : "Log in"}</button>
        {!making && <a className="w-fit font-semibold text-dusk underline" href="#/forgot">I forgot my password</a>}
        {making && <p className="text-[0.875rem] text-soft">Postie is a hackathon project, for people aged 18 and over. Please don't add health records or card numbers. See <a className="underline" href="#/safety">what happens to a letter</a>.</p>}
        <p>{making ? "Already have one?" : "New here?"} <a className="font-semibold text-dusk underline" href={making ? "#/login" : "#/register"}>{making ? "Log in" : "Make your own"}</a></p>
        <p className="border-t border-line pt-4 text-soft">Only looking? <a className="font-semibold text-dusk underline" href="#/demo">Try the demo</a>, no account needed.</p>
      </form>
    </Desk>
  );
}

/** Asks for a link by email. The answer never tells whether the address has an account. */
export function Forgot() {
  const [sent, setSent] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); setBusy(true); setError(null); try { await send("/api/password/forgot", { email: new FormData(e.currentTarget).get("email") }); setSent(true); } catch (x) { setError((x as Error).message); } finally { setBusy(false); } };
  return (
    <Desk title={<>Lost the <em>key?</em></>} text="It happens to the best of us. Postie sends a new one by email.">
      {sent ? <div className="grid gap-3 p-6" role="status"><h2 className="text-2xl">Look in your inbox</h2><p>If this address has a post office, a link is on its way. It works once, for one hour.</p><p className="text-soft">Nothing after a few minutes? Look in your spam folder.</p><a className="btn btn-line justify-self-start" href="#/login">Back to log in</a></div>
        : <form className="grid gap-4 p-6" onSubmit={submit}><Field id="email" label="Email" type="email" autoComplete="email" maxLength={200} autoFocus /><Problem>{error}</Problem><button className="btn btn-main" disabled={busy}>{busy ? "One moment…" : "Send me a link"}</button><a className="w-fit font-semibold text-dusk underline" href="#/login">Back to log in</a></form>}
    </Desk>
  );
}

export function Reset({ token, onIn }: { token: string; onIn: () => Promise<void> }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null);
  const submit = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); setBusy(true); setError(null); try { await send("/api/password/reset", { token, password: new FormData(e.currentTarget).get("password") }); await onIn(); } catch (x) { setError((x as Error).message); setBusy(false); } };
  return (
    <Desk title={<>A <em>new key</em></>} text="Choose a new password. Everywhere else, you will be logged out.">
      <form className="grid gap-4 p-6" onSubmit={submit}><Field id="password" label="New password" type="password" autoComplete="new-password" minLength={10} maxLength={200} hint="At least 10 characters" autoFocus /><Problem>{error}</Problem><button className="btn btn-main" disabled={busy}>{busy ? "One moment…" : "Save and log in"}</button>{error && <a className="w-fit font-semibold text-dusk underline" href="#/forgot">Ask for a new link</a>}</form>
    </Desk>
  );
}

export const Switch = ({ on, label, hint, onChange, disabled }: { on: boolean; label: string; hint: string; onChange: (on: boolean) => void; disabled?: boolean }) => (
  <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)} className="flex w-full items-center justify-between gap-5 rounded-xl bg-ice p-4 text-left"><span><strong className="block font-semibold">{label}</strong><span className="text-soft">{hint}</span></span><span aria-hidden="true" className={`flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors ${on ? "justify-end bg-leaf" : "bg-[#8b948f]"}`}><i className="size-6 rounded-full bg-white" /></span></button>
);

export function SettingsPage({ data, refresh }: { data: Overview; refresh: () => Promise<void> }) {
  const t = useWords(), simple = useSimple(), festive = useFestive(), account = data.account, [first, setFirst] = useState(greets()), [picking, setPicking] = useState(false);
  const [name, setName] = useState(account?.name ?? ""), [role, setRole] = useState<Role>(account?.role ?? "everyday"), [note, setNote] = useState<string | null>(null), [error, setError] = useState<string | null>(null), [leaving, setLeaving] = useState(false), [password, setPassword] = useState("");
  const run = async (work: () => Promise<unknown>, done: string) => { setError(null); setNote(null); try { await work(); setNote(done); await refresh(); return true; } catch (e) { setError((e as Error).message); return false; } };
  return (
    <div className="wrap"><div className="max-w-3xl"><h1 className="pt-3 text-[clamp(1.404rem,2.486vw,1.814rem)]">{t("Settings")}</h1>
      <div className="mt-4 grid gap-3">
        <Problem>{error}</Problem>{note && <p role="status" className="rounded-xl bg-[#c4f0da] px-4 py-3 font-medium">{note}</p>}
        <section className="card flex flex-wrap items-center gap-4"><Avatar id={data.avatar} name={account?.name ?? "Postie"} className="size-14 !text-[1.3rem]" /><div className="min-w-0 flex-1"><h2>{t("Your picture")}</h2><p className="text-soft">Shown in the menu, on every device.</p></div><button type="button" className="btn btn-line shrink-0 max-sm:w-full" onClick={() => setPicking(true)}>{t("Change picture")}</button></section>
        {picking && <AvatarPicker data={data} refresh={refresh} onClose={() => setPicking(false)} />}
        {account ? <form className="card grid gap-5" onSubmit={(e) => { e.preventDefault(); void run(() => send("/api/account", { name, role }, "PUT"), "Saved. Postie uses this for the next letters it reads."); }}>
          <h2>You</h2><p className="text-soft">Logged in as {account.email}</p>
          <div><label htmlFor="set-name" className="font-semibold">Your name</label><input id="set-name" className="field mt-1" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></div>
          <RolePicker value={role} onChange={setRole} /><button className="btn btn-dark justify-self-start">Save</button></form>
          : null}
        <section className="card"><h2>{t("Language")}</h2><p className="mb-3 mt-1 text-soft">For the menu, the dashboard and the explanations. Some pages are still in English.</p><LanguagePicker /></section>
        <PhoneAlerts />
        <section className="card grid gap-3"><h2>Look</h2><Switch on={simple} label={t("Big and simple")} hint="Large words and three buttons" onChange={(on) => { setSimple(on); if (on) location.hash = "#/simple"; }} /><Switch on={festive} label="Festive look" hint="Snow in the landscape and a scarf for Postie" onChange={setFestive} /><Switch on={first} label="Postie talks first" hint="After you log in, it says what to follow up and what came in" onChange={(on) => { setGreets(on); setFirst(on); }} /></section>
        {account && <section className="card"><h2>Delete your post office</h2><p className="mt-2 text-soft">This removes your account, your letters and your email connection. It can't be undone.</p>
          {leaving ? <form className="mt-4 grid gap-3" onSubmit={(e) => { e.preventDefault(); void run(() => send("/api/account", { password }, "DELETE"), "Everything was deleted.").then((ok) => { if (ok) location.hash = "#/"; }); }}><label htmlFor="leave" className="font-semibold">Your password, to be sure</label><input id="leave" type="password" autoComplete="current-password" autoFocus required className="field" value={password} onChange={(e) => setPassword(e.target.value)} /><div className="flex flex-wrap gap-3"><button className="btn btn-main">Delete everything</button><button type="button" className="btn btn-line" onClick={() => setLeaving(false)}>Keep it</button></div></form>
            : <button type="button" className="btn btn-line mt-4" onClick={() => setLeaving(true)}><Trash2 size={18} />Delete my account</button>}</section>}
      </div>
    </div></div>
  );
}
