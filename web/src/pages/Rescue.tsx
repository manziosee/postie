import { Check, Copy, Phone, Printer, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { cash, get, type Detail } from "../api.ts";
import { useSender } from "../components/Sender.tsx";
import { rescue, WAYS, type Way } from "../rescue.ts";
import { useShell } from "../shell.ts";
import { useWords } from "../words.ts";

/** Someone has paid a scammer. One thing first, then the message to the bank. Nothing on this page is sent anywhere. */
export function Rescue({ id }: { id: string }) {
  const t = useWords(), shell = useShell(), sender = useSender(), [way, setWay] = useState<Way | null>(null), [amount, setAmount] = useState(""), [when, setWhen] = useState("today"), [to, setTo] = useState(""), [text, setText] = useState<string | null>(null), [copied, setCopied] = useState(false), [done, setDone] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (id) get<Detail>(`/api/cases/${id}`).then(({ case: c, letters }) => { setTo(c.sender); const a = letters.at(-1)?.facts?.amounts[0]; if (a) setAmount(cash(a.value, a.currency)); }, () => {});
  }, [id]);
  const plan = way && rescue({ way, amount, when, to, name: sender.name });
  const message = text ?? plan?.message ?? "";
  return (
    <div className={shell ? "wrap" : "wrap min-h-[70vh] pb-28 pt-28"}><div className="max-w-3xl">
      <h1 className="text-[clamp(1.404rem,2.486vw,1.814rem)]">{t("I already sent money")}</h1>
      <p className="mt-1 text-soft">Scammers trick careful people every day. Be quick now: the first hours matter most. Nobody can promise that the money comes back.</p>
      <fieldset className="card mt-4"><legend className="sr-only">How did you pay?</legend><p aria-hidden="true" className="font-semibold">How did you pay?</p>
        <div className="mt-2.5 flex flex-wrap gap-2">{WAYS.map((w) => <button key={w.id} type="button" aria-pressed={way === w.id} onClick={() => { setWay(w.id); setText(null); }} className={`btn ${way === w.id ? "btn-dark" : "btn-line"}`}>{w.label}</button>)}</div></fieldset>
      {plan && <div className="drop mt-3 grid gap-3">
        <section role="status" className="flex items-start gap-4 rounded-2xl bg-postdark p-5 text-white"><Phone size={26} className="mt-1 shrink-0" aria-hidden="true" /><div><h2 className="text-[1.224rem]">{plan.first}</h2><p className="mt-1.5 text-white/90">Don't use a number from the scam message. It leads back to them.</p></div></section>
        <section className="card"><h2>What to tell them</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">{way !== "code" && <div><label htmlFor="lost" className="font-semibold">How much</label><input id="lost" className="field mt-1" maxLength={40} value={amount} onChange={(e) => { setAmount(e.target.value); setText(null); }} /></div>}
            <div><label htmlFor="when" className="font-semibold">When</label><input id="when" className="field mt-1" maxLength={60} value={when} onChange={(e) => { setWhen(e.target.value); setText(null); }} /></div>
            <div><label htmlFor="to" className="font-semibold">To whom</label><input id="to" className="field mt-1" maxLength={80} placeholder="A name or number" value={to} onChange={(e) => { setTo(e.target.value); setText(null); }} /></div></div>
          <label htmlFor="message" className="mt-4 block font-semibold">Read this out on the phone, then send it to {plan.where}</label>
          <textarea id="message" rows={13} maxLength={3000} value={message} onChange={(e) => setText(e.target.value)} className="paper mt-1.5 block w-full resize-y rounded-lg p-4 font-type leading-relaxed" />
          {createPortal(<div id="letter-to-print" className="hidden whitespace-pre-wrap font-type">{message}</div>, document.body)}
          <div className="mt-3 flex flex-wrap gap-2.5"><button type="button" className="btn btn-main" onClick={() => navigator.clipboard.writeText(message).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => document.getElementById("message")?.focus())}><Copy size={18} />{copied ? "Copied" : "Copy"}</button><button type="button" className="btn btn-line" onClick={() => window.print()}><Printer size={18} />Print</button></div></section>
        <section className="card"><h2>Then do these</h2><ul className="mt-2">{plan.steps.map((s) => <li key={s}><label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg py-1.5 has-focus-visible:outline-3 has-focus-visible:outline-sun"><input type="checkbox" className="sr-only" checked={done.has(s)} onChange={(e) => setDone((d) => { const n = new Set(d); if (e.target.checked) n.add(s); else n.delete(s); return n; })} /><span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-lg border-2 ${done.has(s) ? "border-leaf bg-leaf text-white" : "border-[#8b948f] bg-white"}`}>{done.has(s) && <Check size={18} />}</span>{s}</label></li>)}</ul></section>
      </div>}
      <p className="mt-4 flex items-start gap-2.5 text-[0.9rem] text-soft"><ShieldAlert size={19} className="mt-0.5 shrink-0" aria-hidden="true" />What you type here stays in your browser. Postie sends nothing and keeps nothing.</p>
    </div></div>
  );
}
