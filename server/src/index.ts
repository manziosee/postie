import path from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { config } from "./config.ts";
import { Db } from "./db.ts";
import { PostOffice } from "./postoffice.ts";

const office = new PostOffice(new Db(path.join(config.dataDir, "postie.db")));

serve({ fetch: createApp(office).fetch, port: config.port, hostname: "0.0.0.0" }, ({ port }) =>
  console.log(`Postie is open on http://localhost:${port} (${config.mode} mode)`));
