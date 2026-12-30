import { Check, ChevronDown, Copy, Play, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { get } from "../api.ts";
import { Problem } from "../components/ui.tsx";

interface Schema { $ref?: string; type?: string | string[]; properties?: Record<string, Schema>; required?: string[]; items?: Schema; enum?: unknown[]; const?: unknown; format?: string; description?: string; default?: unknown; maxLength?: number; minLength?: number; minimum?: number; maximum?: number }
interface Content { content?: Record<string, { schema: Schema }> }
interface Operation { tags: string[]; summary: string; description?: string; parameters?: { name: string; description: string }[]; requestBody?: Content; responses: Record<string, Content & { description: string }> }
interface Spec { info: { description: string; version: string }; tags: { name: string }[]; paths: Record<string, Record<string, Operation>>; components: { schemas: Record<string, Schema> } }
interface Entry { path: string; method: string; op: Operation; id: string }

const COLOURS: Record<string, string> = { get: "#c4f0da", post: "#f7dfa8", put: "#cbdff8", delete: "#f6d3c1" };
const open = (spec: Spec, s: Schema): Schema => (s.$ref ? spec.components.schemas[s.$ref.split("/").at(-1)!]! : s);
const kind = (s: Schema) => (s.enum ? s.enum.map(String).join(" | ") : s.const !== undefined ? `"${String(s.const)}"` : [s.type].flat().join(" or "));

/** A believable value for each part of a schema. */
function example(spec: Spec, given: Schema, name = ""): unknown {
  const s = open(spec, given);
  if (s.const !== undefined) return s.const;
  if (s.default !== undefined) return s.default;
  if (s.enum) return s.enum[0];
  const type = [s.type].flat()[0];
  if (type === "object") return Object.fromEntries(Object.entries(s.properties ?? {}).map(([k, v]) => [k, example(spec, v, k)]));
  if (type === "array") return s.items ? [example(spec, s.items, name)] : [];
  if (type === "integer") return s.minimum ?? 2;
  if (type === "boolean") return true;
  if (s.format === "date" || name === "date" || name === "from") return "2026-12-29";
  return ({ email: "you@example.com", password: "ten characters or more", name: "Ada", question: "When is the rent due?", purpose: "Ask to pay in two parts", language: "fr" } as Record<string, string>)[name] ?? "…";
}

function Code({ title, text }: { title: string; text: string }) {
  const [done, setDone] = useState(false);
  return <div className="overflow-hidden rounded-xl bg-deep text-[#e6eae6]"><p className="flex items-center justify-between py-1 pl-4 pr-1 text-[0.875rem] text-[#a9b7b5]">{title}<button type="button" aria-label={`Copy: ${title}`} className="grid size-10 place-items-center rounded-lg hover:bg-white/15" onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }, () => {})}>{done ? <Check size={17} /> : <Copy size={17} />}</button></p><pre tabIndex={0} aria-label={title} className="max-h-80 overflow-auto px-4 pb-4 font-mono text-[0.9rem] leading-relaxed">{text}</pre></div>;
}

function Row({ entry: { path, method, op, id }, spec }: { entry: Entry; spec: Spec }) {
  const [live, setLive] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const [type, body] = Object.entries(op.requestBody?.content ?? {})[0] ?? [], fields = body ? Object.entries(open(spec, body.schema).properties ?? {}) : [], needed = body ? open(spec, body.schema).required ?? [] : [];
  const done = Object.entries(op.responses["200"]?.content ?? {})[0], url = `${location.origin}${path}`;
  const curl = [`curl ${method === "get" ? "" : `-X ${method.toUpperCase()} `}"${url}"`, "-b cookies.txt -c cookies.txt", ...(type === "application/json" ? ['-H "content-type: application/json"', `-d '${JSON.stringify(example(spec, body!.schema))}'`] : type === "multipart/form-data" ? ["-F letter=@letter.jpg", "-F consent=yes"] : type ? [`-H "content-type: ${type}"`, "--data-binary @question.webm"] : [])].join(" \\\n  ");
  const tryIt = async () => { setBusy(true); try { const r = await fetch(path); setLive(`${r.status}\n${JSON.stringify(await r.json(), null, 2).slice(0, 6000)}`); } catch { setLive("No answer. Check your connection."); } finally { setBusy(false); } };
  return (
    <details id={id} className="card group !p-0 open:shadow-[0_0_0_1.5px_var(--color-ink)]">
      <summary className="flex min-h-16 cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-5"><span className="w-[4.6rem] rounded-lg py-1 text-center text-[0.85rem] font-bold uppercase" style={{ background: COLOURS[method] }}>{method}</span><code className="break-all font-mono text-[0.875rem] font-semibold">{path}</code><span className="text-soft max-sm:basis-full sm:ml-auto">{op.summary}</span><ChevronDown size={20} className="shrink-0 transition-transform group-open:rotate-180 max-sm:absolute max-sm:right-4" aria-hidden="true" /></summary>
      <div className="grid gap-6 border-t border-line p-4 sm:p-5 lg:grid-cols-2"><div className="min-w-0">
        {op.description && <p>{op.description}</p>}
        {op.parameters && <><h4 className="mt-3 font-semibold">In the address</h4><dl className="mt-1">{op.parameters.map((p) => <div key={p.name} className="border-t border-line py-2"><dt className="font-mono font-semibold">{p.name}</dt><dd className="text-soft">{p.description}</dd></div>)}</dl></>}
        {body && <><h4 className="mt-3 font-semibold">What you send</h4><p className="text-soft">{type}</p><dl className="mt-1">{fields.map(([name, s]) => <div key={name} className="border-t border-line py-2"><dt><span className="font-mono font-semibold">{name}</span> <span className="break-words text-soft">{kind(s)}{needed.includes(name) ? "" : ", optional"}</span></dt>{(s.description || s.maxLength || s.minLength) && <dd className="text-soft">{s.description ?? (s.minLength ? `At least ${s.minLength} characters` : `Up to ${s.maxLength} characters`)}</dd>}</div>)}</dl></>}
        <h4 className="mt-3 font-semibold">What can come back</h4><dl className="mt-1">{Object.entries(op.responses).map(([code, r]) => <div key={code} className="flex gap-4 border-t border-line py-2"><dt className={`font-mono font-semibold ${code === "200" ? "text-leaf" : "text-post"}`}>{code}</dt><dd>{r.description}</dd></div>)}</dl>
      </div><div className="grid min-w-0 content-start gap-3"><Code title="Request" text={curl} />
        {done && (done[0] === "application/json" ? <Code title={live ? "Real answer from your mailbox" : "Example answer"} text={live ?? JSON.stringify(example(spec, done[1].schema), null, 2)} /> : <p className="rounded-xl bg-ice p-4">Answers with a file: <code className="font-mono">{done[0]}</code></p>)}
        {method === "get" && !op.parameters && done?.[0] === "application/json" && <button type="button" className="btn btn-dark justify-self-start" disabled={busy} onClick={tryIt}><Play size={17} />{busy ? "Asking…" : "Try it"}</button>}</div></div>
    </details>
  );
}

