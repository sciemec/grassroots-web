"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuthStore } from "@/lib/auth-store";
import { PublicNavbar } from "@/components/layout/public-navbar";
import StrongCaseTip from "@/components/sponsorship/StrongCaseTip";
import MediaManager from "@/components/sponsorship/MediaManager";
import EligibilityChecklist from "@/components/sponsorship/EligibilityChecklist";
import { CheckCircle2, ExternalLink, Loader2, Plus, Trash2, Upload } from "lucide-react";
import api from "@/lib/api";
import type { AxiosError } from "axios";
import { trackCustomEvent } from "@/lib/meta-pixel";

// ── Reference data ────────────────────────────────────────────────────────────

const SPORTS = [
  "Football", "Rugby", "Athletics", "Netball",
  "Basketball", "Cricket", "Swimming", "Tennis", "Volleyball", "Hockey",
];

const CATEGORIES = [
  { value: "kit_and_equipment",  label: "Kit & Equipment" },
  { value: "tournament_fees",    label: "Tournament Fees" },
  { value: "training_camp",      label: "Training Camp" },
  { value: "coaching_fees",      label: "Coaching Fees" },
  { value: "transport",          label: "Transport" },
  { value: "academic_support",   label: "Academic Support" },
  { value: "medical",            label: "Medical / Physio" },
  { value: "registration_fees",  label: "Registration Fees" },
  { value: "equipment",          label: "Equipment" },
  { value: "other",              label: "Other" },
];

const AGE_GROUPS = [
  { value: "under_13", label: "Under 13" },
  { value: "13_17",    label: "13–17" },
  { value: "18_plus",  label: "18+" },
];

const SUPPORT_METHODS = [
  { value: "send_money_directly", label: "Send money directly to a named account (EcoCash, OneMoney, InnBucks, or bank)" },
  { value: "items_direct",        label: "Items delivered directly to the athlete" },
  { value: "pay_supplier",        label: "Pay a named shop or supplier on the athlete's behalf" },
  { value: "pay_institution",     label: "Pay the school or academy directly" },
  { value: "add_later",           label: "Add payment details later — I'll fill these in before submitting for review" },
];

const MONEY_PROVIDERS = ["EcoCash", "OneMoney", "InnBucks", "Bank transfer"];

const MINOR_GROUPS = new Set(["under_13", "13_17"]);

// ── Types ─────────────────────────────────────────────────────────────────────

interface NeedRow { tempId: string; id?: string; item: string; qty: number; unit_cost_cents: number; needs_pricing?: boolean; catalogue_item_id?: string; size?: string; why?: string }

interface Reward {
  id: string; title: string; description: string | null; amount_cents: number | null;
  quantity_limit: number | null; claimed_count: number; needs_address: boolean;
  duration: string | null; photo_url: string | null; sort_order: number;
}

const REWARD_TEMPLATES = [
  { label: 'WhatsApp thank-you voice note',           title: 'WhatsApp thank-you voice note',                            description: 'A personal thank-you voice note sent to you on WhatsApp from the team.',                                                                   amount: 2,   duration: '' },
  { label: 'Shout-out on team WhatsApp/Facebook',     title: 'Shout-out on team WhatsApp status/Facebook',              description: 'Your name or business mentioned in a shout-out on our WhatsApp status and Facebook page.',                                              amount: 5,   duration: '' },
  { label: 'Name on the Wall of Supporters',          title: 'Name on the Wall of Supporters',                          description: 'Your name added to our Wall of Supporters — a permanent record of everyone who helped make this happen.',                               amount: 5,   duration: '' },
  { label: 'Signed team photo (digital)',             title: 'Signed team photo (digital)',                             description: 'A digital photo of the team, signed by the players, sent to you by email or WhatsApp.',                                                 amount: 10,  duration: '' },
  { label: 'Mention in a Match Eye highlight video',  title: 'Mention in a Match Eye highlight video',                  description: 'Your name or business mentioned in a highlight video posted on GrassRoots Match Eye.',                                                   amount: 15,  duration: '' },
  { label: 'Signed team photo (printed)',             title: 'Signed team photo (printed)',                             description: 'A printed and signed team photo posted to your address.',                                                                               amount: 20,  duration: '' },
  { label: 'Invite to watch a home match',            title: 'Invite to watch a home match',                            description: 'An invitation to attend one of our home matches as our guest.',                                                                         amount: 25,  duration: 'One match' },
  { label: 'Present the man-of-the-match award',      title: 'Present the man-of-the-match award',                      description: 'The honour of presenting the man-of-the-match award at one of our home games.',                                                         amount: 50,  duration: 'One match' },
  { label: 'Name on the team banner for the season',  title: 'Name on the team banner for the season',                  description: "Your name or business logo displayed on the team's banner at every home match for the full season.",                                    amount: 50,  duration: 'Full season' },
  { label: 'Business logo on bibs/training kit',      title: 'Business logo on bibs/training kit',                      description: "Your business logo printed on the team's training bibs or training kit for the season.",                                               amount: 100, duration: 'Full season' },
  { label: 'Group coaching clinic',                   title: "Group coaching clinic for the supporter's community",     description: 'A group coaching clinic run by our coaches for your community, school, or organisation.',                                               amount: 150, duration: '' },
  { label: 'Kit Sponsor',                             title: 'Kit Sponsor (logo on match kit + team photo)',            description: 'Your business logo on the official match kit for the season, plus a framed team photo to display in your business.',                    amount: 250, duration: 'Full season' },
  { label: 'Custom',                                  title: '',                                                        description: '',                                                                                                                                      amount: 0,   duration: '' },
] as const;

const DURATION_OPTIONS = ['One match', '1 month', '3 months', '6 months', 'Full season', 'Custom'] as const;

// ── Sub-components ────────────────────────────────────────────────────────────

function StepBar({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex items-center gap-1.5 mb-6">
      {Array.from({ length: total }).map((_, i) => (
        <div key={i} className="h-1.5 rounded-full flex-1 transition-colors"
          style={{ backgroundColor: i < step ? "#1a5c2a" : "#e5e7eb" }} />
      ))}
    </div>
  );
}

function FieldError({ msg }: { msg?: string }) {
  if (!msg) return null;
  return <p className="text-xs text-red-600 mt-0.5">{msg}</p>;
}

function SectionNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3 text-xs text-amber-800">
      {children}
    </div>
  );
}

