import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

// Problems that already existed when linting was restored are warnings, so the
// check passes today but still fails on new mistakes. Don't add files below:
// remove a file once its problems are fixed.
const existing = (rule, files) => ({
  // Square brackets are glob syntax, so escape them for Next's [param] folders.
  files: files.map((f) => f.replace(/[[\]]/g, "\\$&")),
  rules: { [rule]: "warn" },
});

const config = [
  ...nextCoreWebVitals,
  ...nextTypescript,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": "off",
      "react/no-unescaped-entities": "off",

      // Too widespread to list by file.
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
      "react-hooks/purity": "warn",
      "@typescript-eslint/no-explicit-any": "warn",
      "@next/next/no-html-link-for-pages": "warn",
    },
  },

  existing("react-hooks/rules-of-hooks", [
    "src/app/admin/player-preview/page.tsx",
    "src/app/coach/claim-club/page.tsx",
    "src/components/BettingOdds.tsx",
  ]),
  existing("react-hooks/static-components", [
    "src/app/account/cases/[id]/page.tsx",
    "src/app/analyst/pass-map/page.tsx",
    "src/app/passport/[id]/PassportClient.tsx",
    "src/components/layout/AdminSidebar.tsx",
  ]),
  existing("react-hooks/preserve-manual-memoization", [
    "src/app/coach/chemistry/page.tsx",
    "src/app/coach/drill-analysis/page.tsx",
    "src/app/coach/tactics/board/page.tsx",
    "src/app/player/biomechanics/page.tsx",
    "src/app/player/conditioning/session/page.tsx",
    "src/app/player/drills/page.tsx",
    "src/app/player/pitch/page.tsx",
  ]),
  existing("react-hooks/refs", [
    "src/app/player/attributes/page.tsx",
    "src/components/RealVideoEnhancer.tsx",
    "src/components/thuto/useThutoVoice.ts",
  ]),
  existing("prefer-const", [
    "src/app/register/coach/page.tsx",
    "src/app/register/fan/page.tsx",
    "src/app/register/scout/page.tsx",
    "src/components/SocialUploader.tsx",
    "src/components/VoiceSelector.tsx",
    "src/components/tactical/TacticalWhiteboard.tsx",
  ]),
  existing("@typescript-eslint/ban-ts-comment", [
    "src/app/api/match-eye/upload/route.ts",
    "src/lib/use-daily-stream.ts",
  ]),
  existing("react/jsx-no-duplicate-props", ["src/components/ReferralLeaderboard.jsx"]),
  existing("@typescript-eslint/no-require-imports", ["src/fanHub.js", "src/liveMatchPolling.js"]),
];

export default config;
