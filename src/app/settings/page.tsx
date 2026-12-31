"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { useMutation } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/layout/dashboard-layout";
import { useAuthStore } from "@/lib/auth-store";
import api from "@/lib/api";
import {
  User, Lock, Bell, Trash2, CheckCircle2, Eye, EyeOff, Loader2, AlertTriangle, Zap, MessageCircle,
} from "lucide-react";

type Tab = "profile" | "security" | "notifications" | "danger";

interface ProfileForm { name: string; phone: string; whatsapp_phone: string }
interface PasswordForm { current_password: string; password: string; password_confirmation: string }
interface NotifForm {
  email_sessions: boolean; email_achievements: boolean;
  email_scout_requests: boolean; email_platform_news: boolean;
  push_sessions: boolean; push_achievements: boolean;
}

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: "profile",       label: "Profile",        icon: User },
  { id: "security",      label: "Security",       icon: Lock },
  { id: "notifications", label: "Notifications",  icon: Bell },
  { id: "danger",        label: "Danger Zone",    icon: Trash2 },
];

export default function SettingsPage() {
  const { user, logout } = useAuthStore();
  const [tab, setTab]       = useState<Tab>("profile");
  const [saved, setSaved]   = useState("");
  const [showCur, setShowCur] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showCfm, setShowCfm] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");

  const inputCls = "w-full rounded-lg border border-[#f0b429]/15 bg-secondary px-3 py-2.5 text-sm text-white placeholder:text-muted-foreground outline-none focus:ring-1 focus:ring-ring";
  const labelCls = "mb-1 block text-xs font-medium text-muted-foreground";

  const flash = (msg: string) => { setSaved(msg); setTimeout(() => setSaved(""), 3000); };

  /* ── Profile ── */
  const profileForm = useForm<ProfileForm>({ defaultValues: { name: user?.name ?? "", phone: "", whatsapp_phone: "" } });
  const saveProfile = useMutation({
    mutationFn: (d: ProfileForm) => api.patch("/profile", d),
    onSuccess: () => flash("Profile updated"),
  });

  /* ── Password ── */
  const pwForm = useForm<PasswordForm>();
  const savePw = useMutation({
    mutationFn: (d: PasswordForm) => api.post("/auth/password/change", d),
    onSuccess: () => { flash("Password changed"); pwForm.reset(); },
  });

  /* ── Notifications ── */
  const [notifPermission, setNotifPermission] = useState<NotificationPermission>("default");
  useEffect(() => {
    if (typeof Notification !== "undefined") {
      setNotifPermission(Notification.permission);
    }
  }, []);

  /* ── Chemistry consent ── */
  const [chemConsent, setChemConsent]     = useState(false);
  const [chemNotifs, setChemNotifs]       = useState(false);
  const [chemSaving, setChemSaving]       = useState(false);
  const [chemSaved, setChemSaved]         = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    api.get("/profile").then((res) => {
      const prof = res.data?.profile ?? res.data;
      setChemConsent(!!prof?.safeguarding_consent_chemistry);
      setChemNotifs(!!prof?.chemistry_notifications_enabled);
    }).catch(() => {});
  }, [user?.id]);

  const saveChemConsent = async () => {
    if (!user?.id) return;
    setChemSaving(true);
    try {
      await api.post(`/chemistry/consent/${user.id}`, {
        safeguarding_consent_chemistry:   chemConsent,
        chemistry_notifications_enabled:  chemNotifs,
      });
      setChemSaved(true);
      setTimeout(() => setChemSaved(false), 3000);
    } catch {
      // silently fail — consent is best-effort on backend
    } finally {
      setChemSaving(false);
    }
  };

  const requestPushPermission = async () => {
    if (typeof Notification === "undefined") return;
    const perm = await Notification.requestPermission();
    setNotifPermission(perm);

    // If permission granted, create a Web Push subscription and save it to the backend
    if (perm === "granted" && "serviceWorker" in navigator && "PushManager" in window) {
      try {
        const reg = await navigator.serviceWorker.ready;
        const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (!vapidKey) return;

        const padding = "=".repeat((4 - (vapidKey.length % 4)) % 4);
        const base64 = (vapidKey + padding).replace(/-/g, "+").replace(/_/g, "/");
        const rawKey = window.atob(base64);
        const uint8Key = new Uint8Array(rawKey.length);
        for (let i = 0; i < rawKey.length; i++) uint8Key[i] = rawKey.charCodeAt(i);

        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: uint8Key,
        });

        const json = sub.toJSON();
        await api.post("/streak/push-subscribe", {
          endpoint: json.endpoint,
          p256dh:   json.keys?.p256dh,
          auth:     json.keys?.auth,
        });
      } catch {
        // Subscription failed — browser unsupported or VAPID key not set yet
      }
    }
  };

  const notifForm = useForm<NotifForm>({
    defaultValues: {
      email_sessions: true, email_achievements: true,
      email_scout_requests: true, email_platform_news: false,
      push_sessions: false, push_achievements: true,
    },
  });
  const saveNotif = useMutation({
    mutationFn: async (d: NotifForm) => {
      // Request browser notification permission if any push toggle is on
      if ((d.push_sessions || d.push_achievements) && notifPermission !== "granted") {
        await requestPushPermission();
      }
      return api.patch("/profile/notifications", d);
    },
    onSuccess: () => flash("Notification preferences saved"),
  });

  /* ── Delete account ── */
  const deleteAccount = useMutation({
    mutationFn: () => api.delete("/auth/account"),
    onSuccess: () => logout(),
  });

  return (
    <DashboardLayout>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-accent">Mhoro — Settings</p>
          <h1 className="mt-1 text-2xl font-bold text-white">Account Settings</h1>
          <p className="mt-0.5 text-sm italic text-accent/80">Chenjedza account yako — Manage your preferences</p>
        </div>
        {saved && (
          <div className="flex items-center gap-2 rounded-xl bg-primary/20 border border-primary/30 px-4 py-2 text-sm font-medium text-primary">
            <CheckCircle2 className="h-4 w-4" /> {saved}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Sidebar tabs */}
        <nav className="flex gap-1 lg:w-48 lg:flex-col">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors text-left ${
                tab === id
                  ? id === "danger"
                    ? "bg-destructive/20 text-destructive border border-destructive/30"
                    : "bg-primary/20 text-primary border border-primary/30"
                  : id === "danger"
                  ? "text-red-400 hover:bg-destructive/10"
                  : "text-muted-foreground hover:bg-white/5"
              }`}
            >
              <Icon className="h-4 w-4 flex-shrink-0" />
              {label}
            </button>
          ))}
        </nav>

        {/* Content */}
        <div className="flex-1 max-w-xl">

          {/* ── Profile tab ── */}
          {tab === "profile" && (
            <form onSubmit={profileForm.handleSubmit((d) => saveProfile.mutate(d))}
              className="rounded-2xl border border-[#f0b429]/10 bg-card/60 p-6 space-y-4 backdrop-blur-sm">
              <h2 className="text-sm font-semibold text-white">Personal Information</h2>

              <div className="flex items-center gap-4 pb-4 border-b border-[#f0b429]/10">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-xl font-bold text-primary">
                  {user?.name?.charAt(0)?.toUpperCase()}
                </div>
                <div>
                  <p className="font-medium text-white">{user?.name}</p>
                  <p className="text-sm text-muted-foreground">{user?.email}</p>
                  <span className="mt-1 inline-block rounded-full bg-white/10 px-2 py-0.5 text-xs capitalize text-muted-foreground">
                    {user?.role}
                  </span>
                </div>
              </div>

              <div>
                <label className={labelCls}>Full name</label>
                <input {...profileForm.register("name", { required: true })} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Phone number</label>
                <input {...profileForm.register("phone")} className={inputCls} placeholder="e.g. 0771 234 567" />
              </div>
              <div>
                <label className={labelCls}>
                  <span className="flex items-center gap-1.5">
                    <MessageCircle className="h-3.5 w-3.5 text-green-400" />
                    WhatsApp number (for THUTO coaching messages)
                  </span>
                </label>
                <input {...profileForm.register("whatsapp_phone")} className={inputCls} placeholder="e.g. 0771 234 567" type="tel" />
                <p className="mt-1 text-xs text-muted-foreground">Enter your Econet or NetOne number to receive THUTO coaching messages on WhatsApp.</p>
              </div>
              <div>
                <label className={labelCls}>Email address</label>
                <input value={user?.email} readOnly className={`${inputCls} cursor-not-allowed bg-muted/30`} />
                <p className="mt-1 text-xs text-muted-foreground">Email changes require identity verification. Contact support.</p>
              </div>

              <button type="submit" disabled={saveProfile.isPending}
                className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50">
                {saveProfile.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Save profile
              </button>
              {saveProfile.isError && <p className="text-sm text-destructive">{(saveProfile.error as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Failed to save. Please try again."}</p>}
            </form>
          )}

          {/* ── Security tab ── */}
          {tab === "security" && (
            <form onSubmit={pwForm.handleSubmit((d) => savePw.mutate(d))}
              className="rounded-2xl border border-[#f0b429]/10 bg-card/60 p-6 space-y-4 backdrop-blur-sm">
              <h2 className="text-sm font-semibold text-white">Change Password</h2>
              <p className="text-xs text-muted-foreground">Choose a strong password of at least 8 characters.</p>

              {[
                { name: "current_password" as const, label: "Current password", show: showCur, toggle: () => setShowCur(!showCur) },
                { name: "password" as const,          label: "New password",     show: showNew, toggle: () => setShowNew(!showNew) },
                { name: "password_confirmation" as const, label: "Confirm new password", show: showCfm, toggle: () => setShowCfm(!showCfm) },
              ].map(({ name, label, show, toggle }) => (
                <div key={name}>
                  <label className={labelCls}>{label}</label>
                  <div className="relative">
                    <input
                      {...pwForm.register(name, { required: true, minLength: 8 })}
                      type={show ? "text" : "password"}
                      className={`${inputCls} pr-10`}
                      placeholder="••••••••"
                    />
                    <button type="button" onClick={toggle}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors">
                      {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              ))}

              <button type="submit" disabled={savePw.isPending}
                className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50">
                {savePw.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Update password
              </button>
              {savePw.isError && (
                <p className="text-sm text-destructive">
                  {(savePw.error as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Failed to update password."}
                </p>
              )}
            </form>
          )}

          {/* ── Notifications tab ── */}
          {tab === "notifications" && (
            <form onSubmit={notifForm.handleSubmit((d) => saveNotif.mutate(d))}
              className="rounded-2xl border border-[#f0b429]/10 bg-card/60 p-6 space-y-5 backdrop-blur-sm">
              <h2 className="text-sm font-semibold text-white">Notification Preferences</h2>

              {/* Email Notifications */}
              <div>
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Email Notifications</p>
                <div className="space-y-3">
                  {[
                    { name: "email_sessions" as const,       label: "Session summaries",         sub: "After each training session" },
                    { name: "email_achievements" as const,   label: "Achievements & milestones",  sub: "When you earn XP or badges" },
                    { name: "email_scout_requests" as const, label: "Scout contact requests",     sub: "When a scout wants to connect" },
                    { name: "email_platform_news" as const,  label: "Platform news",              sub: "Updates and new features" },
                  ].map(({ name, label, sub }) => (
                    <label key={name} className="flex cursor-pointer items-center justify-between rounded-lg border border-[#f0b429]/10 p-3 hover:bg-white/5 transition-colors">
                      <div>
                        <p className="text-sm font-medium">{label}</p>
                        <p className="text-xs text-muted-foreground">{sub}</p>
                      </div>
                      <input {...notifForm.register(name)} type="checkbox" className="h-4 w-4 rounded accent-primary" />
                    </label>
                  ))}
                </div>
              </div>

              {/* Push Notifications */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Push Notifications</p>
                  {notifPermission === "granted" ? (
                    <span className="flex items-center gap-1 rounded-full bg-green-500/15 px-2 py-0.5 text-xs font-medium text-green-400">
                      <CheckCircle2 className="h-3 w-3" /> Browser enabled
                    </span>
                  ) : notifPermission === "denied" ? (
                    <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-xs font-medium text-red-400">
                      Blocked — allow in browser settings
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={requestPushPermission}
                      className="rounded-full bg-primary/20 px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/30 transition-colors"
                    >
                      Enable browser alerts
                    </button>
                  )}
                </div>
                <div className="space-y-3">
                  {[
                    { name: "push_sessions" as const,     label: "Session reminders",  sub: "Daily training reminders" },
                    { name: "push_achievements" as const, label: "Achievement alerts",  sub: "Real-time achievement pings" },
                  ].map(({ name, label, sub }) => (
                    <label key={name} className="flex cursor-pointer items-center justify-between rounded-lg border border-[#f0b429]/10 p-3 hover:bg-white/5 transition-colors">
                      <div>
                        <p className="text-sm font-medium">{label}</p>
                        <p className="text-xs text-muted-foreground">{sub}</p>
                      </div>
                      <input {...notifForm.register(name)} type="checkbox" className="h-4 w-4 rounded accent-primary" />
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  When enabled, new notifications will pop up on your device even while browsing other tabs.
                </p>
              </div>

              <button type="submit" disabled={saveNotif.isPending}
                className="flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50">
                {saveNotif.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Save preferences
              </button>
            </form>
          )}

          {/* ── Chemistry & Privacy card (shown inside notifications tab) ── */}
          {tab === "notifications" && (
            <div className="mt-4 rounded-2xl border border-[#f0b429]/10 bg-card/60 p-6 space-y-5 backdrop-blur-sm">
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4 text-[#f0b429]" />
                <h2 className="text-sm font-semibold text-white">Chemistry Matching</h2>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                When enabled, your training style fingerprint is used to find compatible squadmates
                and players in Zimbabwe. Your name is never shared with players outside your squad.
                Under-18 players are only matched with same-province U18 peers.
              </p>

              <div className="space-y-3">
                <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#f0b429]/10 p-3 hover:bg-white/5 transition-colors">
                  <div>
                    <p className="text-sm font-medium">Enable chemistry matching</p>
                    <p className="text-xs text-muted-foreground">Allow the platform to calculate your style similarity with other players</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={chemConsent}
                    onChange={(e) => setChemConsent(e.target.checked)}
                    className="h-4 w-4 rounded accent-primary"
                  />
                </label>

                <label className={`flex cursor-pointer items-center justify-between rounded-lg border border-[#f0b429]/10 p-3 transition-colors ${chemConsent ? "hover:bg-white/5" : "opacity-40 cursor-not-allowed"}`}>
                  <div>
                    <p className="text-sm font-medium">Chemistry notifications</p>
                    <p className="text-xs text-muted-foreground">Get notified when you have a high-chemistry pair (85%+) in your squad</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={chemNotifs}
                    disabled={!chemConsent}
                    onChange={(e) => setChemNotifs(e.target.checked)}
                    className="h-4 w-4 rounded accent-primary"
                  />
                </label>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={saveChemConsent}
                  disabled={chemSaving}
                  className="flex items-center gap-2 rounded-xl bg-[#f0b429] px-4 py-2.5 text-sm font-bold text-[#1a3a1a] transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {chemSaving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save chemistry settings
                </button>
                {chemSaved && (
                  <span className="flex items-center gap-1 text-xs text-green-400">
                    <CheckCircle2 className="h-3 w-3" /> Saved
                  </span>
                )}
              </div>
            </div>
          )}

          {/* ── Danger zone tab ── */}
          {tab === "danger" && (
            <div className="rounded-2xl border border-destructive/30 bg-card/60 p-6 space-y-5 backdrop-blur-sm">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-destructive" />
                <div>
                  <h2 className="text-sm font-semibold text-destructive">Delete Account</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Permanently delete your account and all associated data. This action cannot be undone.
                    Your personal data will be removed within 30 days per our Privacy Policy.
                  </p>
                </div>
              </div>

              <ul className="ml-4 list-disc space-y-1 text-xs text-muted-foreground">
                <li>All training sessions and progress data</li>
                <li>Your player/coach/scout profile</li>
                <li>Messages and scout contact history</li>
                <li>Active subscriptions (no refund for unused period)</li>
              </ul>

              <div>
                <label className={labelCls}>
                  Type <span className="font-mono font-bold text-destructive">DELETE</span> to confirm
                </label>
                <input
                  value={deleteConfirm}
                  onChange={(e) => setDeleteConfirm(e.target.value)}
                  className={`${inputCls} border-destructive/30`}
                  placeholder="DELETE"
                />
              </div>

              <button
                onClick={() => deleteAccount.mutate()}
                disabled={deleteConfirm !== "DELETE" || deleteAccount.isPending}
                className="flex items-center gap-2 rounded-xl bg-destructive px-4 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
              >
                {deleteAccount.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                <Trash2 className="h-4 w-4" />
                Delete my account permanently
              </button>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
