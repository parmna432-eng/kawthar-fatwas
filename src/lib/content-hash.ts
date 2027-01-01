import crypto from "crypto";

/** بصمة نصية SHA-256 للكشف عن أي تحديث لنص سجل سابق */
export function contentHash(record: {
  marja_id: string;
  entry_type: string;
  question: string;
  answer: string;
  source_url: string;
  issue_number?: string | null;
}): string {
  const payload = [
    record.marja_id,
    record.entry_type,
    record.question.trim(),
    record.answer.trim(),
    record.source_url,
    record.issue_number ?? "",
  ].join("||");
  return crypto.createHash("sha256").update(payload, "utf8").digest("hex");
}
