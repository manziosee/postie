import { Check, Copy, Download, ExternalLink, RefreshCw } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { Role } from "../api.ts";

export function CopyText({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="btn btn-line" onClick={() => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 2000); }, () => {})}>{done ? <Check size={17} /> : <Copy size={17} />}{done ? "Copied" : label}</button>;
}
export const save = (name: string, type: string, text: string) => { const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
export const contact = (address: string) => `BEGIN:VCARD\r\nVERSION:3.0\r\nN:Postie;;;;\r\nFN:Postie\r\nEMAIL;TYPE=INTERNET:${address}\r\nNOTE:Forward a confusing email here and Postie explains it.\r\nEND:VCARD\r\n`;

const ALWAYS = `invoice invoices receipt bill payment refund booking reservation itinerary appointment meeting standup "stand-up" interview invitation rescheduled deadline overdue filename:ics "job offer" "offer letter" "your application" recruiter hiring shortlisted freelance collaboration "weekly summary" "weekly report" "monthly report"`;
const ALSO: Record<Role, string> = {
  everyday: `delivery renewal insurance school clinic`,
  developer: `from:notifications@github.com from:uptimerobot.com "is down" "build failed" "deploy failed" "review requested" incident outage "security alert" allowance quota expires "page views"`,
  manager: `approval blocked milestone sprint "action required"`,
  founder: `contract investor "board meeting" signature proposal payroll "page views"`,
};
/** A Gmail search that finds what Postie should see, but never codes and links that open an account. */
export const filterFor = (role: Role) => `{${ALWAYS} ${ALSO[role]}} -"verification code" -"security code" -"login code" -"code expires" -"one-time" -"reset your password"`;

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/'/g, "&apos;").replace(/"/g, "&quot;");
/** The same filter in the file format that Gmail exports and imports. */
export const filterFile = (role: Role, to: string) => `<?xml version='1.0' encoding='UTF-8'?>
<feed xmlns='http://www.w3.org/2005/Atom' xmlns:apps='http://schemas.google.com/apps/2006'>
  <title>Mail Filters</title>
  <entry>
    <category term='filter'></category>
    <title>Mail Filter</title>
    <content></content>
    <apps:property name='hasTheWord' value='${xml(filterFor(role))}'/>
    <apps:property name='forwardTo' value='${xml(to)}'/>
  </entry>
</feed>
`;

/** A simple drawing of Gmail's page, with a ring around the thing to press. */
const Gmail = ({ tab, children }: { tab: string; children: ReactNode }) => (
  <div aria-hidden="true" className="overflow-hidden rounded-xl border border-line bg-white text-[0.8125rem] shadow-sm"><div className="flex items-center gap-1.5 bg-ice px-3 py-2"><i className="size-2.5 rounded-full bg-[#e8a598]" /><i className="size-2.5 rounded-full bg-[#ecd08a]" /><i className="size-2.5 rounded-full bg-[#9fd1b5]" /><span className="ml-2 truncate text-soft">Gmail, Settings</span></div>
    <div className="flex gap-4 overflow-hidden whitespace-nowrap border-b border-line px-3.5 pt-2.5 text-soft">{["General", "Filters and Blocked Addresses", "Forwarding and POP/IMAP"].map((x) => <span key={x} className={`pb-2 ${x === tab ? "order-first border-b-2 border-dusk font-semibold text-ink" : ""}`}>{x}</span>)}</div><div className="grid min-h-28 content-center gap-3 p-4">{children}</div></div>
);
const Press = ({ children }: { children: ReactNode }) => <span className="w-fit rounded-md border border-[#a5ada8] bg-white px-3 py-1.5 font-medium text-ink outline-3 outline-offset-3 outline-post">{children}</span>;
const Out = ({ href, children }: { href: string; children: ReactNode }) => <a className="btn btn-main" target="_blank" rel="noreferrer" href={href}><ExternalLink size={17} />{children}</a>;

export interface GmailStep { title: string; text: ReactNode; picture: ReactNode; action: ReactNode }
export function gmailSteps({ to, role, code, waiting }: { to: string; role: Role; code: string | null; waiting: boolean }): GmailStep[] {
  return [
    { title: "Open Gmail's forwarding page", text: "Use a computer: the Gmail phone app doesn't have this page. Then press “Add a forwarding address”.", picture: <Gmail tab="Forwarding and POP/IMAP"><Press>Add a forwarding address</Press></Gmail>, action: <Out href="https://mail.google.com/mail/u/0/#settings/fwdandpop">Open Gmail's settings</Out> },
    { title: "Paste Postie's address", text: "Press Next, then Proceed. Leave “Disable forwarding” chosen, because the last step sends only what matters.", picture: <Gmail tab="Forwarding and POP/IMAP"><span className="truncate rounded border border-line px-2.5 py-1.5 text-ink">{to}</span><Press>Next</Press></Gmail>, action: <><code className="break-all rounded-lg bg-ice px-3 py-2.5 font-mono text-[0.9rem]">{to}</code><CopyText text={to} label="Copy the address" /></> },
    { title: "Say yes to Gmail", text: "Gmail asks if you agree. Its question goes to Postie, and shows up here.", picture: <Gmail tab="Forwarding and POP/IMAP"><span>Please confirm forwarding to Postie.</span><Press>Confirm</Press></Gmail>,
      action: code?.startsWith("https://") ? <div className="flex flex-wrap items-center gap-3 rounded-xl bg-[#c4f0da] p-3"><p className="font-medium">Gmail has asked. Press the button, then “Confirm”.</p><Out href={code}>Confirm in Gmail</Out></div> : code ? <p className="flex flex-wrap items-center gap-3 rounded-xl bg-[#c4f0da] p-3">Gmail's code is <strong className="text-xl">{code}</strong><CopyText text={code} /></p> : waiting ? <p role="status" className="flex items-center gap-2.5 rounded-xl bg-ice p-3"><RefreshCw size={16} className="shrink-0 animate-spin" aria-hidden="true" />Waiting for Gmail's question. If you confirmed it before, go on.</p> : <p className="rounded-xl bg-ice p-3">Open “Connect email” in their Postie. A green button appears there.</p> },
    { title: "Give Gmail the list", text: <>Save the file. On Gmail's filter page press “Import filters”, choose the file, press “Open file”, then “Create filters”.</>, picture: <Gmail tab="Filters and Blocked Addresses"><Press>Import filters</Press><span className="text-dusk">Choose file: postie-filter.xml</span></Gmail>,
      action: <div className="grid gap-3"><div className="flex flex-wrap gap-2.5"><button type="button" className="btn btn-main" onClick={() => save("postie-filter.xml", "application/xml", filterFile(role, to))}><Download size={17} />Save the file</button><a className="btn btn-line" target="_blank" rel="noreferrer" href="https://mail.google.com/mail/u/0/#settings/filters">Open Gmail's filters</a></div>
        <details className="rounded-xl bg-ice px-4"><summary className="flex min-h-11 cursor-pointer items-center font-medium">The file doesn't work, or I want to see the words</summary><div className="grid gap-2.5 pb-4"><p>In Gmail's search bar, open the filter options. Paste these words into “Has the words”, press “Create filter”, tick “Forward it to”, choose Postie's address and save.</p><code className="break-words rounded-lg bg-white p-3 font-mono text-[0.8125rem]">{filterFor(role)}</code><div><CopyText text={filterFor(role)} label="Copy the words" /></div></div></details></div> },
  ];
}
