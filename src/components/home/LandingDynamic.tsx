"use client";

import dynamic from "next/dynamic";

export const DynamicPlayerStories = dynamic(
  () => import("@/components/home/PlayerStories"),
  { ssr: false }
);

export const DynamicPublicVideoGrid = dynamic(
  () => import("@/components/home/PublicVideoGrid"),
  { ssr: false }
);

export const DynamicThutoChatVisitor = dynamic(
  () => import("@/components/thuto/ThutoChatVisitor"),
  { ssr: false }
);

export const DynamicCampaignStrip = dynamic(
  () => import("@/components/home/CampaignStrip"),
  { ssr: false }
);

export const DynamicHomeBannerStrip = dynamic(
  () => import("@/components/home/HomeBannerStrip"),
  { ssr: false }
);

export const DynamicHeroSeasonalCta = dynamic(
  () => import("@/components/home/HeroSeasonalCta"),
  { ssr: false }
);

export const DynamicHeroFestiveStars = dynamic(
  () => import("@/components/home/HeroFestiveStars"),
  { ssr: false }
);

export const DynamicKitUpAthletes = dynamic(
  () => import("@/components/home/KitUpAthletes"),
  { ssr: false }
);

export const DynamicHeroRegistrationCounter = dynamic(
  () => import("@/components/home/HeroRegistrationCounter"),
  { ssr: false }
);
