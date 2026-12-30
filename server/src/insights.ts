import { addDays, dayAndMonth, daysBetween, longDate } from "./dates.ts";
import { caseState, isAutomatic, money } from "./logic.ts";
import type { PostOffice } from "./postoffice.ts";
import type { Amount, CaseRow, Facts, JobStage, LetterRow } from "./types.ts";
import type { Coming } from "./calendar.ts";

/** Boards, warnings and the morning show. All of it is counted from letters that were already read, so none of it needs an AI. */

interface Read { letter: LetterRow; facts: Facts; row: CaseRow }
const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
/** The model sometimes ends a step with its date, which is shown beside it anyway. */
const bare = (step: string | null) => step?.replace(/,? (?:by|before|on) (?:\d{4}-\d\d-\d\d|\d{1,2} \p{L}+(?: \d{4})?)\.?$/u, "").replace(/\.$/, "") ?? null;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const joined = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0] ?? "");
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" });

/** Letters that were received, oldest first, without scams. */
function readLetters(office: PostOffice, mailboxId: string): Read[] {
  const cases = new Map(office.db.all<CaseRow>("SELECT * FROM cases WHERE mailbox_id = ? AND is_scam = 0", mailboxId).map((c) => [c.id, c]));
  return office.db.all<LetterRow>("SELECT * FROM letters WHERE mailbox_id = ? AND direction = 'in' AND facts IS NOT NULL ORDER BY received_on, seq", mailboxId)
    .flatMap((letter) => { const row = cases.get(letter.case_id); return row ? [{ letter, facts: JSON.parse(letter.facts!) as Facts, row }] : []; });
}

/** Letters read before Postie asked about jobs are sorted by their words. */
export function jobStage(f: Facts): JobStage {
  if (f.job && f.job !== "none") return f.job;
  if (f.category !== "job") return "none";
  const words = `${f.title} ${f.explanation}`.toLowerCase();
  return /reject|other candidates|not (been )?(selected|successful)|unsuccessful|regret|declin/.test(words) ? "rejected" : /\boffer(ed|s)?\b/.test(words) ? "offer" : /interview/.test(words) ? "interview" : /appl(ied|ication)|received your/.test(words) ? "applied" : "none";
}

/** One card for each employer, at the stage its newest letter gives. */
function jobs(letters: Read[]) {
  const board = new Map<string, { caseId: string; company: string; title: string; stage: Exclude<JobStage, "none">; date: string; next: string | null; by: string | null }>();
  for (const { letter, facts, row } of letters) {
    const stage = jobStage(facts);
    if (stage === "none") continue;
    board.delete(key(row.sender));
    board.set(key(row.sender), { caseId: row.id, company: row.sender, title: facts.title, stage, date: letter.letter_date, next: row.solved_at ? null : bare(row.action), by: row.solved_at ? null : row.respond_by });
  }
  return [...board.values()].reverse();
}

/** The last thing heard about each website, build and tool. */
function services(letters: Read[]) {
  const wall = new Map<string, { name: string; ok: boolean; since: string; caseId: string; source: string; note: string }>();
  for (const { letter, facts, row } of letters) {
    const about = facts.about;
    if (!about?.name || (about.state !== "ok" && about.state !== "problem")) continue;
    const id = `${about.from ?? row.sender} ${key(about.name)}`, ok = about.state === "ok" || Boolean(row.solved_at), before = wall.get(id);
    wall.delete(id);
    wall.set(id, { name: about.name, ok, since: before && before.ok === ok ? before.since : letter.letter_date, caseId: row.id, source: row.sender, note: facts.title });
  }
  return [...wall.values()].reverse().sort((a, b) => Number(a.ok) - Number(b.ok));
}

const sum = (list: { value: number; currency: string }[]) => {
  const totals = new Map<string, number>();
  for (const { value, currency } of list) totals.set(currency, (totals.get(currency) ?? 0) + value);
  return [...totals].map(([currency, value]) => ({ currency, value: Math.round(value * 100) / 100 }));
};

