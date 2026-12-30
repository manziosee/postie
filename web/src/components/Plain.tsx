import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import { ReadAloud } from "./ui.tsx";

/** Invented letters, shown as they arrive and as Postie explains them. */
const LETTERS = [
  { id: "card", tab: "An office", from: "City Residents Office", raw: "Your application to renew your resident card is incomplete. Please send one passport photo taken in the last six months, and one proof of address such as a bank statement or utility bill. Both documents must reach this office by the date shown.", mark: "incomplete", plain: "They need two things to renew your card: a new photo, and something that shows your address. A bank statement works.", next: "Send one photo and one proof of address" },
  { id: "bill", tab: "A clinic", from: "Riverbend Clinic", raw: "FINAL BILL. Your total balance is now $140.00. If you have a question about this bill, write to Patient Accounts at the address above.", mark: "$140.00", plain: "They want $140 for your visit. In October they said $80, and this letter doesn't explain why it went up.", next: "Ask why it changed before you pay" },
  { id: "deposit", tab: "A landlord", from: "Maple Court Lettings", raw: "We have received your request for the return of your $650.00 deposit. The final inspection is being reviewed. We will write to you with our decision.", mark: "being reviewed", plain: "They got your letter about the $650. They're still checking the flat, and they've promised you an answer.", next: "Nothing yet. Postie will watch for it" },
];

export function Plain() {
  const [i, setI] = useState(0);
  const still = useReducedMotion() ?? false;
  const l = LETTERS[i]!;
  const [before, after] = l.raw.split(l.mark);
  return (
    <section className="rule"><div className="frame"><div className="wrap py-20 sm:py-28">
      <div className="flex flex-col items-center text-center">
        <h2 className="max-w-[16ch] text-[clamp(1.341rem,2.486vw,1.966rem)]">They write like that. <em>Postie doesn't.</em></h2>
        <div className="mt-8 flex rounded-full bg-ice p-1" role="group" aria-label="Choose a letter">{LETTERS.map((x, n) => <button key={x.id} type="button" aria-pressed={n === i} onClick={() => setI(n)} className={`min-h-11 whitespace-nowrap rounded-full px-4 font-medium sm:px-5 transition-colors ${n === i ? "bg-white shadow-sm" : "text-soft hover:text-ink"}`}>{x.tab}</button>)}</div>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={l.id} initial={still ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={still ? {} : { opacity: 0, y: -10 }} transition={{ duration: 0.25 }} className="mt-12 grid items-stretch gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <div className="paper -rotate-1 rounded-sm p-8 sm:p-10"><p className="font-type text-xl">{l.from}</p><p className="mt-6 font-type text-[1rem] leading-relaxed text-soft">{before}<mark className="bg-[#f6ddd4] px-1 text-ink">{l.mark}</mark>{after}</p></div>
          <div className="flex flex-col rounded-3xl bg-night p-8 text-white sm:p-10"><p className="font-title text-[clamp(0.958rem,1.554vw,1.27rem)] leading-[1.15] tracking-[-0.02em]">{l.plain}</p><div className="mt-auto flex flex-wrap items-end justify-between gap-5 pt-12"><p><span className="block text-[#a9b7b5]">What to do</span><span className="text-lg font-semibold">{l.next}</span></p><ReadAloud className="btn btn-night" viaDeepgram={false} text={l.plain} /></div></div>
        </motion.div>
      </AnimatePresence>
    </div></div></section>
  );
}
