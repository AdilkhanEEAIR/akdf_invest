import type { MeetingNotes, NoteTask } from "@/entities/contact";

export const NOTES_MIN = 50;
export const NOTES_MAX = 40_000;

export interface NotesChoice {
  decisions: ReadonlySet<number>;
  tasks: ReadonlySet<number>;
  nextStep: number | null;
}

export interface NotesLabels {
  decisions: string;
  tasks: string;
  due: (task: NoteTask) => string | null;
}

export interface NotesDraft {
  participants: string;
  summary: string;
  nextStep: string;
  nextStepDue: string;
}

export function startChoice(notes: MeetingNotes): NotesChoice {
  const dated = notes.tasks.findIndex((task) => task.due_on !== null);
  return {
    decisions: new Set(notes.decisions.keys()),
    tasks: new Set(notes.tasks.keys()),
    nextStep: dated === -1 ? null : dated,
  };
}

export function toggled(chosen: ReadonlySet<number>, index: number): Set<number> {
  const next = new Set(chosen);
  if (!next.delete(index)) {
    next.add(index);
  }
  return next;
}

export function notesDraft(
  notes: MeetingNotes,
  choice: NotesChoice,
  labels: NotesLabels,
): NotesDraft {
  const decisions = notes.decisions
    .filter((_, index) => choice.decisions.has(index))
    .map((item) => `- ${item.text}`);
  const tasks = notes.tasks
    .filter((_, index) => choice.tasks.has(index))
    .map((task) => {
      const details = [task.owner, labels.due(task)].filter(Boolean).join(", ");
      return `- ${task.text}${details ? ` (${details})` : ""}`;
    });
  const parts = [notes.summary];
  if (decisions.length > 0) {
    parts.push([labels.decisions, ...decisions].join("\n"));
  }
  if (tasks.length > 0) {
    parts.push([labels.tasks, ...tasks].join("\n"));
  }
  const step = choice.nextStep === null ? undefined : notes.tasks[choice.nextStep];
  return {
    participants: notes.participants.join("; "),
    summary: parts.join("\n\n"),
    nextStep: step?.text ?? "",
    nextStepDue: step?.due_on ?? "",
  };
}
