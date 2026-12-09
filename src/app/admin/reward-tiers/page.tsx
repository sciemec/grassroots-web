"use client";
// src/app/admin/reward-tiers/page.tsx
// Admin page to view and edit reward tiers (Bronze–Diamond) and their templates.

import { useEffect, useState } from "react";
import { useAuthStore } from "@/lib/auth-store";
import { Loader2 } from "lucide-react";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

interface RewardTier {
  id: string; name: string; applies_to: string; min_amount_cents: number;
  active: boolean; sort_order: number;
}
interface RewardTemplate {
  id: string; tier_id: string; name: string; description: string | null;
  applies_to: string; in_person: boolean; is_shoutout: boolean; active: boolean; sort_order: number;
}

const TIER_COLORS: Record<string, string> = {
  Bronze: '#cd7f32', Silver: '#9ca3af', Gold: '#c8962a',
  Platinum: '#64748b', Diamond: '#3b82f6',
};

function fmt(cents: number) { return `$${(cents / 100).toFixed(0)}`; }

export default function AdminRewardTiersPage() {
  const token = useAuthStore((s) => s.token);

  const [tab,       setTab]       = useState<"player" | "team">("player");
  const [tiers,     setTiers]     = useState<RewardTier[]>([]);
  const [templates, setTemplates] = useState<RewardTemplate[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState<string | null>(null);

  // per-tier editing
  const [editTierId,  setEditTierId]  = useState<string | null>(null);
  const [editMinCents, setEditMinCents] = useState("");
  const [editTierSaving, setEditTierSaving] = useState(false);

  // per-template editing
  const [editTplId,   setEditTplId]   = useState<string | null>(null);
  const [editTplData, setEditTplData] = useState<{ name: string; description: string; active: boolean }>({ name: "", description: "", active: true });
  const [editTplSaving, setEditTplSaving] = useState(false);

  const [saveMsg, setSaveMsg] = useState<string | null>(null);

  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    fetch(`${BASE}/admin/reward-tiers`, { headers })
      .then((r) => r.json())
      .then((j) => {
        setTiers(j.tiers ?? []);
        setTemplates(j.templates ?? []);
      })
      .catch(() => setError("Could not load reward tiers."))
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const saveTier = async (tierId: string) => {
    setEditTierSaving(true);
    setSaveMsg(null);
    try {
      const res = await fetch(`${BASE}/admin/reward-tiers/${tierId}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ min_amount_cents: Math.round(parseFloat(editMinCents) * 100) }),
      });
      const j = await res.json();
      if (!res.ok) { setSaveMsg(j.message ?? "Save failed."); return; }
      setTiers((prev) => prev.map((t) => t.id === tierId ? j.data : t));
      setEditTierId(null);
      setSaveMsg("Saved.");
    } finally { setEditTierSaving(false); }
  };

  const saveTemplate = async (tplId: string) => {
    setEditTplSaving(true);
    setSaveMsg(null);
    try {
      const res = await fetch(`${BASE}/admin/reward-templates/${tplId}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({ name: editTplData.name, description: editTplData.description || null, active: editTplData.active }),
      });
      const j = await res.json();
      if (!res.ok) { setSaveMsg(j.message ?? "Save failed."); return; }
      setTemplates((prev) => prev.map((t) => t.id === tplId ? j.data : t));
      setEditTplId(null);
      setSaveMsg("Saved.");
    } finally { setEditTplSaving(false); }
  };

  const filteredTiers = tiers.filter((t) => t.applies_to === tab).sort((a, b) => a.sort_order - b.sort_order);
  const getTemplates  = (tierId: string) =>
    templates.filter((t) => t.tier_id === tierId).sort((a, b) => a.sort_order - b.sort_order);

  return (
    <div style={{ padding: "24px 20px", maxWidth: 800 }}>
      <h1 style={{ fontSize: 20, fontWeight: 800, color: "#111", marginBottom: 4 }}>Reward Tiers</h1>
      <p style={{ fontSize: 13, color: "#6b7280", marginBottom: 20 }}>
        Bronze–Diamond tiers and thank-you templates used in the sponsorship wizard.
      </p>

      {/* Tab switcher */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
        {(["player", "team"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            style={{
              padding: "7px 18px", borderRadius: 20, fontSize: 13, fontWeight: 600, cursor: "pointer",
              backgroundColor: tab === t ? "#1a5c2a" : "#f3f4f6",
              color: tab === t ? "#fff" : "#374151",
              border: "none",
            }}
          >
            {t === "player" ? "Players" : "Teams"}
          </button>
        ))}
      </div>

      {saveMsg && (
        <div style={{
          backgroundColor: saveMsg === "Saved." ? "#f0fdf4" : "#fef2f2",
          border: `1px solid ${saveMsg === "Saved." ? "#bbf7d0" : "#fecaca"}`,
          borderRadius: 10, padding: "8px 14px", fontSize: 12,
          color: saveMsg === "Saved." ? "#166534" : "#b91c1c", marginBottom: 16,
        }}>
          {saveMsg}
        </div>
      )}

      {loading && <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#9ca3af", fontSize: 13 }}><Loader2 size={14} className="animate-spin" /> Loading…</div>}
      {error && <p style={{ color: "#b91c1c", fontSize: 13 }}>{error}</p>}

      {!loading && !error && filteredTiers.map((tier) => {
        const col = TIER_COLORS[tier.name] ?? "#6b7280";
        const tpls = getTemplates(tier.id);

        return (
          <div key={tier.id} style={{ marginBottom: 20, border: "1px solid #e5e7eb", borderRadius: 14, overflow: "hidden" }}>
            {/* Tier header */}
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between",
              padding: "12px 16px", backgroundColor: col + "15", borderBottom: `1px solid ${col}30`,
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontWeight: 800, fontSize: 14, color: col }}>{tier.name}</span>
                {editTierId === tier.id ? (
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ fontSize: 12, color: "#6b7280" }}>Min $</span>
                    <input
                      type="number" min="1" step="1"
                      value={editMinCents}
                      onChange={(e) => setEditMinCents(e.target.value)}
                      style={{ width: 60, border: "1px solid #d1d5db", borderRadius: 6, padding: "2px 6px", fontSize: 12 }}
                    />
                    <button onClick={() => saveTier(tier.id)} disabled={editTierSaving}
                      style={{ fontSize: 11, fontWeight: 700, background: "#1a5c2a", color: "#fff", border: "none", borderRadius: 6, padding: "3px 10px", cursor: "pointer" }}
                    >{editTierSaving ? "…" : "Save"}</button>
                    <button onClick={() => setEditTierId(null)}
                      style={{ fontSize: 11, color: "#6b7280", background: "none", border: "none", cursor: "pointer" }}
                    >Cancel</button>
                  </div>
                ) : (
                  <span style={{ fontSize: 12, color: "#6b7280" }}>
                    Min {fmt(tier.min_amount_cents)}
                    <button onClick={() => { setEditTierId(tier.id); setEditMinCents(String(tier.min_amount_cents / 100)); }}
                      style={{ marginLeft: 8, fontSize: 11, color: "#1a5c2a", background: "none", border: "none", cursor: "pointer", textDecoration: "underline" }}
                    >Edit</button>
                  </span>
                )}
              </div>
              <span style={{
                fontSize: 10, fontWeight: 700, padding: "2px 8px", borderRadius: 20,
                backgroundColor: tier.active ? "#dcfce7" : "#f3f4f6",
                color: tier.active ? "#166534" : "#6b7280",
              }}>
                {tier.active ? "ACTIVE" : "INACTIVE"}
              </span>
            </div>

            {/* Templates */}
            {tpls.length === 0 && (
              <p style={{ fontSize: 12, color: "#9ca3af", padding: "12px 16px" }}>No templates.</p>
            )}
            {tpls.map((tpl, i) => (
              <div key={tpl.id} style={{
                padding: "12px 16px",
                borderBottom: i < tpls.length - 1 ? "1px solid #f3f4f6" : "none",
                backgroundColor: tpl.active ? "#fff" : "#f9fafb",
              }}>
                {editTplId === tpl.id ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    <input value={editTplData.name} onChange={(e) => setEditTplData((p) => ({ ...p, name: e.target.value }))}
                      placeholder="Template name" maxLength={150}
                      style={{ border: "1px solid #d1d5db", borderRadius: 8, padding: "6px 10px", fontSize: 12 }}
                    />
                    <textarea value={editTplData.description} onChange={(e) => setEditTplData((p) => ({ ...p, description: e.target.value }))}
                      placeholder="Description (optional)" maxLength={500} rows={2}
                      style={{ border: "1px solid #d1d5db", borderRadius: 8, padding: "6px 10px", fontSize: 12, resize: "none" }}
                    />
                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, cursor: "pointer" }}>
                      <input type="checkbox" checked={editTplData.active} onChange={(e) => setEditTplData((p) => ({ ...p, active: e.target.checked })) } />
                      Active (shown in wizard)
                    </label>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button onClick={() => saveTemplate(tpl.id)} disabled={editTplSaving}
                        style={{ fontSize: 11, fontWeight: 700, background: "#1a5c2a", color: "#fff", border: "none", borderRadius: 8, padding: "5px 14px", cursor: "pointer" }}
                      >{editTplSaving ? "Saving…" : "Save"}</button>
                      <button onClick={() => setEditTplId(null)}
                        style={{ fontSize: 11, color: "#6b7280", background: "none", border: "none", cursor: "pointer" }}
                      >Cancel</button>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span style={{ fontSize: 13, fontWeight: 600, color: tpl.active ? "#111" : "#9ca3af" }}>{tpl.name}</span>
                        {tpl.is_shoutout && (
                          <span style={{ fontSize: 10, fontWeight: 700, background: "#f3e8ff", color: "#7c3aed", padding: "1px 7px", borderRadius: 20 }}>Shout-out</span>
                        )}
                        {tpl.in_person && (
                          <span style={{ fontSize: 10, fontWeight: 700, background: "#dbeafe", color: "#1d4ed8", padding: "1px 7px", borderRadius: 20 }}>In-person</span>
                        )}
                        {!tpl.active && (
                          <span style={{ fontSize: 10, fontWeight: 700, background: "#f3f4f6", color: "#9ca3af", padding: "1px 7px", borderRadius: 20 }}>Hidden</span>
                        )}
                      </div>
                      {tpl.description && (
                        <p style={{ fontSize: 11, color: "#6b7280", marginTop: 2, lineHeight: 1.4 }}>{tpl.description}</p>
                      )}
                    </div>
                    <button
                      onClick={() => {
                        setEditTplId(tpl.id);
                        setEditTplData({ name: tpl.name, description: tpl.description ?? "", active: tpl.active });
                      }}
                      style={{ fontSize: 11, color: "#1a5c2a", background: "none", border: "none", cursor: "pointer", textDecoration: "underline", whiteSpace: "nowrap" }}
                    >Edit</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
