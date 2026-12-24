import { FastForward, Menu, RotateCcw, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { count, get, niceDate, send, upload, type Detail, type Overview, type Status } from "./api.ts";
import { Opening, type Opened } from "./components/Opening.tsx";
import { Footer } from "./components/Footer.tsx";
import { Helpers } from "./components/Partners.tsx";
import { Problem } from "./components/ui.tsx";
import { Ask } from "./pages/Ask.tsx";
import { CasePage } from "./pages/Case.tsx";
import { Connections } from "./pages/Connections.tsx";
import { Dates } from "./pages/Dates.tsx";
import { Home } from "./pages/Home.tsx";
import { How, Safety } from "./pages/Info.tsx";
import { Landing } from "./pages/Landing.tsx";
import { Letters } from "./pages/Letters.tsx";

const useHash = () => {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const top = () => window.scrollTo({ top: 0, behavior: "instant" });
    const change = () => { setHash(location.hash); top(); };
    // A link to the page you are already on changes nothing in the address, so take the reader to its top.
    const again = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.("a[href^='#/']");
      if (link && link.getAttribute("href") === (location.hash || "#/")) top();
    };
    addEventListener("hashchange", change);
    addEventListener("click", again);
    return () => { removeEventListener("hashchange", change); removeEventListener("click", again); };
  }, []);
  return hash.replace(/^#\/?/, "");
};