/** What is owed, paid and about to renew. Only amounts whose sentence was found in the letter are counted. */
function moneyView(office: PostOffice, letters: Read[], today: string) {
  const sure = (f: Facts, kind: Amount["kind"][]) => f.amounts.filter((a) => kind.includes(a.kind) && !f.unverified.includes(a.quote));
  const latest = new Map(letters.map((l) => [l.row.id, l])), line = (l: Read, a: Amount, date: string | null) => ({ caseId: l.row.id, title: l.row.title, sender: l.row.sender, value: a.value, currency: a.currency, date });
  const owe = [], back = [], paid = [], renewals = [];
  for (const l of latest.values()) {
    if (isAutomatic(l.facts) || l.row.solved_at) continue;
    const open = l.row.respond_by || l.row.action || office.pendingDraft(l.row.id);
    const due = sure(l.facts, ["amount_due"]).sort((a, b) => b.value - a.value)[0];
    if (due && open) owe.push(line(l, due, l.row.respond_by));
    const refund = sure(l.facts, ["refund"])[0];
    if (refund) back.push(line(l, refund, l.row.reply_expected_by));
  }
  for (const l of letters) {
    const done = isAutomatic(l.facts) ? undefined : sure(l.facts, ["paid"]).sort((a, b) => b.value - a.value)[0];
    if (done && daysBetween(l.letter.letter_date, today) <= 90) paid.push(line(l, done, l.letter.letter_date));
    const r = l.facts.renewal, price = r && sure(l.facts, ["amount_due", "fee", "other"])[0];
    if (r?.what && r.date >= today && !l.row.solved_at) renewals.push({ caseId: l.row.id, what: r.what, sender: l.row.sender, date: r.date, value: price?.value ?? null, currency: price?.currency ?? null });
  }
  const seen = new Set<string>();
  return {
    owe: owe.sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9")), back, paid: paid.reverse(),
    renewals: renewals.reverse().filter((r) => { const id = key(r.sender + r.what); return !seen.has(id) && seen.add(id); }).sort((a, b) => a.date.localeCompare(b.date)),
    totals: { owe: sum(owe), back: sum(back), paid: sum(paid) },
  };
}

const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
/** Two things less than an hour apart. Letters rarely say how long something takes, so this is a question, not a verdict. */
export function clashes(agenda: Coming[]) {
  const found: { date: string; same: boolean; a: Coming; b: Coming }[] = [], seen = new Set<string>();
  const timed = agenda.filter((e) => e.time);
  for (const [i, a] of timed.entries()) for (const b of timed.slice(i + 1)) {
    if (b.date !== a.date) break; // the agenda is in order
    const apart = Math.abs(minutes(b.time!) - minutes(a.time!)), pair = [key(a.what), key(b.what)].sort().join("|");
    if (apart >= 60 || a.what === b.what || seen.has(pair)) continue;
    seen.add(pair);
    found.push({ date: a.date, same: apart === 0, a, b });
  }
  return found.slice(0, 5);
}
const clashText = (c: ReturnType<typeof clashes>[number]) => (c.same ? `${c.a.what} is at the same time as ${c.b.what}: ${weekday(c.date)} ${dayAndMonth(c.date)} at ${c.a.time}.` : `${c.a.what} at ${c.a.time} and ${c.b.what} at ${c.b.time} may overlap on ${weekday(c.date)} ${dayAndMonth(c.date)}.`);

export interface Notice { id: string; kind: "late" | "due" | "clash" | "down" | "up" | "job" | "today" | "renewal" | "letter"; title: string; text: string; href: string; date: string; read: boolean }

