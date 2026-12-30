/** "I already sent money." Fixed advice, worked out in the browser: what someone types here is never sent anywhere. */

export const WAYS = [
  { id: "card", label: "By card" }, { id: "bank", label: "Bank transfer" }, { id: "mobile", label: "Mobile money" },
  { id: "gift", label: "Gift cards" }, { id: "crypto", label: "Crypto" }, { id: "code", label: "I gave a code or password" },
] as const;
export type Way = (typeof WAYS)[number]["id"];

const FIRST: Record<Way, { first: string; where: string; ask: string; steps: string[] }> = {
  card: { first: "Call your bank now, on the number on the back of your card.", where: "your bank", ask: "Please block my card, dispute this payment and tell me how I can get the money back.", steps: ["Ask them to block the card and send a new one."] },
  bank: { first: "Call your bank now, on the number on your card or in its app.", where: "your bank", ask: "Please try to stop or recall this transfer, and tell the bank that received it.", steps: ["Say “I was tricked into a transfer”. Ask for the fraud team."] },
  mobile: { first: "Call your mobile money company now, on its official customer number.", where: "your mobile money company", ask: "Please stop or reverse this payment, and block the number that received it.", steps: ["Change your mobile money PIN."] },
  gift: { first: "Contact the company named on the gift card now. Keep the card and the receipt.", where: "the company named on the card", ask: "Please freeze the balance on these cards and tell me whether any money is left.", steps: ["Tell the shop that sold the cards too."] },
  crypto: { first: "Contact the app or exchange you paid with now. These payments can rarely be undone, so be quick.", where: "the app or exchange I used", ask: "Please flag the address that received this, and stop the payment if it is still possible.", steps: ["Copy the transaction number and the address you paid."] },
  code: { first: "Change that password now, or call your bank if it was a bank code or PIN.", where: "the company the code belongs to", ask: "Please lock my account, log out every device and tell me what was changed.", steps: ["Change it everywhere you use the same password.", "Log out of all devices in the account's settings."] },
};

export function rescue({ way, amount, when, to, name }: { way: Way; amount: string; when: string; to: string; name: string }) {
  const { first, where, ask, steps } = FIRST[way], sum = amount.trim(), day = when.trim(), who = to.trim();
  const what = way === "code" ? `I gave ${who ? `“${who}”` : "someone"} a code or password` : `I paid ${sum || "money"} ${way === "gift" ? "in gift cards " : way === "crypto" ? "in crypto " : ""}to ${who ? `“${who}”` : "someone I don't know"}`;
  return {
    first, where,
    steps: [
      ...steps, "Stop answering them. Don't pay a “fee” to get your money back.",
      "Keep the messages, the receipt and their number. Take screenshots before they disappear.",
      "Tell the police, and write down the report number. Your bank may ask for it.",
      "Tell one person you trust. It happens to careful people every day.",
    ],
    message: `Hello,\n\nI was tricked by a scam and I need your help quickly.\n\n${what}${day ? ` (${day})` : ""}. I did not know it was a scam.\n\n${ask}\n\nPlease confirm in writing that you received this, and give me a case number.\n\nThank you,\n${name.trim() || "[Your name]"}`,
  };
}
