"use client";

import React, { useState, useEffect } from "react";
import {
  TrendingUp,
  TrendingDown,
  Plus,
  Trash2,
  Check,
  X,
  Tag,
  Sparkles,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { FinanceCategory, WalletKind } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { notify } from "@/lib/notify";

interface WalletCategoriesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUpdate: () => void;
}

export function WalletCategoriesModal({
  isOpen,
  onClose,
  onUpdate,
}: WalletCategoriesModalProps) {
  const [activeKind, setActiveKind] = useState<WalletKind>("asset");
  const [categories, setCategories] = useState<FinanceCategory[]>([]);

  // Inline Add Category Form
  const [isAdding, setIsAdding] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryIcon, setNewCategoryIcon] = useState("payments");

  const loadCategories = async () => {
    try {
      const cats = await KostApiClient.getFinanceCategories();
      setCategories(cats);
    } catch (err) {
      console.error("Gagal memuat kategori:", err);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadCategories();
      setIsAdding(false);
    }
  }, [isOpen, activeKind]);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCategoryName.trim()) return;

    try {
      await KostApiClient.createFinanceCategory({
        name: newCategoryName.trim(),
        type: "expense",
        is_default: false,
      });

      const catName = newCategoryName.trim();
      setNewCategoryName("");
      setIsAdding(false);
      await loadCategories();
      onUpdate();
      notify.success("Kategori Ditambahkan", `Kategori "${catName}" berhasil dibuat.`);
    } catch (err: any) {
      notify.alert({ title: "Gagal Tambah Kategori", message: err.message, variant: "danger" });
    }
  };

  const handleDeleteCategory = async (cat: FinanceCategory) => {
    const ok = await notify.confirm({
      title: `Hapus Kategori "${cat.name}"?`,
      message: `Kategori ini akan dihapus dari daftar pilihan dompet.`,
      variant: "danger",
      confirmText: "Ya, Hapus",
      cancelText: "Batal",
    });
    if (ok) {
      try {
        await KostApiClient.deleteFinanceCategory(cat.id);
        await loadCategories();
        onUpdate();
        notify.success("Kategori Dihapus", `Kategori "${cat.name}" berhasil dihapus.`);
      } catch (err: any) {
        notify.alert({ title: "Gagal Hapus Kategori", message: err.message, variant: "danger" });
      }
    }
  };

  const getCategoryEmoji = (cat: FinanceCategory) => {
    const name = cat.name.toLowerCase();
    if (name.includes("business") || name.includes("bisnis")) return "💵";
    if (name.includes("cash") || name.includes("tunai")) return "💵";
    if (name.includes("digital bank") || name.includes("bank")) return "🏦";
    if (name.includes("wallet") || name.includes("qris") || name.includes("ovo")) return "📱";
    if (name.includes("crypto") || name.includes("kripto")) return "₿";
    if (activeKind === "liability") return "📉";
    return "💳";
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Kelola Kategori"
      description="Kustomisasi tipe dan ikon dompet kamu"
      maxWidth="md"
    >
      <div className="space-y-4">
        {/* Header matching Reference Screenshot 3 */}
        <div className="flex items-center justify-between pb-3 border-b border-[#EADBC8] dark:border-[#513C30]">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF0CE] text-[#B45D0E] dark:bg-[#FFAD18]/20 dark:text-[#FFAD18] border border-[#FFAD18]/35 text-xl font-black">
              🗂️
            </div>
            <div>
              <h3 className="text-base font-black text-[#382317] dark:text-[#FFF3E5]">
                Kelola Kategori
              </h3>
              <p className="text-xs text-[#8F7968] dark:text-[#C8B5A5]">
                Kustomisasi tipe dan ikon dompet kamu
              </p>
            </div>
          </div>
        </div>

        {/* Kind Toggle Tabs */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setActiveKind("asset")}
            className={`flex items-center justify-center gap-2 rounded-2xl py-2.5 px-4 text-xs font-black transition-all ${
              activeKind === "asset"
                ? "bg-gradient-to-b from-[#FFDA91] to-[#FFAD18] text-[#382317] shadow-honey-glow font-black"
                : "bg-[#FFF0CE] text-[#6E4427] hover:bg-[#FFE5A3] dark:bg-[#35231C] dark:text-[#C8B5A5]"
            }`}
          >
            <TrendingUp className="h-4 w-4" />
            <span>↗️ Aset</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveKind("liability")}
            className={`flex items-center justify-center gap-2 rounded-2xl py-2.5 px-4 text-xs font-black transition-all ${
              activeKind === "liability"
                ? "bg-[#B85B48] text-[#FFFDF8] shadow-spatial font-black"
                : "bg-[#FFF0CE] text-[#6E4427] hover:bg-[#FFE5A3] dark:bg-[#35231C] dark:text-[#C8B5A5]"
            }`}
          >
            <TrendingDown className="h-4 w-4" />
            <span>↘️ Kewajiban</span>
          </button>
        </div>

        {/* Add Category Trigger / Form */}
        {isAdding ? (
          <form
            onSubmit={handleAddCategory}
            className="p-3 rounded-2xl bg-[#FFF6E3] dark:bg-[#35231C] border border-[#EADBC8] dark:border-[#513C30] space-y-2 animate-in fade-in duration-200"
          >
            <input
              type="text"
              required
              placeholder={`Nama kategori ${activeKind === "asset" ? "aset" : "kewajiban"} baru...`}
              value={newCategoryName}
              onChange={(e) => setNewCategoryName(e.target.value)}
              className="w-full rounded-xl border border-[#EADBC8] bg-[#FFFDF8] px-3 py-2 text-xs font-bold focus:outline-none dark:bg-[#251915] dark:border-[#513C30] dark:text-[#FFF3E5] text-[#382317]"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsAdding(false)}
                className="text-xs font-bold"
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="honey"
                size="sm"
                className="text-xs font-black shadow-honey-glow"
              >
                Simpan Kategori
              </Button>
            </div>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setIsAdding(true)}
            className="w-full flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#EADBC8] dark:border-[#513C30] p-3 text-xs font-bold text-[#8F7968] hover:text-[#382317] hover:border-[#FFAD18] dark:hover:text-[#FFF3E5] transition-all"
          >
            <Plus className="h-4 w-4" />
            <span>
              Tambah Kategori {activeKind === "asset" ? "Aset" : "Kewajiban"} Baru
            </span>
          </button>
        )}

        {/* Category List Capsule Rows matching Reference Screenshot 3 */}
        <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="flex items-center justify-between p-3.5 rounded-2xl bg-[#FFF6E3] border border-[#EADBC8] hover:bg-[#FFF0CE] dark:bg-[#35231C] dark:border-[#513C30] dark:hover:bg-[#49322C] transition-colors"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#397A54]/15 text-[#397A54] dark:text-[#7DD3A2] border border-[#397A54]/25 text-lg font-black">
                  {getCategoryEmoji(cat)}
                </div>
                <h4 className="text-xs font-black text-[#382317] dark:text-[#FFF3E5]">
                  {cat.name}
                </h4>
              </div>

              <button
                type="button"
                onClick={() => handleDeleteCategory(cat)}
                className="p-1.5 rounded-xl text-[#8F7968] hover:text-[#B85B48] hover:bg-[#B85B48]/10 transition-colors"
                title="Hapus Kategori"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex justify-end pt-3 border-t border-[#EADBC8] dark:border-[#513C30]">
          <Button
            variant="default"
            size="sm"
            onClick={onClose}
            className="text-xs font-bold rounded-xl"
          >
            Selesai
          </Button>
        </div>
      </div>
    </Modal>
  );
}