function fmt(cents: number) {
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// ── Main component ────────────────────────────────────────────────────────────

// useSearchParams() is the correct API for client components: it updates reactively
// on client-side navigation (router.replace / router.push), unlike the searchParams
// prop which is only reliable in server components.
function NewSponsorshipWizardInner() {
  const user           = useAuthStore((s) => s.user);
  const token          = useAuthStore((s) => s.token);
  const hydrated       = useAuthStore((s) => s._hasHydrated);
  const router         = useRouter();
  const searchParamsHook = useSearchParams();

  // ── Wizard state ──────────────────────────────────────────────────────────
  const [step,    setStep]    = useState(1);
  const TOTAL_STEPS = 6;

  // Draft case created after step 1
  const [draftId,       setDraftId]       = useState<string | null>(null);
  const [caseStatus,    setCaseStatus]    = useState<string>("draft");
  const [submitting,    setSubmitting]    = useState(false);
  const [submitError,   setSubmitError]   = useState<string | null>(null);
  const [creating,      setCreating]      = useState(false);
  const [saving,        setSaving]        = useState(false);
  const [topError,      setTopError]      = useState<string | null>(null);
  const [fieldErrors,   setFieldErrors]   = useState<Record<string, string>>({});

  // Step 1 — Basics
  const [title,    setTitle]    = useState("");
  const [sport,    setSport]    = useState("");
  const [category, setCategory] = useState("");
  const [beneficiaryType, setBeneficiaryType] = useState<"player" | "team">("player");

  // Step 2 — Athlete
  const [ageGroup,    setAgeGroup]    = useState("");
  const [province,    setProvince]    = useState("");
  const [storyShort,  setStoryShort]  = useState("");
  // Minor / guardian
  const [guardianName,         setGuardianName]         = useState("");
  const [guardianRelationship, setGuardianRelationship] = useState("");
  const [guardianWhatsapp,     setGuardianWhatsapp]     = useState("");

  // Step 3 — Guided story answers (4 questions)
  const [storyWho,      setStoryWho]      = useState("");  // (a) who are you?
  const [storyCurrent,  setStoryCurrent]  = useState("");  // (b) what are you using now?
  const [storyImpact,   setStoryImpact]   = useState("");  // (c) what will this help you do?
  const [storyUpcoming, setStoryUpcoming] = useState("");  // (d) anything coming up? (optional)
  // Final story — written by user or generated by THUTO from the 4 answers above
  const [story,              setStory]              = useState("");
  const [thutoDrafting,      setThutoDrafting]      = useState(false);
  const [thutoDraftError,    setThutoDraftError]    = useState<string | null>(null);
  const [thutoDraftCount,    setThutoDraftCount]    = useState(0); // 0–5 (from API rate-limit header)

  // Step 3 — Kit catalogue
  interface CatalogueItem { id: string; name: string; category: string; sizes: string[] | null; price_usd: string }
  const [catalogue,       setCatalogue]       = useState<CatalogueItem[]>([]);
  const [catalogueLoading,setCatalogueLoading]= useState(false);
  // Inline picker state — what the user is selecting before hitting "Add"
  const [pickId,          setPickId]          = useState("");   // catalogue_item_id
  const [pickSize,        setPickSize]        = useState("");
  const [pickQty,         setPickQty]         = useState("1");
  const [pickWhy,         setPickWhy]         = useState("");
  const [pickError,       setPickError]       = useState<string | null>(null);

  // Step 6 — THUTO advisory (strength check)
  interface AdvisoryItem { item: string; met: boolean; tip: string }
  const [advisoryItems,   setAdvisoryItems]   = useState<AdvisoryItem[]>([]);
  const [advisoryLoading, setAdvisoryLoading] = useState(false);
  const [advisoryError,   setAdvisoryError]   = useState<string | null>(null);

  const [supportMethod, setSupportMethod] = useState("");
  const [deadline,      setDeadline]      = useState("");
  const [needItems,     setNeedItems]     = useState<NeedRow[]>([]);

  // Step 3 — Payee details
  const [payeeMethod,          setPayeeMethod]          = useState("");
  // send_money_directly fields
  const [payeeProvider,        setPayeeProvider]        = useState("");
  const [payeeAccountName,     setPayeeAccountName]     = useState("");
  const [payeeAccountNumber,   setPayeeAccountNumber]   = useState("");
  // legacy fields
  const [payeeName,            setPayeeName]            = useState("");
  const [payeeTown,            setPayeeTown]            = useState("");
  const [payeeContact,         setPayeeContact]         = useState("");
  const [payeePhone,           setPayeePhone]           = useState("");
  const [payeePaymentMethod,   setPayeePaymentMethod]   = useState("");
  const [payeeInstructions,    setPayeeInstructions]    = useState("");
  const [payeeQuoteUrl,        setPayeeQuoteUrl]        = useState("");
  const [payeeUploading,       setPayeeUploading]       = useState(false);
  const [payeeSaving,          setPayeeSaving]          = useState(false);
  const [payeeQuoteError,      setPayeeQuoteError]      = useState<string | null>(null);

  // Step 4 — Media
  const [hasCover,    setHasCover]    = useState(false);
  const [publicCode,  setPublicCode]  = useState<string | null>(null);

  // ── Resume & autosave ─────────────────────────────────────────────────────
  const resumeId = searchParamsHook?.get('case') ?? null;
  const forceNew  = searchParamsHook?.get('new') === '1';
  const [resumeLoading, setResumeLoading] = useState(!!resumeId);
  type SaveStatus = "idle" | "saving" | "saved" | "error";
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const autoSaveRef   = useRef<ReturnType<typeof setTimeout> | null>(null);
  const creatingRef   = useRef(false); // in-flight guard — prevents double-POST

  // Manual "Save draft" button state
  type DraftSaveStatus = "idle" | "saving" | "saved" | "error";
  const [draftSaveStatus, setDraftSaveStatus] = useState<DraftSaveStatus>("idle");
  const [draftSaveError,  setDraftSaveError]  = useState<string | null>(null);
  const [resumeError,    setResumeError]    = useState<string | null>(null);
  const [resumeRetryKey, setResumeRetryKey] = useState(0);
  // draftPrompt: when latest-draft finds an existing draft, ask the user before resuming
  const [draftPrompt, setDraftPrompt] = useState<{ id: string; title: string } | null>(null);
  // Fallback: when useSearchParams() returns null on first render (Next.js 14 SSR pass),
  // latest-draft sets this so the resume effect can fire even if router.replace is a no-op.
  const [pendingResumeId, setPendingResumeId] = useState<string | null>(null);

  // Step 5 — Rewards
  const [rewards,          setRewards]          = useState<Reward[]>([]);
  const [rewardsLoading,   setRewardsLoading]   = useState(false);
  const [rewardTemplate,   setRewardTemplate]   = useState("");
  const [rewardTitle,      setRewardTitle]      = useState("");
  const [rewardDesc,       setRewardDesc]       = useState("");
  const [rewardAmount,     setRewardAmount]     = useState("");
  const [rewardLimitOn,    setRewardLimitOn]    = useState(false);
  const [rewardLimit,      setRewardLimit]      = useState("");
  const [rewardNeedsAddr,  setRewardNeedsAddr]  = useState(false);
  const [rewardSaving,     setRewardSaving]     = useState(false);
  const [rewardAddError,   setRewardAddError]   = useState<string | null>(null);
  const [rewardDeleteError,setRewardDeleteError]= useState<string | null>(null);
  const [rewardPhotoUploading, setRewardPhotoUploading] = useState<Record<string, boolean>>({});
  const [rewardDuration,       setRewardDuration]       = useState("");
  const [rewardCustomDuration, setRewardCustomDuration] = useState("");
  const [editingRewardId,      setEditingRewardId]      = useState<string | null>(null);
  const [editRewardData,       setEditRewardData]       = useState<{
    title: string; description: string; amount: string;
    limitOn: boolean; limit: string; duration: string; customDuration: string;
  } | null>(null);
  const [editRewardSaving,  setEditRewardSaving]  = useState(false);
  const [editRewardError,   setEditRewardError]   = useState<string | null>(null);
  const [needDeleteError, setNeedDeleteError] = useState<string | null>(null);

  const isCoach   = user?.role === "coach" || user?.role === "admin";
  const isMinor   = MINOR_GROUPS.has(ageGroup);
  const forParam  = searchParamsHook?.get('for') ?? null;
  const typeParam = searchParamsHook?.get('type') ?? null;
  const forPlayer = isCoach && forParam === 'player';
  // ?type=team and ?for=team both use the team path (createDraftForTeam + team-specific fields)
  const forTeam   = isCoach && (forParam === 'team' || typeParam === 'team');

  // effectiveResumeId: URL ?case= param OR the ID returned by latest-draft when
  // useSearchParams() was null on first render (Next.js 14 can return null before hydration).
  const effectiveResumeId = resumeId ?? pendingResumeId;

  // Guardian child picker — shown when the logged-in user has active guardian_links
  interface GuardianChild { id: string; name: string; age_group: string; avatar_url: string | null }
  const [guardianChildren,        setGuardianChildren]        = useState<GuardianChild[]>([]);
  const [guardianChildrenLoading, setGuardianChildrenLoading] = useState(false);
  const [selectedChildId,         setSelectedChildId]         = useState<string | null>(null);

  // Squad member picker — shown when coach arrives with ?for=player
  interface SquadMember { id: string; name: string; position: string; age_phase: string }
  const [squadMembers,           setSquadMembers]           = useState<SquadMember[]>([]);
  const [squadLoading,           setSquadLoading]           = useState(false);
  const [selectedSquadMemberId,  setSelectedSquadMemberId]  = useState<string | null>(null);

  // Team case extra fields — used when ?for=team
  const [beneficiaryName,       setBeneficiaryName]       = useState("");
  const [coachDeclaration,      setCoachDeclaration]      = useState(false);
  const [teamGuardianConsent,   setTeamGuardianConsent]   = useState(false);

  useEffect(() => {
    if (!hydrated) return;
    if (!user) router.replace("/login");
  }, [hydrated, user, router]);

  // Pre-select "team" when arriving from Coach Hub with ?type=team and no draft to resume
  useEffect(() => {
    if (searchParamsHook?.get('type') === 'team' && !resumeId) {
      setBeneficiaryType('team');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParamsHook]);

  // Load squad members when coach arrives with ?for=player
  useEffect(() => {
    if (!hydrated || !token || !forPlayer) return;
    setSquadLoading(true);
    api.get('/coach/squad-members', { signal: AbortSignal.timeout(15_000) })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r) => { setSquadMembers((r.data as any)?.data ?? []); })
      .catch(() => { /* silent — picker shows "no squad members" */ })
      .finally(() => setSquadLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, token, forPlayer]);

  // ── Resume from ?case={id} or pendingResumeId ────────────────────────────
  // Req 8: fires FIRST as soon as effectiveResumeId is known.
  // Req 7: 15 s hard timeout — AbortController so cleanup cancels in-flight request.
  useEffect(() => {
    if (!hydrated || !token || !user || !effectiveResumeId) return;
    // Skip re-hydration when we already hold this draft in state — happens right
    // after createDraft() fires router.replace on the same component instance.
    if (effectiveResumeId === draftId) { setResumeLoading(false); return; }
    setResumeLoading(true);
    setResumeError(null);
    const ctrl = new AbortController();
    const tid  = setTimeout(() => ctrl.abort(), 15_000);

    api.get(`/sponsorships/${effectiveResumeId}/detail`, { signal: ctrl.signal })
      .then((res) => {
        clearTimeout(tid);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const d = (res.data as any)?.data;
        if (!d || !["draft", "pending_vouch", "in_review", "changes_requested"].includes(d.status) || d.owner_user_id !== user.id) {
          setResumeError("This case is not available to edit. It may not exist, or it may have been closed or published.");
          return;
        }
        setCaseStatus(d.status);
        setDraftId(d.id);
        if (d.public_code) setPublicCode(d.public_code);
        setTitle(d.title ?? "");
        setSport(d.sport ?? "");
        setCategory(d.category ?? "");
        setBeneficiaryType(d.beneficiary_type ?? "player");
        setAgeGroup(d.age_group ?? "");
        setProvince(d.province ?? "");
        setStoryShort(d.story_short ?? "");
        setStory(d.story ?? "");
        // Restore guided story answers if saved
        if (d.story_answers && typeof d.story_answers === 'object') {
          const sa = d.story_answers as Record<string, string>;
          if (sa.who)      setStoryWho(sa.who);
          if (sa.current)  setStoryCurrent(sa.current);
          if (sa.impact)   setStoryImpact(sa.impact);
          if (sa.upcoming) setStoryUpcoming(sa.upcoming);
        }
        setSupportMethod(d.suggested_payee ?? "");
        setDeadline(d.deadline_at ? (d.deadline_at as string).substring(0, 10) : "");
        setGuardianName(d.guardian_name ?? "");
        setGuardianRelationship(d.guardian_relationship ?? "");
        setGuardianWhatsapp(d.guardian_whatsapp ?? "");
        // If a ?step=N param is in the URL (e.g. from an eligibility fix link), honour it
        // so the user lands on the right step. Otherwise never move backwards.
        const urlStep = Number(searchParamsHook?.get("step") ?? "0");
        if (urlStep >= 1 && urlStep <= TOTAL_STEPS) {
          setStep(urlStep);
        } else {
          setStep((prev) => Math.max(prev, Math.min(d.wizard_step ?? 1, TOTAL_STEPS)));
        }

        // Secondary fetches — non-blocking, own 15 s timeouts
        api.get(`/sponsorships/${effectiveResumeId}/needs`, { signal: AbortSignal.timeout(15_000) })
          .then((r) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const rows = (r.data as any)?.data ?? [];
            if (rows.length > 0) setNeedItems(rows.map((row: { id: string; item: string; qty: number; unit_cost_cents: number }) => ({
              tempId: `srv_${row.id}`, id: row.id, item: row.item, qty: row.qty, unit_cost_cents: row.unit_cost_cents,
            })));
          })
          .catch(() => {});

        api.get(`/sponsorships/${effectiveResumeId}/payee-details`, { signal: AbortSignal.timeout(15_000) })
          .then((r) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const p = (r.data as any)?.data;
            if (!p) return;
            setPayeeMethod(p.method ?? "");
            setPayeeName(p.name ?? "");
            setPayeeTown(p.town ?? "");
            setPayeeContact(p.contact_name ?? "");
            setPayeePhone(p.contact_phone ?? "");
            setPayeePaymentMethod(p.payment_method ?? "");
            setPayeeInstructions(p.payment_instructions ?? "");
            setPayeeQuoteUrl(p.quote_file_url ?? "");
          })
          .catch(() => {});

        // Seed cover-photo state so step 4 is not falsely blocked on resume
        api.get(`/sponsorships/${effectiveResumeId}/media`, { signal: AbortSignal.timeout(15_000) })
          .then((r) => {
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            if (Array.isArray((r.data as any)?.data)) {
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              setHasCover((r.data as any).data.some((m: { is_cover: boolean }) => m.is_cover));
            }
          })
          .catch(() => {});
      })
      .catch((err) => {
        clearTimeout(tid);
        // Offline fallback — try localStorage regardless of error type
        try {
          const saved = localStorage.getItem(`grs_draft_${effectiveResumeId}`);
          if (saved) {
            const d = JSON.parse(saved) as Record<string, string | number>;
            if (d.title)                setTitle(String(d.title));
            if (d.sport)                setSport(String(d.sport));
            if (d.category)             setCategory(String(d.category));
            if (d.beneficiaryType)      setBeneficiaryType(d.beneficiaryType as "player" | "team");
            if (d.ageGroup)             setAgeGroup(String(d.ageGroup));
            if (d.province)             setProvince(String(d.province));
            if (d.storyShort)           setStoryShort(String(d.storyShort));
            if (d.story)                setStory(String(d.story));
            if (d.supportMethod)        setSupportMethod(String(d.supportMethod));
            if (d.deadline)             setDeadline(String(d.deadline));
            if (d.guardianName)         setGuardianName(String(d.guardianName));
            if (d.guardianRelationship) setGuardianRelationship(String(d.guardianRelationship));
            if (d.guardianWhatsapp)     setGuardianWhatsapp(String(d.guardianWhatsapp));
            setDraftId(effectiveResumeId);
            // Bug 5: Never move the step backwards (match the API resume path at line ~233)
            // Exception: ?step=N from a fix link is allowed to jump back
            const urlStepLs = Number(searchParamsHook?.get("step") ?? "0");
            if (urlStepLs >= 1 && urlStepLs <= TOTAL_STEPS) {
              setStep(urlStepLs);
            } else {
              setStep((prev) => Math.max(prev, Math.min(Number(d.step) || 1, TOTAL_STEPS)));
            }
            return; // restored from cache — no error shown
          }
        } catch { /* silent */ }
        // No localStorage fallback available
        const ax = err as AxiosError;
        const isTimeout = ax.code === "ERR_CANCELED" || (err as Error)?.name === "AbortError";
        setResumeError(
          isTimeout
            ? "Loading your draft timed out (15 s). Please check your connection and try again."
            : "Could not load your draft. Please check your connection and try again."
        );
      })
      .finally(() => setResumeLoading(false));

    return () => { clearTimeout(tid); ctrl.abort(); };
  // effectiveResumeId combines resumeId (URL) and pendingResumeId (from latest-draft when
  // searchParams hadn't loaded yet on first render). resumeRetryKey bumps to retry.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, token, user, effectiveResumeId, resumeRetryKey]);

  // ── Auto-resume: redirect to ?case={id} if the user already has a draft ───
  // Skipped when a draft ID is already known (effectiveResumeId) or ?new=1 is set.
  // Req 7: 15 s timeout — if Render is cold-starting, don't block the form forever.
  // FIX: effectiveResumeId and forceNew are in deps so the guard re-checks when
  // resumeId becomes available — useSearchParams() can return null on first render
  // in Next.js 14, causing auto-resume to fire even when ?case= is in the URL.
  // FIX: sets pendingResumeId so the resume effect fires even if router.replace
  // is a no-op (URL already contained ?case= but searchParams hadn't loaded yet).
  useEffect(() => {
    // forPlayer / forTeam always start fresh — never resume an existing draft
    if (!hydrated || !token || effectiveResumeId || forceNew || forPlayer || forTeam) return;
    const ctrl = new AbortController();
    const tid  = setTimeout(() => ctrl.abort(), 15_000);
    api.get(`/sponsorships/latest-draft`, { signal: ctrl.signal })
      .then((r) => {
        clearTimeout(tid);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const draft = (r.data as any)?.data;
        if (draft) {
          // Show "continue draft?" prompt instead of silently redirecting (prevents duplicate drafts)
          setDraftPrompt({ id: draft.id, title: draft.title ?? '' });
        }
      })
      .catch(() => { clearTimeout(tid); /* silent — user stays on blank form */ });
    return () => { clearTimeout(tid); ctrl.abort(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, token, effectiveResumeId, forceNew]);

  // ── localStorage sync — persist all fields once a draft exists ────────────
  useEffect(() => {
    if (!draftId) return;
    try {
      localStorage.setItem(`grs_draft_${draftId}`, JSON.stringify({
        title, sport, category, beneficiaryType, ageGroup, province,
        storyShort, story, supportMethod, deadline,
        guardianName, guardianRelationship, guardianWhatsapp, step,
      }));
    } catch { /* quota exceeded — silent */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftId, title, sport, category, beneficiaryType, ageGroup, province,
      storyShort, story, supportMethod, deadline,
      guardianName, guardianRelationship, guardianWhatsapp, step]);

  // ── Autosave — 2 s debounce on text fields, steps 1–3 ────────────────────
  useEffect(() => {
    if (!draftId || step > 3) return;
    if (autoSaveRef.current) clearTimeout(autoSaveRef.current);
    autoSaveRef.current = setTimeout(async () => {
      setSaveStatus("saving");
      const body: Record<string, unknown> = {
        title:    title.trim(),
        sport:    sport.toLowerCase(),
        category,
      };
      if (step >= 2) Object.assign(body, {
        age_group:   ageGroup  || null,
        province:    province.trim()   || null,
        story_short: storyShort.trim() || null,
      });
      if (step >= 3) Object.assign(body, {
        story:           story.trim(),
        suggested_payee: (supportMethod && supportMethod !== "add_later") ? supportMethod : null,
        deadline_at:     deadline      || null,
      });
      Object.assign(body, { is_minor_beneficiary: isMinor });
      if (isMinor && beneficiaryType === 'player') Object.assign(body, {
        guardian_name:         guardianName.trim()         || null,
        guardian_relationship: guardianRelationship.trim() || null,
        guardian_whatsapp:     guardianWhatsapp.trim()     || null,
      });
      if (MINOR_GROUPS.has(ageGroup) && beneficiaryType !== 'player') {
        Object.assign(body, { team_guardian_consent: teamGuardianConsent });
      }
      try {
        await api.patch(`/sponsorships/${draftId}`, body);
        setSaveStatus("saved");
        setTimeout(() => setSaveStatus("idle"), 2500);
      } catch {
        setSaveStatus("error");
      }
    }, 2000);
    return () => { if (autoSaveRef.current) clearTimeout(autoSaveRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, storyShort, story, deadline, province, ageGroup, supportMethod,
      guardianName, guardianRelationship, guardianWhatsapp]);

  // ── Retry autosave when network comes back ────────────────────────────────
  useEffect(() => {
    if (typeof window === "undefined") return;
    const retry = () => {
      if (saveStatus !== "error" || !draftId || step > 3) return;
      const saved = localStorage.getItem(`grs_draft_${draftId}`);
      if (!saved) return;
      try {
        const d = JSON.parse(saved) as Record<string, string | number>;
        const body: Record<string, unknown> = {
          title: d.title ?? "", sport: String(d.sport ?? "").toLowerCase(), category: d.category ?? "",
          age_group: d.ageGroup ?? null, province: d.province ?? null, story_short: d.storyShort ?? null,
          story: d.story ?? "", suggested_payee: d.supportMethod ?? null, deadline_at: d.deadline ?? null,
        };
        setSaveStatus("saving");
        api.patch(`/sponsorships/${draftId}`, body)
          .then(() => { setSaveStatus("saved"); setTimeout(() => setSaveStatus("idle"), 2500); })
          .catch(() => setSaveStatus("error"));
      } catch { /* silent */ }
    };
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saveStatus, draftId, token, step]);

  // Load kit catalogue on first render (used in step 3)
  useEffect(() => {
    if (!hydrated) return;
    setCatalogueLoading(true);
    api.get('/kit-catalogue', { signal: AbortSignal.timeout(15_000) })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .then((r) => { if (Array.isArray((r.data as any)?.data)) setCatalogue((r.data as any).data); })
      .catch(() => { /* silent — user can still use legacy free-text path */ })
      .finally(() => setCatalogueLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  // Req 6: only fetch guardian-children for accounts that can have guardian links
  // (admin and coach can never be guardians); separate from draft load; 15 s timeout.
  useEffect(() => {
    if (!hydrated || !token) return;
    if (user?.role === "admin" || user?.role === "coach") return;
    setGuardianChildrenLoading(true);
    api.get<{ data: GuardianChild[] }>(`/sponsorships/guardian-children`, { signal: AbortSignal.timeout(15_000) })
      .then((r) => { if (Array.isArray(r.data?.data)) setGuardianChildren(r.data.data); })
      .catch(() => { /* timeout or error — guardian picker simply stays hidden */ })
      .finally(() => setGuardianChildrenLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, token]);

  if (!hydrated || !user) return null;

  if (resumeLoading) {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
        <PublicNavbar />
        <div className="max-w-xl mx-auto px-4 py-8">
          <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4 animate-pulse">
            <div className="h-4 bg-gray-100 rounded w-1/3" />
            <div className="h-4 bg-gray-100 rounded w-2/3" />
            <div className="h-32 bg-gray-100 rounded-xl" />
            <p className="text-xs text-center text-gray-400 !mt-6">Loading your draft…</p>
          </div>
        </div>
      </div>
    );
  }

  if (resumeError) {
    return (
      <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
        <PublicNavbar />
        <div className="max-w-xl mx-auto px-4 py-8">
          <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
              {resumeError}
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => { setResumeError(null); setResumeRetryKey((k) => k + 1); }}
                className="flex-1 bg-[#1a5c2a] text-white text-sm font-semibold py-2.5 rounded-xl hover:bg-[#145222] transition-colors"
              >
                Retry
              </button>
              <a
                href="/sponsorships/new?new=1"
                className="flex-1 border border-gray-300 text-gray-700 text-sm font-medium py-2.5 rounded-xl hover:bg-gray-50 transition-colors text-center"
              >
                Start a new case
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Step validation ───────────────────────────────────────────────────────

  const canContinue = () => {
    if (step === 1) {
      if (title.trim().length <= 5 || !sport || !category) return false;
      if (forPlayer && !selectedSquadMemberId) return false;
      if (forTeam && (!beneficiaryName.trim() || !coachDeclaration)) return false;
      if (guardianChildren.length > 0 && !selectedChildId) return false;
      return true;
    }
    if (step === 2) {
      if (!ageGroup) return false;
      if (isMinor && beneficiaryType === 'player' && (!guardianName.trim() || !guardianWhatsapp.trim())) return false;
      if (MINOR_GROUPS.has(ageGroup) && beneficiaryType !== 'player' && !teamGuardianConsent) return false;
      return true;
    }
    if (step === 3) {
      // Guided questions (a), (b), (c) are required; (d) is optional
      if (!storyWho.trim() || !storyCurrent.trim() || !storyImpact.trim()) return false;
      // Final story must be non-trivial (auto-drafted or user-written)
      if (story.trim().length <= 20 || !supportMethod) return false;
      // At least one need item required (story_needs gate enforces this at publish too)
      if (needItems.length === 0) return false;
      // No need rows with zero cost
      if (needItems.some((n) => n.unit_cost_cents <= 0)) return false;
      // Catalogue items require a 'why' (min 10 chars)
      if (needItems.some((n) => n.catalogue_item_id && (!n.why || n.why.trim().length < 10))) return false;
      // Payee validation skipped when user chose to add details later
      if (supportMethod !== "add_later") {
        // send_money_directly requires provider + account_name + account_number
        if (supportMethod === "send_money_directly" && !payeeProvider.trim()) return false;
        if (supportMethod === "send_money_directly" && !payeeAccountName.trim()) return false;
        if (supportMethod === "send_money_directly" && !payeeAccountNumber.trim()) return false;
        // pay_supplier requires a name and a quote upload
        if (supportMethod === "pay_supplier" && !payeeName.trim()) return false;
        if (supportMethod === "pay_supplier" && !payeeQuoteUrl.trim()) return false;
      }
      return true;
    }
    if (step === 4) return hasCover;
    return true; // steps 5 and 6 are optional / review
  };

  // ── Step 1: Create draft ──────────────────────────────────────────────────

  const createDraft = async (): Promise<string | null> => {
    if (creatingRef.current) return null; // prevent double-POST
    creatingRef.current = true;
    setCreating(true);
    setTopError(null);
    setFieldErrors({});
    try {
      const res = await api.post(`/sponsorships`, {
        title:            title.trim(),
        sport:            sport.toLowerCase(),
        category,
        beneficiary_type: beneficiaryType,
        wizard_step:      2,
        // Belt-and-suspenders: also set server-side, but explicit here fixes
        // cases where the idempotency cache returns an older null-player_id draft.
        ...(selectedChildId
          ? { player_id: selectedChildId }
          : (user?.role === "player" || user?.role === "athlete") && beneficiaryType === "player"
          ? { player_id: user.id }
          : {}),
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const json = res.data as any;
      const id: string = (json.data ?? json).id;
      setDraftId(id);
      trackCustomEvent('StartCase', { content_category: category });
      return id;
    } catch (err) {
      const ax = err as AxiosError<{ message?: string; errors?: Record<string, string[]> }>;
      if (ax.response?.status === 422 && ax.response.data?.errors) {
        const errs: Record<string, string> = {};
        for (const [f, msgs] of Object.entries(ax.response.data.errors)) errs[f] = msgs[0];
        setFieldErrors(errs);
      } else {
        const isTimeout = ax.code === "ERR_CANCELED" || (err as Error)?.name === "AbortError";
        setTopError(isTimeout ? "Request timed out. Please check your connection and try again." : ax.response?.data?.message ?? "Could not create case. Please try again.");
      }
      return null;
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  // ── Coach: create draft for a specific squad member ──────────────────────

  const createDraftForPlayer = async (): Promise<string | null> => {
    if (creatingRef.current) return null;
    creatingRef.current = true;
    setCreating(true);
    setTopError(null);
    setFieldErrors({});
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const res = await api.post('/sponsorships/for-player', {
        squad_member_id: selectedSquadMemberId,
        title:           title.trim(),
        sport:           sport.toLowerCase(),
        category,
        wizard_step:     2,
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const json = res.data as any;
      const id: string = (json.data ?? json).id;
      setDraftId(id);
      trackCustomEvent('StartCase', { content_category: category });
      return id;
    } catch (err) {
      const ax = err as AxiosError<{ message?: string; errors?: Record<string, string[]> }>;
      if (ax.response?.status === 422 && ax.response.data?.errors) {
        const errs: Record<string, string> = {};
        for (const [f, msgs] of Object.entries(ax.response.data.errors)) errs[f] = msgs[0];
        setFieldErrors(errs);
      } else {
        setTopError(ax.response?.data?.message ?? "Could not create case. Please try again.");
      }
      return null;
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  // ── Coach: create draft team case ─────────────────────────────────────────

  const createDraftForTeam = async (): Promise<string | null> => {
    if (creatingRef.current) return null;
    creatingRef.current = true;
    setCreating(true);
    setTopError(null);
    setFieldErrors({});
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const res = await api.post('/sponsorships/for-team', {
        title:             title.trim(),
        beneficiary_type:  beneficiaryType === 'player' ? 'team' : beneficiaryType,
        beneficiary_name:  beneficiaryName.trim(),
        sport:             sport.toLowerCase(),
        category,
        coach_declaration: coachDeclaration,
      });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const json = res.data as any;
      const id: string = (json.data ?? json).id;
      setDraftId(id);
      trackCustomEvent('StartCase', { content_category: category });
      return id;
    } catch (err) {
      const ax = err as AxiosError<{ message?: string; errors?: Record<string, string[]> }>;
      if (ax.response?.status === 422 && ax.response.data?.errors) {
        const errs: Record<string, string> = {};
        for (const [f, msgs] of Object.entries(ax.response.data.errors)) errs[f] = msgs[0];
        setFieldErrors(errs);
      } else {
        setTopError(ax.response?.data?.message ?? "Could not create team case. Please try again.");
      }
      return null;
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  };

  // ── PATCH helper ─────────────────────────────────────────────────────────

  const patchDraft = async (id: string, body: Record<string, unknown>): Promise<boolean> => {
    setSaving(true);
    setTopError(null);
    setFieldErrors({});
    try {
      await api.patch(`/sponsorships/${id}`, body);
      return true;
    } catch (err) {
      const ax = err as AxiosError<{ message?: string; errors?: Record<string, string[]> }>;
      const isTimeout = ax.code === "ERR_CANCELED" || (err as Error)?.name === "AbortError";
      const errs = ax.response?.data?.errors;
      if (errs) {
        const fe: Record<string, string> = {};
        for (const [f, msgs] of Object.entries(errs)) fe[f] = (msgs as string[])[0];
        setFieldErrors(fe);
        setTopError(Object.values(errs).flat().join(" "));
      } else {
        setTopError(isTimeout ? "Request timed out. Please check your connection and try again." : ax.response?.data?.message ?? "Could not save. Please try again.");
      }
      return false;
    } finally {
      setSaving(false);
    }
  };

  // ── POST need items ───────────────────────────────────────────────────────

  const postNeedItems = async (id: string) => {
    // Only POST rows that haven't been saved yet (no id from API)
    const newRows = needItems.filter((ni) => !ni.id);
    for (const ni of newRows) {
      try {
        const r = await api.post(`/sponsorships/${id}/needs`, {
          item:               ni.item,
          qty:                ni.qty,
          unit_cost_cents:    ni.unit_cost_cents,
          catalogue_item_id:  ni.catalogue_item_id ?? null,
          size:               ni.size ?? null,
          why:                ni.why ?? null,
        });
        // Track the returned id so we don't re-post on the next save
        if (r.data?.data?.id) {
          setNeedItems((prev) => prev.map((row) =>
            row.tempId === ni.tempId ? { ...row, id: r.data.data.id } : row
          ));
        }
      } catch { /* non-blocking — owner can add from case page */ }
    }
  };

  // ── THUTO story draft ─────────────────────────────────────────────────────
  const handleDraftStory = async () => {
    if (!draftId || !storyWho.trim() || !storyCurrent.trim() || !storyImpact.trim()) return;
    setThutoDrafting(true);
    setThutoDraftError(null);
    try {
      const res = await api.post<{ story: string }>(`/sponsorships/${draftId}/draft-story`, {
        answers: {
          who:      storyWho.trim(),
          current:  storyCurrent.trim(),
          impact:   storyImpact.trim(),
          upcoming: storyUpcoming.trim() || null,
        },
      });
      if (res.data?.story) {
        setStory(res.data.story);
        setThutoDraftCount((c) => c + 1);
      }
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setThutoDraftError(ax.response?.data?.message ?? "THUTO couldn't draft the story. Please write it yourself.");
    } finally {
      setThutoDrafting(false);
    }
  };

  // ── Advisory (step 6 strength check) ─────────────────────────────────────
  const handleAdvisoryCheck = async () => {
    if (!draftId) return;
    setAdvisoryLoading(true);
    setAdvisoryError(null);
    try {
      const res = await api.get<{ data: AdvisoryItem[] }>(`/sponsorships/${draftId}/advisory`);
      setAdvisoryItems(res.data?.data ?? []);
    } catch {
      setAdvisoryError("Could not load advisory. Please try again.");
    } finally {
      setAdvisoryLoading(false);
    }
  };

  // ── Reward helpers ────────────────────────────────────────────────────────

  const SAFEGUARDING_WORDS = ['private', 'one-on-one', '1-on-1', 'personal session'];

  const checkRewardSafeguarding = (title: string, desc: string): string | null => {
    const isProtected = isMinor || beneficiaryType === 'team';
    if (!isProtected) return null;
    const text = (title + ' ' + desc).toLowerCase();
    for (const word of SAFEGUARDING_WORDS) {
      if (text.includes(word)) {
        return 'This reward appears to offer private or one-to-one contact. For safeguarding reasons this is not permitted for cases involving minors or groups — please rephrase.';
      }
    }
    return null;
  };

  const loadRewards = (id: string) => {
    setRewardsLoading(true);
    api.get<{ data: Reward[] }>(`/sponsorships/${id}/rewards`)
      .then((r) => { if (r.data?.data) setRewards(r.data.data); })
      .catch(() => {})
      .finally(() => setRewardsLoading(false));
  };

  const applyTemplate = (label: string) => {
    const tpl = REWARD_TEMPLATES.find((t) => t.label === label);
    if (!tpl) return;
    setRewardTitle(tpl.title);
    setRewardDesc(tpl.description);
    setRewardAmount(tpl.amount > 0 ? String(tpl.amount) : '');
    setRewardDuration(tpl.duration);
    setRewardCustomDuration('');
  };

  const addReward = async () => {
    if (!draftId || !rewardTitle.trim()) return;
    const safeguardMsg = checkRewardSafeguarding(rewardTitle, rewardDesc);
    if (safeguardMsg) { setRewardAddError(safeguardMsg); return; }
    setRewardSaving(true);
    setRewardAddError(null);
    try {
      const duration = rewardDuration === 'Custom' ? rewardCustomDuration.trim() : rewardDuration;
      const res = await api.post<{ data: Reward }>(`/sponsorships/${draftId}/rewards`, {
        title:          rewardTitle.trim(),
        description:    rewardDesc.trim() || null,
        amount_cents:   rewardAmount ? Math.round(parseFloat(rewardAmount) * 100) : null,
        quantity_limit: rewardLimitOn && rewardLimit ? parseInt(rewardLimit, 10) : null,
        needs_address:  rewardNeedsAddr,
        duration:       duration || null,
      });
      if (res.data?.data) {
        setRewards((r) => [...r, res.data.data]);
        setRewardTemplate(""); setRewardTitle(""); setRewardDesc("");
        setRewardAmount(""); setRewardLimitOn(false); setRewardLimit("");
        setRewardNeedsAddr(false); setRewardDuration(""); setRewardCustomDuration("");
      }
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setRewardAddError(ax.response?.data?.message ?? "Could not add reward. Please try again.");
    } finally {
      setRewardSaving(false);
    }
  };

  const updateReward = async (rewardId: string) => {
    if (!draftId || !editRewardData) return;
    const safeguardMsg = checkRewardSafeguarding(editRewardData.title, editRewardData.description);
    if (safeguardMsg) { setEditRewardError(safeguardMsg); return; }
    setEditRewardSaving(true);
    setEditRewardError(null);
    try {
      const duration = editRewardData.duration === 'Custom' ? editRewardData.customDuration.trim() : editRewardData.duration;
      const res = await api.patch<{ data: Reward }>(`/sponsorships/${draftId}/rewards/${rewardId}`, {
        title:          editRewardData.title.trim(),
        description:    editRewardData.description.trim() || null,
        amount_cents:   editRewardData.amount ? Math.round(parseFloat(editRewardData.amount) * 100) : null,
        quantity_limit: editRewardData.limitOn && editRewardData.limit ? parseInt(editRewardData.limit, 10) : null,
        duration:       duration || null,
      });
      setRewards((r) => r.map((x) => x.id === rewardId ? res.data.data : x));
      setEditingRewardId(null);
      setEditRewardData(null);
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setEditRewardError(ax.response?.data?.message ?? "Could not save changes. Please try again.");
    } finally {
      setEditRewardSaving(false);
    }
  };

  const deleteReward = async (rewardId: string) => {
    if (!draftId) return;
    setRewardDeleteError(null);
    try {
      await api.delete(`/sponsorships/${draftId}/rewards/${rewardId}`);
      setRewards((r) => r.filter((x) => x.id !== rewardId));
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setRewardDeleteError(ax.response?.data?.message ?? "Could not remove reward. Please try again.");
    }
  };

  const uploadRewardPhoto = async (rewardId: string, file: File) => {
    if (!draftId) return;
    setRewardPhotoUploading((prev) => ({ ...prev, [rewardId]: true }));
    try {
      const form = new FormData();
      form.append('photo', file);
      const res = await api.post<{ photo_url: string }>(
        `/sponsorships/${draftId}/rewards/${rewardId}/photo`,
        form,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      if (res.data?.photo_url) {
        setRewards((prev) => prev.map((r) =>
          r.id === rewardId ? { ...r, photo_url: res.data.photo_url } : r
        ));
      }
    } catch { /* non-blocking */ }
    finally {
      setRewardPhotoUploading((prev) => ({ ...prev, [rewardId]: false }));
    }
  };

  // ── "Continue" / "Back" ───────────────────────────────────────────────────

  const handleContinue = async () => {
    setTopError(null);
    if (!canContinue()) {
      if (step === 4 && !hasCover) setTopError("Please add and set a cover photo before continuing.");
      return;
    }

    if (step === 1) {
      if (draftId) {
        // Draft already exists (page was resumed) — PATCH all step-1 fields, never POST again.
        const ok = await patchDraft(draftId, {
          wizard_step:      2,
          title:            title.trim(),
          sport:            sport.toLowerCase(),
          category,
          beneficiary_type: beneficiaryType,
          ...(selectedChildId ? { player_id: selectedChildId } : {}),
        });
        if (!ok) return;
        setStep(2);
        return;
      }
      let id: string | null;
      if (forPlayer) {
        id = await createDraftForPlayer();
      } else if (forTeam) {
        id = await createDraftForTeam();
      } else {
        id = await createDraft();
      }
      if (!id) return;
      const forSuffix = forParam ? `&for=${forParam}` : '';
      router.replace(`/sponsorships/new?case=${id}${forSuffix}`);
      setStep(2);
      return;
    }

    const id = draftId!;

    if (step === 2) {
      const body: Record<string, unknown> = { age_group: ageGroup, province: province.trim() || null, story_short: storyShort.trim() || null, is_minor_beneficiary: isMinor };
      if (isMinor && beneficiaryType === 'player') {
        body.guardian_name         = guardianName.trim() || null;
        body.guardian_relationship = guardianRelationship.trim() || null;
        body.guardian_whatsapp     = guardianWhatsapp.trim() || null;
      }
      if (MINOR_GROUPS.has(ageGroup) && beneficiaryType !== 'player') {
        body.team_guardian_consent = teamGuardianConsent;
      }
      const ok = await patchDraft(id, body);
      if (!ok) return;
    }

    if (step === 3) {
      const body: Record<string, unknown> = {
        story:           story.trim(),
        story_answers:   {
          who:      storyWho.trim(),
          current:  storyCurrent.trim(),
          impact:   storyImpact.trim(),
          upcoming: storyUpcoming.trim() || null,
        },
        suggested_payee: supportMethod !== "add_later" ? supportMethod : null,
        deadline_at:     deadline || null,
        // target_cents will be synced by backend when needs are POSTed
      };
      const ok = await patchDraft(id, body);
      if (!ok) return;
      await postNeedItems(id);
      // Save payee details — blocking: errors stop advancement to step 4
      // Skipped when user chose "add_later" (DB CHECK constraint disallows that value)
      if (supportMethod && supportMethod !== "add_later") {
        setPayeeSaving(true);
        let payeeFailed = false;
        try {
          await api.put(`/sponsorships/${id}/payee-details`, {
            method:               supportMethod,
            provider:             payeeProvider.trim()       || null,
            account_name:         payeeAccountName.trim()    || null,
            account_number:       payeeAccountNumber.trim()  || null,
            name:                 payeeName.trim()           || null,
            town:                 payeeTown.trim()           || null,
            contact_name:         payeeContact.trim()        || null,
            contact_phone:        payeePhone.trim()          || null,
            payment_method:       payeePaymentMethod         || null,
            payment_instructions: payeeInstructions.trim()   || null,
            quote_file_url:       payeeQuoteUrl              || null,
          });
        } catch (err) {
          payeeFailed = true;
          const ax = err as AxiosError<{ message?: string; errors?: Record<string, string[]> }>;
          const errs = ax.response?.data?.errors;
          if (errs) {
            const fe: Record<string, string> = {};
            for (const [f, msgs] of Object.entries(errs)) fe[f] = (msgs as string[])[0];
            setFieldErrors((prev) => ({ ...prev, ...fe }));
            setTopError(Object.values(errs).flat().join(" "));
          } else {
            setTopError(ax.response?.data?.message ?? "Payment details could not be saved. Please check the fields and try again.");
          }
        } finally { setPayeeSaving(false); }
        if (payeeFailed) return;
      }
    }

    if (step === 4) {
      // No PATCH needed — MediaManager saved directly; just advance
    }

    if (step === 5) {
      // Packages and tiers saved incrementally via API; just advance
    }

    if (step === TOTAL_STEPS) {
      // Step 6 navigation is handled by handleSubmit / "View my case" link.
      return;
    }

    const nextStep = step + 1;

    // Persist furthest step reached (non-blocking — step is also saved in autosave/handleSaveDraft)
    if (draftId) {
      api.patch(`/sponsorships/${draftId}`, { wizard_step: nextStep }).catch(() => {});
    }

    // Lazy-load rewards when entering step 5
    if (nextStep === 5 && draftId) {
      loadRewards(draftId);
    }

    setStep(nextStep);
  };

  const handleBack = () => {
    setTopError(null);
    setFieldErrors({});
    setStep((s) => Math.max(1, s - 1));
  };

  // ── "Submit for review" (step 6, draft cases only) ────────────────────────

  const handleSubmit = async () => {
    if (!draftId) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await api.post(`/sponsorships/${draftId}/submit-for-vouch`);
      trackCustomEvent('SubmitCase');
      // Coach-created cases: go back to the coach cases list
      if (forPlayer || forTeam) {
        router.push('/coach/sponsorships');
      } else {
        router.push(`/account/cases/${draftId}`);
      }
    } catch (err) {
      const ax = err as AxiosError<{ message?: string }>;
      setSubmitError(ax.response?.data?.message ?? "Submit failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  // ── "Save draft" ──────────────────────────────────────────────────────────

  const handleSaveDraft = async () => {
    setDraftSaveStatus("saving");
    setDraftSaveError(null);
    setTopError(null);

    let id = draftId;

    // ── Step 1: no draft yet — create it first ───────────────────────────────
    if (!id) {
      if (!title.trim() || title.trim().length <= 5 || !sport || !category) {
        setDraftSaveStatus("error");
        setDraftSaveError("Please fill in Title, Sport and Category before saving.");
        return;
      }
      id = await createDraft();
      if (!id) {
        setDraftSaveStatus("error");
        setDraftSaveError("Could not save draft — check the fields above and try again.");
        setTopError(null);
        return;
      }
      router.replace(`/sponsorships/new?case=${id}`);
      await api.patch(`/sponsorships/${id}`, { wizard_step: 1 }).catch(() => {});
      setDraftSaveStatus("saved");
      return;
    }

    // ── Steps 2–6: PATCH all fields gathered so far + wizard_step ────────────
    const body: Record<string, unknown> = {
      wizard_step:      step,
      title:            title.trim(),
      sport:            sport.toLowerCase(),
      category,
      beneficiary_type: beneficiaryType,
    };
    if (step >= 2) Object.assign(body, {
      age_group:   ageGroup  || null,
      province:    province.trim()   || null,
      story_short: storyShort.trim() || null,
    });
    body.is_minor_beneficiary = isMinor;
    if (isMinor && beneficiaryType === 'player') Object.assign(body, {
      guardian_name:         guardianName.trim()         || null,
      guardian_relationship: guardianRelationship.trim() || null,
      guardian_whatsapp:     guardianWhatsapp.trim()     || null,
    });
    if (MINOR_GROUPS.has(ageGroup) && beneficiaryType !== 'player') {
      body.team_guardian_consent = teamGuardianConsent;
    }
    if (step >= 3) Object.assign(body, {
      story:           story.trim(),
      suggested_payee: (supportMethod && supportMethod !== "add_later") ? supportMethod : null,
      deadline_at:     deadline      || null,
    });

    try {
      await api.patch(`/sponsorships/${id}`, body);
    } catch (err) {
      setDraftSaveStatus("error");
      const ax = err as AxiosError<{ message?: string }>;
      const isTimeout = ax.code === "ERR_CANCELED" || (err as Error)?.name === "AbortError";
      setDraftSaveError(isTimeout ? "Request timed out — check your connection and try again." : ax.response?.data?.message ?? "Save failed. Please try again.");
      return;
    }

    if (step >= 3) await postNeedItems(id);

    if (step >= 3 && supportMethod && supportMethod !== "add_later") {
      try {
        await api.put(`/sponsorships/${id}/payee-details`, {
          method:               supportMethod,
          provider:             payeeProvider.trim()       || null,
          account_name:         payeeAccountName.trim()    || null,
          account_number:       payeeAccountNumber.trim()  || null,
          name:                 payeeName.trim()           || null,
          town:                 payeeTown.trim()           || null,
          contact_name:         payeeContact.trim()        || null,
          contact_phone:        payeePhone.trim()          || null,
          payment_method:       payeePaymentMethod         || null,
          payment_instructions: payeeInstructions.trim()   || null,
          quote_file_url:       payeeQuoteUrl              || null,
        });
      } catch (err) {
        // Non-blocking — case data is already saved; show payee field errors inline
        const ax = err as AxiosError<{ message?: string; errors?: Record<string, string[]> }>;
        const errs = ax.response?.data?.errors;
        if (errs) {
          const fe: Record<string, string> = {};
          for (const [f, msgs] of Object.entries(errs)) fe[f] = (msgs as string[])[0];
          setFieldErrors((prev) => ({ ...prev, ...fe }));
          setDraftSaveError(Object.values(errs).flat().join(" "));
        } else {
          setDraftSaveError(ax.response?.data?.message ?? "Payment details could not be saved — an admin will follow up during review.");
        }
      }
    }

    setDraftSaveStatus("saved");
  };

  // ── Computed ──────────────────────────────────────────────────────────────

  const needsTotal = needItems.reduce((s, n) => s + n.qty * n.unit_cost_cents, 0);

  const stepLabel = ["Basics", "Athlete", "Story & Needs", "Photos & Video", "What supporters get back", "Review & Submit"][step - 1];

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
      {/* ── Green header ── */}
      <div style={{ background: "#1a5c2a", padding: "16px 20px" }}>
        <div style={{ maxWidth: 480, margin: "0 auto" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <button
              onClick={() => step === 1 ? router.back() : handleBack()}
              style={{ width: 44, height: 44, background: "none", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "flex-start", padding: 0, flexShrink: 0 }}
              aria-label="Back"
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M12.5 15L7.5 10L12.5 5" stroke="#f4f2ee" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
            <span style={{ fontSize: 13, fontWeight: 600, color: "#e8c77f" }}>Step {step} of {TOTAL_STEPS}</span>
            <button
              onClick={handleSaveDraft}
              disabled={draftSaveStatus === "saving" || creating || saving}
              style={{ height: 44, background: "none", border: "none", cursor: "pointer", color: "#f4f2ee", fontSize: 14, fontWeight: 500, padding: "0 4px", opacity: (draftSaveStatus === "saving" || creating || saving) ? 0.5 : 1 }}
            >
              {draftSaveStatus === "saving" ? "Saving…" : "Save draft"}
            </button>
          </div>
          <div style={{ height: 6, borderRadius: 3, background: "#2f7a43", marginTop: 14, overflow: "hidden" }}>
            <div style={{ height: "100%", borderRadius: 3, background: "#c8962a", width: `${(step / TOTAL_STEPS) * 100}%`, transition: "width 0.35s ease" }} />
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "#fff", margin: "16px 0 6px", lineHeight: 1.25 }}>{stepLabel}</h1>
          <p style={{ fontSize: 14, lineHeight: 1.45, color: "#d6e3d9", margin: 0 }}>
            {[
              "Tell us about the case",
              "Tell us about the athlete",
              "Write your story and list what you need",
              "Add photos to bring your case to life",
              "Show sponsors what they\u2019ll receive",
              "Check everything before submitting",
            ][step - 1]}
          </p>
        </div>
      </div>

      {/* ── Body ── */}
      <div style={{ maxWidth: 480, margin: "0 auto", padding: "20px 20px 32px" }}>
        <a
          href="https://wa.me/263713825479?text=GET%20SPONSORED"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 mb-5 text-xs font-semibold text-[#25D366] hover:underline"
        >
          <svg width={13} height={13} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
          Prefer WhatsApp? Tap here to start on the bot instead
        </a>

        {effectiveResumeId && (
          <div className="mb-4 text-right">
            <a href="/sponsorships/new?new=1" className="text-xs text-gray-400 hover:text-gray-600 underline">
              Start a new case instead
            </a>
          </div>
        )}

        {draftPrompt && !effectiveResumeId && (
          <div className="mb-4 bg-amber-50 border border-amber-200 rounded-[14px] px-4 py-3 space-y-2">
            <p className="text-sm font-semibold text-amber-900">You have an unfinished case</p>
            <p className="text-xs text-amber-700 truncate">&ldquo;{draftPrompt.title || 'Untitled draft'}&rdquo;</p>
            <div className="flex gap-2">
              <button type="button"
                onClick={() => {
                  setDraftPrompt(null);
                  setResumeLoading(true);
                  router.replace(`/sponsorships/new?case=${draftPrompt.id}`);
                  setPendingResumeId(draftPrompt.id);
                }}
                className="flex-1 text-xs font-semibold text-white bg-[#1a5c2a] rounded-[10px] px-3 py-2 hover:bg-[#154a22] transition-colors">
                Continue draft
              </button>
              <button type="button"
                onClick={() => {
                  setDraftPrompt(null);
                  router.replace('/sponsorships/new?new=1');
                }}
                className="flex-1 text-xs font-semibold text-gray-700 border border-gray-300 bg-white rounded-[10px] px-3 py-2 hover:bg-gray-50 transition-colors">
                Start new
              </button>
            </div>
          </div>
        )}

        {draftId && step <= 3 && saveStatus !== "idle" && (
          <div className={`mb-3 text-xs font-medium flex items-center gap-1 ${
            saveStatus === "saved" ? "text-green-600"
            : saveStatus === "error" ? "text-red-500"
            : "text-gray-400"
          }`}>
            {saveStatus === "saving" && <Loader2 size={11} className="animate-spin" />}
            {saveStatus === "saving" ? "Saving…" : saveStatus === "saved" ? "Saved ✓" : "Save failed — will retry when online"}
          </div>
        )}

        {topError && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-[14px] px-4 py-3 text-sm mb-4">
            {topError}
          </div>
        )}

          {/* ── STEP 1 — Basics ────────────────────────────────────────────── */}
          {step === 1 && (
            <div className="bg-white rounded-[14px] border border-[#e8ede9] p-5 space-y-5">
              <div>
                <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3 text-xs text-blue-800 mb-4">
                  <strong>How it works:</strong> Fill in the details → after submitting, ask a coach, teacher, or community leader to vouch for the case → GRS reviews it → it goes live for sponsors.
                </div>
                <h2 className="font-semibold text-gray-900 mb-4">Case Basics</h2>
              </div>

              {/* Squad member picker — coach creating case for a player */}
              {forPlayer && (
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">
                    Which player is this case for? <span className="text-red-500">*</span>
                  </label>
                  {squadLoading && (
                    <div className="flex items-center gap-2 text-xs text-gray-400">
                      <Loader2 size={12} className="animate-spin" /> Loading your squad…
                    </div>
                  )}
                  {!squadLoading && squadMembers.length === 0 && (
                    <p className="text-xs text-gray-500 mt-1">
                      No squad members found.{" "}
                      <a href="/coach/squad" className="text-[#1a5c2a] underline">Add players to your squad</a>{" "}
                      first, then come back.
                    </p>
                  )}
                  {!squadLoading && squadMembers.length > 0 && (
                    <div className="space-y-2">
                      {squadMembers.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedSquadMemberId(m.id)}
                          className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${
                            selectedSquadMemberId === m.id
                              ? "border-[#1a5c2a] bg-[#f0fdf4]"
                              : "border-gray-200 hover:border-gray-300"
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-[#1a5c2a]/10 flex items-center justify-center flex-shrink-0">
                            <span className="text-xs font-bold text-[#1a5c2a]">{m.name.charAt(0).toUpperCase()}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">{m.name}</p>
                            <p className="text-xs text-gray-400">{m.position} · {m.age_phase.replace(/_/g, ' ')}</p>
                          </div>
                          {selectedSquadMemberId === m.id && (
                            <CheckCircle2 size={16} className="text-[#1a5c2a] flex-shrink-0" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                  {!selectedSquadMemberId && !squadLoading && squadMembers.length > 0 && (
                    <p className="text-xs text-red-500 mt-1">Please select a player.</p>
                  )}
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Title <span className="text-red-500">*</span></label>
                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120}
                  placeholder="e.g. Help Tinotenda reach the COSAFA Cup"
                  className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                <div className="flex justify-between mt-0.5">
                  <FieldError msg={fieldErrors.title} />
                  <span className="text-xs text-gray-400 ml-auto">{title.length}/120</span>
                </div>
                {title.trim().length > 0 && title.trim().length <= 5 && (
                  <p className="text-xs text-amber-700 mt-0.5">Title must be at least 6 characters.</p>
                )}
              </div>

              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Sport <span className="text-red-500">*</span></label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {SPORTS.map((s) => (
                    <button key={s} type="button" onClick={() => setSport(s)}
                      className={`py-2 px-2 rounded-lg border text-xs font-medium transition-colors ${sport === s ? "bg-[#1a5c2a] text-white border-[#1a5c2a]" : "bg-white text-gray-600 border-gray-300 hover:border-[#1a5c2a]"}`}>
                      {s}
                    </button>
                  ))}
                </div>
                <FieldError msg={fieldErrors.sport} />
              </div>

              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Category <span className="text-red-500">*</span></label>
                <select value={category} onChange={(e) => setCategory(e.target.value)}
                  className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white">
                  <option value="">Select a category…</option>
                  {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
                <FieldError msg={fieldErrors.category} />
              </div>

              {/* Team case extra fields — beneficiary name + declaration */}
              {forTeam && (
                <>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">
                      Team / squad name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={beneficiaryName}
                      onChange={(e) => setBeneficiaryName(e.target.value)}
                      maxLength={150}
                      placeholder="e.g. Harare City FC U17 Boys"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white"
                    />
                  </div>
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={coachDeclaration}
                      onChange={(e) => setCoachDeclaration(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-[#1a5c2a]"
                    />
                    <span className="text-xs text-gray-700">
                      I am the coach of this team and parents/guardians have been informed that this case
                      is being created on behalf of the team.{" "}
                      <span className="text-red-500">*</span>
                    </span>
                  </label>
                  <SectionNote>
                    You will be asked to upload a club or school letter on the next step.
                    An admin will review it before the case can go live.
                    No individual players will be named or tagged in this case.
                  </SectionNote>
                </>
              )}

              {/* Case type toggle — only shown for coaches NOT arriving via ?for= */}
              {isCoach && !forPlayer && !forTeam && (
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">Case type</label>
                  <div className="flex gap-2">
                    {(["player", "team"] as const).map((bt) => (
                      <button key={bt} type="button" onClick={() => setBeneficiaryType(bt)}
                        className={`flex-1 py-2 rounded-lg border text-xs font-medium transition-colors ${beneficiaryType === bt ? "bg-[#1a5c2a] text-white border-[#1a5c2a]" : "bg-white text-gray-600 border-gray-300 hover:border-[#1a5c2a]"}`}>
                        {bt === "player" ? "Individual athlete" : "Team / Squad"}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {/* Gentle prompt when title suggests a team but type is Individual */}
              {isCoach && !forPlayer && !forTeam && beneficiaryType === "player" && /\b(team|club|squad|academy)\b/i.test(title.trim()) && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl px-3 py-2.5 text-xs text-blue-800">
                  Your title mentions a team or group — did you mean <strong>Team / Squad</strong>?{" "}
                  <button type="button" onClick={() => setBeneficiaryType("team")}
                    className="font-semibold underline hover:no-underline">
                    Switch to Team / Squad
                  </button>
                </div>
              )}

              {/* Guardian child picker — only shown when user has active guardian_links */}
              {guardianChildrenLoading && (
                <div className="flex items-center gap-2 text-xs text-gray-400">
                  <Loader2 size={12} className="animate-spin" /> Loading your linked athletes…
                </div>
              )}
              {!guardianChildrenLoading && guardianChildren.length > 0 && (
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">
                    Which athlete is this case for? <span className="text-red-500">*</span>
                  </label>
                  <div className="space-y-2">
                    {guardianChildren.map((child) => (
                      <button
                        key={child.id}
                        type="button"
                        onClick={() => setSelectedChildId(child.id)}
                        className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${
                          selectedChildId === child.id
                            ? "border-[#1a5c2a] bg-[#f0fdf4]"
                            : "border-gray-200 hover:border-gray-300"
                        }`}
                      >
                        <div className="w-8 h-8 rounded-full bg-gray-200 overflow-hidden flex-shrink-0">
                          {child.avatar_url ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={child.avatar_url} alt="" className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-xs text-gray-400 font-bold">
                              {child.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{child.name}</p>
                          {child.age_group && (
                            <p className="text-xs text-gray-400 capitalize">{child.age_group.replace(/_/g, " ")}</p>
                          )}
                        </div>
                        {selectedChildId === child.id && (
                          <CheckCircle2 size={16} className="text-[#1a5c2a] flex-shrink-0" />
                        )}
                      </button>
                    ))}
                  </div>
                  {!selectedChildId && (
                    <p className="text-xs text-red-500 mt-1">Please select which athlete this case is for.</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── STEP 2 — Athlete ───────────────────────────────────────────── */}
          {step === 2 && (
            <div className="bg-white rounded-[14px] border border-[#e8ede9] p-5 space-y-5">
              <h2 className="font-semibold text-gray-900 mb-1">Athlete Details</h2>

              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Age Group <span className="text-red-500">*</span></label>
                <div className="flex gap-2">
                  {AGE_GROUPS.map((ag) => (
                    <button key={ag.value} type="button" onClick={() => setAgeGroup(ag.value)}
                      className={`flex-1 py-2 rounded-lg border text-xs font-medium transition-colors ${ageGroup === ag.value ? "bg-[#1a5c2a] text-white border-[#1a5c2a]" : "bg-white text-gray-600 border-gray-300 hover:border-[#1a5c2a]"}`}>
                      {ag.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Province <span className="text-gray-400">(optional)</span></label>
                <input type="text" value={province} onChange={(e) => setProvince(e.target.value)}
                  placeholder="e.g. Harare, Bulawayo, Manicaland"
                  className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
              </div>

              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">One-line summary <span className="text-gray-400">(optional)</span></label>
                <input type="text" value={storyShort} onChange={(e) => setStoryShort(e.target.value)} maxLength={200}
                  placeholder="A short sentence to catch a sponsor's eye"
                  className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                <div className="flex justify-between mt-0.5">
                  <span />
                  <span className="text-xs text-gray-400">{storyShort.length}/200</span>
                </div>
              </div>

              {isMinor && beneficiaryType === 'player' && (
                <div className="border border-amber-200 bg-amber-50 rounded-xl p-4 space-y-3">
                  <p className="text-xs font-semibold text-amber-800">Guardian Details Required</p>
                  <p className="text-xs text-amber-700">GRS requires a guardian&apos;s consent for athletes under 18. Their details are kept private.</p>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Guardian Full Name <span className="text-red-500">*</span></label>
                    <input type="text" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} placeholder="e.g. Tendai Moyo"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                    <FieldError msg={fieldErrors.guardian_name} />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Relationship <span className="text-gray-400">(optional)</span></label>
                    <input type="text" value={guardianRelationship} onChange={(e) => setGuardianRelationship(e.target.value)} placeholder="e.g. Parent, Aunt, Guardian"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                    <FieldError msg={fieldErrors.guardian_relationship} />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Guardian WhatsApp <span className="text-red-500">*</span></label>
                    <input type="tel" value={guardianWhatsapp} onChange={(e) => setGuardianWhatsapp(e.target.value)} placeholder="e.g. 0771 234 567"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                    <p className="text-xs text-gray-400 mt-0.5">GRS will contact the guardian to confirm consent before the case goes live.</p>
                    <FieldError msg={fieldErrors.guardian_whatsapp} />
                  </div>
                </div>
              )}

              {MINOR_GROUPS.has(ageGroup) && beneficiaryType !== 'player' && (
                <div className="border border-amber-200 bg-amber-50 rounded-xl p-4">
                  <p className="text-xs font-semibold text-amber-800 mb-2">Parental / Guardian Consent Required</p>
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={teamGuardianConsent}
                      onChange={(e) => setTeamGuardianConsent(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-gray-300 accent-[#1a5c2a]"
                    />
                    <span className="text-xs text-gray-700">
                      I confirm that parents/guardians of players in this team have agreed to their
                      children appearing in photos and videos on this case.{" "}
                      <span className="text-red-500">*</span>
                    </span>
                  </label>
                </div>
              )}
            </div>
          )}

          {/* ── STEP 3 — Story & Needs ─────────────────────────────────────── */}
          {step === 3 && (
            <div className="bg-white rounded-[14px] border border-[#e8ede9] p-5 space-y-5">
              <h2 className="font-semibold text-gray-900 mb-1">Story &amp; Needs</h2>

              {/* Guided story questions */}
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-semibold text-gray-700 mb-0.5">Your story <span className="text-red-500">*</span></p>
                  <p className="text-xs text-gray-500">Answer the 4 questions, then click "Write my story with THUTO" or write it yourself.</p>
                </div>

                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">
                    (a) Who are you? <span className="text-red-500">*</span>
                    <span className="text-gray-400 font-normal ml-1">— sport, position, club/school, years playing</span>
                  </label>
                  <textarea value={storyWho} onChange={(e) => setStoryWho(e.target.value)} rows={2} maxLength={500}
                    placeholder="e.g. I am Tawanda Moyo, a 16-year-old striker for Mufakose FC. I have been playing football for 6 years."
                    className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] py-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 resize-none" />
                </div>

                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">
                    (b) What are you using now? <span className="text-red-500">*</span>
                    <span className="text-gray-400 font-normal ml-1">— current kit and its condition</span>
                  </label>
                  <textarea value={storyCurrent} onChange={(e) => setStoryCurrent(e.target.value)} rows={2} maxLength={500}
                    placeholder="e.g. My boots are 3 years old with holes in the sole. I have no shin pads."
                    className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] py-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 resize-none" />
                </div>

                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">
                    (c) What will this help you do? <span className="text-red-500">*</span>
                  </label>
                  <textarea value={storyImpact} onChange={(e) => setStoryImpact(e.target.value)} rows={2} maxLength={500}
                    placeholder="e.g. With proper boots I can train safely and try out for the Zimbabwe Under-17 squad next year."
                    className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] py-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 resize-none" />
                </div>

                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">
                    (d) Anything coming up? <span className="text-gray-400 font-normal">(optional)</span>
                    <span className="text-gray-400 font-normal ml-1">— trial, tournament, selection + date</span>
                  </label>
                  <textarea value={storyUpcoming} onChange={(e) => setStoryUpcoming(e.target.value)} rows={2} maxLength={500}
                    placeholder="e.g. ZIFA Under-17 regional trials in Bulawayo, March 2027."
                    className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] py-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 resize-none" />
                </div>

                {/* THUTO draft button */}
                {draftId && (
                  <div className="flex flex-col gap-2">
                    <button type="button"
                      onClick={handleDraftStory}
                      disabled={thutoDrafting || !storyWho.trim() || !storyCurrent.trim() || !storyImpact.trim() || thutoDraftCount >= 5}
                      className="flex items-center gap-2 justify-center text-sm font-semibold text-white bg-[#1a5c2a] hover:bg-[#154a22] disabled:opacity-50 rounded-[12px] px-4 transition-colors"
                      style={{ height: 52 }}
                    >
                      {thutoDrafting ? <Loader2 size={14} className="animate-spin" /> : (
                        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                          <path d="M8 1L9.5 5.5L14 7L9.5 8.5L8 13L6.5 8.5L2 7L6.5 5.5L8 1Z" fill="#e8c77f"/>
                          <path d="M13 1L13.75 3L15 3.75L13.75 4.5L13 6.5L12.25 4.5L11 3.75L12.25 3L13 1Z" fill="#e8c77f" opacity="0.7"/>
                        </svg>
                      )}
                      {thutoDrafting ? "THUTO is writing…" : thutoDraftCount >= 5 ? "Draft limit reached (5/5)" : "Write my story with THUTO"}
                    </button>
                    {thutoDraftError && <p className="text-xs text-red-600">{thutoDraftError}</p>}
                    {thutoDraftCount >= 5 && (
                      <p className="text-xs text-gray-400">You have used all 5 THUTO drafts for this case. Edit the story below directly.</p>
                    )}
                  </div>
                )}
                {!draftId && storyWho.trim() && storyCurrent.trim() && storyImpact.trim() && (
                  <p className="text-xs text-gray-400">Save a title first (step 1) to unlock THUTO story drafting.</p>
                )}

                {/* Final story — editable, written by THUTO or by the user */}
                <div>
                  <label className="text-xs font-medium text-gray-700 block mb-1">
                    Your story <span className="text-red-500">*</span>
                    <span className="text-gray-400 font-normal ml-1">— edit THUTO&apos;s draft or write your own</span>
                  </label>
                  <textarea value={story} onChange={(e) => setStory(e.target.value)} maxLength={3000} rows={7}
                    placeholder="Your story will appear here after THUTO drafts it, or write it directly."
                    className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                  <div className="flex justify-between mt-0.5">
                    <FieldError msg={fieldErrors.story} />
                    <span className="text-xs text-gray-400">{story.length}/3000</span>
                  </div>
                  {story.trim().length > 0 && story.trim().length <= 20 && (
                    <p className="text-xs text-amber-700 mt-0.5">At least 20 characters ({story.trim().length}/20)</p>
                  )}
                </div>
              </div>

              {/* Itemised needs — catalogue picker */}
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-semibold text-gray-700">What do you need? <span className="text-red-500">*</span></p>
                  <p className="text-xs text-gray-400 mt-0.5">Pick items from the list — the total auto-sets the target. Add more from your case page after submitting.</p>
                </div>

                {/* Added items table */}
                {needItems.length > 0 && (
                  <div className="rounded-xl border border-gray-200 overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="text-left px-3 py-2 font-medium text-gray-500">Item</th>
                          <th className="text-right px-2 py-2 font-medium text-gray-500">Qty</th>
                          <th className="text-right px-2 py-2 font-medium text-gray-500">Total</th>
                          <th className="px-2 py-2" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {needItems.map((n) => (
                          <tr key={n.tempId} className={n.unit_cost_cents <= 0 ? "bg-amber-50" : ""}>
                            <td className="px-3 py-2">
                              <span className="text-gray-800">{n.item}</span>
                              {n.size && <span className="ml-1 text-gray-400">({n.size})</span>}
                              {n.why && <p className="text-gray-400 mt-0.5 italic">&ldquo;{n.why}&rdquo;</p>}
                              {n.catalogue_item_id && (!n.why || n.why.trim().length < 10) && (
                                <p className="text-amber-700 mt-0.5">Why do you need it? (required, min 10 chars)</p>
                              )}
                            </td>
                            <td className="px-2 py-2 text-right text-gray-500">{n.qty}</td>
                            <td className="px-2 py-2 text-right font-medium">
                              {n.unit_cost_cents > 0 ? (
                                <span className="text-gray-900">{fmt(n.qty * n.unit_cost_cents)}</span>
                              ) : (
                                <input
                                  type="number" min={0.01} step={0.01} placeholder="$ unit"
                                  className="w-20 border border-amber-400 bg-amber-50 rounded px-1.5 py-0.5 text-xs focus:outline-none focus:ring-1 focus:ring-amber-400"
                                  onBlur={(e) => {
                                    const uc = Math.round(parseFloat(e.target.value || "0") * 100);
                                    if (uc > 0) setNeedItems((p) => p.map((r) => r.tempId === n.tempId ? { ...r, unit_cost_cents: uc, needs_pricing: false } : r));
                                  }}
                                />
                              )}
                            </td>
                            <td className="px-2 py-2">
                              <button type="button" onClick={async () => {
                                if (n.id && draftId) {
                                  try {
                                    await api.delete(`/sponsorships/${draftId}/needs/${n.id}`);
                                  } catch (err) {
                                    const ax = err as AxiosError<{ message?: string }>;
                                    setNeedDeleteError(ax.response?.data?.message ?? "Could not remove item. Please try again.");
                                    return;
                                  }
                                }
                                setNeedItems((p) => p.filter((r) => r.tempId !== n.tempId));
                              }} className="text-gray-300 hover:text-red-500">
                                <Trash2 size={12} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-gray-50">
                        <tr>
                          <td colSpan={2} className="px-3 py-2 text-xs font-semibold text-gray-500">Total</td>
                          <td className="px-2 py-2 text-right font-bold text-[#1a5c2a] text-xs">{fmt(needsTotal)}</td>
                          <td />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}

                {needDeleteError && <p className="text-xs text-red-600">{needDeleteError}</p>}

                {/* Catalogue picker */}
                {catalogueLoading ? (
                  <div className="flex items-center gap-2 text-xs text-gray-400"><Loader2 size={12} className="animate-spin" /> Loading items…</div>
                ) : (
                  <div className="border border-dashed border-gray-300 rounded-xl p-4 space-y-3">
                    <p className="text-xs font-semibold text-gray-700">Add an item</p>

                    {/* Item chips */}
                    <div className="flex flex-wrap gap-1.5">
                      {catalogue.map((cat) => (
                        <button key={cat.id} type="button"
                          onClick={() => {
                            setPickId(cat.id);
                            setPickSize("");
                            setPickQty("1");
                            setPickWhy("");
                            setPickError(null);
                          }}
                          className={`text-xs rounded-full px-2.5 py-1 border transition-colors ${
                            pickId === cat.id
                              ? "bg-[#1a5c2a] text-white border-[#1a5c2a]"
                              : "border-[#1a5c2a]/30 text-[#1a5c2a] bg-[#f0fdf4] hover:bg-[#1a5c2a]/10"
                          }`}>
                          {cat.name} <span className="opacity-70">${cat.price_usd}</span>
                        </button>
                      ))}
                    </div>

                    {/* Inline picker fields — shown when an item is selected */}
                    {pickId && (() => {
                      const cat = catalogue.find((c) => c.id === pickId);
                      if (!cat) return null;
                      return (
                        <div className="space-y-2 pt-1 border-t border-gray-100">
                          <p className="text-xs font-semibold text-gray-800">{cat.name}</p>

                          {cat.sizes && cat.sizes.length > 0 && (
                            <div>
                              <label className="text-xs font-medium text-gray-700 block mb-1">Size <span className="text-red-500">*</span></label>
                              <div className="flex flex-wrap gap-1.5">
                                {cat.sizes.map((s) => (
                                  <button key={s} type="button"
                                    onClick={() => setPickSize(s)}
                                    className={`text-xs rounded-lg px-2.5 py-1 border transition-colors ${
                                      pickSize === s
                                        ? "bg-[#1a5c2a] text-white border-[#1a5c2a]"
                                        : "border-gray-300 text-gray-700 hover:border-gray-400"
                                    }`}>
                                    {s}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="flex items-center gap-3">
                            <div>
                              <label className="text-xs font-medium text-gray-700 block mb-1">Quantity</label>
                              <div className="flex items-center gap-1">
                                <button type="button" onClick={() => setPickQty((q) => String(Math.max(1, parseInt(q,10)-1)))}
                                  className="w-6 h-6 rounded border border-gray-300 text-sm flex items-center justify-center hover:bg-gray-50">−</button>
                                <span className="w-8 text-center text-sm font-medium">{pickQty}</span>
                                <button type="button" onClick={() => setPickQty((q) => String(Math.min(99, parseInt(q,10)+1)))}
                                  className="w-6 h-6 rounded border border-gray-300 text-sm flex items-center justify-center hover:bg-gray-50">+</button>
                              </div>
                            </div>
                            <div className="text-xs text-gray-500 mt-4">
                              Total: <span className="font-semibold text-[#1a5c2a]">${(parseFloat(cat.price_usd) * parseInt(pickQty,10)).toFixed(2)}</span>
                            </div>
                          </div>

                          <div>
                            <label className="text-xs font-medium text-gray-700 block mb-1">
                              Why do you need it? <span className="text-red-500">*</span>
                              <span className="text-gray-400 font-normal ml-1">(min 10 characters)</span>
                            </label>
                            <textarea value={pickWhy} onChange={(e) => setPickWhy(e.target.value)} rows={2} maxLength={400}
                              placeholder="e.g. My current boots have holes and I slip on wet pitches."
                              className={`w-full border rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 resize-none ${pickWhy.trim().length > 0 && pickWhy.trim().length < 10 ? "border-amber-400" : "border-gray-300"}`} />
                            {pickWhy.trim().length > 0 && pickWhy.trim().length < 10 && (
                              <p className="text-xs text-amber-700 mt-0.5">{pickWhy.trim().length}/10 characters minimum</p>
                            )}
                          </div>

                          {pickError && <p className="text-xs text-red-600">{pickError}</p>}

                          <div className="flex gap-2">
                            <button type="button"
                              onClick={() => {
                                const cat2 = catalogue.find((c) => c.id === pickId);
                                if (!cat2) return;
                                if (cat2.sizes && cat2.sizes.length > 0 && !pickSize) {
                                  setPickError("Please select a size."); return;
                                }
                                if (pickWhy.trim().length < 10) {
                                  setPickError("Please explain why you need this item (min 10 characters)."); return;
                                }
                                const uc = Math.round(parseFloat(cat2.price_usd) * 100);
                                setNeedItems((p) => [...p, {
                                  tempId: `tmp_${Date.now()}_${Math.random().toString(36).slice(2)}`,
                                  item: cat2.name + (pickSize ? ` (${pickSize})` : ''),
                                  qty: parseInt(pickQty, 10) || 1,
                                  unit_cost_cents: uc,
                                  catalogue_item_id: cat2.id,
                                  size: pickSize || undefined,
                                  why: pickWhy.trim(),
                                }]);
                                setPickId(""); setPickSize(""); setPickQty("1"); setPickWhy(""); setPickError(null);
                              }}
                              className="flex items-center gap-1 text-xs font-semibold text-white bg-[#1a5c2a] hover:bg-[#154a22] rounded-lg px-3 py-1.5 transition-colors">
                              <Plus size={12} /> Add item
                            </button>
                            <button type="button" onClick={() => { setPickId(""); setPickError(null); }}
                              className="text-xs text-gray-500 hover:text-gray-700 px-3 py-1.5">
                              Cancel
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    {catalogue.length === 0 && !catalogueLoading && (
                      <p className="text-xs text-gray-400">No catalogue items available. You can add items from your case page after submitting.</p>
                    )}
                  </div>
                )}
                {needItems.length === 0 && (
                  <p className="text-xs text-amber-700">Add at least one need item to continue.</p>
                )}
                {needItems.some((n) => n.unit_cost_cents <= 0) && (
                  <p className="text-xs text-amber-700">Some rows need a price before you can continue.</p>
                )}
              </div>

              {/* Deadline */}
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Deadline <span className="text-gray-400">(optional)</span></label>
                <input type="date" value={deadline} min={new Date().toISOString().split("T")[0]} onChange={(e) => setDeadline(e.target.value)}
                  className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
              </div>

              {/* How support is given */}
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-2">How support is given <span className="text-red-500">*</span></label>
                <div className="space-y-2">
                  {SUPPORT_METHODS.map((m) => {
                    const isRecommended = beneficiaryType === "team" &&
                      (m.value === "items_direct" || m.value === "pay_supplier");
                    return (
                      <label key={m.value} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${supportMethod === m.value ? "border-[#1a5c2a] bg-[#f0fdf4]" : "border-gray-200 hover:border-gray-300"}`}>
                        <input type="radio" name="support_method" value={m.value} checked={supportMethod === m.value}
                          onChange={() => setSupportMethod(m.value)} className="accent-[#1a5c2a]" />
                        <span className="text-sm text-gray-800 flex-1">{m.label}</span>
                        {isRecommended && (
                          <span className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full whitespace-nowrap">
                            Recommended
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
                <SectionNote>
                  <strong>GRS never holds money.</strong> Sponsors send funds directly to the named account or pay suppliers/institutions directly. Payment details are shared only with an accepted sponsor.
                </SectionNote>
                {supportMethod === "add_later" && (
                  <SectionNote>
                    Payment details can be added from your case page at any time. The case cannot go live until GRS has verified them — add them before you submit for review.
                  </SectionNote>
                )}
              </div>

              {/* Payee details — contextual fields per method */}
              {supportMethod === "send_money_directly" && (
                <div className="space-y-3 border border-gray-100 rounded-xl p-4 bg-gray-50">
                  <p className="text-xs font-semibold text-gray-700">Account details <span className="text-red-500">*</span></p>
                  {MINOR_GROUPS.has(ageGroup) && (
                    <SectionNote>Minor beneficiary: the account must belong to the guardian/parent, not the child.</SectionNote>
                  )}
                  {beneficiaryType === "team" && (
                    <SectionNote>Team cases: the account holder name must match the coach&apos;s verified name. Alternatively, use &ldquo;Sponsor buys kit&rdquo; or &ldquo;Pay supplier&rdquo; above — those are the recommended options for teams.</SectionNote>
                  )}
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Provider <span className="text-red-500">*</span></label>
                    <select value={payeeProvider} onChange={(e) => setPayeeProvider(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30">
                      <option value="">Select provider…</option>
                      {MONEY_PROVIDERS.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                    <FieldError msg={fieldErrors.provider} />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Account holder name <span className="text-red-500">*</span></label>
                    <input type="text" value={payeeAccountName} onChange={(e) => setPayeeAccountName(e.target.value)}
                      placeholder="e.g. Tendai Moyo"
                      className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 ${!payeeAccountName.trim() ? "border-amber-400" : "border-gray-300"}`} />
                    {!payeeAccountName.trim() && <p className="text-xs text-amber-700 mt-0.5">Required</p>}
                    <FieldError msg={fieldErrors.account_name} />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Account / phone number <span className="text-red-500">*</span></label>
                    <input type="text" value={payeeAccountNumber} onChange={(e) => setPayeeAccountNumber(e.target.value)}
                      placeholder="e.g. 0771 234 567"
                      className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 ${!payeeAccountNumber.trim() ? "border-amber-400" : "border-gray-300"}`} />
                    {!payeeAccountNumber.trim() && <p className="text-xs text-amber-700 mt-0.5">Required</p>}
                    <FieldError msg={fieldErrors.account_number} />
                  </div>
                  <SectionNote>These details are kept private and only shared with an accepted sponsor after GRS verification.</SectionNote>
                </div>
              )}

              {supportMethod === "items_direct" && (
                <div className="space-y-3 border border-gray-100 rounded-xl p-4 bg-gray-50">
                  <p className="text-xs font-semibold text-gray-700">Drop-off details <span className="text-gray-400 font-normal">(optional)</span></p>
                  {MINOR_GROUPS.has(ageGroup) && (
                    <SectionNote>For minor athletes, do not share a home address. Use a school or community centre.</SectionNote>
                  )}
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Drop-off location name</label>
                    <input type="text" value={payeeName} onChange={(e) => setPayeeName(e.target.value)} placeholder="e.g. Harare Academy"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                    <FieldError msg={fieldErrors.name} />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Town / suburb</label>
                    <input type="text" value={payeeTown} onChange={(e) => setPayeeTown(e.target.value)} placeholder="e.g. Harare CBD"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                    <FieldError msg={fieldErrors.town} />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Contact person name</label>
                    <input type="text" value={payeeContact} onChange={(e) => setPayeeContact(e.target.value)} placeholder="e.g. Coach Mujuru"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                    <FieldError msg={fieldErrors.contact_name} />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Contact phone / WhatsApp</label>
                    <input type="text" value={payeePhone} onChange={(e) => setPayeePhone(e.target.value)} placeholder="e.g. 0771 234 567"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                    <FieldError msg={fieldErrors.contact_phone} />
                  </div>
                </div>
              )}

              {supportMethod === "pay_supplier" && (
                <div className="space-y-3 border border-gray-100 rounded-xl p-4 bg-gray-50">
                  <p className="text-xs font-semibold text-gray-700">Supplier details</p>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Shop / supplier name <span className="text-red-500">*</span></label>
                    <input type="text" value={payeeName} onChange={(e) => setPayeeName(e.target.value)} placeholder="e.g. ProSports Harare"
                      className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 ${!payeeName.trim() ? "border-amber-400" : "border-gray-300"}`} />
                    {!payeeName.trim() && <p className="text-xs text-amber-700 mt-0.5">Required</p>}
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Town</label>
                    <input type="text" value={payeeTown} onChange={(e) => setPayeeTown(e.target.value)} placeholder="e.g. Harare"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Payment method</label>
                    <select value={payeePaymentMethod} onChange={(e) => setPayeePaymentMethod(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30">
                      <option value="">Select…</option>
                      <option value="ecocash">EcoCash</option>
                      <option value="bank">Bank transfer</option>
                      <option value="counter">Pay at counter</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Payment instructions</label>
                    <textarea value={payeeInstructions} onChange={(e) => setPayeeInstructions(e.target.value)} rows={3}
                      placeholder="Account numbers, reference, etc. — no personal accounts"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] py-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 resize-none" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">
                      Quote / invoice <span className="text-gray-400 font-normal">(required — upload before submitting)</span>
                    </label>
                    {payeeQuoteUrl ? (
                      <div className="flex items-center gap-2">
                        <a href={payeeQuoteUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-[#1a5c2a] underline truncate max-w-xs">View uploaded quote</a>
                        <button type="button" onClick={() => { setPayeeQuoteUrl(""); setPayeeQuoteError(null); }} className="text-xs text-red-500 hover:underline">Remove</button>
                      </div>
                    ) : payeeUploading ? (
                      <span className="flex items-center gap-1.5 text-xs text-gray-400 border border-gray-200 rounded-lg px-3 py-1.5">
                        <Loader2 size={12} className="animate-spin" /> Uploading…
                      </span>
                    ) : (
                      <div>
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input type="file" accept=".jpg,.jpeg,.png,.pdf" className="hidden" onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file || !draftId) return;
                            setPayeeUploading(true);
                            setPayeeQuoteError(null);
                            try {
                              const form = new FormData();
                              form.append("file", file);
                              const r = await api.post(`/sponsorships/${draftId}/payee-details/upload-quote`, form);
                              if (r.data?.url) setPayeeQuoteUrl(r.data.url);
                            } catch { setPayeeQuoteError("Quote upload failed — tap to retry."); }
                            finally { setPayeeUploading(false); }
                          }} />
                          <span className={`flex items-center gap-1.5 text-xs font-medium border rounded-lg px-3 py-1.5 transition-colors ${payeeQuoteError ? "text-red-600 border-red-400 hover:bg-red-50" : "text-[#1a5c2a] border-[#1a5c2a] hover:bg-[#f0fdf4]"}`}>
                            <Upload size={12} />
                            {payeeQuoteError ? "Quote upload failed — tap to retry" : "Upload quote / invoice"}
                          </span>
                        </label>
                        {payeeQuoteError && <p className="text-xs text-red-600 mt-1">{payeeQuoteError}</p>}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {supportMethod === "pay_institution" && (
                <div className="space-y-3 border border-gray-100 rounded-xl p-4 bg-gray-50">
                  <p className="text-xs font-semibold text-gray-700">Institution details</p>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Institution name</label>
                    <input type="text" value={payeeName} onChange={(e) => setPayeeName(e.target.value)} placeholder="e.g. Harare Academy FC"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Finance contact name</label>
                    <input type="text" value={payeeContact} onChange={(e) => setPayeeContact(e.target.value)} placeholder="e.g. Mrs Chigwanda"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Contact phone</label>
                    <input type="text" value={payeePhone} onChange={(e) => setPayeePhone(e.target.value)} placeholder="e.g. 0712 345 678"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] text-[15px] h-[46px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Payment details</label>
                    <textarea value={payeeInstructions} onChange={(e) => setPayeeInstructions(e.target.value)} rows={3}
                      placeholder="Bank name, account number, branch — no personal accounts"
                      className="w-full border border-[#c9d2cb] rounded-[10px] px-[14px] py-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 resize-none" />
                  </div>
                </div>
              )}

              {payeeSaving && (
                <div className="flex items-center gap-1.5 text-xs text-gray-400">
                  <Loader2 size={11} className="animate-spin" /> Saving payment details…
                </div>
              )}
            </div>
          )}

          {/* ── STEP 4 — Photos & Video ────────────────────────────────────── */}
          {step === 4 && draftId && (
            <div className="bg-white rounded-[14px] border border-[#e8ede9] p-5 space-y-4">
              <div>
                <h2 className="font-semibold text-gray-900 mb-1">Photos &amp; Video</h2>
                <p className="text-xs text-gray-500">Add a cover photo, more images, Arena videos, or YouTube links. A cover photo is required to continue.</p>
              </div>

              {!hasCover && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs font-medium">
                  Cover photo required — upload a photo and set it as cover using the ★ button.
                </div>
              )}
              {hasCover && (
                <div className="bg-green-50 border border-green-200 text-green-700 rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
                  <CheckCircle2 size={14} /> Cover photo set — you can continue.
                </div>
              )}

              <MediaManager
                caseId={draftId}
                token={token}
                publicCode={publicCode ?? undefined}
                onCoverChange={setHasCover}
              />
            </div>
          )}

          {/* ── STEP 5 — What supporters get back ─────────────────────────── */}
          {step === 5 && draftId && (
            <div className="bg-white rounded-[14px] border border-[#e8ede9] p-5 space-y-5">
              <div>
                <h2 className="font-semibold text-gray-900 mb-1">What supporters get back</h2>
                <p className="text-xs text-gray-500">Every case includes 3 proof promises. Add custom thank-yous below to make your case stand out.</p>
              </div>

              {/* Always-on proof promises */}
              <div className="rounded-xl border border-green-200 bg-green-50 p-4 space-y-2">
                <p className="text-xs font-semibold text-green-800 uppercase tracking-wide">Included with every case</p>
                <div className="space-y-3">
                  {[
                    {
                      icon: (
                        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                          <rect x="2" y="4" width="16" height="12" rx="2" stroke="#1a5c2a" strokeWidth="1.5"/>
                          <circle cx="10" cy="10" r="3" stroke="#1a5c2a" strokeWidth="1.5"/>
                          <circle cx="15" cy="6" r="1" fill="#1a5c2a"/>
                        </svg>
                      ),
                      label: "Photo with the item",
                      detail: "Posted when the kit or equipment arrives",
                    },
                    {
                      icon: (
                        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                          <path d="M3 4C3 3.4 3.4 3 4 3H16C16.6 3 17 3.4 17 4V13C17 13.6 16.6 14 16 14H6L3 17V4Z" stroke="#1a5c2a" strokeWidth="1.5" strokeLinejoin="round"/>
                        </svg>
                      ),
                      label: "WhatsApp thank-you",
                      detail: "Sent personally within 1 week of receiving support",
                    },
                    {
                      icon: (
                        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                          <circle cx="10" cy="10" r="7" stroke="#1a5c2a" strokeWidth="1.5"/>
                          <path d="M7 10C7 10 8 12 10 12C12 12 13 10 13 10" stroke="#1a5c2a" strokeWidth="1.5" strokeLinecap="round"/>
                          <circle cx="10" cy="7" r="1" fill="#1a5c2a"/>
                        </svg>
                      ),
                      label: "Match update",
                      detail: "How you got on — sent 30 days after support received",
                    },
                  ].map((p) => (
                    <div key={p.label} className="flex items-start gap-3">
                      <div className="shrink-0 w-[42px] h-[42px] rounded-[12px] flex items-center justify-center" style={{ background: "#e6efe8" }}>
                        {p.icon}
                      </div>
                      <div className="pt-1">
                        <p className="text-xs font-semibold text-green-900">{p.label}</p>
                        <p className="text-xs text-green-700">{p.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-green-700 mt-1 pt-2 border-t border-green-200">
                  Post proof updates (kind = proof) from your case page to fulfil these promises.
                </p>
              </div>

              {/* Custom thank-yous — collapsed */}
              <details className="group">
                <summary className="cursor-pointer list-none flex items-center gap-2 text-sm font-semibold text-[#1a5c2a] select-none">
                  <span className="w-5 h-5 rounded-full border border-[#1a5c2a] flex items-center justify-center text-xs font-bold group-open:rotate-45 transition-transform">+</span>
                  Add a custom thank-you <span className="text-gray-400 font-normal text-xs ml-1">(optional)</span>
                </summary>
                <div className="mt-4 space-y-5">
                  <p className="text-xs text-gray-500">Give supporters something extra. Use the presets or choose a template.</p>

                  {/* 3 preset chips */}
                  <div>
                    <p className="text-xs font-medium text-gray-700 mb-2">Quick presets:</p>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { label: "Arena shout-out",   tpl: "Shout-out on team WhatsApp status/Facebook" },
                        { label: "Signed team photo", tpl: "Signed team photo (digital)" },
                        ...(beneficiaryType === 'team' ? [{ label: "Sponsor name on kit", tpl: "Kit Sponsor (logo on match kit + team photo)" }] : []),
                      ].map((p) => (
                        <button key={p.label} type="button"
                          onClick={() => { setRewardTemplate(p.tpl); applyTemplate(p.tpl); }}
                          className={`text-xs rounded-full px-3 py-1 border transition-colors ${
                            rewardTemplate === p.tpl
                              ? "bg-[#1a5c2a] text-white border-[#1a5c2a]"
                              : "border-[#1a5c2a]/30 text-[#1a5c2a] bg-[#f0fdf4] hover:bg-[#1a5c2a]/10"
                          }`}>
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

              {/* Saved rewards */}
              {rewardsLoading ? (
                <div className="flex items-center gap-2 text-xs text-gray-400"><Loader2 size={12} className="animate-spin" /> Loading…</div>
              ) : (
                <div className="space-y-3">
                  {rewards.map((r) => (
                    <div key={r.id} className="border border-gray-200 rounded-xl p-3 space-y-2 bg-gray-50">
                      {editingRewardId === r.id && editRewardData ? (
                        /* ── inline edit form ── */
                        <div className="space-y-2">
                          <input
                            type="text" value={editRewardData.title}
                            onChange={(e) => setEditRewardData({ ...editRewardData, title: e.target.value })}
                            placeholder="Reward title" maxLength={100}
                            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                          />
                          <textarea
                            value={editRewardData.description}
                            onChange={(e) => setEditRewardData({ ...editRewardData, description: e.target.value })}
                            placeholder="Description" maxLength={1000} rows={2}
                            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 resize-none"
                          />
                          <div>
                            <label className="text-xs font-medium text-gray-700 block mb-1">Your price ($)</label>
                            <div className="relative">
                              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">$</span>
                              <input
                                type="number" min="0" step="1" value={editRewardData.amount}
                                onChange={(e) => setEditRewardData({ ...editRewardData, amount: e.target.value })}
                                placeholder="Amount"
                                className="w-full border border-gray-300 rounded-lg pl-6 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-xs font-medium text-gray-700 block mb-1">Duration</label>
                            <select
                              value={editRewardData.duration}
                              onChange={(e) => setEditRewardData({ ...editRewardData, duration: e.target.value, customDuration: e.target.value !== 'Custom' ? '' : editRewardData.customDuration })}
                              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white"
                            >
                              <option value="">No duration (one-off)</option>
                              {DURATION_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
                            </select>
                            {editRewardData.duration === 'Custom' && (
                              <input
                                type="text" value={editRewardData.customDuration}
                                onChange={(e) => setEditRewardData({ ...editRewardData, customDuration: e.target.value })}
                                placeholder='e.g. "Until June 2027"' maxLength={100}
                                className="mt-1.5 w-full border border-gray-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                              />
                            )}
                          </div>
                          <label className="flex items-start gap-2 text-xs text-gray-700 cursor-pointer">
                            <input
                              type="checkbox" checked={editRewardData.limitOn}
                              onChange={(e) => setEditRewardData({ ...editRewardData, limitOn: e.target.checked, limit: e.target.checked ? editRewardData.limit : '' })}
                              className="rounded mt-0.5"
                            />
                            <span>
                              Limit quantity
                              <span className="block text-gray-400 font-normal">Use this when there&apos;s limited space, e.g. only 2 logos fit on the bibs. Supporters will see &apos;X left&apos;.</span>
                            </span>
                            {editRewardData.limitOn && (
                              <input
                                type="number" min="1" step="1" value={editRewardData.limit}
                                onChange={(e) => setEditRewardData({ ...editRewardData, limit: e.target.value })}
                                placeholder="How many?"
                                className="ml-auto w-20 border border-gray-300 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                              />
                            )}
                          </label>
                          {editRewardError && <p className="text-xs text-red-600">{editRewardError}</p>}
                          <div className="flex gap-2">
                            <button
                              onClick={() => updateReward(r.id)}
                              disabled={editRewardSaving || !editRewardData.title.trim()}
                              className="flex items-center gap-1 text-xs font-semibold text-white bg-[#1a5c2a] hover:bg-[#154a22] disabled:opacity-50 rounded-lg px-3 py-1.5 transition-colors"
                            >
                              {editRewardSaving ? <Loader2 size={11} className="animate-spin" /> : null} Save
                            </button>
                            <button
                              onClick={() => { setEditingRewardId(null); setEditRewardData(null); setEditRewardError(null); }}
                              className="text-xs text-gray-500 hover:text-gray-700 px-3 py-1.5"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        /* ── summary view ── */
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-gray-900">{r.title}</p>
                              {(r.amount_cents != null || r.duration) && (
                                <p className="text-xs font-medium text-[#1a5c2a] mt-0.5">
                                  {r.amount_cents != null ? `$${(r.amount_cents / 100).toFixed(0)}` : ''}
                                  {r.amount_cents != null && r.duration ? ' · ' : ''}
                                  {r.duration ?? ''}
                                </p>
                              )}
                              {r.description && <p className="text-xs text-gray-500 mt-0.5">{r.description}</p>}
                              <div className="flex flex-wrap gap-2 mt-1">
                                {r.quantity_limit != null && (
                                  <span className="text-xs text-gray-400">{r.quantity_limit} available</span>
                                )}
                                {r.needs_address && (
                                  <span className="text-xs text-amber-700 bg-amber-50 border border-amber-100 rounded px-1.5 py-0.5">Address needed</span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 mt-0.5">
                              <button
                                onClick={() => {
                                  setEditingRewardId(r.id);
                                  setEditRewardError(null);
                                  setEditRewardData({
                                    title: r.title,
                                    description: r.description ?? '',
                                    amount: r.amount_cents != null ? String(r.amount_cents / 100) : '',
                                    limitOn: r.quantity_limit != null,
                                    limit: r.quantity_limit != null ? String(r.quantity_limit) : '',
                                    duration: r.duration ?? '',
                                    customDuration: '',
                                  });
                                }}
                                className="text-xs text-[#1a5c2a] hover:underline"
                              >
                                Edit
                              </button>
                              <button onClick={() => deleteReward(r.id)} className="text-xs text-red-500 hover:text-red-700">✕</button>
                            </div>
                          </div>
                          {/* Photo upload */}
                          <div className="flex items-center gap-2">
                            {r.photo_url && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img src={r.photo_url} alt="" className="w-10 h-10 rounded-lg object-cover border border-gray-200 flex-shrink-0" />
                            )}
                            <label className="cursor-pointer">
                              <span className="inline-flex items-center gap-1 text-xs text-[#1a5c2a] hover:underline">
                                {rewardPhotoUploading[r.id]
                                  ? <><Loader2 size={11} className="animate-spin" /> Uploading…</>
                                  : <><Upload size={11} /> {r.photo_url ? 'Change photo' : 'Add photo'}</>
                                }
                              </span>
                              <input
                                type="file" accept="image/*" className="hidden"
                                disabled={rewardPhotoUploading[r.id]}
                                onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadRewardPhoto(r.id, f); e.target.value = ''; }}
                              />
                            </label>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                  {rewardDeleteError && <p className="text-xs text-red-600">{rewardDeleteError}</p>}
                </div>
              )}

              {/* Add reward form */}
              {rewards.length < 8 && (
                <div className="border border-dashed border-gray-300 rounded-xl p-4 space-y-3">
                  <p className="text-xs font-semibold text-gray-700">
                    {rewards.length === 0 ? 'Add your first reward' : '+ Add another reward'}
                    <span className="text-gray-400 font-normal ml-1">({rewards.length}/8)</span>
                  </p>

                  {/* Template picker */}
                  <select
                    value={rewardTemplate}
                    onChange={(e) => { setRewardTemplate(e.target.value); applyTemplate(e.target.value); }}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white"
                  >
                    <option value="">Select a reward template…</option>
                    {REWARD_TEMPLATES.map((t) => (
                      <option key={t.label} value={t.label}>{t.label}</option>
                    ))}
                  </select>

                  <input
                    type="text" value={rewardTitle}
                    onChange={(e) => setRewardTitle(e.target.value)}
                    placeholder="Reward title" maxLength={100}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                  />

                  <textarea
                    value={rewardDesc}
                    onChange={(e) => setRewardDesc(e.target.value)}
                    placeholder="Description (what the supporter receives)" maxLength={1000} rows={2}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 resize-none"
                  />

                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Your price ($)</label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">$</span>
                      <input
                        type="number" min="0" step="1" value={rewardAmount}
                        onChange={(e) => setRewardAmount(e.target.value)}
                        placeholder="Amount"
                        className="w-full border border-gray-300 rounded-lg pl-6 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                      />
                    </div>
                    {rewardTemplate && rewardTemplate !== 'Custom' && (() => {
                      const tpl = REWARD_TEMPLATES.find((t) => t.label === rewardTemplate);
                      return tpl && tpl.amount > 0 ? (
                        <p className="text-xs text-gray-400 mt-0.5">Suggested: ${tpl.amount} — change it to suit your team</p>
                      ) : null;
                    })()}
                  </div>

                  <div>
                    <label className="text-xs font-medium text-gray-700 block mb-1">Duration <span className="font-normal text-gray-400">(optional)</span></label>
                    <select
                      value={rewardDuration}
                      onChange={(e) => { setRewardDuration(e.target.value); if (e.target.value !== 'Custom') setRewardCustomDuration(''); }}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 bg-white"
                    >
                      <option value="">No duration (one-off)</option>
                      {DURATION_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
                    </select>
                    {rewardDuration === 'Custom' && (
                      <input
                        type="text" value={rewardCustomDuration}
                        onChange={(e) => setRewardCustomDuration(e.target.value)}
                        placeholder='e.g. "Until June 2027"' maxLength={100}
                        className="mt-1.5 w-full border border-gray-300 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                      />
                    )}
                  </div>

                  <label className="flex items-start gap-2 text-xs text-gray-700 cursor-pointer">
                    <input
                      type="checkbox" checked={rewardLimitOn}
                      onChange={(e) => { setRewardLimitOn(e.target.checked); if (!e.target.checked) setRewardLimit(""); }}
                      className="rounded mt-0.5"
                    />
                    <span>
                      Limit quantity
                      <span className="block text-gray-400 font-normal">Use this when there&apos;s limited space, e.g. only 2 logos fit on the bibs. Supporters will see &apos;X left&apos;.</span>
                    </span>
                    {rewardLimitOn && (
                      <input
                        type="number" min="1" step="1" value={rewardLimit}
                        onChange={(e) => setRewardLimit(e.target.value)}
                        placeholder="How many?"
                        className="ml-auto w-20 border border-gray-300 rounded-lg px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30"
                      />
                    )}
                  </label>

                  <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                    <input
                      type="checkbox" checked={rewardNeedsAddr}
                      onChange={(e) => setRewardNeedsAddr(e.target.checked)}
                      className="rounded"
                    />
                    {"Supporter's address needed (for posting items)"}
                  </label>

                  {rewardAddError && (
                    <p className="text-xs text-red-600">{rewardAddError}</p>
                  )}

                  <button
                    onClick={addReward}
                    disabled={rewardSaving || !rewardTitle.trim()}
                    className="flex items-center gap-1.5 text-xs font-semibold text-white bg-[#1a5c2a] hover:bg-[#154a22] disabled:opacity-50 rounded-lg px-4 py-2 transition-colors"
                  >
                    {rewardSaving ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Add reward
                  </button>
                </div>
              )}
              {rewards.length >= 8 && (
                <p className="text-xs text-gray-400">Maximum 8 rewards reached. Remove one to add another.</p>
              )}
                </div>{/* end details content */}
              </details>{/* end custom thank-yous */}
            </div>
          )}

          {/* ── STEP 6 — Review & Submit ───────────────────────────────────── */}
          {step === 6 && draftId && (
            <div className="bg-white rounded-[14px] border border-[#e8ede9] p-5 space-y-5">
              <h2 className="font-semibold text-gray-900 mb-1">Review &amp; Submit</h2>
              <p className="text-xs text-gray-500">Review your case details below, then submit.</p>

              {/* What happens next */}
              <div className="rounded-xl border border-green-200 bg-green-50 p-4 space-y-3">
                <p className="text-xs font-semibold text-green-800 uppercase tracking-wide">What happens next</p>
                <ol className="space-y-3 text-sm">
                  <li className="flex gap-2.5">
                    <span className="shrink-0 w-5 h-5 rounded-full bg-[#1a5c2a] text-white text-[11px] font-bold flex items-center justify-center mt-0.5">1</span>
                    <span className="text-gray-800"><strong>Submit for review</strong> — use the button below to send your case to GRS.</span>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="shrink-0 w-5 h-5 rounded-full bg-[#1a5c2a] text-white text-[11px] font-bold flex items-center justify-center mt-0.5">2</span>
                    <div className="text-gray-800">
                      <strong>Share your vouch link</strong> — ask a coach, teacher, or community leader to confirm they know you as a player.
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(`Hi! I'm applying for sponsorship on GrassRoots Sports. Please confirm you know me as a player: https://grassrootssports.live/coach/vouch-requests`)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 mt-2 bg-[#25D366] text-white text-xs font-semibold px-3 py-1.5 rounded-lg hover:bg-[#1ebe57] transition-colors"
                      >
                        <svg width={13} height={13} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
                        Share on WhatsApp
                      </a>
                    </div>
                  </li>
                  <li className="flex gap-2.5">
                    <span className="shrink-0 w-5 h-5 rounded-full bg-[#1a5c2a] text-white text-[11px] font-bold flex items-center justify-center mt-0.5">3</span>
                    <span className="text-gray-800"><strong>GRS reviews</strong> — usually within 24 hours. If approved, your case goes live for sponsors to find.</span>
                  </li>
                </ol>
              </div>

              {/* Summary */}
              <div className="bg-gray-50 rounded-xl p-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-500">Title</span>
                  <span className="font-medium text-gray-900 text-right max-w-[60%] truncate">{title}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Sport</span>
                  <span className="font-medium text-gray-900 capitalize">{sport}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Category</span>
                  <span className="font-medium text-gray-900">{CATEGORIES.find((c) => c.value === category)?.label ?? category.replace(/_/g, " ")}</span>
                </div>
                {ageGroup && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Age Group</span>
                    <span className="font-medium text-gray-900">{AGE_GROUPS.find((a) => a.value === ageGroup)?.label}</span>
                  </div>
                )}
                {needsTotal > 0 && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Target</span>
                    <span className="font-medium text-[#1a5c2a]">{fmt(needsTotal)}</span>
                  </div>
                )}
                {supportMethod && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Support via</span>
                    <span className="font-medium text-gray-900 text-right max-w-[55%]">{SUPPORT_METHODS.find((m) => m.value === supportMethod)?.label}</span>
                  </div>
                )}
                {hasCover && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Cover photo</span>
                    <span className="font-medium text-green-700 flex items-center gap-1"><CheckCircle2 size={12} /> Set</span>
                  </div>
                )}
              </div>

              {/* Live eligibility checklist */}
              <div>
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Eligibility — what&apos;s needed to go live</p>
                {token && <EligibilityChecklist caseId={draftId} token={token} />}
              </div>

              {/* THUTO case strength check */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Case strength check</p>
                  <button type="button"
                    onClick={handleAdvisoryCheck}
                    disabled={advisoryLoading}
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#1a5c2a] border border-[#1a5c2a]/30 bg-[#f0fdf4] hover:bg-[#1a5c2a]/10 disabled:opacity-50 rounded-lg px-3 py-1.5 transition-colors"
                  >
                    {advisoryLoading ? <Loader2 size={11} className="animate-spin" /> : (
                      <svg width="13" height="13" viewBox="0 0 13 13" fill="none" aria-hidden="true">
                        <circle cx="5.5" cy="5.5" r="4" stroke="#1a5c2a" strokeWidth="1.5"/>
                        <path d="M9 9L12 12" stroke="#1a5c2a" strokeWidth="1.5" strokeLinecap="round"/>
                      </svg>
                    )}
                    {advisoryLoading ? "Checking…" : "Check with THUTO"}
                  </button>
                </div>
                {advisoryError && <p className="text-xs text-red-600">{advisoryError}</p>}
                {advisoryItems.length > 0 && (
                  <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 space-y-2">
                    {advisoryItems.map((item) => (
                      <div key={item.item} className={`flex items-start gap-2 text-xs ${item.met ? "text-green-700" : "text-amber-800"}`}>
                        <span className="shrink-0 mt-0.5">
                          {item.met ? (
                            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="6" fill="#16a34a"/><path d="M4.5 7L6.5 9L9.5 5" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
                          ) : (
                            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M7 1L13 12H1L7 1Z" fill="#d97706"/><path d="M7 5V8M7 10V10.5" stroke="white" strokeWidth="1.5" strokeLinecap="round"/></svg>
                          )}
                        </span>
                        <span>{item.tip}</span>
                      </div>
                    ))}
                    <p className="text-xs text-gray-400 pt-1 border-t border-gray-200">These are tips only — you can still submit without them.</p>
                  </div>
                )}
              </div>

              {draftId && (
                <a
                  href={`/sponsorships/${draftId}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 border border-gray-300 text-gray-700 text-sm font-medium py-2.5 rounded-xl hover:bg-gray-50 transition-colors"
                >
                  <ExternalLink size={14} /> Preview public page
                </a>
              )}

              {/* Submit / already-submitted notice */}
              {caseStatus === "draft" ? (
                <div className="space-y-2">
                  {submitError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                      {submitError}
                    </div>
                  )}
                  {(!title.trim() || !story.trim()) && (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                      {!title.trim() ? "Add a title (step 1)" : "Add your story (step 2)"} before submitting.
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm">
                  <p className="font-semibold text-blue-900">Case submitted</p>
                  <p className="mt-0.5 text-xs text-blue-700">Any changes you save here will be flagged to the GRS team for review.</p>
                </div>
              )}
            </div>
          )}

        {/* ── Navigation ─────────────────────────────────────────────────── */}
        <div className="mt-5 space-y-3">
          {draftSaveStatus === "saved" && (
            <div className="bg-green-50 border border-green-200 text-green-700 rounded-[14px] px-4 py-3 text-sm text-center">
              Saved ✓ — you can close this page and continue later
            </div>
          )}
          {draftSaveStatus === "error" && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-[14px] px-4 py-3 text-sm flex items-center justify-between gap-3">
              <span>{draftSaveError ?? "Save failed. Please try again."}</span>
              <button onClick={handleSaveDraft} className="shrink-0 text-xs font-semibold underline hover:no-underline">
                Retry
              </button>
            </div>
          )}

          {step > 1 && (
            <button onClick={handleBack}
              className="w-full border border-gray-300 text-gray-700 text-sm font-medium py-3 rounded-[12px] hover:bg-gray-50 transition-colors">
              Back
            </button>
          )}

          {step === TOTAL_STEPS ? (
            <div className="space-y-2">
              {caseStatus === "draft" ? (
                <button
                  onClick={handleSubmit}
                  disabled={submitting || !title.trim() || !story.trim()}
                  className="w-full rounded-[12px] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  style={{ background: "#c8962a", color: "#12401d", height: 54, border: "none", fontSize: 17, fontWeight: 800 }}
                >
                  {submitting && <Loader2 size={16} className="animate-spin" />}
                  Submit for review →
                </button>
              ) : (
                <a
                  href={`/account/cases/${draftId}`}
                  className="w-full rounded-[12px] flex items-center justify-center transition-colors"
                  style={{ background: "#c8962a", color: "#12401d", height: 54, border: "none", fontSize: 17, fontWeight: 800, textDecoration: "none", display: "flex" }}
                >
                  View my case →
                </a>
              )}
            </div>
          ) : (
            <button
              onClick={handleContinue}
              disabled={!canContinue() || creating || saving}
              className="w-full rounded-[12px] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              style={{ background: "#c8962a", color: "#12401d", height: 54, border: "none", fontSize: 17, fontWeight: 800 }}
            >
              {(creating || saving) && <Loader2 size={16} className="animate-spin" />}
              {step === 1 ? "Create Draft & Continue" : "Save & Continue"}
            </button>
          )}
        </div>

        {/* Strong case tip — always visible */}
        <div className="mt-5">
          <StrongCaseTip />
        </div>

        {/* Build stamp */}
        <p className="mt-4 text-center text-[10px] text-gray-300 select-none">
          build {process.env.NEXT_PUBLIC_GIT_COMMIT || "local"}
        </p>
      </div>
    </div>
  );
}

export default function NewSponsorshipWizard() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: "100vh", backgroundColor: "#f4f2ee" }}>
        <div className="max-w-xl mx-auto px-4 py-8">
          <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4 animate-pulse">
            <div className="h-4 bg-gray-100 rounded w-1/3" />
            <div className="h-4 bg-gray-100 rounded w-2/3" />
            <div className="h-32 bg-gray-100 rounded-xl" />
          </div>
        </div>
      </div>
    }>
      <NewSponsorshipWizardInner />
    </Suspense>
  );
}
