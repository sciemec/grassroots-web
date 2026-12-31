"use client";

import { useEffect, useState } from "react";
import { useAuthStore } from "@/lib/auth-store";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "https://bhora-ai.onrender.com/api/v1";

interface CatalogueItem {
  id: string;
  name: string;
  category: string;
  sizes: string[] | null;
  price_usd: string;
  active: boolean;
  sort_order: number;
}

interface KitLevel {
  id: string;
  name: string;
  audience: string;
  price_usd: number;
  items: string;
  sort: number;
  active: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  footwear:   "Footwear",
  clothing:   "Clothing",
  equipment:  "Equipment",
  protection: "Protection",
  team:       "Team",
  transport:  "Transport",
  fees:       "Fees",
};

export default function KitCataloguePage() {
  const token    = useAuthStore((s) => s.token);
  const hydrated = useAuthStore((s) => s._hasHydrated);

  // ── Kit catalogue state ───────────────────────────────────────────────────
  const [items,   setItems]   = useState<CatalogueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);

  const [editId,       setEditId]       = useState<string | null>(null);
  const [editName,     setEditName]     = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editSizes,    setEditSizes]    = useState("");
  const [editPrice,    setEditPrice]    = useState("");
  const [editOrder,    setEditOrder]    = useState("");
  const [editSaving,   setEditSaving]   = useState(false);
  const [editError,    setEditError]    = useState<string | null>(null);

  const [showAdd,     setShowAdd]     = useState(false);
  const [newName,     setNewName]     = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newSizes,    setNewSizes]    = useState("");
  const [newPrice,    setNewPrice]    = useState("");
  const [newOrder,    setNewOrder]    = useState("99");
  const [addSaving,   setAddSaving]   = useState(false);
  const [addError,    setAddError]    = useState<string | null>(null);

  // ── Kit levels state ──────────────────────────────────────────────────────
  const [levels,        setLevels]        = useState<KitLevel[]>([]);
  const [levelsLoading, setLevelsLoading] = useState(true);
  const [levelsError,   setLevelsError]   = useState<string | null>(null);

  const [editLevelId,     setEditLevelId]     = useState<string | null>(null);
  const [editLevelPrice,  setEditLevelPrice]  = useState("");
  const [editLevelItems,  setEditLevelItems]  = useState("");
  const [editLevelSaving, setEditLevelSaving] = useState(false);
  const [editLevelError,  setEditLevelError]  = useState<string | null>(null);

  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  useEffect(() => {
    if (!hydrated || !token) return;
    fetch(`${BASE}/admin/kit-catalogue`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((j) => setItems(j.data ?? []))
      .catch(() => setError("Could not load catalogue."))
      .finally(() => setLoading(false));

    fetch(`${BASE}/admin/kit-levels`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.json())
      .then((j) => setLevels(j.data ?? []))
      .catch(() => setLevelsError("Could not load kit levels."))
      .finally(() => setLevelsLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, token]);

  // ── Catalogue actions ─────────────────────────────────────────────────────

  const startEdit = (item: CatalogueItem) => {
    setEditId(item.id);
    setEditName(item.name);
    setEditCategory(item.category);
    setEditSizes(item.sizes ? item.sizes.join(", ") : "");
    setEditPrice(item.price_usd);
    setEditOrder(String(item.sort_order));
    setEditError(null);
  };

  const saveEdit = async () => {
    if (!editId) return;
    setEditSaving(true);
    setEditError(null);
    try {
      const sizesArr = editSizes.trim()
        ? editSizes.split(",").map((s) => s.trim()).filter(Boolean)
        : null;
      const res = await fetch(`${BASE}/admin/kit-catalogue/${editId}`, {
        method: "PATCH", headers,
        body: JSON.stringify({
          name: editName.trim(), category: editCategory.trim(),
          sizes: sizesArr, price_usd: parseFloat(editPrice),
          sort_order: parseInt(editOrder, 10) || 0,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const j = await res.json();
      setItems((prev) => prev.map((i) => (i.id === editId ? j.data : i)));
      setEditId(null);
    } catch {
      setEditError("Save failed. Check the values and try again.");
    } finally {
      setEditSaving(false);
    }
  };

  const toggleActive = async (item: CatalogueItem) => {
    try {
      const res = await fetch(`${BASE}/admin/kit-catalogue/${item.id}`, {
        method: "PATCH", headers,
        body: JSON.stringify({ active: !item.active }),
      });
      if (!res.ok) return;
      const j = await res.json();
      setItems((prev) => prev.map((i) => (i.id === item.id ? j.data : i)));
    } catch { /* silent */ }
  };

  const addItem = async () => {
    setAddSaving(true);
    setAddError(null);
    try {
      const sizesArr = newSizes.trim()
        ? newSizes.split(",").map((s) => s.trim()).filter(Boolean)
        : null;
      const res = await fetch(`${BASE}/admin/kit-catalogue`, {
        method: "POST", headers,
        body: JSON.stringify({
          name: newName.trim(), category: newCategory.trim(),
          sizes: sizesArr, price_usd: parseFloat(newPrice),
          sort_order: parseInt(newOrder, 10) || 99,
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const j = await res.json();
      setItems((prev) => [...prev, j.data]);
      setShowAdd(false);
      setNewName(""); setNewCategory(""); setNewSizes(""); setNewPrice(""); setNewOrder("99");
    } catch {
      setAddError("Could not add item. Check the values and try again.");
    } finally {
      setAddSaving(false);
    }
  };

  // ── Kit level actions ─────────────────────────────────────────────────────

  const startLevelEdit = (level: KitLevel) => {
    setEditLevelId(level.id);
    setEditLevelPrice(String(level.price_usd));
    setEditLevelItems(level.items);
    setEditLevelError(null);
  };

  const saveLevelEdit = async () => {
    if (!editLevelId) return;
    setEditLevelSaving(true);
    setEditLevelError(null);
    try {
      const res = await fetch(`${BASE}/admin/kit-levels/${editLevelId}`, {
        method: "PATCH", headers,
        body: JSON.stringify({
          price_usd: parseFloat(editLevelPrice),
          items: editLevelItems.trim(),
        }),
      });
      if (!res.ok) throw new Error(await res.text());
      const j = await res.json();
      setLevels((prev) => prev.map((l) => (l.id === editLevelId ? j.data : l)));
      setEditLevelId(null);
    } catch {
      setEditLevelError("Save failed. Check the values and try again.");
    } finally {
      setEditLevelSaving(false);
    }
  };

  const toggleLevel = async (level: KitLevel) => {
    try {
      const res = await fetch(`${BASE}/admin/kit-levels/${level.id}`, {
        method: "PATCH", headers,
        body: JSON.stringify({ active: !level.active }),
      });
      if (!res.ok) return;
      const j = await res.json();
      setLevels((prev) => prev.map((l) => (l.id === level.id ? j.data : l)));
    } catch { /* silent */ }
  };

  if (!hydrated) return null;

  const playerLevels = levels.filter((l) => l.audience === "player");
  const teamLevels   = levels.filter((l) => l.audience === "team");

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-12">

      {/* ── Kit Catalogue ── */}
      <section>
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Kit Catalogue</h1>
            <p className="text-sm text-gray-500 mt-0.5">Individual items athletes pick in the sponsorship wizard. Deactivate to hide; prices are suggestions.</p>
          </div>
          <button
            onClick={() => { setShowAdd(true); setAddError(null); }}
            className="text-sm font-semibold text-white bg-[#1a5c2a] hover:bg-[#154a22] rounded-xl px-4 py-2 transition-colors"
          >
            + Add item
          </button>
        </div>

        {error && <p className="text-sm text-red-600 mb-4">{error}</p>}

        {loading ? (
          <p className="text-sm text-gray-400">Loading…</p>
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <div key={item.id} className={`rounded-xl border p-4 ${item.active ? "bg-white border-gray-200" : "bg-gray-50 border-gray-200 opacity-60"}`}>
                {editId === item.id ? (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-medium text-gray-700 block mb-1">Name</label>
                        <input value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={150}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-gray-700 block mb-1">Category</label>
                        <input value={editCategory} onChange={(e) => setEditCategory(e.target.value)} maxLength={50}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-gray-700 block mb-1">Price (USD)</label>
                        <input type="number" min="0" step="0.01" value={editPrice} onChange={(e) => setEditPrice(e.target.value)}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-gray-700 block mb-1">Sort order</label>
                        <input type="number" min="0" value={editOrder} onChange={(e) => setEditOrder(e.target.value)}
                          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
                      </div>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-gray-700 block mb-1">Sizes <span className="text-gray-400 font-normal">(comma-separated, leave blank for no size)</span></label>
                      <input value={editSizes} onChange={(e) => setEditSizes(e.target.value)} placeholder="e.g. XS, S, M, L, XL"
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
                    </div>
                    {editError && <p className="text-xs text-red-600">{editError}</p>}
                    <div className="flex gap-3">
                      <button onClick={saveEdit} disabled={editSaving || !editName.trim()}
                        className="text-sm font-semibold text-white bg-[#1a5c2a] hover:bg-[#154a22] disabled:opacity-50 rounded-lg px-4 py-2 transition-colors">
                        {editSaving ? "Saving…" : "Save"}
                      </button>
                      <button onClick={() => setEditId(null)} className="text-sm text-gray-500 hover:text-gray-700 px-4 py-2">
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-semibold text-gray-900">{item.name}</p>
                        <span className="text-xs bg-gray-100 text-gray-600 rounded px-1.5 py-0.5">{CATEGORY_LABELS[item.category] ?? item.category}</span>
                        {!item.active && <span className="text-xs bg-red-50 text-red-600 rounded px-1.5 py-0.5">Inactive</span>}
                      </div>
                      <div className="flex gap-3 mt-0.5 text-xs text-gray-500">
                        <span className="font-medium text-[#1a5c2a]">${item.price_usd}</span>
                        {item.sizes && <span>Sizes: {item.sizes.join(", ")}</span>}
                        <span>Order: {item.sort_order}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button onClick={() => toggleActive(item)}
                        className={`text-xs rounded-lg px-2.5 py-1 border transition-colors ${
                          item.active
                            ? "border-red-200 text-red-600 hover:bg-red-50"
                            : "border-green-200 text-green-700 hover:bg-green-50"
                        }`}>
                        {item.active ? "Deactivate" : "Activate"}
                      </button>
                      <button onClick={() => startEdit(item)}
                        className="text-xs text-[#1a5c2a] border border-[#1a5c2a]/30 hover:bg-[#f0fdf4] rounded-lg px-2.5 py-1 transition-colors">
                        Edit
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {showAdd && (
          <div className="mt-6 rounded-xl border border-dashed border-gray-300 p-5 space-y-3">
            <p className="text-sm font-semibold text-gray-800">New catalogue item</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Name <span className="text-red-500">*</span></label>
                <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={150}
                  placeholder="e.g. Shin pads"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Category <span className="text-red-500">*</span></label>
                <input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} maxLength={50}
                  placeholder="e.g. protection"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Price (USD) <span className="text-red-500">*</span></label>
                <input type="number" min="0" step="0.01" value={newPrice} onChange={(e) => setNewPrice(e.target.value)}
                  placeholder="e.g. 12.00"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
              </div>
              <div>
                <label className="text-xs font-medium text-gray-700 block mb-1">Sort order</label>
                <input type="number" min="0" value={newOrder} onChange={(e) => setNewOrder(e.target.value)}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
              </div>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-700 block mb-1">Sizes <span className="text-gray-400 font-normal">(comma-separated, blank = no size)</span></label>
              <input value={newSizes} onChange={(e) => setNewSizes(e.target.value)}
                placeholder="e.g. S, M, L  or  UK 6, UK 7, UK 8"
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
            </div>
            {addError && <p className="text-xs text-red-600">{addError}</p>}
            <div className="flex gap-3">
              <button onClick={addItem} disabled={addSaving || !newName.trim() || !newCategory.trim() || !newPrice}
                className="text-sm font-semibold text-white bg-[#1a5c2a] hover:bg-[#154a22] disabled:opacity-50 rounded-lg px-4 py-2 transition-colors">
                {addSaving ? "Adding…" : "Add item"}
              </button>
              <button onClick={() => setShowAdd(false)} className="text-sm text-gray-500 hover:text-gray-700 px-4 py-2">
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ── Kit Levels ── */}
      <section>
        <div className="mb-6">
          <h2 className="text-xl font-bold text-gray-900">Kit Levels</h2>
          <p className="text-sm text-gray-500 mt-0.5">Bundle tiers shown on "Ask for Help" cards. Edit price or items text; toggle active to hide a level from cards.</p>
        </div>

        {levelsError && <p className="text-sm text-red-600 mb-4">{levelsError}</p>}

        {levelsLoading ? (
          <p className="text-sm text-gray-400">Loading…</p>
        ) : (
          <div className="space-y-6">
            {[{ label: "Player levels", rows: playerLevels }, { label: "Team levels", rows: teamLevels }].map(({ label, rows }) => (
              <div key={label}>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">{label}</p>
                <div className="space-y-2">
                  {rows.map((level) => (
                    <div key={level.id} className={`rounded-xl border p-4 ${level.active ? "bg-white border-gray-200" : "bg-gray-50 border-gray-200 opacity-60"}`}>
                      {editLevelId === level.id ? (
                        <div className="space-y-3">
                          <p className="text-sm font-semibold text-gray-900">{level.name}</p>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="text-xs font-medium text-gray-700 block mb-1">Price (USD)</label>
                              <input type="number" min="0" step="0.01" value={editLevelPrice} onChange={(e) => setEditLevelPrice(e.target.value)}
                                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30" />
                            </div>
                          </div>
                          <div>
                            <label className="text-xs font-medium text-gray-700 block mb-1">Items included <span className="text-gray-400 font-normal">(shown on card)</span></label>
                            <textarea value={editLevelItems} onChange={(e) => setEditLevelItems(e.target.value)} rows={3} maxLength={1000}
                              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#1a5c2a]/30 resize-none" />
                          </div>
                          {editLevelError && <p className="text-xs text-red-600">{editLevelError}</p>}
                          <div className="flex gap-3">
                            <button onClick={saveLevelEdit} disabled={editLevelSaving || !editLevelItems.trim()}
                              className="text-sm font-semibold text-white bg-[#1a5c2a] hover:bg-[#154a22] disabled:opacity-50 rounded-lg px-4 py-2 transition-colors">
                              {editLevelSaving ? "Saving…" : "Save"}
                            </button>
                            <button onClick={() => setEditLevelId(null)} className="text-sm text-gray-500 hover:text-gray-700 px-4 py-2">
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="text-sm font-semibold text-gray-900">{level.name}</p>
                              <span className="text-xs font-bold text-[#1a5c2a]">${level.price_usd.toLocaleString()}</span>
                              {!level.active && <span className="text-xs bg-red-50 text-red-600 rounded px-1.5 py-0.5">Inactive</span>}
                            </div>
                            <p className="text-xs text-gray-500 mt-1 leading-relaxed">{level.items}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <button onClick={() => toggleLevel(level)}
                              className={`text-xs rounded-lg px-2.5 py-1 border transition-colors ${
                                level.active
                                  ? "border-red-200 text-red-600 hover:bg-red-50"
                                  : "border-green-200 text-green-700 hover:bg-green-50"
                              }`}>
                              {level.active ? "Deactivate" : "Activate"}
                            </button>
                            <button onClick={() => startLevelEdit(level)}
                              className="text-xs text-[#1a5c2a] border border-[#1a5c2a]/30 hover:bg-[#f0fdf4] rounded-lg px-2.5 py-1 transition-colors">
                              Edit
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

    </div>
  );
}
