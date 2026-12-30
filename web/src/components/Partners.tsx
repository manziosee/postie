import type { Status } from "../api.ts";

const SPRITE_AND_SERVICES = [
  { id: "sprite", name: "Fly.io Sprites", logo: "flydotio.svg", role: "Home", job: "Where Postie lives. It sleeps when nothing's happening and wakes itself each morning.", paper: "#f7dfa8", ink: "#4a3205" },
  { id: "box", name: "Box", logo: "box.svg", role: "Filing cabinet", job: "Collects new letters and keeps one folder for each case.", paper: "#cbdff8", ink: "#06366f" },
  { id: "deepgram", name: "Deepgram", logo: "deepgram.svg", role: "Voice and ears", job: "Reads letters aloud and understands spoken questions.", paper: "#c4f0da", ink: "#0a4a31" },
  { id: "pinecone", name: "Pinecone", logo: "pinecone.png", role: "Memory", job: "Finds the right old letter, even when you use different words.", paper: "#e9e4d2", ink: "#3b3522" },
] as const;

const READING = { role: "Eyes and pen", job: "Reads each letter, explains it, and drafts your replies." };
const GEMINI = { id: "gemini", name: "Gemini", logo: "gemini.svg", ...READING, paper: "#e2d8f7", ink: "#3f2a78" };
const GROQ = { id: "groq", name: "Groq", logo: "groq.svg", ...READING, paper: "#fbdcd3", ink: "#6b2412" };
const CLAUDE = { id: "anthropic", name: "Claude", logo: "claude.svg", ...READING, paper: "#f6d3c1", ink: "#6b2a13" };

/** The service that reads letters here. */
export const reader = (status: Status | null) => (status?.brain === "claude" ? CLAUDE : status?.brain === "groq" ? GROQ : GEMINI);
export const partners = (status: Status | null) => [SPRITE_AND_SERVICES[0], reader(status), ...SPRITE_AND_SERVICES.slice(1)];

export const isOn = (status: Status | null, id: string) => status?.connectors.find((c) => c.provider === id)?.status === "connected";

/** A cancellation mark: it only appears on a stamp once that service is in use. */
function Postmark({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 150 84" className="absolute -right-9 top-[5.5rem] w-36 -rotate-12 opacity-80" fill="none" stroke={color} strokeWidth="2.2" aria-hidden="true">
      <circle cx="42" cy="42" r="36" /><circle cx="42" cy="42" r="27" strokeWidth="1.3" />
      <text x="42" y="46" textAnchor="middle" fill={color} stroke="none" fontSize="10.5" fontWeight="700" fontFamily="Montserrat Variable, sans-serif">IN USE</text>
      {[22, 34, 46, 58].map((y) => <path key={y} d={`M80 ${y}c10-7 16 7 26 0s16 7 26 0 12 3 16 1`} />)}
    </svg>
  );
}

export function Stamps({ status }: { status: Status | null }) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-6 xl:grid-cols-5">
      {partners(status).map((p, i) => {
        const on = p.id !== "sprite" && isOn(status, p.id);
        return (
          <li key={p.id} className={`postage-shadow ${i === 0 ? "sm:max-lg:col-span-2" : ""} ${i < 2 ? "lg:max-xl:col-span-3" : "lg:max-xl:col-span-2"}`}>
            <div className="postage h-full">
              <div className="relative flex h-full min-h-[21rem] flex-col overflow-hidden p-5 max-sm:min-h-[15rem]" style={{ background: p.paper, color: p.ink }}>
                <p className="font-title text-[1.02rem] leading-none tracking-[-0.03em]">{p.role}</p>
                {on && <Postmark color={p.ink} />}
                <img src={`/logos/${p.logo}`} alt="" className="my-auto size-16 mix-blend-multiply" />
                <h3 className="text-xl">{p.name}</h3>
                <p className="mt-2 text-[0.875rem] leading-snug">{p.job}</p>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function Helpers({ status }: { status: Status | null }) {
  const services = partners(status).slice(1), on = services.filter((p) => isOn(status, p.id)).length;
  return (
    <section className="rule overflow-hidden" aria-labelledby="helpers"><div className="frame"><div className="wrap py-20 sm:py-28">
      <div className="mb-14 grid items-end gap-6 md:grid-cols-2">
        <h2 id="helpers" className="text-[clamp(1.341rem,2.486vw,1.966rem)]">Who helps <em>Postie</em></h2>
        <div className="md:justify-self-end"><p className="max-w-[42ch] text-lg text-soft">A small bird can't do this alone. Four services lend a hand, and Fly.io keeps their keys out of reach.</p>
          {status && <a href="#/connections" className="mt-4 inline-flex min-h-11 items-center gap-2.5 font-semibold underline decoration-line decoration-2 underline-offset-8 hover:decoration-ink"><i className={`size-2.5 rounded-full ${on ? "bg-leaf" : "bg-sun"}`} />{on === services.length ? "All four are connected" : `${on} of ${services.length} connected`}</a>}
        </div>
      </div>
      <Stamps status={status} />
    </div></div></section>
  );
}
