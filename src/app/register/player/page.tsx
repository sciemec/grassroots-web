"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, CheckCircle, Dumbbell, Camera, Upload, User } from "lucide-react";
import WaButton from "@/components/ui/WaButton";
import { normalizePhone } from "@/lib/phone-normalize";
import { COUNTRIES } from "@/lib/countries";
import { useAuthStore } from "@/lib/auth-store";
import { trackEvent } from "@/lib/meta-pixel";

const GENDER_COACH: Record<"male" | "female", { label: string; coach: string }> = {
  male:   { label: "Male",   coach: "THUTO" },
  female: { label: "Female", coach: "Amara" },
};

const ZIM_PROVINCES = [
  "Harare", "Bulawayo", "Manicaland",
  "Mashonaland Central", "Mashonaland East", "Mashonaland West",
  "Masvingo", "Matabeleland North", "Matabeleland South", "Midlands",
];

const POSITIONS_BY_SPORT: Record<string, string[]> = {
  football:   ["Goalkeeper", "Defender", "Midfielder", "Striker"],
  rugby:      ["Prop", "Hooker", "Lock", "Flanker", "Number 8", "Scrum-half", "Fly-half", "Centre", "Wing", "Fullback"],
  athletics:  ["Sprinter", "Middle Distance", "Long Distance", "Jumper", "Thrower", "Multi-event"],
  netball:    ["Goal Shooter", "Goal Attack", "Wing Attack", "Centre", "Wing Defence", "Goal Defence", "Goal Keeper"],
  basketball: ["Point Guard", "Shooting Guard", "Small Forward", "Power Forward", "Centre"],
  cricket:    ["Batsman", "Bowler", "All-rounder", "Wicket-keeper"],
  swimming:   ["Freestyle", "Backstroke", "Breaststroke", "Butterfly", "Individual Medley"],
  tennis:     ["Singles Player", "Doubles Specialist"],
  volleyball: ["Setter", "Libero", "Outside Hitter", "Middle Blocker", "Opposite"],
  hockey:     ["Goalkeeper", "Defender", "Midfielder", "Forward"],
};

const SPORTS = [
  { key: "football",   emoji: "⚽", label: "Football"   },
  { key: "rugby",      emoji: "🏉", label: "Rugby"      },
  { key: "athletics",  emoji: "🏃", label: "Athletics"  },
  { key: "netball",    emoji: "🏐", label: "Netball"    },
  { key: "basketball", emoji: "🏀", label: "Basketball" },
  { key: "cricket",    emoji: "🏏", label: "Cricket"    },
  { key: "swimming",   emoji: "🏊", label: "Swimming"   },
  { key: "tennis",     emoji: "🎾", label: "Tennis"     },
  { key: "volleyball", emoji: "🏐", label: "Volleyball" },
  { key: "hockey",     emoji: "🏑", label: "Hockey"     },
];

/** One-time Facebook follow card shown after registration — hidden once dismissed. */
function FbFollowCard() {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;
  function dismiss() {
    localStorage.setItem('grs_fb_welcomed', '1');
    setVisible(false);
  }
  return (
    <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl">
      <p className="text-sm font-semibold text-blue-900 mb-1">📘 Follow GrassRoots-Sports Pro on Facebook</p>
      <p className="text-xs text-blue-600 mb-3">Stay updated with player spotlights, results and news.</p>
      <div className="flex gap-2">
        <a
          href="https://www.facebook.com/share/19sT3zcLug/"
          target="_blank"
          rel="noopener noreferrer"
          onClick={dismiss}
          className="flex-1 text-center text-xs font-bold py-2 rounded-lg bg-blue-600 text-white hover:bg-blue-500 transition-colors"
        >
          Follow
        </a>
        <button
          onClick={dismiss}
          className="flex-1 text-xs font-bold py-2 rounded-lg border border-blue-300 text-blue-600 hover:bg-blue-100 transition-colors"
        >
          Not now
        </button>
      </div>
    </div>
  );
}

