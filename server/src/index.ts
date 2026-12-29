import path from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { config } from "./config.ts";
import { listen } from "./connectors/agentmail.ts";
import { isConnected } from "./connectors/gateway.ts";
import { Db } from "./db.ts";
import { PostOffice } from "./postoffice.ts";

const office = new PostOffice(new Db(path.join(config.dataDir, "postie.db")));

serve({ fetch: createApp(office).fetch, port: config.port, hostname: "0.0.0.0" }, ({ port }) =>
  console.log(`Postie is open on http://localhost:${port} (${config.mode} mode)`));

// Every start makes sure AgentMail still knows where to call.
if (config.publicUrl) isConnected("agentmail").then(async (on) => { if (on) { await listen(config.publicUrl!); console.log("AgentMail will call when an email arrives."); } })
  .catch((error: Error) => console.error("Could not ask AgentMail to call:", error.message.slice(0, 200)));
