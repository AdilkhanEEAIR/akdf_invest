import { initialsOf } from "./avatar";
import { Stepper, type StepperState } from "./stepper";

export interface ApprovalStep {
  key: string;
  name: string;
  decision: "pending" | "approved" | "returned";
  words: string;
  note: string | null;
}

export function ApprovalSteps({ label, rows }: { label: string; rows: readonly ApprovalStep[] }) {
  const next = rows.findIndex((row) => row.decision === "pending");
  const stateOf = (row: ApprovalStep, index: number): StepperState => {
    if (row.decision === "approved") {
      return "done";
    }
    if (row.decision === "returned") {
      return "late";
    }
    return index === next ? "current" : "ahead";
  };

  return (
    <Stepper
      label={label}
      vertical
      items={rows.map((row, index) => ({
        key: row.key,
        state: stateOf(row, index),
        mark: initialsOf(row.name),
        name: row.name,
        note: (
          <>
            {row.words}
            {row.note ? (
              <span className="mt-1 block break-words whitespace-pre-line text-fg">{row.note}</span>
            ) : null}
          </>
        ),
      }))}
    />
  );
}
