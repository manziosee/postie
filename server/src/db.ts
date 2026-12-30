import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS mailboxes (
  id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, day_offset INTEGER NOT NULL DEFAULT 0,
  uploads INTEGER NOT NULL DEFAULT 0, last_review TEXT
);
CREATE TABLE IF NOT EXISTS cases (
  id TEXT PRIMARY KEY, mailbox_id TEXT NOT NULL REFERENCES mailboxes(id) ON DELETE CASCADE,
  title TEXT NOT NULL, sender TEXT NOT NULL, reference TEXT, solved_at TEXT, is_scam INTEGER NOT NULL DEFAULT 0,
  respond_by TEXT, action TEXT, reply_expected_by TEXT, created_on TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS letters (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT UNIQUE NOT NULL,
  mailbox_id TEXT NOT NULL REFERENCES mailboxes(id) ON DELETE CASCADE,
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  direction TEXT NOT NULL, letter_date TEXT NOT NULL, received_on TEXT NOT NULL,
  title TEXT NOT NULL, explanation TEXT NOT NULL, body TEXT NOT NULL, facts TEXT, source TEXT NOT NULL,
  file_name TEXT, mime TEXT, suggested_case_id TEXT, external_id TEXT
);
CREATE TABLE IF NOT EXISTS drafts (
  id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, body TEXT NOT NULL, reason TEXT NOT NULL, status TEXT NOT NULL, created_on TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS conflicts (
  id TEXT PRIMARY KEY, case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE, label TEXT NOT NULL,
  earlier_letter TEXT NOT NULL REFERENCES letters(id) ON DELETE CASCADE, earlier_quote TEXT NOT NULL, earlier_value TEXT NOT NULL,
  later_letter TEXT NOT NULL REFERENCES letters(id) ON DELETE CASCADE, later_quote TEXT NOT NULL, later_value TEXT NOT NULL,
  settled_by TEXT
);
CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, mailbox_id TEXT NOT NULL REFERENCES mailboxes(id) ON DELETE CASCADE,
  case_id TEXT REFERENCES cases(id) ON DELETE CASCADE, on_date TEXT NOT NULL, text TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS letter_pages (
  letter_id TEXT NOT NULL REFERENCES letters(id) ON DELETE CASCADE, n INTEGER NOT NULL, mime TEXT NOT NULL, PRIMARY KEY (letter_id, n)
);
CREATE TABLE IF NOT EXISTS translations (
  letter_id TEXT NOT NULL REFERENCES letters(id) ON DELETE CASCADE, language TEXT NOT NULL,
  explanation TEXT NOT NULL, next_step TEXT, PRIMARY KEY (letter_id, language)
);
-- One row for each morning round. Without a mailbox, it is the round for the whole demo and "checked" counts mailboxes.
CREATE TABLE IF NOT EXISTS rounds (
  seq INTEGER PRIMARY KEY AUTOINCREMENT, mailbox_id TEXT REFERENCES mailboxes(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, on_date TEXT NOT NULL, at_time TEXT, checked INTEGER NOT NULL, collected INTEGER NOT NULL DEFAULT 0,
  follow_ups INTEGER NOT NULL, note TEXT
);
-- People with their own post office. Deleting the mailbox deletes the account.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, role TEXT NOT NULL, password TEXT NOT NULL,
  mailbox_id TEXT UNIQUE NOT NULL REFERENCES mailboxes(id) ON DELETE CASCADE, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS shares (
  token TEXT PRIMARY KEY, case_id TEXT UNIQUE NOT NULL REFERENCES cases(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
);
-- Email addresses that forward to Postie. Each counts only once its owner has written from it with the code.
CREATE TABLE IF NOT EXISTS mail_links (
  mailbox_id TEXT NOT NULL REFERENCES mailboxes(id) ON DELETE CASCADE, email TEXT NOT NULL, code TEXT NOT NULL,
  verified_at INTEGER, reminders INTEGER NOT NULL DEFAULT 0, reminded_on TEXT, gmail_code TEXT, PRIMARY KEY (mailbox_id, email)
);
-- Notices someone has read, so they stay read on every device.
CREATE TABLE IF NOT EXISTS notices_read (
  mailbox_id TEXT NOT NULL REFERENCES mailboxes(id) ON DELETE CASCADE, id TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (mailbox_id, id)
);
-- A link that sets a new password, once and for one hour. Only its digest is kept.
CREATE TABLE IF NOT EXISTS resets (
  token TEXT PRIMARY KEY, user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
);
-- What someone has already found for a case, such as a photo or an ID.
CREATE TABLE IF NOT EXISTS ticks (
  case_id TEXT NOT NULL REFERENCES cases(id) ON DELETE CASCADE, item TEXT NOT NULL, PRIMARY KEY (case_id, item)
);
-- Browsers that asked for alerts, and Postie's own keys for signing them.
CREATE TABLE IF NOT EXISTS push_subs (
  endpoint TEXT PRIMARY KEY, mailbox_id TEXT NOT NULL REFERENCES mailboxes(id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL, auth TEXT NOT NULL, sent_on TEXT, created_at INTEGER NOT NULL
);
-- The picture someone chose for their post office.
CREATE TABLE IF NOT EXISTS avatars (
  mailbox_id TEXT PRIMARY KEY REFERENCES mailboxes(id) ON DELETE CASCADE, name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS kept (name TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS chats (
  mailbox_id TEXT PRIMARY KEY REFERENCES mailboxes(id) ON DELETE CASCADE, chat_id TEXT UNIQUE, code TEXT NOT NULL
);
-- Every message seen, so none is read twice. The text is kept only until it has been read.
CREATE TABLE IF NOT EXISTS mail (
  id TEXT PRIMARY KEY, mailbox_id TEXT REFERENCES mailboxes(id) ON DELETE CASCADE, status TEXT NOT NULL, seen_at INTEGER NOT NULL,
  on_date TEXT, sender TEXT, subject TEXT, body TEXT, reason TEXT, case_id TEXT, tries INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS mail_mailbox ON mail(mailbox_id, status);
CREATE INDEX IF NOT EXISTS rounds_mailbox ON rounds(mailbox_id);
CREATE INDEX IF NOT EXISTS cases_mailbox ON cases(mailbox_id);
CREATE INDEX IF NOT EXISTS letters_case ON letters(case_id);
CREATE UNIQUE INDEX IF NOT EXISTS letters_external ON letters(mailbox_id, external_id) WHERE external_id IS NOT NULL;
`;

export class Db {
  readonly raw: DatabaseSync;

  constructor(file: string) {
    if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
    this.raw = new DatabaseSync(file);
    this.raw.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA secure_delete = ON;");
    this.raw.exec(SCHEMA);
    this.allowSeveralAddresses();
  }

  /** Before December 30 a mailbox had one address, and its table allowed no second one. */
  private allowSeveralAddresses() {
    const old = () => this.raw.prepare("SELECT 1 FROM pragma_table_info('mail_links') WHERE name = 'email' AND pk = 0").get();
    if (!old()) return;
    this.tx(() => {
      if (!old()) return; // the morning round, another program, was first
      const { sql } = this.raw.prepare("SELECT sql FROM sqlite_master WHERE name = 'mail_links'").get() as { sql: string };
      this.raw.exec("ALTER TABLE mail_links RENAME TO mail_links_old");
      this.raw.exec(sql.replace("mailbox_id TEXT PRIMARY KEY", "mailbox_id TEXT NOT NULL").replace(/\)\s*$/, ", PRIMARY KEY (mailbox_id, email))"));
      this.raw.exec("INSERT INTO mail_links SELECT * FROM mail_links_old; DROP TABLE mail_links_old;");
    });
  }

  all<T>(sql: string, ...args: SQLInputValue[]) {
    return this.raw.prepare(sql).all(...args) as T[];
  }

  get<T>(sql: string, ...args: SQLInputValue[]) {
    return this.raw.prepare(sql).get(...args) as T | undefined;
  }

  run(sql: string, ...args: SQLInputValue[]) {
    return this.raw.prepare(sql).run(...args);
  }

  /** Synchronous transaction. Do not await inside it. */
  tx<T>(work: () => T): T {
    this.raw.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.raw.exec("COMMIT");
      return result;
    } catch (error) {
      this.raw.exec("ROLLBACK");
      throw error;
    }
  }
}
