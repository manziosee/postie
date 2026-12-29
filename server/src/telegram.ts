import { randomBytes } from "node:crypto";
import { sniff, takeIn, takeInText } from "./agent/tasks.ts";
import { config } from "./config.ts";
import { realToday } from "./dates.ts";
import { isConnected } from "./connectors/gateway.ts";
import * as telegram from "./connectors/telegram.ts";
import { opensAccount } from "./mail.ts";
import type { PostOffice } from "./postoffice.ts";

interface Chat { mailbox_id: string; chat_id: string | null; code: string }
const HELP = "Hello! I'm Postie. Forward me a message, or send a photo or PDF of a letter, and I'll explain it.";

/** Postie as a contact: people forward messages and photos to it. A chat belongs to nobody until it brings a code from the website. */
export class Telegram {
  constructor(private readonly office: PostOffice) {}
  private get db() { return this.office.db; }

  async status(mailboxId: string) {
    const name = (await isConnected("telegram")) && config.publicUrl ? await telegram.username().catch(() => null) : null;
    const chat = this.db.get<Chat>("SELECT * FROM chats WHERE mailbox_id = ?", mailboxId);
    return { available: Boolean(name), linked: Boolean(chat?.chat_id), link: name && chat && !chat.chat_id ? `https://t.me/${name}?start=${chat.code}` : null, chat: name && chat?.chat_id ? `https://t.me/${name}` : null };
  }
  start(mailboxId: string) { this.db.run("INSERT OR REPLACE INTO chats (mailbox_id, chat_id, code) VALUES (?, NULL, ?)", mailboxId, randomBytes(16).toString("hex")); }
  stop(mailboxId: string) { this.db.run("DELETE FROM chats WHERE mailbox_id = ?", mailboxId); }

  async handle({ update_id, message: m }: telegram.Update) {
    if (!m || m.chat.type !== "private") return;
    const chatId = String(m.chat.id), words = (m.text ?? m.caption ?? "").slice(0, 9000), code = /^\/start ([0-9a-f]{32})$/.exec(words)?.[1];
    if (code) {
      const waiting = this.db.get<Chat>("SELECT * FROM chats WHERE code = ? AND chat_id IS NULL", code);
      if (waiting) {
        this.db.run("DELETE FROM chats WHERE chat_id = ?", chatId);
        this.db.run("UPDATE chats SET chat_id = ? WHERE mailbox_id = ?", chatId, waiting.mailbox_id);
      }
      return telegram.send(chatId, waiting ? `You're connected. ${HELP}` : "That link has been used already. Please make a new one in Postie, under Connect.");
    }
    const box = this.db.get<Chat>("SELECT * FROM chats WHERE chat_id = ?", chatId)?.mailbox_id;
    if (!box) return telegram.send(chatId, "I don't know this chat yet. Open Postie on the web, go to Connect, and press the Telegram button there.");
    if (words.startsWith("/")) return telegram.send(chatId, HELP);
    const id = `telegram:${update_id}`, file = m.document ?? m.photo?.filter((p) => (p.file_size ?? 0) <= config.maxUploadBytes).at(-1);
    if (!file && !words.trim()) return telegram.send(chatId, "I can read messages, photos and PDFs. Please send one of those.");
    if (!file && opensAccount("", words)) return telegram.send(chatId, "That looks like a login code, so I didn't read or keep it.");
    // It shares the daily allowance with email. The row also stops a repeated delivery from being read twice.
    const since = Date.parse(`${realToday()}T00:00:00`), used = this.db.get<{ mine: number; all: number }>("SELECT count(CASE WHEN mailbox_id = ? THEN 1 END) AS mine, count(*) AS 'all' FROM mail WHERE tries > 0 AND seen_at >= ?", box, since)!;
    if (used.mine >= config.emailsPerPerson || used.all >= config.emailsPerDay) return telegram.send(chatId, "I've read all I can today. Please send this again tomorrow.");
    const today = realToday();
    if (!this.db.run("INSERT OR IGNORE INTO mail (id, mailbox_id, status, seen_at, on_date, sender, subject, tries) VALUES (?, ?, 'reading', ?, ?, 'Telegram', ?, 1)", id, box, Date.now(), today, file ? "A photo or PDF" : words.slice(0, 60)).changes) return;
    try {
      let caseId: string;
      if (file) {
        const bytes = await telegram.download(file.file_id, config.maxUploadBytes), mime = sniff(bytes);
        if (!mime) { this.done(id, "set_aside", null, "Not a photo or PDF"); return telegram.send(chatId, "I can only open photos and PDFs."); }
        ({ caseId } = await takeIn(this.office, box, [{ bytes, mime }], "telegram", id));
      } else ({ caseId } = (await takeInText(this.office, box, words, { externalId: id })) as { caseId: string });
      this.done(id, "read", caseId, null);
      const letter = this.office.lettersOf(caseId).findLast((l) => l.direction === "in")!, row = this.office.caseRow(caseId);
      const doubt = row.is_scam ? "⚠️ This looks like a scam. Don't pay and don't reply.\n\n" : "";
      return telegram.send(chatId, `${doubt}${letter.title}\n\n${letter.explanation}${row.action ? `\n\nWhat to do: ${row.action}` : ""}${config.publicUrl ? `\n\n${config.publicUrl}/#/case/${caseId}` : ""}`);
    } catch (error) {
      console.error("A Telegram message could not be read:", error instanceof Error ? error.message.slice(0, 200) : error);
      this.done(id, "failed", null, "Postie could not read this one");
      return telegram.send(chatId, "I couldn't read that just now. Please try again in a few minutes.");
    }
  }
  private done(id: string, status: string, caseId: string | null, reason: string | null) { this.db.run("UPDATE mail SET status = ?, case_id = ?, reason = ? WHERE id = ?", status, caseId, reason, id); }
}
