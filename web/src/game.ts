/** "Real or scam?": five invented messages. The clues are written by hand, so the game never asks an AI. */
export interface Round { from: string; kind: "Text message" | "Email" | "Letter"; text: string; scam: boolean; verdict: string; clues: { quote: string; why: string }[] }

export const ROUNDS: Round[] = [
  {
    from: "North Pole Parcels", kind: "Text message", scam: true, verdict: "A parcel scam",
    text: "Your package is on hold. Pay a $1.99 redelivery fee within 12 hours, or it will be returned to sender: north-pole-parcels.example/pay",
    clues: [{ quote: "$1.99 redelivery fee", why: "The fee is small on purpose. They want your card number, not two dollars." }, { quote: "within 12 hours", why: "Hurry stops you from checking." }, { quote: "north-pole-parcels.example/pay", why: "Don't open a link from a message. Type the company's address yourself." }],
  },
  {
    from: "Harbour Council", kind: "Letter", scam: false, verdict: "A real reminder",
    text: "Final reminder. Your water bill of $38.20 was due on 12 December. Please pay by 5 January to avoid a late fee of $5. Pay the way you usually do, or call the number on your earlier bills. Account 4471-09.",
    clues: [{ quote: "Pay the way you usually do", why: "It doesn't push you to a new account or a link." }, { quote: "call the number on your earlier bills", why: "It invites you to check. Scams hate that." }, { quote: "by 5 January", why: "There's a date, and time to act. Strict isn't the same as fake." }],
  },
  {
    from: "Unknown number", kind: "Text message", scam: true, verdict: "The “new number” scam",
    text: "Hi Mum, I dropped my phone in the sink, so this is my new number. I have to pay a bill today. Can you send $480? Don't call me, the microphone is broken.",
    clues: [{ quote: "this is my new number", why: "Anyone can write that. Call the old number first." }, { quote: "send $480", why: "Money, today, before you've heard a voice." }, { quote: "Don't call me", why: "One call would end the trick, so they give a reason not to." }],
  },
  {
    from: "Evergreen Bank", kind: "Text message", scam: false, verdict: "A real login code",
    text: "Your login code is 482 913. You asked for it a moment ago. Never share this code with anyone, not even with us.",
    clues: [{ quote: "You asked for it a moment ago", why: "It's real if you were logging in. If you weren't, someone has your password: change it." }, { quote: "Never share this code with anyone", why: "It asks you for nothing. A scam always wants something." }],
  },
  {
    from: "Evergreen Bank, fraud team", kind: "Text message", scam: true, verdict: "A thief in a bank's coat",
    text: "Someone is using your account. To stop them, reply with the code we just sent you. Don't tell the staff at your branch, because one of them may be involved.",
    clues: [{ quote: "reply with the code", why: "That code opens your account. A bank never needs it from you." }, { quote: "Don't tell the staff", why: "Secrets keep you away from the people who would say stop." }, { quote: "Someone is using your account", why: "Fear first, questions later. Hang up and call the number on your card." }],
  },
];