export function ApiPage() {
  const [spec, setSpec] = useState<Spec | null>(null), [error, setError] = useState<string | null>(null), [find, setFind] = useState("");
  useEffect(() => { get<Spec>("/api/openapi.json").then(setSpec, (e: Error) => setError(e.message)); }, []);
  const groups = useMemo(() => {
    if (!spec) return [];
    const all = Object.entries(spec.paths).flatMap(([path, methods]) => Object.entries(methods).map(([method, op]): Entry => ({ path, method, op, id: `${method}${path.replace(/[^a-z]+/gi, "-")}` })));
    const q = find.trim().toLowerCase();
    return spec.tags.map((t) => ({ name: t.name, entries: all.filter((e) => e.op.tags[0] === t.name && (!q || `${e.method} ${e.path} ${e.op.summary}`.toLowerCase().includes(q))) })).filter((g) => g.entries.length);
  }, [spec, find]);
  const go = (name: string) => document.getElementById(`tag-${name}`)?.scrollIntoView();
  return (
    <>
      <section className="bg-night text-white"><div className="wrap grid items-end gap-10 pb-14 pt-10 lg:grid-cols-[1.1fr_1fr]"><div><h1 className="text-[clamp(1.66rem,3.36vw,2.661rem)]">Postie, <em>for your code</em></h1><p className="mt-4 max-w-[54ch] text-lg text-[#c3cfcd]">{spec?.info.description ?? "Everything the website does goes through this API, so you can do it too."}</p><div className="mt-6 flex flex-wrap gap-3"><a className="btn btn-main" href="/api/openapi.json" target="_blank" rel="noreferrer">Get the OpenAPI file</a><a className="btn btn-night" href="/api/health" target="_blank" rel="noreferrer">Is it up?</a></div></div>
        <Code title="Your first three calls" text={`# 1. Open a mailbox of your own. The cookie is your key.\ncurl -c cookies.txt ${location.origin}/api/state\n\n# 2. Open a sample letter\ncurl -b cookies.txt -X POST \\\n  ${location.origin}/api/samples/clinicSecond/open\n\n# 3. See what Postie made of it\ncurl -b cookies.txt ${location.origin}/api/dashboard`} /></div></section>
      <div className="wrap grid gap-8 py-12 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <div className="lg:sticky lg:top-28 lg:self-start"><div className="relative"><label htmlFor="find-api" className="sr-only">Find a call</label><Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-soft" aria-hidden="true" /><input id="find-api" className="field !py-2.5 !pl-10" placeholder="Find a call" value={find} onChange={(e) => setFind(e.target.value)} /></div>
          <nav aria-label="API sections" className="mt-4 flex flex-wrap gap-1 lg:grid">{groups.map((g) => <button key={g.name} type="button" className="side-link justify-between text-left" onClick={() => go(g.name)}>{g.name}<span className="text-[0.9rem]">{g.entries.length}</span></button>)}</nav></div>
        <div className="min-w-0"><Problem>{error}</Problem>{!spec && !error && <p role="status">Fetching the API…</p>}{spec && !groups.length && <p className="text-lg text-soft">No call matches “{find}”.</p>}
          {spec && groups.map((g) => <section key={g.name} id={`tag-${g.name}`} className="mb-12 scroll-mt-28"><h2 className="mb-4 text-3xl">{g.name}</h2><div className="grid gap-2.5">{g.entries.map((e) => <Row key={e.id} entry={e} spec={spec} />)}</div></section>)}</div>
      </div>
    </>
  );
}
