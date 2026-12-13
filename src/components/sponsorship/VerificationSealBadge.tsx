import Link from "next/link";

export type VerificationLevel = "verified" | "vouched" | "unverified";

interface Props {
  level: VerificationLevel;
  sealCode?: string | null;
  /** If true, renders only the pill badge without the verify link */
  badgeOnly?: boolean;
}

const CFG: Record<VerificationLevel, { label: string; bg: string; color: string; border: string }> = {
  verified:   { label: "GRS Verified",  bg: "#fefce8", color: "#854d0e", border: "#fde68a" },
  vouched:    { label: "Vouched",        bg: "#f0fdf4", color: "#166534", border: "#bbf7d0" },
  unverified: { label: "Unverified",     bg: "#f8fafc", color: "#64748b", border: "#e2e8f0" },
};

export default function VerificationSealBadge({ level, sealCode, badgeOnly = false }: Props) {
  const { label, bg, color, border } = CFG[level] ?? CFG.unverified;

  const pill = (
    <span
      className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full"
      style={{ backgroundColor: bg, color, border: `1px solid ${border}` }}
    >
      {level === "verified"   && "✓ "}
      {level === "vouched"    && "✓ "}
      {level === "unverified" && "○ "}
      {label}
    </span>
  );

  if (badgeOnly || !sealCode || level === "unverified") return pill;

  return (
    <span className="inline-flex items-center gap-2">
      {pill}
      <Link
        href={`/verify-case/${sealCode}`}
        className="text-xs text-blue-600 hover:underline"
        target="_blank"
        rel="noopener noreferrer"
      >
        Verify →
      </Link>
    </span>
  );
}
