import { FastForward, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { count, get, niceDate, send, upload, type Detail, type Insights, type Overview, type Status } from "./api.ts";
import { Opening, type Opened } from "./components/Opening.tsx";
import { Footer } from "./components/Footer.tsx";
import { Header } from "./components/Header.tsx";
import { AppBar } from "./components/AppBar.tsx";
import { RadioShow } from "./components/Radio.tsx";
import { SearchBox } from "./components/Search.tsx";
import { Sidebar } from "./components/Sidebar.tsx";
import { folded, setFolded } from "./fold.ts";
import { Chat, ChatButton } from "./components/Chat.tsx";
import { Tour } from "./components/Tour.tsx";
import { Watch } from "./components/Watch.tsx";
import { Problem } from "./components/ui.tsx";
import { setSweater, useSweater } from "./festive.ts";
import { Enter, Forgot, Reset, SettingsPage } from "./pages/Account.tsx";
import { ApiPage } from "./pages/Api.tsx";
import { Ask } from "./pages/Ask.tsx";
import { Boards, Jobs, Money, Services, SundayLetter, UglySweater } from "./pages/Boards.tsx";
import { AwakePage } from "./pages/Awake.tsx";
import { CasePage } from "./pages/Case.tsx";
import { Connections } from "./pages/Connections.tsx";
import { Connect, Helper } from "./pages/Connect.tsx";
import { Dashboard } from "./pages/Dashboard.tsx";
import { Dates } from "./pages/Dates.tsx";
import { Diary } from "./pages/Diary.tsx";
import { Home } from "./pages/Home.tsx";
import { How, Safety } from "./pages/Info.tsx";
import { Landing } from "./pages/Landing.tsx";
import { Letters } from "./pages/Letters.tsx";
import { Office } from "./pages/Office.tsx";
import { Practice } from "./pages/Practice.tsx";
import { Game, ScamCheck } from "./pages/Scams.tsx";
import { Shared } from "./pages/Shared.tsx";
import { stopAlerts } from "./alerts.ts";
import { Rescue } from "./pages/Rescue.tsx";
import { Sign } from "./pages/Sign.tsx";
import { Simple } from "./pages/Simple.tsx";
import { setSimple, useSimple } from "./simple.ts";
import { SimpleBar } from "./components/SimpleBar.tsx";
import { shouldGreet } from "./greet.ts";
import { takeShared } from "./share.ts";
import { Shell } from "./shell.ts";

const PRIVATE = ["dashboard", "settings", "connect"], BOARDS = ["boards", "jobs", "services", "money", "sweater", "weekly"], MAIL = ["office", "demo", "case", "call", "check", "sign", "rescue", "simple", "letters", "ask", "dates", "diary", ...BOARDS];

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
  const [panel, setPanel] = useState<"watch" | "radio" | "search" | null>(null), [chat, setChat] = useState(false), [begun, setBegun] = useState(false), [narrow, setNarrow] = useState(folded());
  const talk = useCallback(() => { setPanel(null); setChat(true); }, []);
  const [news, setNews] = useState<Insights | null>(null), worn = Boolean(useSweater());
  const [envelope, setEnvelope] = useState<{ sender: string; load: () => Promise<Opened> } | null>(null);
  // The Back button leaves an open window behind, so close it with the page it belongs to.
  useEffect(() => { setPanel(null); setEnvelope(null); }, [route]);

  const refresh = useCallback(() => get<Overview>("/api/state").then((d) => { setData(d); setError(null); }, (e: Error) => setError(e.message)), []);
  const recheck = useCallback(() => get<Status>("/api/status").then(setStatus, () => {}), []);
  // One after the other: the first request creates the demo mailbox and its cookie.
  useEffect(() => { void refresh().then(recheck); }, [refresh, recheck]);

  useEffect(() => { if (data) get<Insights>("/api/insights").then(setNews, () => {}); }, [data]);
  // A sweater that is being worn grows with the mail.
  useEffect(() => { if (worn && news) setSweater(news.sweater); }, [worn, news]);
  const ready = Boolean(data);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") { e.preventDefault(); if (ready && !document.querySelector("dialog[open]")) setPanel("search"); } };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, [ready]);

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
    try { setData(await send<Overview>(path, body)); setVersion((v) => v + 1); setError(null); if (path === "/api/reset") location.hash = "#/demo"; }
    catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const caseId = route.startsWith("case/") ? route.slice(5) : null;
  const [first = "", rest = ""] = [route.split("/")[0], route.split("/").slice(1).join("/")];
  const page = first || "landing";
  // Your own Postie opens in the post office. The logo ("#/") still leads to the landing page.
  useEffect(() => { if (data?.mode === "personal" && !location.hash) location.replace("#/dashboard"); }, [data?.mode]);
  // The phone's share menu opens "#/received" after the service worker has kept what was shared.
  useEffect(() => { if (page === "received") void takeShared().then(({ files, text }) => { if (files.length) { setIncoming(files); location.replace("#/office"); } else { setPasted(text); location.replace("#/connect"); } }); }, [page]);
  const inApp = [...PRIVATE, ...MAIL, "received"].includes(page);
  const known = inApp || ["landing", "game", "awake", "how", "safety", "connections", "api", "login", "register", "shared", "forgot", "reset", "helper"].includes(page);
  const changed = useCallback(() => { void refresh(); setVersion((v) => v + 1); }, [refresh]);
  // Alerts stop first: the next person on this device must not get them.
  const logout = () => void stopAlerts().catch(() => {}).then(() => send("/api/session", {}, "DELETE")).then(async () => { setChat(false); setBegun(false); try { for (const k of ["postie-sender", "postie-seen", "postie-way", "postie-hands"]) localStorage.removeItem(k); setSweater(null); sessionStorage.clear(); } catch { /* private window */ } location.hash = "#/"; await refresh(); setVersion((v) => v + 1); }, (e: Error) => setError(e.message));
  // Three separate places: the website, the open demo, and a post office you have to log in to.
  const mine = data?.mode === "account" || data?.mode === "personal", locked = PRIVATE.includes(page) && data?.mode === "demo";
  const simple = useSimple(), easy = simple && (inApp || page === "game" || page === "helper"), shell = (mine && inApp) || easy, demoing = !mine && !easy && MAIL.includes(page);
  useEffect(() => { if (page === "simple" && !simple) setSimple(true); }, [page, simple]);
  useEffect(() => {
    if (!data) return;
    if (page === "office" && !mine) location.replace("#/demo");
    if (mine && (page === "demo" || ((page === "login" || page === "register") && data.mode === "personal"))) location.replace("#/dashboard");
  }, [page, mine, data]);
  // New email arrives while the page is open.
  useEffect(() => { if (!shell) return; const t = setInterval(() => { if (!document.hidden) void refresh(); }, 20_000); return () => clearInterval(t); }, [shell, refresh]);
  const fill = { show: data?.mode === "demo" && Boolean(news) && !news!.jobs.length, busy, go: () => void demo("/api/samples/emails") }, radio = () => setPanel("radio");
  const files = (chosen: File[]) => open("Your letter", () => upload(chosen));
  const pressed = useRef(false), hideChat = useCallback(() => { pressed.current = true; setChat(false); }, []);
  // The keyboard follows: into the chat when its button is pressed, and back to the button when it closes.
  useEffect(() => { if (!pressed.current) return; pressed.current = false; document.querySelector<HTMLElement>(chat ? ".chat-dock" : "#chat-button")?.focus(); }, [chat]);
  useEffect(() => { if (chat) setBegun(true); }, [chat]);
  const fold = () => { setFolded(!narrow); setNarrow(!narrow); };
  // Right after logging in, Postie says what to follow up. Once, and only if you let it.
  useEffect(() => { if (mine && page === "dashboard" && status && shouldGreet()) setChat(true); }, [mine, page, status]);
  const inside = async () => { await refresh(); location.hash = pasted || page === "connect" ? "#/connect" : page === "settings" ? "#/settings" : "#/dashboard"; setVersion((v) => v + 1); void recheck(); };

  return (
    <Shell.Provider value={shell}><div className={`flex min-h-dvh ${shell ? "shell" : "flex-col"}`}>
      <a href="#content" onClick={(e) => { e.preventDefault(); document.getElementById("content")?.focus(); }} className="btn btn-dark fixed left-4 top-4 z-50 -translate-y-24 focus:translate-y-0">Skip to content</a>
      {shell && !easy && <aside aria-label="Menu" className={`sticky top-0 hidden h-dvh shrink-0 border-r border-line bg-[#fbfbf9] transition-[width] duration-200 motion-reduce:transition-none lg:block ${narrow ? "w-[4.5rem]" : "w-60"}`}><Sidebar page={page} data={data!} onLogout={logout} narrow={narrow} onFold={fold} /></aside>}
      <div className="flex min-w-0 flex-1 flex-col">
      {easy ? <SimpleBar demo={data?.mode === "demo"} home={page === "simple"} onNormal={() => { location.hash = mine ? "#/dashboard" : "#/demo"; setSimple(false); }} /> : shell ? <AppBar page={page} data={data!} notices={news?.notices ?? null} onSearch={() => setPanel("search")} onTalk={() => talk()} onLogout={logout} refresh={refresh} /> : <Header page={page} demo={demoing} mode={data?.mode} notices={news?.notices ?? null} today={data?.today ?? ""} onSearch={() => setPanel("search")} />}
      <main id="content" tabIndex={-1} className={`flex-1 outline-none ${shell ? "pb-8 pt-2" : "under-nav -mt-[4.75rem]"}`}>
        {error && inApp && <div className="wrap py-6 pt-24"><Problem>{error}</Problem></div>}
        {page === "landing" ? <Landing status={status} /> : page === "how" ? <How status={status} /> : page === "safety" ? <Safety status={status} /> : page === "connections" ? <Connections status={status} demo={data?.mode === "demo"} recheck={recheck} />
          : page === "game" ? <Game /> : page === "awake" ? <AwakePage /> : page === "api" ? <ApiPage /> : page === "shared" ? <Shared token={rest} />
          : page === "helper" ? <Helper role={rest} /> : page === "forgot" ? <Forgot /> : page === "reset" ? <Reset key={rest} token={rest} onIn={inside} />
          : page === "login" || page === "register" ? <Enter key={page} making={page === "register"} onIn={inside} />
          : locked ? <Enter key="locked" making={false} why={pasted ? "Log in, and Postie reads the message you shared." : page === "connect" ? "Log in to connect your email." : page === "settings" ? "Log in to change your settings." : "Log in to open your dashboard."} onIn={inside} />
          : caseId ? <CasePage key={caseId} id={caseId} mode={data?.mode ?? "demo"} status={status} version={version} refresh={refresh} />
          : page === "rescue" ? <Rescue key={rest} id={rest} />
          : page === "sign" ? <Sign key={rest} id={rest} mode={data?.mode ?? "demo"} status={status} />
          : page === "call" ? <Practice key={rest} id={rest} status={status} />
          : page === "check" ? <ScamCheck mode={data?.mode ?? "demo"} status={status} />
          : page === "ask" ? <Ask status={status} version={version + (data?.skipped ?? 0)} first={decodeURIComponent(rest)} />
          : page === "diary" ? <Diary version={version + (data?.skipped ?? 0)} />
          : page === "letters" ? <Letters version={version + (data?.skipped ?? 0)} />
          : !known ? <div><div className="wrap min-h-[60vh] py-20"><h1 className="text-[clamp(1.596rem,3.36vw,2.57rem)]">Return <em>to sender</em></h1><p className="mt-4 text-lg text-soft">There's no page at this address.</p><a href="#/" className="btn btn-dark mt-8">Go to the start</a></div></div>
          : !data || page === "received" ? !error && <p role="status" className="wrap min-h-[60vh] py-16">Opening the post office…</p>
          : BOARDS.includes(page) ? !news ? <p role="status" className="wrap min-h-[60vh] py-16">Sorting the mail…</p>
            : page === "jobs" ? <Jobs news={news} fill={fill} /> : page === "services" ? <Services news={news} fill={fill} /> : page === "money" ? <Money news={news} fill={fill} /> : page === "weekly" ? <SundayLetter version={version + data.skipped} status={status} /> : page === "sweater" ? <UglySweater news={news} fill={fill} status={status} version={version + data.skipped} /> : <Boards news={news} fill={fill} onRadio={radio} />
          : page === "simple" || (easy && ["dashboard", "office", "demo"].includes(page)) ? <Simple data={data} status={status} onFiles={files} onTalk={() => talk()} incoming={incoming} onIncoming={() => setIncoming(null)} />
          : page === "dates" ? <Dates data={data} />
          : page === "dashboard" ? <Dashboard onFiles={files} data={data} status={status} version={version} news={news} onRadio={radio} onTalk={() => talk()} onWatch={() => setPanel("watch")} />
          : page === "settings" ? <SettingsPage data={data} refresh={refresh} />
          : page === "connect" ? <Connect data={data} status={status} refresh={refresh} start={pasted} onText={(text) => { setPasted(""); open("Your message", () => send("/api/letters/text", { text, consent: "yes" })); }} />
          : mine ? <Office data={data} status={status} onFiles={files} incoming={incoming} onIncoming={() => setIncoming(null)} />
          : <Home news={news} fill={fill} onRadio={radio} data={data} onTalk={() => talk()} onWatch={() => setPanel("watch")} incoming={incoming} onIncoming={() => setIncoming(null)} status={status} onSample={(t) => open(t.sender, () => send(`/api/samples/${t.id}/open`))} onFiles={files} onDelete={() => void demo("/api/reset")} />}
      </main>
      {!easy && <Footer status={status} slim={shell} />}
      {demoing && data && (
        <aside aria-label="Demo clock" className="sticky bottom-0 z-30 h-0"><div className="absolute inset-x-0 bottom-4 flex justify-center px-3">
          <div data-tour="clock" className="flex items-center gap-1.5 rounded-2xl bg-ink py-1.5 pl-4 pr-1.5 text-white shadow-[0_0_0_1px_rgb(255_255_255/0.16),0_18px_40px_-14px_rgb(0_0_0/0.65)]">
            <p className="mr-2 leading-tight"><strong className="block whitespace-nowrap font-semibold">{niceDate(data.today)}</strong><span className="block text-[0.85rem] text-[#b9c4c2]">{data.skipped ? `Simulated, +${count(data.skipped, "day")}` : "Today"}</span></p>
            <button type="button" className="btn !min-h-11 !rounded-xl bg-white !px-3.5 text-ink hover:bg-ice" disabled={busy} aria-label="Skip 15 days" onClick={() => demo("/api/skip", { days: 15 })}><FastForward size={18} /><span className="whitespace-nowrap"><span className="max-sm:hidden">Skip </span>15 days</span></button>
            <button type="button" className="grid size-11 place-items-center rounded-xl hover:bg-white/15" disabled={busy} aria-label="Start again" title="Start again" onClick={() => demo("/api/reset")}><RotateCcw size={18} /></button>
          </div>
        </div></aside>
      )}
      </div>
      {page === "demo" && !easy && data?.mode === "demo" && data.tray.length > 0 && !envelope && <Tour />}
      {(chat || begun) && data && status && <Chat key={data.account?.email ?? data.mode} open={chat} data={data} status={status} greeting={mine} onClose={hideChat} />}
      {!chat && data && status && ((inApp && !locked && !easy) || begun) && <ChatButton data={data} high={demoing} onOpen={() => { pressed.current = true; talk(); }} />}
      {panel === "radio" && data && <RadioShow data={data} status={status} onClose={() => setPanel(null)} />}
      {panel === "search" && data && <SearchBox data={data} onClose={() => setPanel((p) => (p === "search" ? null : p))} onTalk={() => talk()} onRadio={radio} onWatch={() => setPanel("watch")} />}
      {panel === "watch" && <Watch onClose={() => setPanel(null)} onDone={changed} />}
      {envelope && <Opening sender={envelope.sender} load={envelope.load} canSpeak={status?.canSpeak ?? false}
        onClose={() => { setEnvelope(null); setVersion((v) => v + 1); }} onGo={(id) => { setEnvelope(null); location.hash = `#/case/${id}`; }} />}
    </div></Shell.Provider>
  );
}
