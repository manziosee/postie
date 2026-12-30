import { dayAndMonth, daysBetween } from "./dates.ts";
import { insights } from "./insights.ts";
import { money } from "./logic.ts";
import type { PostOffice } from "./postoffice.ts";
import type { Facts, LetterRow } from "./types.ts";

/**
 * A conversation about someone's mail. What to follow up, what came in, dates and money are answered by our own code,
 * so the talk is quick, free and never invents anything. Only a real question about a letter goes to the reader.
 */

/** Where the talk is. The page sends it back with every message, and each id is checked again. */
export interface ChatState { at: string | null; queue: string[]; ask: "read" | "full" | null }
export interface Card { title: string; text: string; href: string }
export interface Said { say: string; cards: Card[]; state: ChatState; chips: string[]; open?: string }
type Asked = { answer: string; sources: { caseId: string; letterId: string; title: string; date: string; quote: string }[] };
export interface Turn { who: "you" | "postie"; text: string }

const FRESH: ChatState = { at: null, queue: [], ask: null };
const IDEAS = ["What needs me today?", "Read my new mail", "What do I owe?"];
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const joined = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0] ?? "");
const stop = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
const facts = (l: LetterRow) => (l.facts ? (JSON.parse(l.facts) as Facts) : null);

const YES = /^(yes|yeah|yep|yup|sure|ok|okay|please|go ahead|go on|read it|do it|of course|oui|s[ií]|sim|ya|ndiyo|yego)\b/;
const NO = /^(no|nope|nah|not now|not yet|later|don'?t|skip|next|non|n[aã]o|tidak|hapana|oya)\b/;
const COMMON = new Set("a about again all aloud an and any can could do email emails for from full give have hear i in is it latest last letter letters listen mail mails me message messages my new newest of on open out please postie read recent say see show tell that the them this to want what which will with would you".split(" "));
const wordsOf = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/[\p{L}\p{N}]+/gu) ?? [];

