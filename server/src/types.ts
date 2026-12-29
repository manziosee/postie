export type Direction = "in" | "out";
export type CaseState = "needs_you" | "overdue" | "waiting" | "solved" | "scam";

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
