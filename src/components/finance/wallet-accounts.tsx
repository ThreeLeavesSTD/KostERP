"use client";

import { useState, type FormEvent } from "react";
import { Plus, Wallet, Landmark, Smartphone, CreditCard, ChevronRight } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import type { FinanceWallet } from "@/types";
import { walletBalances, walletCategoryLabel, type FinanceData } from "@/lib/finance";
import { FinanceApi } from "@/lib/finance-api";
import { formatRupiah, formatRupiahInput, parseRupiahInput } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { triggerHaptic } from "@/lib/fluid-motion";
import { inputClass, primaryButton, secondaryButton } from "./finance-ui";

function WalletIcon({ type }: { type?: FinanceWallet["type"] }) {
  if (type === "bank") return <Landmark className="h-5 w-5" />;
  if (type === "ewallet") return <Smartphone className="h-5 w-5" />;
  if (type === "cash") return <Wallet className="h-5 w-5" />;
  return <CreditCard className="h-5 w-5" />;
}

export function WalletAccounts({
  data,
  propertyId,
  enabled,
}: {
  data: FinanceData;
  propertyId: string;
  enabled: boolean;
}) {
  const { wallets, unassigned } = walletBalances(data);
  const [open, setOpen] = useState(false);
  const [walletsOpen, setWalletsOpen] = useState(true);
  const [editing, setEditing] = useState<FinanceWallet | null>(null);
  const [name, setName] = useState("");
  const [balance, setBalance] = useState(0);
  const [type, setType] = useState<FinanceWallet["type"]>("cash");
  const [account, setAccount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const totalPositiveBalance = wallets.reduce((sum, w) => sum + Math.max(0, w.balance), 0);

  const edit = (wallet?: FinanceWallet) => {
    if (!enabled) return;
    triggerHaptic(5);
    setEditing(wallet || null);
    setName(wallet?.name || "");
    setBalance(wallet?.initial_balance || 0);
    setType(wallet?.type || "cash");
    setAccount(wallet?.account_number || "");
    setError("");
    setOpen(true);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!enabled || busy) return;
    setBusy(true);
    setError("");
    try {
      await FinanceApi.saveWallet(
        {
          property_id: propertyId,
          name,
          initial_balance: balance,
          type,
          wallet_kind: "asset",
          account_number: account.trim(),
          is_default: editing?.is_default || !wallets.length,
        },
        editing?.id
      );
      triggerHaptic([8, 18, 10]);
      setOpen(false);
      notify.success("Rekening tersimpan");
    } catch (e) {
      setError((e as { message?: string }).message || "Rekening gagal disimpan.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <details
        className="rounded-[22px] border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-5"
        open={walletsOpen}
        onToggle={(event) => setWalletsOpen(event.currentTarget.open)}
      >
        <summary className="min-h-11 cursor-pointer list-none flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-[var(--app-ink-strong)]">
          <div className="flex flex-wrap items-center gap-2">
            <span>Saldo per Wallet</span>
            <span className="rounded-full bg-[var(--app-pill)] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[var(--app-ink)]">
              {wallets.length} rekening
            </span>
          </div>
          <span className="text-[11px] font-medium text-[var(--app-muted)]">
            Ketuk kartu untuk ubah saldo awal
          </span>
        </summary>

        {/* Whole-Card Clickable Bento Grid (mobile-apps-nobee pattern) */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {wallets.map((w) => {
            const sharePct =
              totalPositiveBalance > 0
                ? Math.min(100, Math.max(0, Math.round((Math.max(0, w.balance) / totalPositiveBalance) * 100)))
                : 0;
            return (
              <button
                key={w.id}
                type="button"
                disabled={!enabled}
                onClick={() => edit(w)}
                className="app-bento-card disabled:opacity-50"
              >
                <div className="flex w-full items-center justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-[#FFF0CE] text-[#B45D0E] dark:bg-[#FFAD18]/18 dark:text-[#FFAD18] border border-[#FFAD18]/30">
                      <WalletIcon type={w.type} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-[var(--app-ink-strong)]">{w.name}</p>
                      <p className="truncate text-[11px] font-semibold text-[var(--app-muted)]">
                        {walletCategoryLabel(w)}
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[var(--app-muted)]" />
                </div>

                <div className="w-full">
                  <p className="app-bento-metric">{formatRupiah(w.balance)}</p>
                  <div className="mt-2.5 space-y-1.5">
                    <div className="app-bento-track">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#FFAD18] to-[#F98419] transition-all duration-500"
                        style={{ width: `${sharePct}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-semibold text-[var(--app-muted)] tabular-nums">
                      <span>Awal: {formatRupiah(w.initial_balance)}</span>
                      <span>{sharePct}% porsi</span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}

          {/* Add New Wallet Bento Tile */}
          <button
            type="button"
            disabled={!enabled}
            onClick={() => edit()}
            className="flex min-h-[136px] flex-col items-center justify-center gap-2 rounded-[20px] border border-dashed border-[var(--app-border)] bg-[var(--app-surface-2)]/60 p-4 text-[var(--app-muted)] transition-all active:scale-[0.98] hover:border-[#FFAD18] hover:text-[var(--app-ink-strong)] disabled:opacity-40"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#FFF0CE] dark:bg-[#FFAD18]/15 text-[#B45D0E] dark:text-[#FFAD18]">
              <Plus className="h-5 w-5" />
            </span>
            <span className="text-xs font-extrabold">Tambah Rekening</span>
          </button>
        </div>

        {unassigned !== 0 && (
          <p className="mt-3 text-xs text-[#B45D0E] dark:text-[#FFDA91]">
            Mutasi tanpa alokasi rekening: {formatRupiah(unassigned)}. Edit transaksi lama untuk
            memilih rekening; total saldo tetap memasukkannya.
          </p>
        )}
      </details>

      {open && (
        <Modal
          isOpen
          onClose={() => !busy && setOpen(false)}
          title={editing ? "Edit Rekening Kas" : "Tambah Rekening Kas"}
          description="Saldo awal adalah saldo sebelum transaksi mulai dicatat."
        >
          <form onSubmit={save} className="space-y-4">
            <div className="app-field">
              <label htmlFor="wallet-name">Nama rekening</label>
              <input
                id="wallet-name"
                required
                maxLength={80}
                value={name}
                placeholder="Contoh: Kas Tunai atau BCA Operasional"
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="app-field">
                <label htmlFor="wallet-type">Jenis rekening</label>
                <select
                  id="wallet-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as FinanceWallet["type"])}
                  className={inputClass}
                >
                  <option value="cash">Kas Tunai</option>
                  <option value="bank">Bank</option>
                  <option value="ewallet">E-Wallet</option>
                  <option value="other">Lainnya</option>
                </select>
              </div>
              <div className="app-field">
                <label htmlFor="wallet-initial">Saldo awal (Rp)</label>
                <input
                  id="wallet-initial"
                  required
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={formatRupiahInput(balance)}
                  onChange={(e) => setBalance(parseRupiahInput(e.target.value))}
                  className={inputClass}
                />
              </div>
            </div>

            <div className="app-field">
              <label htmlFor="wallet-account">Nomor rekening (opsional)</label>
              <input
                id="wallet-account"
                maxLength={50}
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className={inputClass}
              />
            </div>

            <p className="text-xs leading-relaxed text-neutral-500">
              Saldo awal tidak dihitung sebagai pendapatan. Perubahan saldo awal akan mengubah saldo
              kas di dashboard.
            </p>
            {error && (
              <p role="alert" className="text-xs text-red-400">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                className={secondaryButton}
                onClick={() => setOpen(false)}
              >
                Batal
              </button>
              <button disabled={!enabled || busy} className={primaryButton}>
                {busy ? "Menyimpan..." : "Simpan Rekening"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
