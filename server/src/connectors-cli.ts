import { keysOnThisMachine } from "./config.ts";
import { config } from "./config.ts";
import { testConnections } from "./connectors/live-test.ts";
import { connection, PROVIDERS } from "./connectors/gateway.ts";

for (const provider of PROVIDERS) {
  const c = await connection(provider);
  console.log(`\n${provider}: ${c.status}`);
  if (c.baseUrl) console.log(`  gateway: ${c.baseUrl}`);
  if (c.usage) console.log(`  example:\n${c.usage.replace(/^/gm, "    ")}`);
  if (c.status !== "connected" && c.nextStep) console.log(`  next: ${c.nextStep}`);
}
if (process.argv.includes("--test")) {
  console.log("\nLive test: one small billed request or more to each connected service");
  config.visitorAi = true; // the test letter is invented
  if (!(await testConnections())) process.exitCode = 1;
}
const keys = keysOnThisMachine();
console.log(`\nPartner keys on this machine: ${keys.length ? keys.join(", ") : "none"}`);
