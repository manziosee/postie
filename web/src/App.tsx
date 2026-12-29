import { FastForward, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { count, get, niceDate, send, upload, type Detail, type Overview, type Status } from "./api.ts";
import { Opening, type Opened } from "./components/Opening.tsx";
import { Footer } from "./components/Footer.tsx";
import { Header } from "./components/Header.tsx";
import { Sidebar } from "./components/Sidebar.tsx";
import { Talk } from "./components/Talk.tsx";
import { Tour } from "./components/Tour.tsx";
import { Watch } from "./components/Watch.tsx";
import { Problem } from "./components/ui.tsx";
import { Enter, SettingsPage } from "./pages/Account.tsx";
import { ApiPage } from "./pages/Api.tsx";
import { Ask } from "./pages/Ask.tsx";
import { CasePage } from "./pages/Case.tsx";
import { Connections } from "./pages/Connections.tsx";
import { Connect } from "./pages/Connect.tsx";
import { Dashboard } from "./pages/Dashboard.tsx";
import { Dates } from "./pages/Dates.tsx";
import { Diary } from "./pages/Diary.tsx";
import { Home } from "./pages/Home.tsx";
import { How, Safety } from "./pages/Info.tsx";
import { Landing } from "./pages/Landing.tsx";
import { Letters } from "./pages/Letters.tsx";
import { Shared } from "./pages/Shared.tsx";
import { takeShared } from "./share.ts";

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
  const [incoming, setIncoming] = useState<File[] | null>(null), [pasted, setPasted] = useState("");
  const [panel, setPanel] = useState<"talk" | "watch" | null>(null);
  const [envelope, setEnvelope] = useState<{ sender: string; load: () => Promise<Opened> } | null>(null);
  // The Back button leaves an open window behind, so close it with the page it belongs to.
  useEffect(() => { setPanel(null); setEnvelope(null); }, [route]);

  const refresh = useCallback(() => get<Overview>("/api/state").then((d) => { setData(d); setError(null); }, (e: Error) => setError(e.message)), []);
  const recheck = useCallback(() => get<Status>("/api/status").then(setStatus, () => {}), []);
  // One after the other: the first request creates the demo mailbox and its cookie.
  useEffect(() => { void refresh().then(recheck); }, [refresh, recheck]);

  // Just after the Sprite wakes, a service may not have answered yet. Ask a few more times before believing it is off.
  const tries = useRef(0);
  useEffect(() => { if (!status || (status.canRead && status.canSpeak) || tries.current > 3) return; const t = setTimeout(() => { tries.current++; void recheck(); }, 5000); return () => clearTimeout(t); }, [status, recheck]);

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
  const [first = "", rest = ""] = [route.split("/")[0], route.split("/").slice(1).join("/")];
  const page = first || "landing";
  // Your own Postie opens in the post office. The logo ("#/") still leads to the landing page.
  useEffect(() => { if (data?.mode === "personal" && !location.hash) location.replace("#/dashboard"); }, [data?.mode]);
  // The phone's share menu opens "#/received" after the service worker has kept what was shared.
  useEffect(() => { if (page === "received") void takeShared().then(({ files, text }) => { if (files.length) { setIncoming(files); location.replace("#/office"); } else { setPasted(text); location.replace("#/connect"); } }); }, [page]);
  const inApp = ["dashboard", "office", "case", "letters", "ask", "dates", "diary", "connect", "settings", "received"].includes(page);
  const known = inApp || ["landing", "how", "safety", "connections", "api", "login", "register", "shared"].includes(page);
  const changed = useCallback(() => { void refresh(); setVersion((v) => v + 1); }, [refresh]);
  const logout = () => void send("/api/session", {}, "DELETE").then(async () => { try { localStorage.removeItem("postie-sender"); sessionStorage.clear(); } catch { /* private window */ } location.hash = "#/"; await refresh(); setVersion((v) => v + 1); }, (e: Error) => setError(e.message));
  const waiting = data?.cases.filter((c) => c.state === "needs_you" || c.state === "overdue").length ?? 0;

  return (
    <div className={`flex min-h-dvh ${inApp ? "shell" : "flex-col"}`}>
      <a href="#content" onClick={(e) => { e.preventDefault(); document.getElementById("content")?.focus(); }} className="btn btn-dark fixed left-4 top-4 z-50 -translate-y-24 focus:translate-y-0">Skip to content</a>
      {inApp && <Sidebar page={page} data={data} onLogout={logout} />}
      <div className="flex min-w-0 flex-1 flex-col">
      <div className={`sticky top-0 z-40 ${inApp ? "xl:hidden" : ""}`}><Header page={page} inApp={inApp} waiting={waiting} mode={data?.mode} /></div>
      <main id="content" tabIndex={-1} className={`under-nav -mt-[4.75rem] flex-1 outline-none ${inApp ? "xl:mt-0" : ""}`}>
        {error && inApp && <div className="wrap py-6 pt-24"><Problem>{error}</Problem></div>}
        {page === "landing" ? <Landing status={status} /> : page === "how" ? <How status={status} /> : page === "safety" ? <Safety status={status} /> : page === "connections" ? <Connections status={status} demo={data?.mode === "demo"} recheck={recheck} />
          : page === "api" ? <ApiPage /> : page === "shared" ? <Shared token={rest} />
          : page === "login" || page === "register" ? <Enter key={page} making={page === "register"} onIn={async () => { await refresh(); setVersion((v) => v + 1); }} />
          : caseId ? <CasePage key={caseId} id={caseId} mode={data?.mode ?? "demo"} status={status} version={version} refresh={refresh} />
          : page === "ask" ? <Ask status={status} version={version + (data?.skipped ?? 0)} first={decodeURIComponent(rest)} />
          : page === "diary" ? <Diary version={version + (data?.skipped ?? 0)} />
          : page === "letters" ? <Letters version={version + (data?.skipped ?? 0)} />
          : !known ? <div><div className="wrap min-h-[60vh] py-20"><h1 className="text-[clamp(2.5rem,5.4vw,4.25rem)]">Return <em>to sender</em></h1><p className="mt-4 text-lg text-soft">There's no page at this address.</p><a href="#/" className="btn btn-dark mt-8">Go to the start</a></div></div>
          : !data || page === "received" ? !error && <p role="status" className="wrap min-h-[60vh] py-16">Opening the post office…</p>
          : page === "dates" ? <Dates data={data} />
          : page === "dashboard" ? <div><Dashboard data={data} status={status} version={version} refresh={refresh} onTalk={() => setPanel("talk")} onWatch={() => setPanel("watch")} /></div>
          : page === "settings" ? <div><SettingsPage data={data} refresh={refresh} /></div>
          : page === "connect" ? <div><Connect data={data} status={status} refresh={refresh} start={pasted} onText={(text) => { setPasted(""); open("Your message", () => send("/api/letters/text", { text, consent: "yes" })); }} /></div>
          : <Home data={data} onTalk={() => setPanel("talk")} onWatch={() => setPanel("watch")} incoming={incoming} onIncoming={() => setIncoming(null)} status={status} onSample={(t) => open(t.sender, () => send(`/api/samples/${t.id}/open`))} onFiles={(files) => open("Your letter", () => upload(files))} onDelete={() => void demo("/api/reset")} />}
      </main>
      <Footer status={status} slim={inApp} />
      {inApp && data?.mode === "demo" && (
        <aside aria-label="Demo clock" className="sticky bottom-0 z-30 h-0"><div className="absolute inset-x-0 bottom-4 flex justify-center px-3">
          <div data-tour="clock" className="flex items-center gap-1.5 rounded-2xl bg-ink py-1.5 pl-4 pr-1.5 text-white shadow-[0_0_0_1px_rgb(255_255_255/0.16),0_18px_40px_-14px_rgb(0_0_0/0.65)]">
            <p className="mr-2 leading-tight"><strong className="block whitespace-nowrap font-semibold">{niceDate(data.today)}</strong><span className="block text-[0.85rem] text-[#b9c4c2]">{data.skipped ? `Simulated, +${count(data.skipped, "day")}` : "Today"}</span></p>
            <button type="button" className="btn !min-h-11 !rounded-xl bg-white !px-3.5 text-ink hover:bg-ice" disabled={busy} aria-label="Skip 15 days" onClick={() => demo("/api/skip", { days: 15 })}><FastForward size={18} /><span className="whitespace-nowrap"><span className="max-sm:hidden">Skip </span>15 days</span></button>
            <button type="button" className="grid size-11 place-items-center rounded-xl hover:bg-white/15" disabled={busy} aria-label="Start again" title="Start again" onClick={() => demo("/api/reset")}><RotateCcw size={18} /></button>
          </div>
        </div></aside>
      )}
      </div>
      {page === "office" && data?.mode === "demo" && data.tray.length > 0 && !envelope && <Tour />}
      {panel === "talk" && data && <Talk data={data} status={status} onClose={() => setPanel(null)} />}
      {panel === "watch" && <Watch onClose={() => setPanel(null)} onDone={changed} />}
      {envelope && <Opening sender={envelope.sender} load={envelope.load} canSpeak={status?.canSpeak ?? false}
        onClose={() => { setEnvelope(null); setVersion((v) => v + 1); }} onGo={(id) => { setEnvelope(null); location.hash = `#/case/${id}`; }} />}
    </div>
  );
}
