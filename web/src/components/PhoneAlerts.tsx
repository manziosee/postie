import { BellRing } from "lucide-react";
import { useEffect, useState } from "react";
import { send } from "../api.ts";
import { alertsOn, canAlert, needsHomeScreen, startAlerts, stopAlerts } from "../alerts.ts";
import { Switch } from "../pages/Account.tsx";
import { Problem } from "./ui.tsx";

export function PhoneAlerts() {
  const [on, setOn] = useState(false), [busy, setBusy] = useState(false), [note, setNote] = useState<string | null>(null), [error, setError] = useState<string | null>(null);
  useEffect(() => { void alertsOn().then(setOn, () => {}); }, []);
  const run = async (work: () => Promise<unknown>) => { setBusy(true); setError(null); setNote(null); try { await work(); } catch (e) { setError((e as Error).message); } finally { setOn(await alertsOn().catch(() => false)); setBusy(false); } };
  const test = () => run(async () => { const { sent } = await send<{ sent: number }>("/api/alerts/test"); setNote(sent ? "Sent. It should appear in a few seconds." : "It couldn't be delivered. Turn alerts off and on again."); });
  return (
    <section className="card grid gap-3" id="alerts"><h2 className="flex items-center gap-2.5"><BellRing size={20} aria-hidden="true" />Alerts on this device</h2>
      {needsHomeScreen() ? <p className="text-soft">On an iPhone or iPad, first add Postie to your Home Screen: press Share, then Add to Home Screen. Open it from there and come back to this page.</p>
        : !canAlert() ? <p className="text-soft">This browser can't show alerts. Try Chrome, Edge, Firefox or Safari.</p>
        : <><Switch on={on} disabled={busy} label="Tell me when something is due or late" hint="In the morning, even when Postie is closed. Never more than one a day." onChange={(next) => void run(next ? startAlerts : stopAlerts)} />
          <p className="text-[0.875rem] text-soft">The alert says how many things wait, not which ones. So nobody can read your mail from a locked screen.</p>
          {on && <button type="button" className="btn btn-line justify-self-start" disabled={busy} onClick={() => void test()}>Send a test</button>}</>}
      {note && <p role="status" className="font-medium">{note}</p>}<Problem>{error}</Problem>
    </section>
  );
}