export function insights(office: PostOffice, mailboxId: string, most = 30) {
  const today = office.today(mailboxId), letters = readLetters(office, mailboxId), agenda = office.agenda(mailboxId, today);
  const board = jobs(letters), wall = services(letters), cash = moneyView(office, letters, today), overlap = clashes(agenda);
  const cases = office.db.all<CaseRow>("SELECT * FROM cases WHERE mailbox_id = ? AND is_scam = 0 AND solved_at IS NULL", mailboxId);
  const seen = new Set(office.db.all<{ id: string }>("SELECT id FROM notices_read WHERE mailbox_id = ?", mailboxId).map((r) => r.id));
  const notices: Notice[] = [], add = (kind: Notice["kind"], id: string, title: string, text: string, href: string, date = today) => notices.push({ id: `${kind}:${id}`, kind, title, text, href, date, read: seen.has(`${kind}:${id}`) });

  for (const c of cases) {
    const state = caseState(c, today, false);
    if (state === "overdue") add("late", `${c.id}:${c.reply_expected_by}`, `${c.sender} is late`, `They should have answered by ${dayAndMonth(c.reply_expected_by!)}.`, `#/case/${c.id}`);
    const left = c.respond_by ? daysBetween(today, c.respond_by) : null;
    if (left !== null && left <= 3) add("due", `${c.id}:${c.respond_by}`, c.title, left < 0 ? `The date passed on ${dayAndMonth(c.respond_by!)}.` : left === 0 ? "This is due today." : `${plural(left, "day")} left: ${bare(c.action) ?? "check it"}.`, `#/case/${c.id}`);
  }
  for (const c of overlap) add("clash", `${c.date}:${key(c.a.what)}:${key(c.b.what)}`, "Two things at once", clashText(c), "#/dates");
  for (const s of wall) {
    if (!s.ok) add("down", `${s.caseId}:${s.since}`, `${s.name}`, `${s.note}.`, `#/case/${s.caseId}`, s.since);
    else if (daysBetween(s.since, today) <= 2 && letters.some((l) => l.row.id === s.caseId && l.facts.about?.state === "problem")) add("up", `${s.caseId}:${s.since}`, `${s.name}`, "It's working again.", `#/case/${s.caseId}`, s.since);
  }
  for (const j of board) if ((j.stage === "offer" || j.stage === "interview") && daysBetween(j.date, today) <= 7) add("job", `${j.caseId}:${j.stage}`, j.stage === "offer" ? `An offer from ${j.company}` : `An interview with ${j.company}`, j.next ? `${j.next}${j.by && !j.next.includes(dayAndMonth(j.by)) ? `, by ${dayAndMonth(j.by)}` : ""}.` : `${j.title}.`, `#/case/${j.caseId}`, j.date);
  for (const e of agenda.filter((x) => x.date === today)) add("today", `${today}:${key(e.what)}:${e.time}`, e.what, [e.time ? `Today at ${e.time}` : "Today", e.place].filter(Boolean).join(", "), `#/case/${e.caseId}`);
  for (const r of cash.renewals) if (daysBetween(today, r.date) <= 7) add("renewal", `${r.caseId}:${r.date}`, `${r.what} renews soon`, `${dayAndMonth(r.date)}${r.value !== null ? `, for ${money({ value: r.value, currency: r.currency! })}` : ""}.`, `#/case/${r.caseId}`);
  for (const p of office.toPack(mailboxId, today)) add("due", `pack:${p.caseId}`, "Get ready for tomorrow", p.text, `#/case/${p.caseId}`);
  const told = new Set(notices.map((n) => n.href));
  for (const l of letters.filter((x) => x.letter.source !== "sample" || x.letter.external_id?.startsWith("sample:")).reverse()) {
    const href = `#/case/${l.row.id}`;
    if (daysBetween(l.letter.received_on, today) > 3 || told.has(href)) continue;
    told.add(href);
    add("letter", l.letter.id, l.facts.title, `New from ${l.row.sender}.`, href, l.letter.received_on);
  }

  const kinds = letters.map((l) => l.facts.category);
  const of = (...k: (string | undefined)[]) => kinds.filter((x) => k.includes(x)).length;
  const n = (sql: string) => office.db.get<{ n: number }>(sql, mailboxId)!.n;
  return {
    today, jobs: board, services: wall, money: cash,
    clashes: overlap.map((c) => ({ date: c.date, text: clashText(c), cases: [c.a.caseId, c.b.caseId] })),
    notices: notices.slice(0, most),
    sweater: {
      letters: letters.length, bills: letters.filter((l) => l.facts.category === "bill" || (!l.facts.category && l.facts.amounts.some((a) => a.kind === "amount_due"))).length, meetings: of("meeting", "appointment"), trips: of("reservation"), jobs: of("job"),
      solved: n("SELECT count(*) AS n FROM cases WHERE mailbox_id = ? AND solved_at IS NOT NULL"), scams: n("SELECT count(*) AS n FROM cases WHERE mailbox_id = ? AND is_scam = 1"),
    },
  };
}

