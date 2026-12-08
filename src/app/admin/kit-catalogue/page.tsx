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

  const [items,   setItems]   = useState<CatalogueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);

  // Editing state — one row at a time
  const [editId,       setEditId]       = useState<string | null>(null);
  const [editName,     setEditName]     = useState("");
  const [editCategory, setEditCategory] = useState("");
  const [editSizes,    setEditSizes]    = useState("");   // comma-separated string
  const [editPrice,    setEditPrice]    = useState("");
  const [editOrder,    setEditOrder]    = useState("");
  const [editSaving,   setEditSaving]   = useState(false);
  const [editError,    setEditError]    = useState<string | null>(null);

  // New item state
  const [showAdd,     setShowAdd]     = useState(false);
  const [newName,     setNewName]     = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newSizes,    setNewSizes]    = useState("");
  const [newPrice,    setNewPrice]    = useState("");
  const [newOrder,    setNewOrder]    = useState("99");
  const [addSaving,   setAddSaving]   = useState(false);
  const [addError,    setAddError]    = useState<string | null>(null);

  useEffect(() => {
    if (!hydrated || !token) return;
    fetch(`${BASE}/admin/kit-catalogue`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((j) => setItems(j.data ?? []))
      .catch(() => setError("Could not load catalogue."))
      .finally(() => setLoading(false));
  }, [hydrated, token]);

  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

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
        method:  "PATCH",
        headers,
        body: JSON.stringify({
          name:       editName.trim(),
          category:   editCategory.trim(),
          sizes:      sizesArr,
          price_usd:  parseFloat(editPrice),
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
        method:  "PATCH",
        headers,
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
        method:  "POST",
        headers,
        body: JSON.stringify({
          name:       newName.trim(),
          category:   newCategory.trim(),
          sizes:      sizesArr,
          price_usd:  parseFloat(newPrice),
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

  if (!hydrated) return null;

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Kit Catalogue</h1>
          <p className="text-sm text-gray-500 mt-0.5">Items athletes can pick from in the sponsorship wizard. Deactivate to hide; prices are suggestions.</p>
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
                /* ── Inline edit form ── */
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
                /* ── Summary row ── */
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

      {/* Add new item form */}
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
    </div>
  );
}
