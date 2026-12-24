import { Bird } from "./ui.tsx";

const COLUMNS = [
  ["Your mail", [["#/office", "Post office"], ["#/letters", "All letters"], ["#/dates", "Dates"], ["#/ask", "Ask Postie"]]],
  ["About", [["#/", "Meet Postie"], ["#/how", "How it works"], ["#/safety", "Safety"], ["#/connections", "Connections"], ["/api/docs", "API docs"]]],
  ["Built with", [["https://fly.io/sprites", "Fly.io Sprites"], ["https://ai.google.dev", "Gemini"], ["https://box.com", "Box"], ["https://deepgram.com", "Deepgram"], ["https://pinecone.io", "Pinecone"]]],
] as const;

export function Footer() {
  return (
    <footer className="overflow-hidden bg-deep text-white">
      <div className="frame !border-transparent"><div className="wrap pt-20 sm:pt-24">
        <div className="grid gap-x-10 gap-y-12 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)]">
          <div><p className="max-w-[15ch] font-title text-[2.1rem] leading-[1.05] tracking-[-0.03em]">Stop avoiding <em>the envelope.</em></p><a href="#/office" className="btn btn-main mt-7">Open the post office</a></div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3">
            {COLUMNS.map(([title, links]) => (
              <div key={title}><h2 className="!font-sans text-base !font-medium !tracking-normal text-[#93a3a1]">{title}</h2>
                <ul className="mt-3">{links.map(([href, label]) => <li key={href}><a href={href} {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})} className="inline-flex min-h-10 items-center text-[1.05rem] underline-offset-4 hover:underline">{label}</a></li>)}</ul></div>
            ))}
          </nav>
        </div>
        <p className="mt-16 max-w-[78ch] border-t border-white/15 pt-6 text-[0.95rem] text-[#a9b7b5]">Postie explains and organises letters. It can be wrong, so check important dates and amounts. It doesn't give legal, medical or financial advice, and it never sends or pays anything for you.</p>
        <div className="relative mt-24 select-none sm:mt-28" aria-hidden="true">
          <Bird className="absolute right-[3%] top-0 z-10 w-[13%] -translate-y-[24%]" />
          <p className="-mb-[0.2em] font-title text-[clamp(8rem,33vw,29rem)] leading-[0.95] tracking-[-0.06em]">Postie</p>
        </div>
      </div></div>
    </footer>
  );
}
