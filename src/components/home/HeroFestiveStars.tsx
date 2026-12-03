"use client";

// src/components/home/HeroFestiveStars.tsx
// Absolutely-positioned gold star decorations in the hero corners during festive season.
// Returns null outside the season. Animation governed by globals.css (.festive-star).

import { useSeasonal } from "@/hooks/useSeasonal";

const STARS: Array<{
  top: string;
  left?: string;
  right?: string;
  size: number;
  delay: string;
}> = [
  { top: "14%", left: "2%",  size: 14, delay: "0s"   },
  { top: "32%", left: "5%",  size: 10, delay: "0.5s"  },
  { top: "62%", left: "1%",  size: 16, delay: "1.0s"  },
  { top: "14%", right: "2%", size: 12, delay: "0.3s"  },
  { top: "38%", right: "5%", size: 10, delay: "0.8s"  },
  { top: "65%", right: "1%", size: 14, delay: "1.3s"  },
];

export default function HeroFestiveStars() {
  const { isActive } = useSeasonal();
  if (!isActive) return null;

  return (
    <div aria-hidden className="absolute inset-0 pointer-events-none overflow-hidden">
      {STARS.map((s, i) => (
        <span
          key={i}
          className="festive-star absolute text-[#f0b429] select-none"
          style={{
            top: s.top,
            left: s.left,
            right: s.right,
            fontSize: s.size,
            animationDelay: s.delay,
          }}
        >
          ✦
        </span>
      ))}
    </div>
  );
}
