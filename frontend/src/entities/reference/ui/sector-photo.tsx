"use client";

import { Sprout } from "lucide-react";
import Image from "next/image";
import { cn } from "@/shared/lib";
import { useSectors } from "../api/reference-api";
import { sectorPhotos, type SectorPhoto as Photo } from "../model/sector-photos";

export function useSectorPhoto(sectorId: string | null | undefined): Photo | undefined {
  const sectors = useSectors();
  const code = sectors.data?.find((sector) => sector.id === sectorId)?.code;
  return code === undefined ? undefined : sectorPhotos[code];
}

interface SectorPhotoProps {
  sectorId: string | null | undefined;
  sizes?: string;
  className?: string;
}

export function SectorPhoto({ sectorId, sizes = "48px", className }: SectorPhotoProps) {
  const photo = useSectorPhoto(sectorId);
  return (
    <span
      aria-hidden="true"
      data-slot="sector-photo"
      className={cn(
        "relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-brand-soft text-fg-brand",
        className,
      )}
    >
      {photo ? (
        <Image
          src={photo.src}
          alt=""
          fill
          sizes={sizes}
          data-illustration=""
          style={{ objectPosition: photo.focus }}
          className="object-cover"
        />
      ) : (
        <Sprout className="size-5" />
      )}
    </span>
  );
}
