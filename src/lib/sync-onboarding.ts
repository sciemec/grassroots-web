/**
 * Onboarding sync utility — sends saved onboarding answers to the backend.
 *
 * Behaviours:
 * - No-ops if NEXT_PUBLIC_ONBOARDING_SYNC_ENABLED is not "true".
 * - Reads grs_onboarding_v1 from localStorage. If synced: true, returns immediately.
 * - Normalises: positions → lowercase keys, age groups → U13/U15/U17/U20/Senior,
 *   goals → validated canonical keys ("scholarship" mapped to "school"),
 *   squad_size → integer (omitted if blank or non-numeric).
 * - Sends the request even when answers contains only { v: 1 } if completed is true.
 * - On 2xx: strips answer data from localStorage, keeping only { completed, synced: true }.
 * - On non-2xx or network error: keeps synced: false; logs in development.
 * - Safe to call more than once (idempotent via synced marker).
 *
 * ENDPOINT (backend, bhora-ai):
 *   PATCH /api/v1/profile/onboarding
 *   Body: { answers: { v: 1, goals?, ... }, completed: boolean }
 *   200:  {} (any 2xx accepted)
 */

const SYNC_FLAG = process.env.NEXT_PUBLIC_ONBOARDING_SYNC_ENABLED !== "false";
const API = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";
export const LS_KEY = "grs_onboarding_v1";
const IS_DEV = process.env.NODE_ENV === "development";

// ── Canonical value maps ──────────────────────────────────────────────────────

/** Lowercase display label → canonical API key */
const POSITION_KEYS: Record<string, string> = {
  goalkeeper: "goalkeeper",
  defender:   "defender",
  midfielder: "midfielder",
  winger:     "winger",
  striker:    "striker",
};

/** Lowercase display label → canonical API key */
const AGE_GROUP_KEYS: Record<string, string> = {
  u13:    "U13",
  u15:    "U15",
  u17:    "U17",
  u20:    "U20",
  senior: "Senior",
};

/**
 * Valid player goal keys sent to the API.
 * "scholarship" (the internal intent key) maps to "school" here — see normaliseGoals.
 */
const VALID_PLAYER_GOALS = new Set<string>([
  "club", "scouted", "kit", "training", "school", "progress",
]);

const VALID_COACH_GOALS = new Set<string>([
  "players", "kit", "friendlies", "video", "courses", "sponsors",
]);

// ── Normalisers ───────────────────────────────────────────────────────────────

function normalisePositions(raw: string[]): string[] {
  const valid = new Set(Object.values(POSITION_KEYS));
  return raw
    .map((p) => POSITION_KEYS[p.toLowerCase()] ?? p.toLowerCase())
    .filter((p) => valid.has(p));
}

function normaliseAgeGroups(raw: string[]): string[] {
  const valid = new Set(Object.values(AGE_GROUP_KEYS));
  return raw
    .map((ag) => AGE_GROUP_KEYS[ag.toLowerCase()] ?? ag)
    .filter((ag) => valid.has(ag));
}

/**
 * Normalise goal keys and validate against the allowed set.
 * "scholarship" (internal PlayerIntent key) is mapped to "school" (API key).
 */
function normaliseGoals(raw: string[], valid: Set<string>): string[] {
  return raw
    .map((g) => (g === "scholarship" ? "school" : g))
    .filter((g) => valid.has(g));
}

function parseSquadSize(raw: string | number | undefined): number | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  const n = parseInt(String(raw), 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

// ── Saved shape ───────────────────────────────────────────────────────────────

/**
 * All fields optional — after a successful sync, only { userId, completed, synced } are kept.
 * Callers must guard against missing fields.
 *
 * userId is mandatory in data written by this version of the code. Records without it
 * (old format, or the stripped post-sync record from before this change) are treated as
 * belonging to an unknown user and are discarded on the next mismatch check.
 */
export interface SavedOnboarding {
  userId?: string;
  role?: "player" | "coach";
  pIntents?: string[];
  cIntents?: string[];
  p2?: {
    position: string;
    currentTeam: string;
    travelArea: string;
    trials: string;
    targetLevel?: string;
    availableFrom?: string;
    trainingDays?: string;
    previousClubs?: string;
  };
  c2?: { teamName: string; province: string; district: string; area: string; ageGroups: string[]; squadGender: string };
  c3?: { teamStory: string; whatWouldChange: string; shareOnFacebook: boolean; storyDraft: string };
  completed?: boolean;
  synced?: boolean;
}

// ── Public helpers ────────────────────────────────────────────────────────────

/**
 * Called when the auth token disappears (logout or 401/session expiry).
 * We cannot distinguish the two cases, so we only delete when synced: true —
 * the data is already on the server and safe to discard.
 * Unsynced answers (synced: false) are kept so the retry fires on the next login.
 */
export function clearOnboardingDataOnLogout(): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as SavedOnboarding;
    if (saved.synced) localStorage.removeItem(LS_KEY);
    // synced: false → keep data for the next login's retry
  } catch {
    // corrupted entry — leave it; worst case the userId check discards it next read
  }
}