export function App() {
  const route = useHash();
  const [data, setData] = useState<Overview | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [envelope, setEnvelope] = useState<{ sender: string; load: () => Promise<Opened> } | null>(null);

  const refresh = useCallback(() => get<Overview>("/api/state").then((d) => { setData(d); setError(null); }, (e: Error) => setError(e.message)), []);
  const recheck = useCallback(() => get<Status>("/api/status").then(setStatus, () => {}), []);
  // One after the other: the first request creates the demo mailbox and its cookie.
  useEffect(() => { void refresh().then(recheck); }, [refresh, recheck]);

  const open = (sender: string, receive: () => Promise<{ caseId: string; letterId: string }>) =>
    setEnvelope({ sender, load: async () => {
      const { caseId, letterId } = await receive();
      const detail = await get<Detail>(`/api/cases/${caseId}`);
      await refresh();
      return { detail, letter: detail.letters.find((l) => l.id === letterId)! };
    } });

  const demo = async (path: string, body?: unknown) => {
    setBusy(true);
    try { setData(await send<Overview>(path, body)); setVersion((v) => v + 1); setError(null); if (path === "/api/reset") location.hash = "#/office"; }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const caseId = route.startsWith("case/") ? route.slice(5) : null;
  const page = caseId ? "case" : route || "landing";
  // Your own Postie opens in the post office. The logo ("#/") still leads to the landing page.
  useEffect(() => { if (data?.mode === "personal" && !location.hash) location.replace("#/office"); }, [data?.mode]);
  const inApp = ["office", "case", "letters", "ask", "dates"].includes(page);
  useEffect(() => setMenu(false), [route]);
  const links = inApp ? [["office", "Post office"], ["letters", "Letters"], ["dates", "Dates"], ["ask", "Ask"], ["how", "How it works"]] : [["how", "How it works"], ["safety", "Safety"], ["connections", "Connections"], ["ask", "Ask Postie"]];
  const known = inApp || ["landing", "how", "safety", "connections"].includes(page);
  const waiting = data?.cases.filter((c) => c.state === "needs_you" || c.state === "overdue").length ?? 0;

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#content" onClick={(e) => { e.preventDefault(); document.getElementById("content")?.focus(); }} className="btn btn-dark fixed left-4 top-4 z-50 -translate-y-24 focus:translate-y-0">Skip to content</a>
      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-5">
        <div className="relative mx-auto flex h-16 max-w-[70rem] items-center gap-2 rounded-2xl bg-[#fffef9]/85 pl-4 pr-2 shadow-[0_0_0_1px_rgb(23_32_31/0.1),0_14px_34px_-20px_rgb(23_32_31/0.55)] backdrop-blur-xl sm:pl-5">
          <a href="#/" className="flex items-center gap-2.5 font-title text-[1.85rem] leading-none tracking-[-0.035em]"><img src="/postie.svg" alt="" className="size-9 rounded-[0.65rem]" />Postie</a>
          <nav id="menu" aria-label="Main" className={`${menu ? "flex" : "hidden"} absolute inset-x-0 top-[calc(100%+0.5rem)] flex-col rounded-2xl bg-[#fffef9] p-3 shadow-[0_0_0_1px_rgb(23_32_31/0.1),0_30px_50px_-20px_rgb(23_32_31/0.5)] lg:static lg:ml-7 lg:flex lg:flex-row lg:gap-0.5 lg:bg-transparent lg:p-0 lg:shadow-none`}>
            {links.map(([id, label]) => { const on = page === id || (id === "office" && page === "case"); return <a key={id} href={`#/${id}`} aria-current={on ? "page" : undefined} className={`inline-flex min-h-11 items-center rounded-xl px-3.5 font-medium lg:min-h-10 ${on ? "bg-ink/[0.08]" : "text-soft hover:text-ink"}`}>{label}</a>; })}
          </nav>
          <a href="#/office" className="btn btn-main ml-auto !min-h-12 !rounded-xl !px-4 sm:!px-5">{inApp ? (waiting ? `${waiting} need${waiting === 1 ? "s" : ""} you` : "All calm") : data?.mode === "personal" ? "Open my mail" : "Try the demo"}</a>
          <button type="button" className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-ink/5 lg:hidden" aria-expanded={menu} aria-controls="menu" aria-label={menu ? "Close menu" : "Open menu"} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button>
        </div>
      </header>
      <main id="content" tabIndex={-1} className="under-nav -mt-[4.75rem] flex-1 outline-none">
        {error && inApp && <div className="wrap py-6 pt-24"><Problem>{error}</Problem></div>}
        {page === "landing" ? <Landing status={status} /> : page === "how" ? <How status={status} /> : page === "safety" ? <Safety status={status} /> : page === "connections" ? <Connections status={status} demo={data?.mode === "demo"} recheck={recheck} />
          : caseId ? <CasePage key={caseId} id={caseId} status={status} version={version} refresh={refresh} />
          : page === "ask" ? <Ask status={status} version={version + (data?.skipped ?? 0)} />
          : page === "letters" ? <Letters version={version + (data?.skipped ?? 0)} />
          : !known ? <div><div className="wrap min-h-[60vh] py-20"><h1 className="text-[clamp(2.5rem,5.4vw,4.25rem)]">Return <em>to sender</em></h1><p className="mt-4 text-lg text-soft">There's no page at this address.</p><a href="#/" className="btn btn-dark mt-8">Go to the start</a></div></div>
          : !data ? !error && <p role="status" className="wrap min-h-[60vh] py-16">Opening the post office…</p>
          : page === "dates" ? <Dates data={data} />
          : <Home data={data} status={status} onSample={(t) => open(t.sender, () => send(`/api/samples/${t.id}/open`))} onFile={(f) => open("Your letter", () => upload(f))} />}
      </main>
      {page === "office" && <Helpers status={status} />}
      <Footer />
      {inApp && data?.mode === "demo" && (
        <div className="sticky bottom-0 z-30 h-0"><div className="absolute inset-x-0 bottom-4 flex justify-center px-3">
          <div className="flex items-center gap-1.5 rounded-2xl bg-ink py-1.5 pl-4 pr-1.5 text-white shadow-[0_0_0_1px_rgb(255_255_255/0.16),0_18px_40px_-14px_rgb(0_0_0/0.65)]" role="group" aria-label="Demo clock">
            <p className="mr-2 leading-tight"><strong className="block whitespace-nowrap font-semibold">{niceDate(data.today)}</strong><span className="block text-[0.85rem] text-[#b9c4c2]">{data.skipped ? `Simulated, ${count(data.skipped, "day")} on` : "Sample letters"}</span></p>
            <button type="button" className="btn !min-h-11 !rounded-xl bg-white !px-3.5 text-ink hover:bg-ice" disabled={busy} onClick={() => demo("/api/skip", { days: 15 })}><FastForward size={18} />Skip 15 days</button>
            <button type="button" className="grid size-11 place-items-center rounded-xl hover:bg-white/15" disabled={busy} aria-label="Start again" title="Start again" onClick={() => demo("/api/reset")}><RotateCcw size={18} /></button>
          </div>
        </div></div>
      )}
      {envelope && <Opening sender={envelope.sender} load={envelope.load} canSpeak={status?.canSpeak ?? false}
        onClose={() => { setEnvelope(null); setVersion((v) => v + 1); }} onGo={(id) => { setEnvelope(null); location.hash = `#/case/${id}`; }} />}
    </div>
  );
}