/** The words of an email, without the lines and web addresses nobody wants to listen to. */
export function readable(body: string, most = 1_900): { text: string; cut: boolean } {
  const text = body.split("\n").filter((l) => !/^[>\s*]*(from|to|cc|subject|date|sent|reply-to)\s*:/i.test(l) && !/^[-\s]*(forwarded|original) message/i.test(l)).join("\n")
    .replace(/<?https?:\/\/[^\s>]+>?/g, "").replace(/[*_=\-#|]{3,}/g, " ").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  if (text.length <= most) return { text, cut: false };
  const part = text.slice(0, most);
  return { text: part.slice(0, Math.max(part.lastIndexOf(". ") + 1, part.lastIndexOf("\n"), most - 300)).trim(), cut: true };
}

export class Chat {
  constructor(private readonly office: PostOffice, private readonly box: string, private readonly name: string | null, private readonly hour: number, private readonly askReader: (question: string, talk: string) => Promise<Asked>) {}

  private received() {
    return this.office.db.all<LetterRow>("SELECT * FROM letters WHERE mailbox_id = ? AND direction = 'in' ORDER BY received_on DESC, seq DESC LIMIT 200", this.box);
  }
  private find(id: string | null) {
    return id ? this.office.db.get<LetterRow>("SELECT * FROM letters WHERE id = ? AND mailbox_id = ? AND direction = 'in'", id, this.box) : undefined;
  }
  private sender(l: LetterRow) { return this.office.caseRow(l.case_id).sender; }
  private card(l: LetterRow): Card { return { title: l.title, text: `${this.sender(l)}, ${dayAndMonth(l.letter_date)}`, href: `#/case/${l.case_id}` }; }
  private newest(caseId: string) { return this.received().find((l) => l.case_id === caseId); }

  /** Names the next letter and asks before reading it. */
  private offer(lead: string, letters: LetterRow[], cards = letters.slice(0, 4).map((l) => this.card(l))): Said {
    const [first, ...rest] = letters;
    if (!first) return { say: lead, cards, state: FRESH, chips: IDEAS };
    return { say: `${lead} Shall I read ${lead.includes("First, ") ? "you the first one" : lead.includes(first.title) ? "it to you" : `“${first.title}” from ${this.sender(first)} to you`}?`, cards, state: { at: first.id, queue: rest.slice(0, 20).map((l) => l.id), ask: "read" }, chips: ["Yes, read it", ...(rest.length ? ["Next"] : []), "Not now"] };
  }
  private onward(lead: string, queue: string[]): Said {
    const left = queue.map((id) => this.find(id)).filter((l): l is LetterRow => Boolean(l)), [next, ...rest] = left;
    if (!next) return { say: `${lead} That's everything. What else would you like to know?`.trim(), cards: [], state: FRESH, chips: IDEAS };
    return { say: `${lead} Next is “${next.title}” from ${this.sender(next)}. Shall I read it to you?`.trim(), cards: [this.card(next)], state: { at: next.id, queue: rest.map((l) => l.id), ask: "read" }, chips: ["Yes, read it", ...(rest.length ? ["Next"] : []), "Not now"] };
  }

  /** The letter in short, with what to do. A likely scam is never read out in its own words. */
  private short(l: LetterRow, queue: string[]): Said {
    const row = this.office.caseRow(l.case_id), today = this.office.today(this.box), next = facts(l)?.next_step;
    const about = `${this.sender(l)} wrote on ${dayAndMonth(l.letter_date)}. ${stop(l.explanation)}`;
    if (row.is_scam) return this.withLead(`${about} Please don't pay, reply or press anything in it.`, l, queue);
    const newest = this.newest(l.case_id)?.id === l.id;
    const step = row.solved_at ? "This one is settled." : newest && row.action ? stop(`What to do: ${row.action}${row.respond_by && !row.action.includes(dayAndMonth(row.respond_by)) ? `, by ${dayAndMonth(row.respond_by)}` : ""}`) : newest && row.reply_expected_by ? `They should answer ${row.reply_expected_by < today ? "and are late: it was due" : "by"} ${dayAndMonth(row.reply_expected_by)}.` : next && !newest ? "A newer letter has come since." : "There's nothing you need to do.";
    return { say: `${about} ${step} Do you want to hear every word of it?`, cards: [this.card(l)], state: { at: l.id, queue, ask: "full" }, chips: ["Yes, every word", queue.length ? "Next" : "No, thanks", "Open it"] };
  }
  private withLead(lead: string, l: LetterRow, queue: string[]): Said {
    const on = this.onward(lead, queue);
    return { ...on, cards: [this.card(l), ...on.cards] };
  }
  private whole(l: LetterRow, queue: string[]): Said {
    const { text, cut } = readable(l.body);
    return this.withLead(`${stop(text || l.explanation)}${cut ? " It goes on. The rest is on the page." : ""}`, l, queue);
  }

  private followUps() {
    const today = this.office.today(this.box), cases = this.office.overview(this.box).cases;
    const mine = cases.filter((c) => c.state === "needs_you" || c.state === "overdue").sort((a, b) => (a.respondBy ?? "9").localeCompare(b.respondBy ?? "9"));
    const line = (c: (typeof mine)[number]) => {
      if (c.state === "overdue") return `${c.sender} is late with an answer about “${c.title}”${c.hasDraft ? ", and your reminder is ready to send" : ""}`;
      const left = c.respondBy ? daysBetween(today, c.respondBy) : null;
      return `“${c.title}” from ${c.sender}${c.action ? `: ${c.action[0]!.toLowerCase()}${c.action.slice(1).replace(/\.$/, "")}` : c.hasDraft ? ": a letter is ready to send" : ""}${left === null ? "" : left < 0 ? `. The date passed on ${dayAndMonth(c.respondBy!)}` : left === 0 ? ", today" : c.action?.includes(dayAndMonth(c.respondBy!)) ? "" : `, by ${dayAndMonth(c.respondBy!)}`}`;
    };
    return { cases: mine, say: mine.length ? `${plural(mine.length, "thing")} ${mine.length === 1 ? "needs" : "need"} you. ${mine.slice(0, 3).map((c, i) => stop(`${mine.length > 1 ? `${["First", "Second", "Third"][i]}, ` : ""}${line(c)}`)).join(" ")}${mine.length > 3 ? ` And ${mine.length - 3} more, which are on your dashboard.` : ""}` : "Nothing needs you right now." };
  }
  private letters(ids: string[]) { const all = this.received(); return ids.map((id) => all.find((l) => l.case_id === id)).filter((l): l is LetterRow => Boolean(l)); }
  private fresh() {
    const today = this.office.today(this.box);
    return this.received().filter((l) => daysBetween(l.received_on, today) <= 2);
  }
  private agenda() {
    const today = this.office.today(this.box), seen = new Set<string>();
    const near = this.office.agenda(this.box, today).filter((e) => daysBetween(today, e.date) <= 7 && !seen.has(e.what + e.date) && seen.add(e.what + e.date));
    const when = (date: string) => (date === today ? "today" : daysBetween(today, date) === 1 ? "tomorrow" : `on ${dayAndMonth(date)}`);
    return { near, say: near.length ? `Coming up: ${joined(near.slice(0, 4).map((e) => `${e.what} ${when(e.date)}${e.time ? ` at ${e.time}` : ""}`))}.` : "No meetings or appointments in the next seven days." };
  }

  /** The first words after logging in: what to follow up, what came in, and what's ahead. */
  greeting(): Said {
    const hello = `${this.hour < 12 ? "Good morning" : this.hour < 18 ? "Good afternoon" : "Good evening"}${this.name ? `, ${this.name}` : ""}!`, all = this.received();
    if (!all.length) {
      const tray = this.office.overview(this.box).tray.length;
      return { say: `${hello} I'm Postie. ${tray ? `${plural(tray, "sample envelope")} ${tray === 1 ? "is" : "are"} waiting for you. Open one, and we can talk about it.` : "There's no mail yet. Add a photo of a letter, paste a message or connect your email. Then I'll tell you here what needs you."}`, cards: [], state: FRESH, chips: tray ? ["What can you do?"] : ["How do I connect my email?", "What can you do?"] };
    }
    const todo = this.followUps(), fresh = this.fresh(), ahead = this.agenda(), now = insights(this.office, this.box), down = now.services.filter((s) => !s.ok);
    const say = [hello, todo.say, fresh.length ? `${plural(fresh.length, "new letter")} came in the last days, from ${joined([...new Set(fresh.map((l) => this.sender(l)))].slice(0, 3))}.` : "", ahead.near.length ? ahead.say : "", down.length ? `${joined(down.slice(0, 2).map((s) => s.name.replace(/^https?:\/\//, "").split("/")[0]!))} ${down.length === 1 ? "has" : "have"} a problem.` : ""].filter(Boolean).join(" ");
    const first = this.letters(todo.cases.map((c) => c.id)), queue = [...first, ...fresh.filter((l) => !first.includes(l))];
    return queue.length ? this.offer(say, queue) : { say: `${say} What would you like to know?`, cards: [], state: FRESH, chips: IDEAS };
  }

  /** Letters whose sender or title has the words someone said. */
  private named(said: string) {
    const words = wordsOf(said).filter((w) => w.length > 2 && !COMMON.has(w));
    if (!words.length) return [];
    const score = (l: LetterRow) => { const has = wordsOf(`${this.sender(l)} ${l.title}`); return words.filter((w) => has.some((h) => h.startsWith(w.slice(0, Math.max(4, w.length - 1))) || (h.length > 3 && w.startsWith(h)))).length; };
    const found = this.received().map((l) => ({ l, n: score(l) })), best = Math.max(0, ...found.map((x) => x.n));
    return best ? found.filter((x) => x.n === best).map((x) => x.l) : [];
  }

  async reply(said: string, state: ChatState, before: Turn[]): Promise<Said> {
    const words = said.toLowerCase().replace(/[“”"!,]/g, "").trim(), brief = words.split(/\s+/).length <= 6, at = this.find(state.at);
    if (!words) return this.greeting();
    if (at && /\b(open|show) (it|this|that|the page)\b/.test(words)) return { say: "Here it is.", cards: [this.card(at)], state: { ...state, ask: null }, chips: ["Read it to me", ...IDEAS.slice(0, 2)], open: `#/case/${at.case_id}` };
    if (at && /\b(again|repeat)\b/.test(words) && brief) return this.short(at, state.queue);
    if (at && brief && (/\bevery word\b|\bword for word\b|\b(whole|full|entire)\b/.test(words)) && !NO.test(words)) return this.office.caseRow(at.case_id).is_scam ? this.short(at, state.queue) : this.whole(at, state.queue);
    if (at && state.ask && brief && NO.test(words)) return /^(next|skip)/.test(words) || state.ask === "full" ? this.onward("", state.queue) : { say: "All right. I'm here when you want it.", cards: [], state: FRESH, chips: IDEAS };
    if (at && brief && (state.ask ? YES.test(words) : false)) return state.ask === "full" ? this.whole(at, state.queue) : this.short(at, state.queue);
    if (at && brief && /^(read|hear) (it|this|that)\b/.test(words)) return this.short(at, state.queue);
    if (brief && /^(thanks?|thank you|merci|gracias|obrigad[oa]|terima kasih|asante|murakoze)\b/.test(words)) return { say: "You're welcome. Anything else?", cards: [], state: FRESH, chips: IDEAS };
    if (brief && /^(bye|goodbye|good night|that'?s all|stop|nothing|no|not now)\b/.test(words)) return { say: "Good. I'll keep watching your mail.", cards: [], state: FRESH, chips: [] };
    if (brief && /^(hi|hello|hey|good (morning|afternoon|evening)|bonjour|hola|ol[aá]|halo|muraho|habari)\b/.test(words)) return this.greeting();
    if (/\bwhat can (you|i)\b|\bhelp me\b$|\bhow do(es)? (this|it|you) work/.test(words)) return { say: "Ask me what needs you, what came in, what you owe, or what's coming up. Name a sender, and I'll read you their letter. You can also ask anything about what your letters say. I never send or pay.", cards: [], state: FRESH, chips: IDEAS };
    if (/\bconnect\b.*\b(e-?mail|gmail|outlook)\b/.test(words)) return { say: "Open the Connect email page and choose how you want to send things to me. Forwarding one email is the easiest way. You can add up to five addresses.", cards: [{ title: "Connect email", text: "Three ways, step by step", href: "#/connect" }], state: FRESH, chips: IDEAS };
    if (/\b(needs? me|follow.?ups?|to.?do|should i do|must i do|waiting for me|urgent|anything (new|due|for me)|what'?s (up|new|happening)|summary)\b/.test(words)) {
      const todo = this.followUps(); return this.offer(todo.say, this.letters(todo.cases.map((c) => c.id)));
    }
    if (/\b(who|anyone|anybody|they)\b.*\b(owes? me|late|answer(ed)?|repl(y|ied))\b|\bwaiting for (them|an answer|a reply)\b/.test(words)) {
      const wait = this.office.overview(this.box).cases.filter((c) => c.state === "waiting" || c.state === "overdue");
      return { say: wait.length ? `${plural(wait.length, "answer")} ${wait.length === 1 ? "is" : "are"} still to come: ${joined(wait.slice(0, 4).map((c) => `${c.sender}, ${c.state === "overdue" ? "late since" : "due"} ${dayAndMonth(c.replyExpectedBy!)}`))}.` : "Nobody owes you an answer.", cards: wait.slice(0, 4).map((c) => ({ title: c.title, text: c.sender, href: `#/case/${c.id}` })), state: FRESH, chips: IDEAS };
    }
    if (/\b(what|how much) do i owe\b|\bmy (bills?|money|payments?|subscriptions?)\b|\bany(thing)? (bills?|to pay)\b/.test(words)) {
      const { owe, renewals, totals } = insights(this.office, this.box).money;
      return { say: [owe.length ? `You have ${joined(totals.owe.map(money))} to pay: ${joined(owe.slice(0, 4).map((o) => `${money(o)} to ${o.sender}${o.date ? ` by ${dayAndMonth(o.date)}` : ""}`))}.` : "I know of no open bills.", renewals[0] ? `${renewals[0].what} renews on ${dayAndMonth(renewals[0].date)}.` : ""].filter(Boolean).join(" "), cards: owe.slice(0, 4).map((o) => ({ title: o.title, text: `${money(o)}, ${o.sender}`, href: `#/case/${o.caseId}` })), state: FRESH, chips: ["What needs me today?", "Read my new mail"] };
    }
    if (/\b(my|any|next|what|which)\b.*\b(meetings?|appointments?|calendar|agenda|bookings?)\b|\bwhat('?s| is)? (on|coming up|happening)?\s*(today|tomorrow|this week)\b|\bcoming up\b/.test(words)) {
      const { say, near } = this.agenda(); return { say, cards: near.slice(0, 4).map((e) => ({ title: e.what, text: [dayAndMonth(e.date), e.time].filter(Boolean).join(" at "), href: `#/case/${e.caseId}` })), state: FRESH, chips: IDEAS };
    }
    if (/\b(services?|websites?|builds?|servers?)\b.*\b(down|up|working|ok|okay|broken|fail\w*)\b|\bis (anything|something|everything) (down|broken|working)\b/.test(words)) {
      const all = insights(this.office, this.box).services, down = all.filter((s) => !s.ok);
      return { say: !all.length ? "I haven't had any alerts about websites or builds yet." : down.length ? `${plural(down.length, "problem")}: ${joined(down.slice(0, 4).map((s) => s.name))}.` : `All ${all.length} are working, as far as their emails say.`, cards: down.slice(0, 4).map((s) => ({ title: s.name, text: s.note, href: `#/case/${s.caseId}` })), state: FRESH, chips: IDEAS };
    }
    if (/\bmy (jobs?|applications?|interviews?)\b|\bany (job|offers?|interviews?)\b/.test(words)) {
      const jobs = insights(this.office, this.box).jobs;
      return { say: jobs.length ? `${joined(jobs.slice(0, 5).map((j) => ({ offer: `${j.company} made you an offer`, interview: `${j.company} wants to meet you`, applied: `${j.company} has your application`, rejected: `${j.company} said no` })[j.stage]))}.` : "I haven't seen any job emails yet.", cards: jobs.slice(0, 4).map((j) => ({ title: j.company, text: j.title, href: `#/case/${j.caseId}` })), state: FRESH, chips: IDEAS };
    }
    // "Read me the email from the clinic", "show my latest letter"
    if (/\b(read|show|open|find|hear|see|bring|check)\b/.test(words) && (/\b(e-?mails?|letters?|messages?|mail|inbox|bill|one|it)\b/.test(words) || brief) || /\b(new|latest|last|newest|unread) (e-?mails?|letters?|messages?|mail)\b|\bdid (i get|anything|anyone)\b/.test(words)) {
      const found = this.named(words);
      if (found.length) return this.offer(found.length === 1 ? `I found “${found[0]!.title}” from ${this.sender(found[0]!)}, ${dayAndMonth(found[0]!.letter_date)}.` : `I found ${found.length}. The newest is “${found[0]!.title}” from ${this.sender(found[0]!)}, ${dayAndMonth(found[0]!.letter_date)}.`, found);
      const unknown = wordsOf(words).some((w) => w.length > 2 && !COMMON.has(w)), all = this.received(), fresh = this.fresh();
      if (!unknown || !brief) {
        if (!all.length) return { say: "There's no mail yet.", cards: [], state: FRESH, chips: ["How do I connect my email?"] };
        const list = fresh.length ? fresh : all.slice(0, 5);
        return this.offer(`${fresh.length ? `${plural(fresh.length, "letter")} came in the last days.` : "Nothing new in the last days."} The newest is “${list[0]!.title}” from ${this.sender(list[0]!)}.`, list);
      }
      if (/\bfrom\b/.test(words)) return { say: "I couldn't find a letter from them. Try the name as it's written on the letter.", cards: all.slice(0, 3).map((l) => this.card(l)), state: FRESH, chips: IDEAS };
    }

    const talk = before.slice(-6).map((t) => `${t.who === "you" ? "Reader" : "Postie"}: ${t.text.slice(0, 400)}`).join("\n");
    const { answer, sources } = await this.askReader(said, talk);
    const first = this.find(sources[0]?.letterId ?? null);
    return { say: first ? `${stop(answer)} Shall I read you that letter?` : answer, cards: sources.slice(0, 3).map((s) => ({ title: `“${s.quote}”`, text: `${s.title}, ${dayAndMonth(s.date)}`, href: `#/case/${s.caseId}` })), state: first ? { at: first.id, queue: [], ask: "read" } : FRESH, chips: first ? ["Yes, read it", "Not now"] : IDEAS };
  }
}

/** Trusts nothing the page sends back. */
export function cleanState(given: unknown): ChatState {
  const s = (given ?? {}) as Partial<ChatState>, id = (x: unknown): x is string => typeof x === "string" && x.length < 80;
  return { at: id(s.at) ? s.at : null, queue: Array.isArray(s.queue) ? s.queue.filter(id).slice(0, 20) : [], ask: s.ask === "read" || s.ask === "full" ? s.ask : null };
}
export const cleanTurns = (given: unknown): Turn[] =>
  (Array.isArray(given) ? given.slice(-6) : []).flatMap((t: Partial<Turn>) => (typeof t?.text === "string" && (t.who === "you" || t.who === "postie") ? [{ who: t.who, text: t.text.slice(0, 400) }] : []));
