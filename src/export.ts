import { rulesetLabel, type BookEntry } from "./rules.ts";

const CSV_HEADERS = [
  "Date/Time",
  "Ruleset",
  "Weight",
  "Green Name",
  "Green Team",
  "Red Name",
  "Red Team",
  "Green Score",
  "Red Score",
  "Winner",
  "Result",
  "Period Notation",
] as const;

export function formatEntryPeriodNotation(entry: BookEntry): string {
  return entry.periods
    .map((period) => `${period.short} G:${period.green || "—"} R:${period.red || "—"}`)
    .join("; ");
}

function winnerName(entry: BookEntry): string {
  return entry.winner === "green" ? entry.green.name : entry.red.name;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function csvCell(value: string | number): string {
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function bookToCsv(entries: BookEntry[]): string {
  const lines = [CSV_HEADERS.join(",")];
  for (const entry of entries) {
    lines.push(
      [
        formatDateTime(entry.finishedAt),
        rulesetLabel(entry.ruleset),
        entry.weight,
        entry.green.name,
        entry.green.team,
        entry.red.name,
        entry.red.team,
        entry.greenScore,
        entry.redScore,
        winnerName(entry),
        entry.resultLabel,
        formatEntryPeriodNotation(entry),
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

export function bookToPlainText(entries: BookEntry[]): string {
  const lines: string[] = [
    "Folkstyle Session Scorebook",
    `Exported ${formatDateTime(new Date().toISOString())}`,
    `${entries.length} bout${entries.length === 1 ? "" : "s"}`,
    "",
  ];
  entries.forEach((entry, index) => {
    const winner = winnerName(entry);
    lines.push(
      `${index + 1}. ${entry.weight} · ${entry.green.name} (${entry.green.team || "—"}) vs ${entry.red.name} (${entry.red.team || "—"})`,
    );
    lines.push(
      `   ${formatDateTime(entry.finishedAt)} · ${rulesetLabel(entry.ruleset)} · ${entry.greenScore}-${entry.redScore} · ${winner} wins · ${entry.resultLabel}`,
    );
    const notation = formatEntryPeriodNotation(entry);
    if (notation) lines.push(`   Notation: ${notation}`);
    lines.push("");
  });
  return lines.join("\n");
}

export function exportFilename(extension: "csv" | "txt"): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return `wrestling-scorebook-${stamp}.${extension}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function openPrintableSummary(content: string): void {
  const popup = window.open("", "_blank", "noopener,noreferrer");
  if (!popup) {
    downloadTextFile(exportFilename("txt"), content, "text/plain;charset=utf-8");
    return;
  }
  popup.document.write(`<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Session scorebook</title>
<style>
  body { font-family: ui-monospace, monospace; padding: 16px; line-height: 1.45; white-space: pre-wrap; }
</style></head><body></body></html>`);
  popup.document.body.textContent = content;
  popup.document.close();
  popup.focus();
  popup.print();
}