/** Returns the player's age in whole years from a YYYY-MM-DD string, or null if invalid. */
function ageFromDob(dob: string): number | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

/** Maps a DOB to the platform's age_group ENUM values. */
function ageGroupFromDob(dob: string): "under_13" | "13_17" | "18_25" | "26_plus" | null {
  const age = ageFromDob(dob);
  if (age === null) return null;
  if (age < 13)  return "under_13";
  if (age <= 17) return "13_17";
  if (age <= 25) return "18_25";
  return "26_plus";
}

interface FormData {
  first_name:      string;
  surname:         string;
  gender:          "male" | "female" | "";
  sport:           string;
  position:        string;
  province:        string;
  date_of_birth:   string;   // YYYY-MM-DD
  country:         string;
  contactType:     "email" | "phone";
  email:           string;
  phone:           string;
  password:        string;
  confirmPassword: string;
}

export default function RegisterPlayerPage() {
  const router = useRouter();
  const [step,         setStep]         = useState(1);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const phoneParam = params.get("phone");
    if (phoneParam) {
      setForm((prev) => ({ ...prev, contactType: "phone", phone: phoneParam }));
    }
  }, []);

  const [showPassword,     setShowPassword]     = useState(false);
  const [isSubmitting,     setIsSubmitting]     = useState(false);
  const [error,            setError]            = useState<string | null>(null);
  const [fieldErrors,      setFieldErrors]      = useState<Record<string, string>>({});
  const [retryCountdown,   setRetryCountdown]   = useState<number | null>(null);
  const [photoFile,        setPhotoFile]        = useState<File | null>(null);
  const [photoPreview,     setPhotoPreview]     = useState<string>("");
  const [photoUploadError, setPhotoUploadError] = useState<string | null>(null);
  const [registered,       setRegistered]       = useState(false);
  const retryTimerRef  = useRef<ReturnType<typeof setInterval> | null>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const handlePhotoSelect = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select an image file (JPEG, PNG, or WebP).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Photo must be under 5 MB.");
      return;
    }
    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = (e) => setPhotoPreview(e.target?.result as string);
    reader.readAsDataURL(file);
  };

  const [form, setForm] = useState<FormData>({
    first_name:      "",
    surname:         "",
    gender:          "",
    sport:           "",
    position:        "",
    province:        "",
    date_of_birth:   "",
    country:         "Zimbabwe",
    contactType:     "email",
    email:           "",
    phone:           "",
    password:        "",
    confirmPassword: "",
  });

  const set = (field: keyof FormData, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const computedAge      = ageFromDob(form.date_of_birth);
  const computedAgeGroup = ageGroupFromDob(form.date_of_birth);

  const canProceedStep1 =
    form.first_name.trim().length >= 2 &&
    form.surname.trim().length >= 2 &&
    form.gender !== "" &&
    form.sport !== "" &&
    form.position !== "" &&
    computedAge !== null &&
    computedAge >= 5 &&
    computedAge <= 100 &&
    form.country !== "" &&
    (form.country !== "Zimbabwe" || form.province !== "");

  const contactValid =
    form.contactType === "email"
      ? form.email.includes("@") && form.email.includes(".")
      : form.phone.replace(/\D/g, "").length >= 9;

  const canSubmit =
    contactValid &&
    form.password.length >= 8 &&
    form.password === form.confirmPassword;

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setError(null);
    setFieldErrors({});
    setRetryCountdown(null);
    if (retryTimerRef.current) clearInterval(retryTimerRef.current);
    try {
      const body: Record<string, unknown> = {
        first_name:            form.first_name.trim(),
        surname:               form.surname.trim(),
        name:                  `${form.first_name.trim()} ${form.surname.trim()}`,
        gender:                form.gender || "male",
        sport:                 form.sport,
        position:              form.position || undefined,
        province:              form.country === "Zimbabwe" && form.province ? form.province : undefined,
        date_of_birth:         form.date_of_birth,
        age:                   ageFromDob(form.date_of_birth) ?? 0,
        country:               form.country,
        password:              form.password,
        password_confirmation: form.confirmPassword,
        role:                  "player",
      };
      if (form.contactType === "email") {
        body.email = form.email.trim().toLowerCase();
      } else {
        body.phone = normalizePhone(form.phone.trim());
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 25_000);
      let res: Response;
      try {
        res = await fetch("/api/auth/register", {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify(body),
          signal:  controller.signal,
        });
      } catch (fetchErr) {
        if (fetchErr instanceof Error && fetchErr.name === "AbortError") {
          throw new Error("__waking__");
        }
        throw fetchErr;
      } finally {
        clearTimeout(timeout);
      }

      if (!res.ok) {
        // 503/504 = Render cold start or gateway timeout — show amber retry prompt
        if (res.status === 503 || res.status === 504) {
          throw new Error("__waking__");
        }

        const data = await res.json().catch(() => ({})) as {
          message?: string;
          errors?: Record<string, string[]>;
          code?: string;
        };

        // Under-13 hard rejection — no account was created
        if (data.code === "UNDER_13_SELF_REGISTRATION") {
          throw new Error("__under_13__");
        }

        // Parse Laravel field-level validation errors into friendly messages
        if (data.errors && Object.keys(data.errors).length > 0) {
          const perField: Record<string, string> = {};
          for (const [field, messages] of Object.entries(data.errors)) {
            const rawMsg = (messages as string[])[0] ?? "";
            if ((rawMsg.includes("already been taken") || rawMsg.includes("already exists")) && field === "email") {
              perField.email = "This email is already registered — try signing in instead.";
            } else if (rawMsg.includes("already been taken") && field === "phone") {
              perField.phone = "This phone number is already registered — try signing in instead.";
            } else {
              perField[field] = rawMsg;
            }
          }
          setFieldErrors(perField);
          setIsSubmitting(false);
          return;
        }

        // Fall back to message field
        const raw = data.message ?? "Registration failed. Please try again.";
        const friendly: Record<string, string> = {
          "Validation failed":
            "Some details are invalid. Check your phone number or email and try again.",
          "The email has already been taken.":
            "This email is already registered — try signing in instead.",
          "The phone has already been taken.":
            "This phone number is already registered — try signing in instead.",
          "The phone number has already been taken.":
            "This phone number is already registered — try signing in instead.",
        };
        throw new Error(friendly[raw] ?? raw);
      }

      const data = await res.json();

      localStorage.setItem("player_gender", form.gender || "male");
      localStorage.setItem("player_sport",  form.sport);

      if (data.token) {
        useAuthStore.getState().login({
          id:    data.user?.id    ?? "",
          name:  data.user?.name  ?? `${form.first_name.trim()} ${form.surname.trim()}`,
          email: data.user?.email ?? (form.contactType === "email" ? form.email.trim().toLowerCase() : ""),
          role:  "player",
          token: data.token,
        });
      }
      if (data.user?.id)           localStorage.setItem("player_id",       data.user.id);
      if (data.user?.passport_token) localStorage.setItem("passport_token", data.user.passport_token);

      trackEvent('CompleteRegistration');
      setRegistered(true);

      // Upload photo if the player selected one — registration already succeeded regardless
      if (photoFile && data.token) {
        try {
          const photoForm = new FormData();
          photoForm.append("photo", photoFile);
          const photoRes = await fetch(
            `${process.env.NEXT_PUBLIC_API_URL}/profile/photo`,
            {
              method:  "POST",
              headers: { Authorization: `Bearer ${data.token}` },
              body:    photoForm,
            }
          );
          if (!photoRes.ok) {
            setPhotoUploadError("Your photo didn't save — you can add it from your profile page.");
            return; // Stay on page so player sees the notice
          }
        } catch {
          setPhotoUploadError("Your photo didn't save — you can add it from your profile page.");
          return;
        }
      }

      // Stay on page — registered=true renders the success screen below
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong.";
      setError(msg);
      if (msg === "__waking__") setRetryCountdown(30);
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (retryCountdown === null) return;
    if (retryCountdown <= 0) {
      setRetryCountdown(null);
      void handleSubmit();
      return;
    }
    retryTimerRef.current = setInterval(() => {
      setRetryCountdown((c) => (c !== null ? c - 1 : null));
    }, 1000);
    return () => {
      if (retryTimerRef.current) clearInterval(retryTimerRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryCountdown]);

  return (
    <div className="min-h-screen bg-[#f4f2ee] flex items-center justify-center p-4">
      <div className="w-full max-w-md">

        {/* Header */}
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-12 h-12 bg-[#1a5c2a] rounded-2xl mb-3">
            <Dumbbell size={24} className="text-white" />
          </div>
          <h1 className="text-2xl font-black text-gray-900">Join as a Player</h1>
          <p className="text-sm text-gray-500 mt-1">Get scouted. Track progress. Be discovered.</p>
        </div>

        {/* Step indicator */}
        <div className="flex gap-2 mb-6">
          {[1, 2].map((s) => (
            <div
              key={s}
              className={`flex-1 h-1.5 rounded-full transition-colors ${
                s <= step ? "bg-[#1a5c2a]" : "bg-gray-200"
              }`}
            />
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
          {error && (
            error === "__waking__" ? (
              <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-700">
                <p className="font-semibold">⏳ Server is starting up</p>
                <p className="mt-1 text-xs leading-relaxed">
                  Our server wakes up after a short rest — usually 30 seconds.
                  {retryCountdown !== null && ` Auto-retrying in ${retryCountdown}s…`}
                </p>
                <button
                  type="button"
                  onClick={() => { if (!isSubmitting) { setRetryCountdown(null); void handleSubmit(); } }}
                  disabled={isSubmitting}
                  className="mt-2 text-xs underline text-amber-700 hover:text-amber-900 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Retry now
                </button>
              </div>
            ) : error === "__under_13__" ? (
              <div className="mb-4 p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800">
                <p className="font-semibold">Players under 13 can&apos;t create their own account</p>
                <p className="mt-1 text-xs leading-relaxed">A parent or guardian needs to register them instead.</p>
                <a
                  href="/register/guardian"
                  className="mt-2 inline-block text-xs font-bold underline text-amber-900 hover:text-amber-700"
                >
                  Register as a guardian →
                </a>
              </div>
            ) : (
              <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-600">
                {error}
              </div>
            )
          )}

          {/* ── Registration done, photo failed ──────────────────── */}
          {registered && photoUploadError && (
            <div className="space-y-4">
              <div className="p-3 bg-green-50 border border-green-200 rounded-xl text-sm text-green-700">
                <p className="font-semibold flex items-center gap-1.5">
                  <CheckCircle size={15} /> Account created successfully!
                </p>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800">
                <p className="font-semibold">📷 Photo didn&apos;t save</p>
                <p className="mt-1 text-xs leading-relaxed">{photoUploadError}</p>
              </div>
              {computedAgeGroup !== 'under_13' && !localStorage.getItem('grs_fb_welcomed') && <FbFollowCard />}
              <button
                onClick={() => router.push("/onboarding")}
                className="w-full bg-[#1a5c2a] text-white py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2"
              >
                Get started <ArrowRight size={16} />
              </button>
            </div>
          )}

          {/* ── Registration done, clean success ──────────────────── */}
          {registered && !photoUploadError && (
            <div className="space-y-4">
              <div className="p-3 bg-green-50 border border-green-200 rounded-xl text-sm text-green-700">
                <p className="font-semibold flex items-center gap-1.5">
                  <CheckCircle size={15} /> Account created — welcome to GrassRoots Sports!
                </p>
              </div>
              <WaButton />
              {computedAgeGroup !== 'under_13' && !localStorage.getItem('grs_fb_welcomed') && <FbFollowCard />}
              <button
                onClick={() => router.push("/onboarding")}
                className="w-full bg-[#1a5c2a] text-white py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2"
              >
                Get started <ArrowRight size={16} />
              </button>
            </div>
          )}

          {/* ── Step 1 — Personal Info ─────────────────────────────── */}
          {!registered && step === 1 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-gray-900">Personal details</h2>

              {/* ── Photo picker ─────────────────────────────────────── */}
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-2">
                  Profile photo{" "}
                  <span className="text-gray-400 font-normal">(optional)</span>
                </label>

                {/* Hidden file inputs — one for gallery, one for camera */}
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handlePhotoSelect(e.target.files?.[0] ?? null)}
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="user"
                  className="hidden"
                  onChange={(e) => handlePhotoSelect(e.target.files?.[0] ?? null)}
                />

                <div className="flex items-center gap-4">
                  {/* Circular preview */}
                  <div
                    style={{
                      width: 72, height: 72, borderRadius: "50%",
                      overflow: "hidden", flexShrink: 0,
                      border: photoPreview ? "2px solid #1a5c2a" : "2px dashed #d1d5db",
                      background: "#f9fafb",
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}
                  >
                    {photoPreview ? (
                      <img
                        src={photoPreview}
                        alt="Preview"
                        style={{ width: "100%", height: "100%", objectFit: "cover" }}
                      />
                    ) : (
                      <User size={28} color="#9ca3af" />
                    )}
                  </div>

                  {/* Buttons */}
                  <div className="flex flex-col gap-2 flex-1">
                    <button
                      type="button"
                      onClick={() => uploadInputRef.current?.click()}
                      className="flex items-center gap-2 px-3 py-2 border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 hover:border-[#1a5c2a] hover:text-[#1a5c2a] transition-colors"
                    >
                      <Upload size={14} /> Upload a photo
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="flex items-center gap-2 px-3 py-2 border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 hover:border-[#1a5c2a] hover:text-[#1a5c2a] transition-colors"
                    >
                      <Camera size={14} /> Take a photo
                    </button>
                  </div>
                </div>

                {photoFile && (
                  <p className="text-xs text-green-600 mt-2 flex items-center gap-1">
                    <CheckCircle size={11} /> {photoFile.name}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1.5">First Name</label>
                  <input
                    type="text"
                    value={form.first_name}
                    onChange={(e) => set("first_name", e.target.value)}
                    placeholder="Tendai"
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1.5">Surname</label>
                  <input
                    type="text"
                    value={form.surname}
                    onChange={(e) => set("surname", e.target.value)}
                    placeholder="Moyo"
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]"
                  />
                </div>
              </div>

              {/* Gender */}
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-2">
                  Gender <span className="text-red-400">*</span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {(Object.entries(GENDER_COACH) as [
                    "male" | "female",
                    { label: string; coach: string },
                  ][]).map(([g, cfg]) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => set("gender", g)}
                      className={`py-3 px-3 rounded-xl border text-left transition-colors ${
                        form.gender === g
                          ? "bg-[#1a5c2a] border-[#1a5c2a] text-white"
                          : "border-gray-200 text-gray-700 hover:border-[#1a5c2a]"
                      }`}
                    >
                      <div className="text-sm font-bold">{cfg.label}</div>
                      <div className={`text-xs mt-0.5 ${form.gender === g ? "text-green-200" : "text-gray-400"}`}>
                        Coach: {cfg.coach}
                      </div>
                    </button>
                  ))}
                </div>
                <p className="text-xs text-gray-400 mt-1.5">
                  Your coach uses gender-specific performance norms to score your tests accurately.
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">
                  Date of Birth <span className="text-red-400">*</span>
                </label>
                <input
                  type="date"
                  value={form.date_of_birth}
                  onChange={(e) => set("date_of_birth", e.target.value)}
                  max={new Date(Date.now() - 5 * 365.25 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)}
                  min={new Date(Date.now() - 100 * 365.25 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]"
                />
                {computedAge !== null && (
                  <p className="text-xs text-gray-500 mt-1">Age: {computedAge} years old</p>
                )}
              </div>

              {computedAgeGroup === "under_13" && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800">
                  <p className="font-bold">Players under 13 can&apos;t create their own account</p>
                  <p className="mt-1 leading-relaxed">
                    A parent or guardian needs to register them instead.
                  </p>
                  <a
                    href="/register/guardian"
                    className="mt-2 inline-block text-xs font-bold underline text-amber-900 hover:text-amber-700"
                  >
                    Register as a guardian →
                  </a>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Country</label>
                <select
                  value={form.country}
                  onChange={(e) => set("country", e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a] bg-white"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              {/* Sport selector */}
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-2">
                  Primary Sport <span className="text-red-400">*</span>
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {SPORTS.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => { set("sport", s.key); set("position", ""); }}
                      className={`flex flex-col items-center gap-1 py-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                        form.sport === s.key
                          ? "bg-[#1a5c2a] border-[#1a5c2a] text-white"
                          : "border-gray-200 text-gray-600 hover:border-[#1a5c2a]"
                      }`}
                    >
                      <span className="text-lg leading-none">{s.emoji}</span>
                      <span className="text-[10px] leading-none">{s.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Position — shown once a sport is selected */}
              {form.sport && POSITIONS_BY_SPORT[form.sport] && (
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-2">
                    Position <span className="text-red-400">*</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {POSITIONS_BY_SPORT[form.sport].map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => set("position", pos)}
                        className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors ${
                          form.position === pos
                            ? "bg-[#1a5c2a] border-[#1a5c2a] text-white"
                            : "border-gray-200 text-gray-600 hover:border-[#1a5c2a]"
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Province — shown for Zimbabwe players */}
              {form.country === "Zimbabwe" && (
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1.5">
                    Province <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={form.province}
                    onChange={(e) => set("province", e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a] bg-white"
                  >
                    <option value="">Select province…</option>
                    {ZIM_PROVINCES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              )}

              <button
                disabled={!canProceedStep1}
                onClick={() => setStep(2)}
                className="w-full bg-[#1a5c2a] disabled:bg-gray-200 disabled:text-gray-400 text-white py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                Continue <ArrowRight size={16} />
              </button>
            </div>
          )}

          {/* ── Step 2 — Account ──────────────────────────────────── */}
          {!registered && step === 2 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-gray-900">Create your account</h2>

              {/* Email / Phone toggle */}
              <div>
                <div className="flex gap-2 mb-3">
                  {(["email", "phone"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => set("contactType", t)}
                      className={`flex-1 py-2 rounded-xl border text-sm font-semibold transition-colors ${
                        form.contactType === t
                          ? "bg-[#1a5c2a] border-[#1a5c2a] text-white"
                          : "border-gray-200 text-gray-600 hover:border-[#1a5c2a]"
                      }`}
                    >
                      {t === "email" ? "Email" : "📱 WhatsApp"}
                    </button>
                  ))}
                </div>

                {form.contactType === "email" ? (
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => set("email", e.target.value)}
                    placeholder="you@example.com"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoComplete="email"
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]"
                  />
                ) : (
                  <div>
                    <div className="flex gap-2 items-center">
                      <span className="px-3 py-2.5 bg-[#25D366] text-white text-sm font-bold rounded-xl flex-shrink-0">
                        +263
                      </span>
                      <input
                        type="tel"
                        value={form.phone.replace(/^\+?263/, "").replace(/^0/, "")}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, "").replace(/^0+/, "");
                          set("phone", "+263" + digits);
                        }}
                        placeholder="0771 234 567"
                        className="flex-1 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]"
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-gray-500 flex items-center gap-1">
                      <span className="text-[#25D366]">✓</span>
                      Use your WhatsApp number — GRS will message you here after registration
                    </p>
                  </div>
                )}
              </div>
              {form.contactType === "email"
                ? fieldErrors.email && <p className="mt-0.5 text-xs text-red-600">{fieldErrors.email}</p>
                : fieldErrors.phone && <p className="mt-0.5 text-xs text-red-600">{fieldErrors.phone}</p>}

              {/* Password */}
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={form.password}
                    onChange={(e) => set("password", e.target.value)}
                    placeholder="Min. 8 characters"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    autoComplete="new-password"
                    className={`w-full px-3 py-2.5 pr-10 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a] ${
                      form.password.length > 0 && form.password.length < 8
                        ? "border-red-300 bg-red-50"
                        : "border-gray-200"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {form.password.length > 0 && form.password.length < 8 && (
                  <p className="text-xs text-red-500 mt-1">
                    Password needs {8 - form.password.length} more character{8 - form.password.length !== 1 ? "s" : ""} (min. 8)
                  </p>
                )}
                {form.password.length >= 8 && (
                  <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                    <CheckCircle size={11} /> Password length: good
                  </p>
                )}
              </div>
              {fieldErrors.password && <p className="mt-0.5 text-xs text-red-600">{fieldErrors.password}</p>}

              {/* Confirm Password */}
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1.5">Confirm Password</label>
                <input
                  type="password"
                  value={form.confirmPassword}
                  onChange={(e) => set("confirmPassword", e.target.value)}
                  placeholder="Repeat password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="new-password"
                  className={`w-full px-3 py-2.5 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a] ${
                    form.confirmPassword && form.password !== form.confirmPassword
                      ? "border-red-300 bg-red-50"
                      : "border-gray-200"
                  }`}
                />
                {form.confirmPassword && form.password !== form.confirmPassword && (
                  <p className="text-xs text-red-500 mt-1">Passwords do not match</p>
                )}
                {form.confirmPassword && form.password === form.confirmPassword && form.password.length >= 8 && (
                  <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                    <CheckCircle size={11} /> Passwords match
                  </p>
                )}
              </div>

              {/* Inline checklist explaining why button is still disabled */}
              {!canSubmit && (form.password.length > 0 || form.email.length > 0 || form.phone.length > 4) && (
                <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 space-y-1">
                  <p className="font-bold mb-1">To enable Create Account:</p>
                  {!contactValid && form.contactType === "email" && (
                    <p>→ Enter a valid email address (e.g. you@gmail.com)</p>
                  )}
                  {!contactValid && form.contactType === "phone" && (
                    <p>→ Enter your WhatsApp number — at least 9 digits</p>
                  )}
                  {form.password.length > 0 && form.password.length < 8 && (
                    <p>→ Password must be at least 8 characters (currently {form.password.length})</p>
                  )}
                  {form.password.length >= 8 && form.confirmPassword.length === 0 && (
                    <p>→ Confirm your password in the field below</p>
                  )}
                  {form.password.length >= 8 && form.confirmPassword.length > 0 && form.password !== form.confirmPassword && (
                    <p>→ Passwords do not match — retype your confirm password</p>
                  )}
                </div>
              )}

              <div className="flex gap-3 pt-1">
                <button
                  onClick={() => setStep(1)}
                  className="flex items-center gap-1 px-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-50"
                >
                  <ArrowLeft size={16} /> Back
                </button>
                <button
                  disabled={!canSubmit || isSubmitting}
                  onClick={handleSubmit}
                  className="flex-1 bg-[#1a5c2a] disabled:bg-gray-200 disabled:text-gray-400 text-white py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  {isSubmitting ? (
                    <><Loader2 size={16} className="animate-spin" /> Creating account...</>
                  ) : (
                    <><CheckCircle size={16} /> Create Account</>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-sm text-gray-500 mt-4">
          Already have an account?{" "}
          <Link href="/login" className="text-[#1a5c2a] font-bold hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}