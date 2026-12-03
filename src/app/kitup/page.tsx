import type { Metadata } from "next";
import KitUpClient from "./KitUpClient";

export const metadata: Metadata = {
  title: "Kit Up for 2027 | GrassRoots Sports",
  description:
    "Give a young Zimbabwean player their season. Kit Up for 2027 — support grassroots athletes with kit, training, travel and more.",
  openGraph: {
    title: "Kit Up for 2027 — Support a grassroots athlete",
    description:
      "Give a young Zimbabwean player their season. Direct support. No middleman.",
    url: "https://grassrootssports.live/kitup",
    images: [
      {
        url: "https://grassrootssports.live/og-kitup.jpg",
        width: 1200,
        height: 630,
      },
    ],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Kit Up for 2027",
    description: "Give a young Zimbabwean player their season.",
    images: ["https://grassrootssports.live/og-kitup.jpg"],
  },
};

export default function KitUpPage() {
  return <KitUpClient />;
}
