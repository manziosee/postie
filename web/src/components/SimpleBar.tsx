import { useWords } from "../words.ts";

/** The only bar in the big and simple view: home, and a way back. */
export function SimpleBar({ demo, home, onNormal }: { demo: boolean; home: boolean; onNormal: () => void }) {
  const t = useWords();
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-[#f4f5f0]"><div className="mx-auto flex min-h-16 max-w-[60rem] items-center justify-between gap-x-3 px-4">
      <a href="#/simple" aria-current={home ? "page" : undefined} aria-label="Postie, the three buttons" className="flex min-h-12 items-center gap-2.5 font-title text-[1.3rem]"><img src="/postie.svg" alt="" className="size-10 rounded-[0.6rem]" />{home ? "Postie" : t("Back")}{demo && <span className="rounded-md bg-[#f7dfa8] px-2 py-0.5 font-sans text-[0.8125rem] font-semibold max-sm:hidden">Demo</span>}</a>
      <button type="button" onClick={onNormal} className="min-h-12 rounded-xl px-3 font-medium underline">{t("Normal view")}</button>
    </div></header>
  );
}
