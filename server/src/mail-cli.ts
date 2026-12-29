import path from "node:path";
import { config } from "./config.ts";
import { Db } from "./db.ts";
import { Mail } from "./mail.ts";
import { PostOffice } from "./postoffice.ts";

/** Reads new email and nothing else: `npm run mail`. For the private Sprite, which AgentMail can't call. */
const office = new PostOffice(new Db(path.join(config.dataDir, "postie.db")));
console.log(`${await new Mail(office).check(0)} emails read.`);
