export type MarjaStatus = "living" | "deceased";
export type EntryType = "fatwa" | "research" | "book_section";

export type MarjaId =
  | "sistani"
  | "alnajafy"
  | "alfayadh"
  | "alhakeem"
  | "alkhoei"
  | "mbsadr";

export interface Marja {
  id: MarjaId;
  name: string;
  status: MarjaStatus;
  office: string;
  officialUrl: string;
  questionUrl: string;
  accent: string;
}

export interface Fatwa {
  id: string;
  marja_id: MarjaId;
  marja_name: string;
  marja_status: MarjaStatus;
  entry_type: EntryType;
  topic: string;
  subtopic: string;
  question: string;
  answer: string;
  source_type: "استفتاء" | "رسالة عملية" | "بحث علمي" | "كتاب";
  source_title: string;
  issue_number: string | null;
  source_url: string;
  content_hash: string;
  fetched_at: string;
  verified: boolean;
  normalized_text?: string;
  demo?: boolean;
}

export interface MindNodeData extends Record<string, unknown> {
  label: string;
  detail: string;
  kind: "question" | "ruling" | "condition" | "exception" | "source" | "thesis" | "evidence" | "application";
  sourceUrl?: string;
  sourceLabel?: string;
  onSelect?: (data: MindNodeData) => void;
}

export interface MindEdgeData extends Record<string, unknown> {
  label?: string;
}
