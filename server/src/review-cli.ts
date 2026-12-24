import fs from "node:fs/promises";
import path from "node:path";
import { collectFromBox, improveDraft, mailboxDir } from "./agent/tasks.ts";
import { config } from "./config.ts";
import { Db } from "./db.ts";
import { PostOffice } from "./postoffice.ts";
import type { DraftRow } from "./types.ts";

/** The morning round, started by a Sprites automation: `npm run review`. */
const office = new PostOffice(new Db(path.join(config.dataDir, "postie.db")));

if (config.mode === "personal") {
  if (!office.mailbox("me")) office.createMailbox("me", false);
  const collected = await collectFromBox(office, "me").catch((error: unknown) => {
    console.error("Box inbox failed:", error instanceof Error ? error.message : error);
    return 0;
  });
  const drafts = office.review("me");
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
  const drafts = open.flatMap((m) => office.review(m.id));
  console.log(`${expired.length} demo mailboxes deleted, ${open.length} reviewed, ${drafts.length} follow-ups written.`);
}