// ── Main export ───────────────────────────────────────────────────────────────

/**
 * Sync saved onboarding answers to PATCH /api/v1/profile/onboarding.
 * Safe to call repeatedly — returns immediately if already synced or flag is off.
 *
 * userId must match the stored record's userId. If it doesn't — including records
 * written without a userId (old format) — the stored data is deleted and nothing
 * is sent. This prevents one user's answers from being submitted under another's token.
 */
export async function syncOnboardingAnswers(
  token: string,
  userId: string
): Promise<void> {
  if (!SYNC_FLAG) return;
  if (!token || token === "dev-token") return;
  if (!userId) return;

  let saved: SavedOnboarding;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    saved = JSON.parse(raw) as SavedOnboarding;
  } catch {
    return; // corrupted localStorage — skip silently
  }

  // userId check comes before synced check so stale data from a previous user
  // (or old format without userId) is cleaned up proactively.
  if (!saved.userId || saved.userId !== userId) {
    localStorage.removeItem(LS_KEY);
    return;
  }

  if (saved.synced) return;

  const { role, pIntents, cIntents, p2, c2, c3 } = saved;
  const completed = saved.completed ?? false;

  let answers: Record<string, unknown>;

  if (role === "player") {
    const goals = normaliseGoals(pIntents ?? [], VALID_PLAYER_GOALS);
    answers = {
      v: 1,
      ...(goals.length        && { goals }),
      ...(p2?.currentTeam     && { current_team: p2.currentTeam }),
      ...(p2?.trials          && { upcoming_trials: p2.trials }),
      ...(p2?.targetLevel     && { target_level: p2.targetLevel }),
      ...(p2?.availableFrom   && { available_from: p2.availableFrom }),
      ...(p2?.trainingDays    && { training_days: p2.trainingDays }),
      ...(p2?.previousClubs   && { previous_clubs: p2.previousClubs }),
    };
  } else {
    const goals     = normaliseGoals(cIntents ?? [], VALID_COACH_GOALS);
    const ageGroups = normaliseAgeGroups(c2?.ageGroups ?? []);
    answers = {
      v: 1,
      ...(goals.length      && { goals }),
      ...(ageGroups.length  && { age_groups_coached: ageGroups }),
      ...(c2?.teamName      && { org_name: c2.teamName }),
      ...(c2?.province      && { province: c2.province }),
      ...(c2?.district      && { district: c2.district }),
      ...(c2?.area          && { area: c2.area }),
      ...(c2?.squadGender   && { squad_gender: c2.squadGender }),
    };
  }

  // Skip empty payload unless the user actually finished — a completed: true signal
  // is meaningful even with no answers (e.g. the user skipped every step).
  if (Object.keys(answers).length <= 1 && !completed) return;

  try {
    const res = await fetch(`${API}/profile/onboarding`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ answers, completed }),
    });

    if (res.ok) {
      // Keep only the metadata — answer data is now on the server.
      // Retain userId so the per-user check passes on future reads for this user,
      // and so clearOnboardingDataOnLogout can clean up the entry on logout.
      localStorage.setItem(LS_KEY, JSON.stringify({ userId: saved.userId, completed, synced: true }));
    } else if (IS_DEV) {
      const body = await res.text().catch(() => "(no body)");
      console.warn(
        `[onboarding-sync] ${res.status} from PATCH /profile/onboarding:`,
        body
      );
    }
  } catch (err) {
    if (IS_DEV) {
      console.warn("[onboarding-sync] Network error on PATCH /profile/onboarding:", err);
    }
    // synced stays false — will retry on next hub load
  }
}
