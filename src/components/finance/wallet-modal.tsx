"use client";

import React, { useState, useEffect, useId } from "react";
import { Trash2, Save } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { FinanceWallet, WalletKind, FinanceCategory } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { formatRupiah } from "@/lib/utils";
import { notify } from "@/lib/notify";

interface WalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  walletToEdit?: FinanceWallet | null;
  defaultKind?: WalletKind;
  onSuccess: () => void;
}

const AVAILABLE_ICONS = [
  { id: "payments", label: "Payments (Cash/Card)", icon: "💵" },
  { id: "bank", label: "Bank Account", icon: "🏦" },
  { id: "ewallet", label: "E-Wallet / QRIS", icon: "📱" },
  { id: "card", label: "Credit / Debit Card", icon: "💳" },
  { id: "crypto", label: "Crypto / Digital", icon: "₿" },
  { id: "business", label: "Business Asset", icon: "🏢" },
  { id: "liability", label: "Hutang / Kewajiban", icon: "📉" },
];

export function WalletModal({
  isOpen,
  onClose,
  walletToEdit,
  defaultKind = "asset",
  onSuccess,
}: WalletModalProps) {
  const formId = useId();
  const [walletKind, setWalletKind] = useState<WalletKind>(defaultKind);
  const [name, setName] = useState("");
  const [categoryName, setCategoryName] = useState("Business");
  const [balance, setBalance] = useState<number>(0);
  const [selectedIcon, setSelectedIcon] = useState("payments");
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [accountNumber, setAccountNumber] = useState("");

  const [categories, setCategories] = useState<FinanceCategory[]>([]);

  useEffect(() => {
    if (isOpen) {
      let isMounted = true;
      const targetKind = walletToEdit ? (walletToEdit.wallet_kind || "asset") : defaultKind;
      KostApiClient.getFinanceCategories(targetKind)
        .then((cats) => {
          if (!isMounted) return;
          const walletCats = cats.filter(
            (c) => c.scope === "wallet" || c.category_kind === "asset" || c.category_kind === "liability" || (!c.type && !c.category_kind)
          );
          setCategories(walletCats);
        })
        .catch(() => {});

      if (walletToEdit) {
        setWalletKind(walletToEdit.wallet_kind || "asset");
        setName(walletToEdit.name);
        setCategoryName(walletToEdit.category_name || "Business");
        setBalance(walletToEdit.initial_balance || 0);
        setSelectedIcon(walletToEdit.icon || "payments");
        setAccountNumber(walletToEdit.account_number || "");
      } else {
        setWalletKind(defaultKind);
        setName("");
        setCategoryName(defaultKind === "asset" ? "Business" : "Hutang Vendor");
        setBalance(0);
        setSelectedIcon(defaultKind === "asset" ? "payments" : "liability");
        setAccountNumber("");
      }
      setShowIconPicker(false);

      return () => {
        isMounted = false;
      };
    }
  }, [isOpen, walletToEdit, defaultKind]);

  // Hapus angka 0 di depan (leading zero) dan format kelipatan ribuan
  const handleBalanceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawDigits = e.target.value.replace(/\D/g, "");
    // Hapus angka 0 di depan (cth: "05000000" -> "5000000", "0" -> "0")
    const sanitized = rawDigits.replace(/^0+(?!$)/, "");
    const val = sanitized === "" ? 0 : parseInt(sanitized, 10);
    setBalance(val);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      notify.warning("Nama Akun Diperlukan", "Nama dompet atau rekening kas wajib diisi.");
      return;
    }

    let type: "cash" | "bank" | "ewallet" | "other" = "bank";
    if (selectedIcon === "cash" || categoryName.toLowerCase().includes("cash")) type = "cash";
    else if (selectedIcon === "ewallet" || categoryName.toLowerCase().includes("wallet") || name.toLowerCase().includes("ovo") || name.toLowerCase().includes("gopay")) type = "ewallet";

    try {
      if (walletToEdit) {
        await KostApiClient.updateWallet(walletToEdit.id, {
          name: name.trim(),
          wallet_kind: walletKind,
          category_name: categoryName,
          initial_balance: Number(balance),
          icon: selectedIcon,
          account_number: accountNumber.trim() || undefined,
          type,
        });
        notify.success("Akun Diperbarui", `Akun "${name.trim()}" berhasil disimpan.`);
      } else {
        await KostApiClient.createWallet({
          name: name.trim(),
          wallet_kind: walletKind,
          category_name: categoryName,
          initial_balance: Number(balance),
          icon: selectedIcon,
          account_number: accountNumber.trim() || undefined,
          type,
          color: walletKind === "asset" ? "#FFAD18" : "#B85B48",
        });
        notify.success("Akun Dibuat", `Akun "${name.trim()}" berhasil ditambahkan ke daftar rekening.`);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      notify.alert({ title: "Gagal Menyimpan Akun", message: err.message, variant: "danger" });
    }
  };

  const handleDelete = async () => {
    if (!walletToEdit) return;
    const ok = await notify.confirmDelete({
      title: `Hapus Akun "${walletToEdit.name}"?`,
      itemName: walletToEdit.name,
      itemType: "Akun Keuangan / Dompet",
      itemDetails: `${walletToEdit.category_name} • Saldo Awal: ${formatRupiah(walletToEdit.initial_balance)}`,
      message: `Apakah Anda yakin ingin menghapus rekening/dompet "${walletToEdit.name}"?`,
      warningNote: "Akun ini tidak akan dapat dipilih lagi pada pencatatan transaksi kas baru.",
      confirmText: "Hapus Akun Permanen",
      cancelText: "Batalkan",
    });
    if (ok) {
      try {
        await KostApiClient.deleteWallet(walletToEdit.id);
        notify.deleted(walletToEdit.name, "Akun Keuangan");
        onSuccess();
        onClose();
      } catch (err: any) {
        notify.alert({ title: "Gagal Menghapus Akun", message: err.message, variant: "danger" });
      }
    }
  };

  const currentIconObj = AVAILABLE_ICONS.find((i) => i.id === selectedIcon) || AVAILABLE_ICONS[0];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={walletToEdit ? `Edit ${walletKind === "asset" ? "Aset" : "Liabilitas"}` : walletKind === "asset" ? "Tambah Aset" : "Tambah Liabilitas"}
      description="Detail akun kas, rekening bank, atau dompet digital."
      maxWidth="md"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <div>
            {walletToEdit && (
              <Button
                type="button"
                variant="ghost"
                onClick={handleDelete}
                className="font-bold text-rose-500 hover:bg-rose-500/10 hover:text-rose-600"
              >
                <Trash2 className="mr-1.5 h-4 w-4" />
                <span>Hapus</span>
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose} className="font-bold">
              Batal
            </Button>
            <Button
              type="submit"
              form={formId}
              variant="honey"
              className="gap-1.5 font-black shadow-honey-glow"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Simpan</span>
            </Button>
          </div>
        </div>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {/* ICON DOMPET Box */}
        <div className="app-field">
          <span className="app-label">Icon Dompet</span>
          <div className="flex items-center justify-between gap-3 rounded-[16px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[11px] bg-[#3A2419] text-lg font-black text-[#FFAD18]">
                {currentIconObj.icon}
              </div>
              <div className="min-w-0">
                <h4 className="truncate text-xs font-extrabold text-[var(--app-ink-strong)]">
                  {currentIconObj.label}
                </h4>
                <p className="truncate text-[11px] font-medium text-[var(--app-ink-muted)]">
                  Ketuk Ubah Icon untuk mengganti simbol
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowIconPicker(!showIconPicker)}
              className="shrink-0 font-bold"
            >
              Ubah Icon
            </Button>
          </div>

          {showIconPicker && (
            <div className="mt-2 grid grid-cols-2 gap-2 rounded-[16px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-2.5 sm:grid-cols-3">
              {AVAILABLE_ICONS.map((ico) => {
                const selected = selectedIcon === ico.id;
                return (
                  <button
                    key={ico.id}
                    type="button"
                    data-compact-target="true"
                    data-selected={selected ? "true" : undefined}
                    onClick={() => {
                      setSelectedIcon(ico.id);
                      setShowIconPicker(false);
                    }}
                    className={`flex items-center gap-2 rounded-[11px] border px-2.5 py-2 text-left text-xs font-bold transition-all active:scale-95 ${
                      selected
                        ? "border-[#FFAD18] bg-[#FFAD18] text-[#382317]"
                        : "border-[var(--app-border-soft)] bg-[var(--app-surface)] text-[var(--app-ink)]"
                    }`}
                  >
                    <span>{ico.icon}</span>
                    <span className="truncate text-[11px]">{ico.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* NAME field */}
        <div className="app-field">
          <label htmlFor={`${formId}-name`}>Nama Akun / Dompet *</label>
          <input
            id={`${formId}-name`}
            type="text"
            required
            placeholder="Contoh: BCA, OVO, Kas Tunai Kost"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="app-input"
          />
        </div>

        {/* CATEGORY and BALANCE */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-cat`}>Kategori Akun</label>
            <select
              id={`${formId}-cat`}
              value={categoryName}
              onChange={(e) => setCategoryName(e.target.value)}
              className="app-select"
            >
              {Array.from(
                new Set([
                  ...(walletKind === "asset"
                    ? ["BANK", "E-Wallet", "Kas Tunai", "Business", "Digital Bank", "Crypto"]
                    : ["Hutang Vendor", "Cicilan / Pinjaman Operasional", "Deposit Penghuni (Titipan)"]),
                  ...categories.map((c) => c.name),
                  categoryName,
                ])
              )
                .filter(Boolean)
                .map((catName) => (
                  <option key={catName} value={catName}>
                    {catName}
                  </option>
                ))}
            </select>
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-balance`}>Saldo Awal (Rp) *</label>
            <div className="relative flex items-center">
              <span className="pointer-events-none absolute left-3.5 text-xs font-extrabold text-[var(--app-ink-muted)]">
                Rp
              </span>
              <input
                id={`${formId}-balance`}
                type="text"
                inputMode="numeric"
                required
                placeholder="0"
                value={balance === 0 ? "" : balance.toLocaleString("id-ID")}
                onChange={handleBalanceChange}
                className="app-input pl-10 tabular-nums"
              />
            </div>
            <p className="text-[11px] font-medium tabular-nums text-[var(--app-ink-muted)]">
              Format: {formatRupiah(balance)}
            </p>
          </div>
        </div>

        {/* Optional Account Number */}
        <div className="app-field">
          <label htmlFor={`${formId}-acc`}>Nomor Rekening / ID Akun (Opsional)</label>
          <input
            id={`${formId}-acc`}
            type="text"
            inputMode="numeric"
            placeholder="Contoh: 8920118273 / 081298765432"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            className="app-input tabular-nums"
          />
        </div>
      </form>
    </Modal>
  );
}
