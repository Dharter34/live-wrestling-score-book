import {
  bookResultLabel,
  chronologicalSequence,
  formatChoices,
  rulesetLabel,
  type BookEntry,
} from "./rules.ts";
import { teamTotals, type TeamScoreEntry } from "./teamscore.ts";
import type { RefereeVerification } from "./dual.ts";

export interface TeamScoreExport {
  teamNames: [string, string];
  entries: TeamScoreEntry[];
  referee?: RefereeVerification;
}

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

export function bookToCsv(entries: BookEntry[], teamScore?: TeamScoreExport): string {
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
        bookResultLabel(entry),
        [
          formatEntryPeriodNotation(entry),
          formatChoices(entry.choices),
          chronologicalSequence(entry.actions),
        ]
          .filter(Boolean)
          .join(" | "),
      ]
        .map(csvCell)
        .join(","),
    );
  }
  if (teamScore) {
    lines.push("");
    lines.push(["Team Score", "Team", "Entry", "Result", "Points"].map(csvCell).join(","));
    const totals = teamTotals(teamScore.entries);
    lines.push(["Team totals", teamScore.teamNames[0], "", "", totals[0]].map(csvCell).join(","));
    lines.push(["Team totals", teamScore.teamNames[1], "", "", totals[1]].map(csvCell).join(","));
    for (const item of teamScore.entries) {
      lines.push(
        [
          item.kind === "deduction" ? "Deduction" : "Bout",
          teamScore.teamNames[item.teamIndex],
          item.boutLabel ?? item.note ?? item.label,
          item.resultLabel ?? (item.kind === "deduction" ? "Violation" : ""),
          item.points,
        ]
          .map(csvCell)
          .join(","),
      );
    }
    if (teamScore.referee) {
      lines.push("");
      lines.push(["Referee", "Name", "Status", "Time"].map(csvCell).join(","));
      lines.push(
        [
          "Referee",
          teamScore.referee.name,
          teamScore.referee.verified ? "Verified" : "Unsigned",
          teamScore.referee.verifiedAt ?? "",
        ]
          .map(csvCell)
          .join(","),
      );
    }
  }
  return `${lines.join("\n")}\n`;
}

export function bookToPlainText(entries: BookEntry[], teamScore?: TeamScoreExport): string {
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
      `   ${formatDateTime(entry.finishedAt)} · ${rulesetLabel(entry.ruleset)} · ${entry.greenScore}-${entry.redScore} · ${winner} wins · ${bookResultLabel(entry)}`,
    );
    const notation = formatEntryPeriodNotation(entry);
    if (notation) lines.push(`   Notation: ${notation}`);
    const choices = formatChoices(entry.choices);
    if (choices) lines.push(`   Choices: ${choices}`);
    const sequence = chronologicalSequence(entry.actions);
    if (sequence) lines.push(`   Sequence: ${sequence}`);
    lines.push("");
  });
  if (teamScore) {
    const totals = teamTotals(teamScore.entries);
    lines.push("Team score");
    lines.push(`  ${teamScore.teamNames[0]}: ${totals[0]}`);
    lines.push(`  ${teamScore.teamNames[1]}: ${totals[1]}`);
    lines.push("");
    if (teamScore.entries.length === 0) {
      lines.push("  No team-score entries yet.");
      lines.push("");
    } else {
      for (const item of teamScore.entries) {
        const team = teamScore.teamNames[item.teamIndex];
        const signed = item.points > 0 ? `+${item.points}` : String(item.points);
        if (item.kind === "deduction") {
          lines.push(`  ${team} · Violation${item.note ? ` · ${item.note}` : ""} · ${signed}`);
        } else {
          lines.push(`  ${team} · ${item.boutLabel ?? "Bout"} · ${item.resultLabel ?? item.label} · ${signed}`);
        }
      }
      lines.push("");
    }
  }
  if (teamScore?.referee) {
    const ref = teamScore.referee;
    lines.push("Referee verification");
    lines.push(`  Referee: ${ref.name.trim() || "—"}`);
    lines.push(`  Status: ${ref.verified ? "Verified" : "Unsigned"}`);
    if (ref.verifiedAt) lines.push(`  Time: ${formatDateTime(ref.verifiedAt)}`);
    lines.push("");
  }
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