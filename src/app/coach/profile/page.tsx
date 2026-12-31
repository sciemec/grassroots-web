"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import api from "@/lib/api";
import { useAuthStore } from "@/lib/auth-store";
import { Loader2, CheckCircle2, Save, ShieldCheck, ShieldAlert, Clock, Upload, Eye, EyeOff } from "lucide-react";

const BADGE_TYPES = ["CAF A", "CAF B", "CAF C", "CAF D", "UEFA B", "COSAFA", "ZIFA Grassroots"];

const PROVINCES = [
  "Harare","Bulawayo","Manicaland","Mashonaland Central",
  "Mashonaland East","Mashonaland West","Masvingo",
  "Matabeleland North","Matabeleland South","Midlands",
];
const SPORTS = ["Football","Rugby","Netball","Basketball","Cricket","Athletics","Swimming","Tennis","Volleyball","Hockey"];
const LEVELS = ["Grassroots","Amateur","Semi-Professional","Professional","Elite/National"];

interface VerificationStatus {
  is_verified: boolean;
  verification_badge: string | null;
  request: {
    id: string;
    status: "pending" | "approved" | "rejected";
    badge_type: string;
    badge_number: string;
    admin_notes: string | null;
    created_at: string;
  } | null;
}

interface VerificationForm {
  badge_type: string;
  badge_number: string;
  document_url: string;
}

interface CoachProfile {
  name: string;
  email: string;
  phone: string;
  province: string;
  team_name: string;
  sport: string;
  coaching_level: string;
  experience_years: number;
  bio: string;
}

