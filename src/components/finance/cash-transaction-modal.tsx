"use client";

import React, { useState, useEffect, useId } from "react";
import {
  Plus,
  Check,
  X,
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { CashTransaction, TransactionType, FinanceWallet, FinanceCategory } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { formatRupiah } from "@/lib/utils";
import { notify } from "@/lib/notify";

interface CashTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  transactionToEdit?: CashTransaction | null;
  onSuccess: () => void;
  currentRole?: string;
}

export function CashTransactionModal({
  isOpen,
  onClose,
  transactionToEdit,
  onSuccess,
  currentRole = "Owner",
}: CashTransactionModalProps) {
  const formId = useId();
  const [type, setType] = useState<TransactionType>("expense");
  const [categoryName, setCategoryName] = useState("");
  const [selectedWalletId, setSelectedWalletId] = useState("");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState<number>(100000);
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");

  // Lists from Storage
  const [categoriesList, setCategoriesList] = useState<FinanceCategory[]>([]);
  const [walletsList, setWalletsList] = useState<FinanceWallet[]>([]);

  // Inline Quick Add Modals/Toggles
  const [showAddCategoryInput, setShowAddCategoryInput] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [showAddWalletInput, setShowAddWalletInput] = useState(false);
  const [newWalletName, setNewWalletName] = useState("");
  const [newWalletInitialBalance, setNewWalletInitialBalance] = useState<number>(0);
  const [newWalletType, setNewWalletType] = useState<"cash" | "bank" | "ewallet">("cash");

  const refreshLists = async (currentType: TransactionType) => {
    try {
      const [cats, wals] = await Promise.all([
        KostApiClient.getFinanceCategories(currentType),
        KostApiClient.getWallets(),
      ]);
      const filteredCats = cats.filter(
        (c) =>
          (c.type === currentType || c.category_kind === currentType || c.scope === "transaction") &&
          c.scope !== "wallet" &&
          c.category_kind !== "asset" &&
          c.category_kind !== "liability"
      );
      setCategoriesList(filteredCats);
      setWalletsList(wals);

      if (!categoryName && filteredCats.length > 0) {
        setCategoryName(filteredCats[0].name);
      }
      if (!selectedWalletId && wals.length > 0) {
        setSelectedWalletId(wals[0].id);
      }
    } catch {}
  };

  useEffect(() => {
    if (isOpen) {
      let isMounted = true;
      const initialType = transactionToEdit ? transactionToEdit.type : "expense";
      setType(initialType);

      Promise.all([KostApiClient.getFinanceCategories(initialType), KostApiClient.getWallets()])
        .then(([cats, wals]) => {
          if (!isMounted) return;
          const filteredCats = cats.filter(
            (c) =>
              (c.type === initialType || c.category_kind === initialType || c.scope === "transaction") &&
              c.scope !== "wallet" &&
              c.category_kind !== "asset" &&
              c.category_kind !== "liability"
          );
          setCategoriesList(filteredCats);
          setWalletsList(wals);

          if (transactionToEdit) {
            setCategoryName(transactionToEdit.category_name || transactionToEdit.category || (filteredCats[0]?.name || ""));
            setSelectedWalletId(transactionToEdit.wallet_id || (wals[0]?.id || ""));
            setTitle(transactionToEdit.title);
            setAmount(transactionToEdit.amount);
            setDate(transactionToEdit.date);
            setNotes(transactionToEdit.notes || "");
          } else {
            setCategoryName(filteredCats[0]?.name || "");
            setSelectedWalletId(wals[0]?.id || "");
            setTitle("");
            setAmount(100000);
            setDate(new Date().toISOString().slice(0, 10));
            setNotes("");
          }
        })
        .catch(() => {});

      setShowAddCategoryInput(false);
      setShowAddWalletInput(false);

      return () => {
        isMounted = false;
      };
    }
  }, [transactionToEdit, isOpen]);

  // Hapus angka 0 di depan dan format kelipatan ribuan
  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawDigits = e.target.value.replace(/\D/g, "");
    const sanitized = rawDigits.replace(/^0+(?!$)/, "");
    const val = sanitized === "" ? 0 : parseInt(sanitized, 10);
    setAmount(val);
  };

  const handleTypeChange = async (newType: TransactionType) => {
    setType(newType);
    try {
      const cats = await KostApiClient.getFinanceCategories(newType);
      const filteredCats = cats.filter(
        (c) =>
          (c.type === newType || c.category_kind === newType || c.scope === "transaction") &&
          c.scope !== "wallet" &&
          c.category_kind !== "asset" &&
          c.category_kind !== "liability"
      );
      setCategoriesList(filteredCats);
      if (filteredCats.length > 0) {
        setCategoryName(filteredCats[0].name);
      }
    } catch {}
  };

  const handleCreateNewCategory = async () => {
    if (!newCategoryName.trim()) return;

    try {
      const created = await KostApiClient.createFinanceCategory({
        name: newCategoryName.trim(),
        scope: "transaction",
        type,
        category_kind: type,
        is_default: false,
      });

      await refreshLists(type);
      setCategoryName(created.name);
      setNewCategoryName("");
      setShowAddCategoryInput(false);
    } catch (err: any) {
      notify.alert({ title: "Gagal Tambah Kategori", message: err.message, variant: "danger" });
    }
  };

  const handleCreateNewWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWalletName.trim()) return;

    try {
      const created = await KostApiClient.createWallet({
        name: newWalletName.trim(),
        wallet_kind: "asset",
        type: newWalletType,
        initial_balance: Number(newWalletInitialBalance) || 0,
        color: newWalletType === "cash" ? "#D9FF43" : newWalletType === "bank" ? "#3B82F6" : "#10B981",
      });

      await refreshLists(type);
      setSelectedWalletId(created.id);
      setNewWalletName("");
      setNewWalletInitialBalance(0);
      setShowAddWalletInput(false);
    } catch (err: any) {
      notify.alert({ title: "Gagal Tambah Dompet", message: err.message, variant: "danger" });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      notify.warning("Keterangan Diperlukan", "Nama atau keterangan transaksi wajib diisi.");
      return;
    }
    if (amount <= 0) {
      notify.warning("Nominal Tidak Valid", "Nominal transaksi harus lebih dari Rp 0.");
      return;
    }

    const matchedWallet = walletsList.find((w) => w.id === selectedWalletId);
    const recordedBy =
      currentRole.charAt(0).toUpperCase() + currentRole.slice(1).replace("_", " ");

    try {
      if (transactionToEdit) {
        await KostApiClient.updateCashTransaction(transactionToEdit.id, {
          type,
          category: categoryName,
          category_name: categoryName,
          wallet_id: selectedWalletId,
          wallet_name: matchedWallet?.name || "Kas Tunai",
          title: title.trim(),
          amount: Number(amount),
          date,
          payment_method: matchedWallet?.name || "Kas Tunai",
          notes: notes.trim(),
        });
        notify.success("Transaksi Diperbarui", `Catatan "${title.trim()}" berhasil disimpan.`);
      } else {
        await KostApiClient.createCashTransaction({
          type,
          category: categoryName,
          category_name: categoryName,
          wallet_id: selectedWalletId,
          wallet_name: matchedWallet?.name || "Kas Tunai",
          title: title.trim(),
          amount: Number(amount),
          date,
          payment_method: matchedWallet?.name || "Kas Tunai",
          notes: notes.trim(),
          recorded_by: recordedBy,
        });
        notify.success(
          "Transaksi Dibukukan",
          `${type === "income" ? "Pemasukan" : "Pengeluaran"} "${title.trim()}" senilai ${formatRupiah(amount)} berhasil dicatat.`
        );
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      notify.alert({
        title: "Gagal Menyimpan Transaksi",
        message: err.message || "Terjadi kesalahan pada server.",
        variant: "danger",
      });
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={transactionToEdit ? "Edit Transaksi Kas" : "Catat Arus Kas Baru"}
      maxWidth="md"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} className="shrink-0 font-bold">
            Batal
          </Button>
          <Button
            type="submit"
            form={formId}
            variant={type === "expense" ? "destructive" : "lime"}
            className="flex-1 sm:flex-initial font-black"
          >
            {transactionToEdit
              ? "Simpan Perubahan"
              : type === "expense"
              ? "Simpan Pengeluaran"
              : "Simpan Pemasukan"}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} className="space-y-4">
        {/* Type Switcher (Expense / Income) */}
        <div className="app-field">
          <span className="app-label">Jenis Arus Kas</span>
          <SegmentedControl<TransactionType>
            ariaLabel="Jenis Arus Kas"
            shape="rounded"
            fullWidth
            value={type}
            onChange={(next) => void handleTypeChange(next)}
            options={[
              { value: "expense", label: "Pengeluaran" },
              { value: "income", label: "Pemasukan" },
            ]}
          />
        </div>

        {/* Row 1: Kategori & Dompet/Rekening */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Column 1: Kategori Dropdown */}
          <div className="app-field">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`${formId}-cat`}>
                Kategori {type === "expense" ? "Pengeluaran" : "Pemasukan"}
              </label>
              <button
                type="button"
                data-compact-target="true"
                onClick={() => setShowAddCategoryInput(!showAddCategoryInput)}
                className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[var(--app-ink-strong)] hover:underline dark:text-[#D9FF43]"
              >
                <Plus className="h-3 w-3" />
                <span>Kategori Baru</span>
              </button>
            </div>

            {showAddCategoryInput ? (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  placeholder="Nama kategori baru..."
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  className="app-input flex-1"
                  autoFocus
                />
                <Button
                  type="button"
                  size="sm"
                  variant="lime"
                  data-compact-target="true"
                  onClick={handleCreateNewCategory}
                  className="h-10 px-3 shrink-0"
                >
                  <Check className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  data-compact-target="true"
                  onClick={() => setShowAddCategoryInput(false)}
                  className="h-10 px-2.5 shrink-0"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <select
                id={`${formId}-cat`}
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                className="app-select"
              >
                {categoriesList.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Column 2: Dompet / Akun Kas Dropdown */}
          <div className="app-field">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`${formId}-wallet`}>Dompet / Akun Kas</label>
              <button
                type="button"
                data-compact-target="true"
                onClick={() => setShowAddWalletInput(!showAddWalletInput)}
                className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-[var(--app-ink-strong)] hover:underline dark:text-[#D9FF43]"
              >
                <Plus className="h-3 w-3" />
                <span>Dompet Baru</span>
              </button>
            </div>

            {showAddWalletInput ? (
              <div className="space-y-2 rounded-[14px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-2.5">
                <input
                  type="text"
                  placeholder="Nama Dompet (cth: Kas Petty, Mandiri)"
                  value={newWalletName}
                  onChange={(e) => setNewWalletName(e.target.value)}
                  className="app-input bg-[var(--app-surface)]"
                  autoFocus
                />
                <div className="flex items-center gap-1.5">
                  <select
                    value={newWalletType}
                    onChange={(e) => setNewWalletType(e.target.value as any)}
                    className="app-select flex-1 bg-[var(--app-surface)]"
                  >
                    <option value="cash">Tunai (Cash)</option>
                    <option value="bank">Bank</option>
                    <option value="ewallet">E-Wallet</option>
                  </select>
                  <Button
                    type="button"
                    size="sm"
                    variant="lime"
                    onClick={handleCreateNewWallet}
                    className="shrink-0 font-black"
                  >
                    Simpan
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setShowAddWalletInput(false)}
                    className="shrink-0"
                  >
                    Batal
                  </Button>
                </div>
              </div>
            ) : (
              <select
                id={`${formId}-wallet`}
                value={selectedWalletId}
                onChange={(e) => setSelectedWalletId(e.target.value)}
                className="app-select"
              >
                {walletsList.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.type === "cash" ? "💵" : w.type === "bank" ? "🏦" : "📱"} {w.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Row 2: Keterangan & Nominal */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-title`}>Keterangan Transaksi *</label>
            <input
              id={`${formId}-title`}
              type="text"
              required
              placeholder={
                type === "expense"
                  ? "Contoh: Beli Galon Air & Sabun Pel"
                  : "Contoh: Sewa Parkir Mobil Bulan Ini"
              }
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="app-input"
            />
          </div>

          <div className="app-field">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={`${formId}-amount`}>Nominal (Rp) *</label>
              {amount > 0 && (
                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  {formatRupiah(amount)}
                </span>
              )}
            </div>
            <div className="relative flex items-center">
              <span className="pointer-events-none absolute left-3.5 text-xs font-extrabold text-[var(--app-ink-muted)]">
                Rp
              </span>
              <input
                id={`${formId}-amount`}
                type="text"
                inputMode="numeric"
                required
                placeholder="0"
                value={amount === 0 ? "" : amount.toLocaleString("id-ID")}
                onChange={handleAmountChange}
                className="app-input pl-10 tabular-nums"
              />
            </div>
          </div>
        </div>

        {/* Row 3: Tanggal & Catatan */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-date`}>Tanggal Transaksi</label>
            <input
              id={`${formId}-date`}
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="app-input tabular-nums"
            />
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-notes`}>Catatan / No. Nota (Opsional)</label>
            <input
              id={`${formId}-notes`}
              type="text"
              placeholder="Contoh: No Nota #1290, toko Berkah"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="app-input"
            />
          </div>
        </div>
      </form>
    </Modal>
  );
}