/** A web address is tiring to listen to, so only its name is spoken. */
const spoken = (name: string) => name.replace(/^https?:\/\//, "").split(/[/\s]/)[0]!;

/** Postie Radio: about a minute of news, in the order someone needs it. */
export function radio(office: PostOffice, mailboxId: string, name: string | null, hour: number) {
  const now = insights(office, mailboxId), view = office.overview(mailboxId), { today } = now;
  const parts: { kind: "hello" | "mail" | "clash" | "services" | "jobs" | "money" | "tomorrow" | "bye"; text: string }[] = [];
  const say = (kind: (typeof parts)[number]["kind"], text: string) => parts.push({ kind, text });
  say("hello", `${hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening"}${name ? `, ${name}` : ""}! You're listening to Postie Radio. It's ${weekday(today)}, ${dayAndMonth(today)}.`);
  say("mail", view.briefing);
  if (now.clashes[0]) say("clash", `Traffic news. ${now.clashes[0].text}`);
  const down = now.services.filter((s) => !s.ok), up = now.notices.filter((n) => n.kind === "up");
  if (down.length || up.length) say("services", [down.length && `${joined(down.slice(0, 3).map((s) => spoken(s.name)))} ${down.length === 1 ? "is" : "are"} having trouble.`, up.length && `Good news: ${joined(up.slice(0, 3).map((s) => spoken(s.title)))} ${up.length === 1 ? "is" : "are"} back up.`].filter(Boolean).join(" "));
  const news = now.jobs.filter((j) => j.stage !== "applied" && daysBetween(j.date, today) <= 7).slice(0, 3);
  if (news.length) say("jobs", `In jobs: ${joined(news.map((j) => (j.stage === "offer" ? `${j.company} made you an offer` : j.stage === "interview" ? `${j.company} wants to meet you` : `${j.company} said no this time`)))}.${news.some((j) => j.stage === "rejected") && !news.some((j) => j.stage === "offer") ? " Their loss." : ""}`);
  const soon = now.money.owe.filter((o) => o.date && daysBetween(today, o.date) <= 7), renew = now.money.renewals.filter((r) => daysBetween(today, r.date) <= 14)[0];
  if (soon.length || renew) say("money", [soon.length && `Money: ${joined(sum(soon).map(money))} to pay within a week.`, renew && `${renew.what} renews on ${dayAndMonth(renew.date)}.`].filter(Boolean).join(" "));
  const next = view.agenda.find((e) => e.date === addDays(today, 1));
  if (next) say("tomorrow", `Tomorrow: ${next.what}${next.time ? ` at ${next.time}` : ""}.`);
  say("bye", "That was the news. I'm Postie. Nothing was sent, and nothing was paid.");
  const words = parts.map((p) => p.text).join(" ").split(/\s+/).length;
  return { date: today, parts, seconds: Math.round(words / 2.5) };
}

/** Postie's terrible carol: rhymes about the reader's own mail. Written by hand, filled in by code. */
export function carol(office: PostOffice, mailboxId: string) {
  const now = insights(office, mailboxId), y = now.sweater, verses: string[][] = [["Oh, ring all the doorbells and polish my hat!", "I've walked through the snow, and I'm soggy at that."]];
  const add = (when: unknown, ...lines: string[]) => { if (when && verses.length < 7) verses.push(lines); };
  const late = office.overview(mailboxId).cases.find((c) => c.state === "overdue"), offer = now.jobs.find((j) => j.stage === "offer"), down = now.services.find((s) => !s.ok), owe = now.money.totals.owe[0];
  add(y.bills, `${y.bills === 1 ? "One bill" : `${y.bills} bills`} in my bag, and ${y.bills === 1 ? "it" : "they"} weighed like a stone.`, `I carried ${y.bills === 1 ? "it" : "them all"} here, uphill, on my own.`);
  add(late, `${late?.sender} is late with the answer they owe.`, "I've sharpened my pencil. I'm ready to go!");
  add(offer, `${offer?.company} sent word that they want you. Hooray!`, "I told every pigeon I met on the way.");
  add(down, `${spoken(down?.name ?? "")} fell over and lay in the snow.`, "I looked at it sternly. It still wouldn't go.");
  add(y.meetings, `${y.meetings === 1 ? "One meeting is" : `${y.meetings} meetings are`} waiting, all shiny and new,`, `and ${y.meetings === 1 ? "it never" : "nobody"} asked what the reindeer should do.`);
  add(y.scams, "A scammer came sneaking, all slippery and swift.", "I stamped it with NOPE, and I gave it short shrift.");
  add(owe, `They'd like ${owe ? money(owe) : ""}, so I hummed you a tune.`, "I'm paid in old breadcrumbs, and not very soon.");
  add(y.solved, `${y.solved === 1 ? "One case is" : `${y.solved} cases are`} settled, so tear up the sheet!`, "I danced on the counter with snow on my feet.");
  if (verses.length === 1) verses.push(["Your mailbag is empty, your counter is bare.", "I knitted a sweater with nobody there."]);
  verses.push(["So sleep well tonight. Let the envelopes snore.", "I'll never send one, but I'll watch at the door."]);
  return { title: "Oh, soggy night", verses };
}

/** The Sunday letter: what the last seven days brought, and what the next seven hold. */
export function weekly(office: PostOffice, mailboxId: string, name: string | null) {
  const now = insights(office, mailboxId), { today } = now, from = addDays(today, -6), letters = readLetters(office, mailboxId).filter((l) => l.letter.received_on >= from);
  const count = (sql: string) => office.db.get<{ n: number }>(sql, mailboxId, from)!.n;
  const solved = count("SELECT count(*) AS n FROM cases WHERE mailbox_id = ? AND solved_at >= ?"), sent = count("SELECT count(*) AS n FROM letters WHERE mailbox_id = ? AND direction = 'out' AND received_on >= ?"), scams = count("SELECT count(*) AS n FROM cases WHERE mailbox_id = ? AND is_scam = 1 AND created_on >= ?");
  const open = office.overview(mailboxId).cases.filter((c) => c.state === "needs_you" || c.state === "overdue"), ahead = office.agenda(mailboxId, today).filter((e) => daysBetween(today, e.date) <= 7), seen = new Set<string>();
  const names = [...new Set(letters.map((l) => l.row.sender))];
  const text = [
    letters.length ? `This week I opened ${plural(letters.length, "letter")} for you, from ${joined([...names.slice(0, 3), ...(names.length > 3 ? [`${plural(names.length - 3, "other")}`] : [])])}.` : "It was a quiet week. No new letters came.",
    [solved && `${plural(solved, "problem")} ${solved === 1 ? "is" : "are"} settled. Well done.`, sent && `You sent ${plural(sent, "letter")}.`, scams && `I kept ${plural(scams, "likely scam")} away from you.`].filter(Boolean).join(" "),
    open.length ? `Still on your desk: ${joined(open.slice(0, 4).map((c) => `${c.title} (${c.sender})`))}${open.length > 4 ? `, and ${open.length - 4} more` : ""}.` : "Nothing is waiting on your desk.",
    ahead.length ? `Coming up: ${joined(ahead.filter((e) => !seen.has(e.what) && seen.add(e.what)).slice(0, 4).map((e) => `${e.what} on ${weekday(e.date)}${e.time ? ` at ${e.time}` : ""}`))}.` : "The next seven days have no appointments that I know of.",
    now.money.owe.length ? `To pay: ${joined(now.money.totals.owe.map(money))}${now.money.owe[0]!.date ? `, the first by ${dayAndMonth(now.money.owe[0]!.date)}` : ""}.` : "",
  ].filter(Boolean);
  return { from, to: today, greeting: `Dear ${name ?? "friend"},`, text, closing: "Rest today. I'll watch the post.", sunday: new Date(`${today}T00:00:00Z`).getUTCDay() === 0 };
}

/** Remembers what someone has read, so it stays read on every device and after logging out. */
export function markRead(office: PostOffice, mailboxId: string, ids: string[] | null) {
  const known = insights(office, mailboxId, Infinity).notices.map((n) => n.id);
  office.db.tx(() => { for (const id of known) if (!ids || ids.includes(id)) office.db.run("INSERT OR IGNORE INTO notices_read (mailbox_id, id, at) VALUES (?, ?, ?)", mailboxId, id, Date.now()); });
}

// One-tap replies. Postie writes them, and only the reader sends them.

const ADDRESS = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const NO_REPLY = /no-?_?reply|do-?not-?reply|mailer-daemon|^(notifications?|alerts?|news|newsletter|billing-noreply)@/i;

/** Who wrote the email first, and its subject. A forwarded one begins with the reader's own address. */
export function writtenBy(text: string, own: string[]): { to: string; subject: string } | null {
  const lines = text.split("\n");
  for (const [i, line] of lines.entries()) {
    const from = /^[>\s*]*(?:From|De|Von):\*?\s*(.+)$/i.exec(line)?.[1], to = from && ADDRESS.exec(from)?.[0].toLowerCase();
    if (!to || own.includes(to)) continue;
    const subject = lines.slice(i, i + 8).map((l) => /^[>\s*]*Subject:\*?\s*(.+)$/i.exec(l)?.[1]).find(Boolean) ?? "";
    return { to, subject: subject.replace(/^((re|fwd?|tr)\s*:\s*)+/i, "").trim().slice(0, 200) };
  }
  return null;
}

export interface QuickReply { id: string; label: string; body: string; answerWanted: boolean; ends: boolean }

export function quickReplies(office: PostOffice, mailboxId: string, caseId: string, name: string | null, own: string[]) {
  const row = office.ownCase(mailboxId, caseId), today = office.today(mailboxId), last = office.lettersOf(caseId).at(-1), letter = last?.direction === "in" ? last : undefined; // already answered: nothing to offer
  const none = { to: null, subject: "", why: null as string | null, options: [] as QuickReply[] };
  if (row.is_scam || !letter?.facts) return none;
  const facts = JSON.parse(letter.facts) as Facts, author = writtenBy(letter.body, own.map((e) => e.toLowerCase()));
  if (!author) return none; // a paper letter has no address to answer to
  const to = NO_REPLY.test(author.to) ? null : author.to, subject = `Re: ${author.subject || facts.title}`;
  const base = { to, subject, why: to ? null : `${row.sender} doesn't read replies to this address, so Postie left it empty.` };
  if (row.solved_at || isAutomatic(facts) || facts.category === "news") return { ...base, options: [] };
  const options: QuickReply[] = [], write = (id: string, label: string, body: string, answerWanted = false, ends = false) => options.push({ id, label, answerWanted, ends, body: `Hello,\n\n${body}\n\nKind regards,\n${name ?? "[Your name]"}` });
  const event = office.agenda(mailboxId, today).find((e) => e.caseId === caseId), stage = jobStage(facts);
  if (stage === "offer") {
    write("think", "Thank them, and ask for time", `Thank you very much for the offer. I'm glad to have it, and I would like to read it carefully. I will give you my answer${row.respond_by ? ` by ${longDate(row.respond_by)}` : " soon"}.`);
    write("accept", "Accept the offer", "Thank you very much for the offer. I am happy to accept it. Please let me know the next steps.", true);
    write("decline", "Say no, kindly", "Thank you very much for the offer and for your time. After thinking about it, I have decided not to accept. I wish you and the team all the best.", false, true);
  } else if (event) {
    const what = event.what.replace(/ \(check the date\)$/, ""), when = `on ${weekday(event.date)} ${longDate(event.date)}${event.time ? ` at ${event.time}` : ""}`;
    write("yes", "Yes, I confirm", `Thank you for your message. Yes, I confirm: ${what}, ${when}.`);
    write("move", "Ask for another time", `Thank you for your message. I'm sorry, but I can't make it ${when} (${what}). Could we find another time? Please send me one or two suggestions.`, true);
    write("no", "Say I can't come", `Thank you for your message. I'm sorry, but I can't make it ${when} (${what}). Please cancel my place.`, false, true);
  } else if (facts.category === "bill" && facts.amounts.length) {
    const due = facts.amounts.find((a) => a.kind === "amount_due") ?? facts.amounts[0]!;
    write("ask", "Ask what it's for", `I received your message about ${money(due)}. Before I pay, could you please tell me exactly what this amount is for?`, true);
    write("later", "Ask for more time", `I received your message about ${money(due)}. I can't pay the whole amount ${row.respond_by ? `by ${longDate(row.respond_by)}` : "at once"}. Could I pay it in two parts, or a little later?`, true);
  } else if (row.action || row.respond_by) {
    write("got", "Say I've got it", `Thank you for your message. I have received it and will take care of it${row.respond_by ? ` by ${longDate(row.respond_by)}` : ""}.`);
    write("later", "Ask for more time", `Thank you for your message. I need a little more time for this. Could you please give me one more week${row.respond_by ? ` after ${longDate(row.respond_by)}` : ""}?`, true);
  }
  return { ...base, options };
}
