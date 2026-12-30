import { Check, Copy, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { get, gmail, send, type Replies } from "../api.ts";
import { SentAsk, useReturn } from "./SentAsk.tsx";
import { Problem } from "./ui.tsx";

/** Short answers to an email. The button opens Gmail with everything filled in, and the reader presses Send there. */
export function QuickReply({ id, version, busy, act }: { id: string; version: number; busy: boolean; act: (work: () => Promise<unknown>) => Promise<boolean> }) {
  const [data, setData] = useState<Replies | null>(null), [chosen, setChosen] = useState<string | null>(null), [text, setText] = useState(""), [opened, setOpened] = useState(false), [copied, setCopied] = useState(false), [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  useReturn(opened && !asking, () => setAsking(true));
  useEffect(() => { get<Replies>(`/api/cases/${id}/replies`).then((r) => { setData(r); setChosen(null); setOpened(false); setAsking(false); }, () => setData(null)); }, [id, version]);
  if (!data?.options.length) return null;
  const choose = (option: string) => { setChosen(option); setText(data.options.find((o) => o.id === option)!.body); setOpened(false); };
  const sent = () => void act(() => send(`/api/cases/${id}/replied`, { option: chosen, body: text })), wanted = Boolean(data.options.find((o) => o.id === chosen)?.answerWanted);
  const unnamed = text.includes("[Your name]");
  return (
    <section className="rounded-2xl bg-[#e3f6ec] p-5 sm:p-6" aria-labelledby="quick"><h2 id="quick" className="text-[1.224rem]">Answer in one tap</h2><p className="mt-1">Choose what you want to say. It goes from your own email, and you press Send yourself.</p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="What to say">{data.options.map((o) => <button key={o.id} type="button" aria-pressed={chosen === o.id} onClick={() => choose(o.id)} className={`btn ${chosen === o.id ? "btn-dark" : "bg-white hover:bg-snow"}`}>{o.label}</button>)}</div>
      {chosen && <div className="drop mt-4"><label htmlFor="quick-text" className="font-semibold">Your reply</label><textarea id="quick-text" rows={8} maxLength={6000} value={text} onChange={(e) => setText(e.target.value)} className="paper mt-1.5 block w-full resize-y rounded-lg p-4 font-type leading-relaxed" />
        {data.why && <p className="mt-2 text-[0.875rem] text-soft">{data.why}</p>}{unnamed && <p className="mt-2 text-[0.875rem] text-soft">Put your name in place of [Your name].</p>}
        <div className="mt-3 flex flex-wrap gap-2.5"><a className="btn btn-main" target="_blank" rel="noreferrer" href={gmail(data.to ?? "", data.subject, text)} onClick={() => setOpened(true)}><ExternalLink size={18} />Open in Gmail</a><a className="btn btn-line" href={`mailto:${encodeURIComponent(data.to ?? "")}?subject=${encodeURIComponent(data.subject)}&body=${encodeURIComponent(text)}`} onClick={() => setOpened(true)}>Other email app</a>
          <button type="button" className="btn btn-line" onClick={() => navigator.clipboard.writeText(text).then(() => { setCopied(true); setOpened(true); setTimeout(() => setCopied(false), 2000); }, () => setError("Copying isn't allowed here."))}><Copy size={18} />{copied ? "Copied" : "Copy"}</button></div>
        <Problem>{error}</Problem>{asking && <SentAsk watches={wanted} busy={busy} onYes={() => { setAsking(false); setOpened(false); sent(); }} onNo={() => setAsking(false)} />}
        {opened && <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-white p-4"><p className="flex-1 basis-52">Did you press Send? Then Postie writes it down{data.options.find((o) => o.id === chosen)?.answerWanted ? " and watches for their answer" : ""}.</p><button type="button" className="btn btn-dark" disabled={busy || !text.trim()} onClick={sent}><Check size={18} />Yes, it's sent</button></div>}</div>}
    </section>
  );
}
