export type Direction = "in" | "out";
export type CaseState = "needs_you" | "overdue" | "waiting" | "noted" | "solved" | "scam";

/** What a letter is about. */
export const CATEGORIES = ["bill", "appointment", "meeting", "reservation", "delivery", "official", "job", "work", "report", "personal", "news", "other"] as const;
export type Category = (typeof CATEGORIES)[number] | "scam";

/** What someone wants Postie to look out for. */
export const ROLES = ["everyday", "developer", "manager", "founder"] as const;
export type Role = (typeof ROLES)[number];

/** demo: samples and a movable clock. account: someone's own post office. personal: the owner's private Sprite. */
export type Mode = "demo" | "account" | "personal";

export interface Amount {
  kind: "amount_due" | "refund" | "fee" | "paid" | "other";
  label: string;
  value: number;
  currency: string;
  quote: string;
}

export interface Deadline {
  who: "user" | "sender";
  what: string;
  date: string;
  quote: string;
}

export const JOB_STAGES = ["none", "applied", "interview", "offer", "rejected"] as const;
export type JobStage = (typeof JOB_STAGES)[number];

export type Repeat = "daily" | "weekdays" | "weekly" | "fortnightly" | "monthly";
export interface CalendarEvent {
  what: string; date: string; time: string | null; place: string | null;
  repeats?: Repeat | null;
  /** Only from calendar invites: days of the week (0 is Sunday), the last day, how many times, and the invite's own id. */
  days?: number[]; until?: string | null; count?: number; uid?: string; cancelled?: boolean;
}

export interface Extraction {
  sender: string;
  reference: string | null;
  letter_date: string | null;
  title: string;
  explanation: string;
  next_step: string | null;
  transcript: string;
  amounts: Amount[];
  deadlines: Deadline[];
  scam: { likely: boolean; reasons: { reason: string; quote: string }[] };
  orders_to_ai: string[];
  unreadable: string[];
  /** Missing on letters read before Postie sorted by subject. */
  category?: (typeof CATEGORIES)[number];
  events?: CalendarEvent[];
  matters?: { yes: boolean; why: string };
  /** For automatic messages: which website, build or tool it is about, how it is doing, and the address that said so. */
  about?: { name: string; state: "problem" | "ok" | "report" | "none"; from?: string };
  /** How far an application has come. */
  job?: JobStage;
  /** A subscription, contract or document that renews or runs out. Without one, "what" is empty. */
  renewal?: { what: string; date: string };
  /** What the letter says will happen if the reader does nothing. */
  consequences?: { what: string; date: string | null; quote: string }[];
  /** Documents and things the reader has to bring or send. */
  bring?: { item: string; quote: string }[];
}

/** Extraction plus what our own code worked out about it. */
export interface Facts extends Extraction {
  /** Quotes we could not find in the transcript. The UI warns about these. */
  unverified: string[];
}

export interface CaseRow {
  id: string;
  mailbox_id: string;
  title: string;
  sender: string;
  reference: string | null;
  solved_at: string | null;
  is_scam: number;
  respond_by: string | null;
  action: string | null;
  reply_expected_by: string | null;
  created_on: string;
}

export interface LetterRow {
  id: string;
  mailbox_id: string;
  case_id: string;
  direction: Direction;
  letter_date: string;
  received_on: string;
  title: string;
  explanation: string;
  body: string;
  facts: string | null;
  source: "sample" | "claude" | "user";
  file_name: string | null;
  mime: string | null;
  suggested_case_id: string | null;
  external_id: string | null;
  seq: number;
}

/** automation: the Sprite woke by itself. manual: someone ran it. simulated: the demo clock was moved. */
export type RoundKind = "automation" | "manual" | "simulated";

export interface RoundRow {
  mailbox_id: string | null;
  kind: RoundKind;
  on_date: string;
  at_time: string | null;
  checked: number;
  collected: number;
  follow_ups: number;
  note: string | null;
}

export interface DraftRow {
  id: string;
  case_id: string;
  kind: "dispute" | "follow_up" | "reply";
  body: string;
  reason: string;
  status: "pending" | "sent" | "dismissed";
  created_on: string;
}

export interface ConflictRow {
  id: string;
  case_id: string;
  label: string;
  earlier_letter: string;
  earlier_quote: string;
  earlier_value: string;
  later_letter: string;
  later_quote: string;
  later_value: string;
  settled_by: string | null;
}
