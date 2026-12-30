import fs from "node:fs/promises";
import path from "node:path";
import { collectFromBox, improveDraft, mailboxDir } from "./agent/tasks.ts";
import { config } from "./config.ts";
import { realToday } from "./dates.ts";
import { Db } from "./db.ts";
import { PostOffice } from "./postoffice.ts";
import { Alerts } from "./alerts.ts";
import { Mail } from "./mail.ts";
import type { DraftRow, RoundKind } from "./types.ts";

/** The morning round, started by a Sprites automation: `npm run review`. */
// The automation set up by scripts/deploy-sprite.sh says who it is, so the diary never claims a hand-run round.
const kind: RoundKind = process.env.POSTIE_ROUND === "automation" ? "automation" : "manual";
const office = new PostOffice(new Db(path.join(config.dataDir, "postie.db"))), mail = new Mail(office);
const emails = await mail.check(0).catch((error: unknown) => { console.error("Email failed:", error instanceof Error ? error.message : error); return 0; });

if (config.mode === "personal") {
  if (!office.mailbox("me")) office.createMailbox("me", false);
  let note: string | null = null;
  const collected = await collectFromBox(office, "me").catch((error: unknown) => {
    console.error("Box inbox failed:", error instanceof Error ? error.message : error);
    note = "The Box inbox could not be reached.";
    return 0;
  });
  const drafts = office.review("me", { kind, collected: collected + emails, note });
  for (const id of drafts) {
    const draft = office.db.get<DraftRow>("SELECT * FROM drafts WHERE id = ?", id);
    if (draft) await improveDraft(office, draft);
  }
  console.log(`${office.today("me")}: ${collected} new from Box, ${drafts.length} follow-ups written.`);
} else {
  const expired = office.expiredMailboxes(config.demoLifetimeHours);
  for (const id of expired) {
    office.deleteMailbox(id);
    await fs.rm(mailboxDir(id), { recursive: true, force: true });
  }
  const open = office.db.all<{ id: string }>("SELECT id FROM mailboxes");
  const drafts = open.flatMap((m) => office.review(m.id, { kind }));
  office.recordRound({ mailbox_id: null, kind, on_date: realToday(), checked: open.length, collected: 0, follow_ups: drafts.length, note: null });
  console.log(`${expired.length} demo mailboxes deleted, ${open.length} reviewed, ${drafts.length} follow-ups written.`);
}
// Never for a round started by hand, so testing can't write to anyone.
if (kind === "automation") console.log(`${await mail.remind()} reminders and ${await new Alerts(office).morning()} alerts sent.`);
