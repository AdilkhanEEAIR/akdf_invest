export interface SectorPhoto {
  src: string;
  focus: string;
}

export const sectorPhotos: Record<string, SectorPhoto> = {
  agro_industry: {
    src: "/images/sectors/agro_industry.jpg",
    focus: "50% 85%",
  },
  energy: {
    src: "/images/sectors/energy.jpg",
    focus: "50% 50%",
  },
  horticulture: {
    src: "/images/sectors/horticulture.jpg",
    focus: "50% 50%",
  },
  manufacturing: {
    src: "/images/sectors/manufacturing.jpg",
    focus: "50% 50%",
  },
  textile: {
    src: "/images/sectors/textile.jpg",
    focus: "50% 50%",
  },
  tourism: {
    src: "/images/sectors/tourism.jpg",
    focus: "50% 50%",
  },
  construction: {
    src: "/images/sectors/construction.jpg",
    focus: "35% 50%",
  },
  it_services: {
    src: "/images/sectors/it_services.jpg",
    focus: "50% 50%",
  },
  trade: {
    src: "/images/sectors/trade.jpg",
    focus: "50% 50%",
  },
  other: {
    src: "/images/sectors/other.jpg",
    focus: "72% 35%",
  },
};