export default function CoachProfilePage() {
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const [saved, setSaved] = useState(false);
  const [verifSubmitted, setVerifSubmitted] = useState(false);

  const { data, isLoading } = useQuery<CoachProfile>({
    queryKey: ["coach-profile"],
    queryFn: async () => {
      const res = await api.get("/profile");
      return res.data;
    },
    enabled: !!user,
  });

  const { data: verifData, isLoading: verifLoading } = useQuery<VerificationStatus>({
    queryKey: ["coach-verification"],
    queryFn: async () => {
      const res = await api.get("/coach/verification/status");
      return res.data;
    },
    enabled: !!user,
  });

  const { register: regVerif, handleSubmit: handleVerif, formState: { errors: verifErrors } } = useForm<VerificationForm>();

  const submitVerif = useMutation({
    mutationFn: (form: VerificationForm) => api.post("/coach/verification/submit", form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coach-verification"] });
      setVerifSubmitted(true);
    },
  });

  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<CoachProfile>();

  useEffect(() => {
    if (data) reset(data);
  }, [data, reset]);

  const save = useMutation({
    mutationFn: (form: CoachProfile) => api.patch("/profile", form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coach-profile"] });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  const inputCls = "w-full rounded-lg border bg-background px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-ring";
  const labelCls = "mb-1 block text-xs font-medium text-muted-foreground";

  if (isLoading) {
    return (
      <DashboardLayout>
        <div className="space-y-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="h-12 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Coach Profile</h1>
          <p className="text-sm text-muted-foreground">Update your coaching details and preferences</p>
        </div>
        {saved && (
          <div className="flex items-center gap-2 rounded-xl bg-green-500/10 px-4 py-2 text-sm font-medium text-green-600">
            <CheckCircle2 className="h-4 w-4" /> Saved successfully
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit((d) => save.mutate(d))} className="space-y-6 max-w-2xl">
        {/* Personal */}
        <div className="rounded-xl border bg-card p-5">
          <h2 className="mb-4 text-sm font-semibold">Personal Information</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Full name</label>
              <input {...register("name", { required: true })} className={inputCls} />
              {errors.name && <p className="mt-1 text-xs text-destructive">Required</p>}
            </div>
            <div id="phone">
              <label className={labelCls}>Phone number</label>
              <input
                {...register("phone", {
                  pattern: {
                    value: /^\+?[\d\s\-()]{7,15}$/,
                    message: "Enter a valid phone number e.g. +263 71 234 5678",
                  },
                })}
                type="tel"
                className={inputCls}
                placeholder="+263 71 234 5678"
              />
              {errors.phone && <p className="mt-1 text-xs text-destructive">{errors.phone.message}</p>}
              <p className="mt-1 text-xs text-muted-foreground">Used for WhatsApp match reports and coaching updates.</p>
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Email address</label>
              <input {...register("email")} type="email" className={`${inputCls} bg-muted/30 cursor-not-allowed`} readOnly />
              <p className="mt-1 text-xs text-muted-foreground">Contact support to change your email.</p>
            </div>
            <div>
              <label className={labelCls}>Province</label>
              <select {...register("province")} className={inputCls}>
                <option value="">Select province…</option>
                {PROVINCES.map((p) => <option key={p}>{p}</option>)}
              </select>
            </div>
          </div>
        </div>

        {/* Professional */}
        <div className="rounded-xl border bg-card p-5">
          <h2 className="mb-4 text-sm font-semibold">Professional Details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className={labelCls}>Team / Club name</label>
              <input {...register("team_name")} className={inputCls} placeholder="e.g. Harare City FC" />
            </div>
            <div>
              <label className={labelCls}>Sport</label>
              <select {...register("sport")} className={inputCls}>
                {SPORTS.map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Coaching level</label>
              <select {...register("coaching_level")} className={inputCls}>
                <option value="">Select level…</option>
                {LEVELS.map((l) => <option key={l}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className={labelCls}>Years of experience</label>
              <input
                {...register("experience_years", { min: 0, max: 50 })}
                type="number"
                min={0}
                max={50}
                className={inputCls}
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelCls}>Bio / About</label>
              <textarea
                {...register("bio", { maxLength: { value: 500, message: "Bio must be 500 characters or fewer." } })}
                rows={4}
                maxLength={500}
                placeholder="Tell scouts and players about your coaching philosophy…"
                className={`${inputCls} resize-none`}
              />
              {errors.bio && <p className="mt-1 text-xs text-destructive">{errors.bio.message}</p>}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={save.isPending || !isDirty}
          className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {save.isPending ? "Saving…" : "Save changes"}
        </button>

        {save.isError && (
          <p className="text-sm text-destructive">
            {(save.error as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Failed to save. Please try again."}
          </p>
        )}
      </form>

      {/* ── Coach Credential Verification ── */}
      <div className="max-w-2xl mt-8">
        <div className="mb-3">
          <h2 className="text-lg font-semibold">Coaching Credential Verification</h2>
          <p className="text-sm text-muted-foreground">
            Submit your coaching badge for verification. Verified coaches unlock the Position radar on player public profiles.
          </p>
        </div>

        {verifLoading ? (
          <div className="rounded-xl border bg-card p-5 animate-pulse h-32" />
        ) : verifData?.is_verified ? (
          /* APPROVED */
          <div className="rounded-xl border border-teal-500/40 bg-teal-500/10 p-5 flex items-start gap-4">
            <ShieldCheck className="h-6 w-6 text-teal-500 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold text-teal-400">Verified Coach</p>
              <p className="text-sm text-muted-foreground mt-0.5">
                Your <span className="font-medium text-foreground">{verifData.verification_badge}</span> credentials have been verified.
                Your profile now shows a Verified Coach badge on player profiles.
              </p>
            </div>
          </div>
        ) : verifData?.request?.status === "pending" ? (
          /* PENDING */
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 flex items-start gap-4">
            <Clock className="h-6 w-6 text-amber-500 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold text-amber-400">Under Review</p>
              <p className="text-sm text-muted-foreground mt-0.5">
                Your <span className="font-medium text-foreground">{verifData.request.badge_type}</span> verification request
                was submitted and is being reviewed by the GRS admin team. You will receive a notification when it is processed.
              </p>
            </div>
          </div>
        ) : verifData?.request?.status === "rejected" ? (
          /* REJECTED — show reason + resubmit form */
          <div className="space-y-4">
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-5 flex items-start gap-4">
              <ShieldAlert className="h-6 w-6 text-red-400 mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold text-red-400">Verification Not Approved</p>
                {verifData.request.admin_notes && (
                  <p className="text-sm text-muted-foreground mt-0.5">
                    Reason: {verifData.request.admin_notes}
                  </p>
                )}
                <p className="text-sm text-muted-foreground mt-1">Please resubmit with the correct documentation.</p>
              </div>
            </div>
            <VerificationForm
              regVerif={regVerif}
              handleVerif={handleVerif}
              submitVerif={submitVerif}
              verifErrors={verifErrors}
              verifSubmitted={verifSubmitted}
              inputCls={inputCls}
              labelCls={labelCls}
            />
          </div>
        ) : (
          /* NOT YET SUBMITTED */
          <VerificationForm
            regVerif={regVerif}
            handleVerif={handleVerif}
            submitVerif={submitVerif}
            verifErrors={verifErrors}
            verifSubmitted={verifSubmitted}
            inputCls={inputCls}
            labelCls={labelCls}
          />
        )}
      </div>

      {/* ── Find a Coach Directory ── */}
      <DirectorySection />
    </DashboardLayout>
  );
}

function VerificationForm({
  regVerif,
  handleVerif,
  submitVerif,
  verifErrors,
  verifSubmitted,
  inputCls,
  labelCls,
}: {
  regVerif: ReturnType<typeof useForm<VerificationForm>>["register"];
  handleVerif: ReturnType<typeof useForm<VerificationForm>>["handleSubmit"];
  submitVerif: ReturnType<typeof useMutation<unknown, unknown, VerificationForm>>;
  verifErrors: ReturnType<typeof useForm<VerificationForm>>["formState"]["errors"];
  verifSubmitted: boolean;
  inputCls: string;
  labelCls: string;
}) {
  if (verifSubmitted) {
    return (
      <div className="rounded-xl border border-teal-500/40 bg-teal-500/10 p-5 flex items-center gap-3">
        <CheckCircle2 className="h-5 w-5 text-teal-400" />
        <p className="text-sm font-medium text-teal-400">Verification request submitted. The admin team will review it shortly.</p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleVerif((d) => submitVerif.mutate(d))}
      className="rounded-xl border bg-card p-5 space-y-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className={labelCls}>Badge type *</label>
          <select
            {...regVerif("badge_type", { required: true })}
            className={inputCls}
          >
            <option value="">Select badge…</option>
            {BADGE_TYPES.map((b) => <option key={b}>{b}</option>)}
          </select>
          {verifErrors.badge_type && <p className="mt-1 text-xs text-destructive">Required</p>}
        </div>
        <div>
          <label className={labelCls}>Badge / licence number *</label>
          <input
            {...regVerif("badge_number", { required: true })}
            className={inputCls}
            placeholder="e.g. CAF-2024-001234"
          />
          {verifErrors.badge_number && <p className="mt-1 text-xs text-destructive">Required</p>}
        </div>
        <div className="sm:col-span-2">
          <label className={labelCls}>Document URL (optional)</label>
          <input
            {...regVerif("document_url")}
            className={inputCls}
            placeholder="Link to your certificate (Google Drive, Dropbox, etc.)"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Upload your certificate to Google Drive or Dropbox and paste the share link here.
          </p>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitVerif.isPending}
        className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
      >
        {submitVerif.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
        {submitVerif.isPending ? "Submitting…" : "Submit for verification"}
      </button>

      {submitVerif.isError && (
        <p className="text-sm text-destructive">
          {(submitVerif.error as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Failed to submit. Please try again."}
        </p>
      )}
    </form>
  );
}

// ── Find a Coach Directory section ────────────────────────────────────────────

interface DirSettings {
  directory_opt_in: boolean;
  directory_approved_at: string | null;
  directory_hidden_at: string | null;
  district: string | null;
  area: string | null;
  age_groups_coached: string[];
  squad_gender: string | null;
  status: "not_listed" | "pending_approval" | "listed" | "hidden";
}

const PHASE_OPTIONS = [
  { value: "foundation",   label: "Foundation (U12–U14)" },
  { value: "development",  label: "Development (U15–U17)" },
  { value: "performance",  label: "Performance (U18+)" },
];

const GENDER_OPTIONS = [
  { value: "boys",   label: "Boys" },
  { value: "girls",  label: "Girls" },
  { value: "mixed",  label: "Mixed" },
  { value: "open",   label: "Open" },
];

function DirectorySection() {
  const qc = useQueryClient();
  const [saved, setSaved] = useState(false);

  const { data, isLoading } = useQuery<DirSettings>({
    queryKey: ["coach-directory-settings"],
    queryFn: async () => {
      const res = await api.get("/coach/directory-settings");
      return res.data;
    },
  });

  const [optIn,       setOptIn]       = useState(false);
  const [district,    setDistrict]    = useState("");
  const [area,        setArea]        = useState("");
  const [squadGender, setSquadGender] = useState("");
  const [phases,      setPhases]      = useState<string[]>([]);

  useEffect(() => {
    if (!data) return;
    setOptIn(data.directory_opt_in);
    setDistrict(data.district ?? "");
    setArea(data.area ?? "");
    setSquadGender(data.squad_gender ?? "");
    setPhases(Array.isArray(data.age_groups_coached) ? data.age_groups_coached : []);
  }, [data]);

  const togglePhase = (v: string) =>
    setPhases((prev) => prev.includes(v) ? prev.filter((p) => p !== v) : [...prev, v]);

  const save = useMutation({
    mutationFn: () =>
      api.post("/coach/directory-settings", {
        directory_opt_in:   optIn,
        district:           district || null,
        area:               area || null,
        squad_gender:       squadGender || null,
        age_groups_coached: phases,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["coach-directory-settings"] });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  const inputCls = "w-full rounded-lg border bg-background px-3 py-2.5 text-sm outline-none focus:ring-1 focus:ring-ring";
  const labelCls = "mb-1 block text-xs font-medium text-muted-foreground";

  if (isLoading) {
    return (
      <div className="max-w-2xl mt-8">
        <div className="rounded-xl border bg-card p-5 animate-pulse h-28" />
      </div>
    );
  }

  const status = data?.status ?? "not_listed";

  return (
    <div className="max-w-2xl mt-8">
      <div className="mb-3 flex items-start justify-between">
        <div>
          <h2 className="text-lg font-semibold">Find a Coach Directory</h2>
          <p className="text-sm text-muted-foreground">
            List your team on the public directory so supporters can discover and reach you.
          </p>
        </div>
        {saved && (
          <div className="flex items-center gap-2 rounded-xl bg-green-500/10 px-3 py-1.5 text-xs font-medium text-green-600">
            <CheckCircle2 className="h-3.5 w-3.5" /> Saved
          </div>
        )}
      </div>

      {/* Status badge */}
      {status === "listed" && (
        <div className="rounded-xl border border-teal-500/40 bg-teal-500/10 p-4 flex items-center gap-3 mb-4">
          <Eye className="h-5 w-5 text-teal-500 shrink-0" />
          <p className="text-sm text-teal-600 font-medium">Your team is visible in the directory.</p>
        </div>
      )}
      {status === "pending_approval" && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-center gap-3 mb-4">
          <Clock className="h-5 w-5 text-amber-500 shrink-0" />
          <p className="text-sm text-amber-600 font-medium">Pending admin approval. We&apos;ll notify you when you&apos;re listed.</p>
        </div>
      )}
      {status === "hidden" && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 flex items-center gap-3 mb-4">
          <EyeOff className="h-5 w-5 text-red-400 shrink-0" />
          <p className="text-sm text-red-500 font-medium">Your listing is hidden. Contact support if you believe this is an error.</p>
        </div>
      )}

      <div className="rounded-xl border bg-card p-5 space-y-5">

        {/* Hide toggle */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium">Hide me from Find a Coach</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Toggle on to remove your team from the public directory.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOptIn((v) => !v)}
            className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors"
            style={{ background: !optIn ? "#1a5c2a" : "#d1d5db" }}
            role="switch"
            aria-checked={!optIn}
          >
            <span
              className="pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out"
              style={{ transform: !optIn ? "translateX(20px)" : "translateX(0)" }}
            />
          </button>
        </div>

        {/* Detail fields — only shown when opted in */}
        {optIn && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls}>District</label>
                <input value={district} onChange={(e) => setDistrict(e.target.value)}
                  className={inputCls} placeholder="e.g. Chitungwiza" maxLength={80} />
              </div>
              <div>
                <label className={labelCls}>Area / Suburb</label>
                <input value={area} onChange={(e) => setArea(e.target.value)}
                  className={inputCls} placeholder="e.g. St Mary&apos;s" maxLength={80} />
              </div>
            </div>

            <div>
              <label className={labelCls}>Squad gender</label>
              <div className="flex flex-wrap gap-2">
                {GENDER_OPTIONS.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setSquadGender(squadGender === value ? "" : value)}
                    className="px-3 py-1 rounded-full text-xs font-medium border transition-colors"
                    style={
                      squadGender === value
                        ? { background: "#1a5c2a", color: "white", borderColor: "#1a5c2a" }
                        : { background: "transparent", color: "#374151", borderColor: "#d1d5db" }
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className={labelCls}>Age phases coached</label>
              <div className="flex flex-wrap gap-2">
                {PHASE_OPTIONS.map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => togglePhase(value)}
                    className="px-3 py-1 rounded-full text-xs font-medium border transition-colors"
                    style={
                      phases.includes(value)
                        ? { background: "#1a5c2a", color: "white", borderColor: "#1a5c2a" }
                        : { background: "transparent", color: "#374151", borderColor: "#d1d5db" }
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        <button
          type="button"
          onClick={() => save.mutate()}
          disabled={save.isPending}
          className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {save.isPending ? "Saving…" : "Save directory settings"}
        </button>

        {save.isError && (
          <p className="text-sm text-destructive">
            {(save.error as { response?: { data?: { message?: string } } })?.response?.data?.message
              ?? "Failed to save. Please try again."}
          </p>
        )}
      </div>
    </div>
  );
}
