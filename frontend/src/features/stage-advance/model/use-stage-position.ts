"use client";

import { useStages, type Application, type RouteStage } from "@/entities/application";

export interface StagePosition {
  loaded: boolean;
  current: RouteStage | undefined;
  next: RouteStage | undefined;
  previous: RouteStage | undefined;
  canAdvance: boolean;
  canReturn: boolean;
  last: boolean;
}

export function useStagePosition(application: Application): StagePosition {
  const stages = useStages(application.id);
  const route = stages.data?.route ?? [];
  const currentCode = stages.data?.current?.code ?? null;
  const index = route.findIndex((stage) => stage.code === currentCode);
  const current = index >= 0 ? route[index] : undefined;
  const next = index >= 0 ? route[index + 1] : undefined;
  const previous = index > 0 ? route[index - 1] : undefined;
  const active = application.status === "in_review" && current?.status === "in_review";

  return {
    loaded: stages.isSuccess,
    current,
    next,
    previous,
    canAdvance: active && next?.status === "in_review",
    canReturn: active && previous !== undefined,
    last: active && next?.status !== "in_review",
  };
}
