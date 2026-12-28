"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type SyntheticEvent } from "react";
import { meetingKeys, saveMeeting, useMeetingCandidates, type Meeting } from "@/entities/meeting";
import { addDays, isoDay } from "@/shared/lib";
import {
  Button,
  Form,
  FormError,
  InputField,
  NativeSelect,
  QueryState,
  useErrorMessage,
  useToast,
} from "@/shared/ui";
import {
  agendaOptions,
  moveRow,
  toMeetingWrite,
  type AgendaOption,
  type AgendaRow,
} from "../model/agenda";

const DEFAULT_TIME = "10:00";
const DAYS_AHEAD = 7;

function timeOf(value: Date): string {
  return [value.getHours(), value.getMinutes()]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

function nameOf(option: AgendaOption | undefined): string {
  return [option?.number, option?.title].filter(Boolean).join(" · ");
}

export function MeetingForm({
  meeting,
  onSaved,
}: {
  meeting: Meeting | null;
  onSaved: (saved: Meeting) => void;
}) {
  const t = useTranslations("features.meeting-plan");
  const toast = useToast();
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const candidates = useMeetingCandidates(meeting?.id ?? null);
  const [start] = useState(() => (meeting ? new Date(meeting.held_at) : null));
  const [today] = useState(() => isoDay(new Date()));
  const [day, setDay] = useState(start ? isoDay(start) : addDays(today, DAYS_AHEAD));
  const [time, setTime] = useState(start ? timeOf(start) : DEFAULT_TIME);
  const [place, setPlace] = useState(meeting?.place ?? "");
  const [rows, setRows] = useState<AgendaRow[]>(
    (meeting?.items ?? []).map(({ application_id, speaker_id }) => ({
      application_id,
      speaker_id,
    })),
  );
  const options = agendaOptions(candidates.data, meeting);
  const saving = useMutation({
    mutationFn: () => saveMeeting(meeting?.id ?? null, toMeetingWrite(day, time, place, rows)),
    onSuccess: (saved) => {
      toast.show({
        title: t(meeting ? "changed" : "planned", { number: saved.number }),
        tone: "success",
      });
      void queryClient.invalidateQueries({ queryKey: meetingKeys.all });
      onSaved(saved);
    },
  });
  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    saving.mutate();
  };

  return (
    <Form onSubmit={submit} className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-4">
        <InputField
          id="meeting-day"
          type="date"
          required
          label={t("day")}
          min={today}
          value={day}
          onValue={setDay}
        />
        <InputField
          id="meeting-time"
          type="time"
          required
          label={t("time")}
          value={time}
          onValue={setTime}
        />
      </div>
      <InputField
        id="meeting-place"
        required
        label={t("place")}
        hint={t("placeHint")}
        maxLength={200}
        value={place}
        onValue={setPlace}
      />
      <QueryState query={candidates}>
        {({ speakers }) => (
          <>
            {rows.length > 0 ? (
              <ol aria-label={t("agenda")} className="flex flex-col border-y border-line">
                {rows.map((row, index) => {
                  const option = options.find((item) => item.id === row.application_id);
                  const name = nameOf(option);
                  return (
                    <li
                      key={row.application_id}
                      className="flex flex-col gap-2 border-t border-line py-3 first:border-t-0"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 text-sm font-medium break-words text-fg">
                          {index + 1}. {name}
                        </p>
                        <div className="flex shrink-0">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t("up", { name })}
                            disabled={index === 0}
                            onClick={() => {
                              setRows(moveRow(rows, index, -1));
                            }}
                          >
                            <ArrowUp aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t("down", { name })}
                            disabled={index === rows.length - 1}
                            onClick={() => {
                              setRows(moveRow(rows, index, 1));
                            }}
                          >
                            <ArrowDown aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                      <NativeSelect
                        aria-label={t("speaker", { name })}
                        value={row.speaker_id ?? ""}
                        onChange={(event) => {
                          const speaker = event.target.value || null;
                          setRows(
                            rows.map((item) =>
                              item === row ? { ...item, speaker_id: speaker } : item,
                            ),
                          );
                        }}
                      >
                        <option value="">{t("noSpeaker")}</option>
                        {speakers.map((person) => (
                          <option key={person.id} value={person.id}>
                            {person.full_name}
                          </option>
                        ))}
                      </NativeSelect>
                    </li>
                  );
                })}
              </ol>
            ) : null}
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium text-fg">{t("applications")}</legend>
              {options.length === 0 ? (
                <p className="text-sm text-fg-muted">{t("noApplications")}</p>
              ) : null}
              {options.map((option) => (
                <label
                  key={option.id}
                  className="flex min-h-11 items-center gap-3 rounded-lg border border-line px-3 py-2 text-sm text-fg has-checked:border-line-brand has-checked:bg-brand-subtle"
                >
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-(--bg-accent)"
                    checked={rows.some((row) => row.application_id === option.id)}
                    onChange={(event) => {
                      setRows(
                        event.target.checked
                          ? [...rows, { application_id: option.id, speaker_id: option.analyst_id }]
                          : rows.filter((row) => row.application_id !== option.id),
                      );
                    }}
                  />
                  <span className="min-w-0 break-words">{nameOf(option)}</span>
                </label>
              ))}
            </fieldset>
          </>
        )}
      </QueryState>
      <FormError message={saving.error ? errorMessage(saving.error) : undefined} />
      <Button type="submit" loading={saving.isPending} disabled={rows.length === 0}>
        {t(meeting ? "save" : "plan")}
      </Button>
    </Form>
  );
}
