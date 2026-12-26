import type { Meeting, MeetingCandidates, MeetingWrite } from "@/entities/meeting";

export interface AgendaRow {
  application_id: string;
  speaker_id: string | null;
}

export interface AgendaOption {
  id: string;
  number: string | null;
  title: string | null;
  analyst_id: string | null;
}

export function agendaOptions(
  candidates: MeetingCandidates | undefined,
  meeting: Meeting | null,
): AgendaOption[] {
  const found = candidates?.applications ?? [];
  const known = new Set(found.map((item) => item.id));
  const kept = (meeting?.items ?? [])
    .filter((item) => !known.has(item.application_id))
    .map((item) => ({
      id: item.application_id,
      number: item.number,
      title: item.title,
      analyst_id: item.speaker_id,
    }));
  return [...found, ...kept];
}

export function moveRow(rows: AgendaRow[], index: number, step: -1 | 1): AgendaRow[] {
  const target = index + step;
  const moved = rows[index];
  const other = rows[target];
  if (!moved || !other) {
    return rows;
  }
  return rows.map((row, position) => {
    if (position === index) {
      return other;
    }
    return position === target ? moved : row;
  });
}

export function toMeetingWrite(
  day: string,
  time: string,
  place: string,
  rows: AgendaRow[],
): MeetingWrite {
  return {
    held_at: new Date(`${day}T${time}`).toISOString(),
    place: place.trim(),
    items: rows,
  };
}
