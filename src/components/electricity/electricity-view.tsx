"use client";

import React, { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import {
  Zap,
  Plus,
  Search,
  Copy,
  Check,
  Send,
  Coins,
  TrendingUp,
  CreditCard,
  MessageSquare,
} from "lucide-react";
import { ElectricityTransaction } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import {
  formatRupiah,
  formatDateIndo,
  formatTokenPLN,
  getTokenPaymentStatusInfo,
} from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { triggerHaptic } from "@/lib/fluid-motion";
import { ChevronDown } from "lucide-react";

const TokenPurchaseModal = dynamic(
  () => import("./token-purchase-modal").then((m) => m.TokenPurchaseModal),
  { ssr: false }
);
const TokenDispatchDialog = dynamic(
  () => import("./token-dispatch-dialog").then((m) => m.TokenDispatchDialog),
  { ssr: false }
);

export function ElectricityView() {
  const [transactions, setTransactions] = useState<ElectricityTransaction[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false);
  const [selectedTxForDispatch, setSelectedTxForDispatch] =
    useState<ElectricityTransaction | null>(null);
  const [copiedTokenId, setCopiedTokenId] = useState<string | null>(null);
  const [expandedTxId, setExpandedTxId] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);

  const loadData = async () => {
    try {
      const data = await KostApiClient.getElectricityTransactions();
      setTransactions(data);
    } catch (err) {
      console.error("Gagal memuat transaksi listrik:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();

    const handleWorkspaceRefresh = () => {
      loadData();
    };
    window.addEventListener("kost_workspace_changed", handleWorkspaceRefresh);
    window.addEventListener("kost_storage_change", handleWorkspaceRefresh);
    return () => {
      window.removeEventListener("kost_workspace_changed", handleWorkspaceRefresh);
      window.removeEventListener("kost_storage_change", handleWorkspaceRefresh);
    };
  }, []);

  const filtered = transactions.filter((t) => {
    const q = searchQuery.toLowerCase();
    const matchesRoom = t.room_number?.toLowerCase().includes(q);
    const matchesTenant = t.tenant_name?.toLowerCase().includes(q);
    const matchesToken = t.token_code.includes(q);
    return matchesRoom || matchesTenant || matchesToken;
  });

  // Analytics
  const totalVolume = transactions.reduce((s, t) => s + t.selling_price, 0);
  const totalProfit = transactions.reduce((s, t) => s + (t.profit_margin || 0), 0);
  const totalTokens = transactions.length;

  const handleCopySingleToken = (id: string, token: string) => {
    navigator.clipboard.writeText(token);
    setCopiedTokenId(id);
    setTimeout(() => setCopiedTokenId(null), 2000);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Top Header & Action */}
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="app-page-title">
              Token Listrik PLN
            </h2>
            <span className="app-count-pill">
              Margin +{formatRupiah(totalProfit)}
            </span>
          </div>
          <p className="app-page-subtitle mt-1">
            Manajemen 20 digit kode token PLN, laba penjualan otomatis, dan broadcast ke WhatsApp.
          </p>
        </div>

        <Button
          onClick={() => {
            triggerHaptic(6);
            setIsPurchaseModalOpen(true);
          }}
          variant="honey"
          className="w-full sm:w-auto gap-2 shadow-honey-glow text-xs font-black shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>Input Token PLN</span>
        </Button>
      </div>

      {/* Bento Metric Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="app-surface-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.06em] text-[var(--app-ink-muted)] truncate">
              Total Transaksi
            </span>
            <div className="rounded-[12px] bg-[var(--app-surface-subtle)] p-2 text-[var(--app-ink-strong)] shrink-0">
              <Zap className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-xl sm:text-2xl font-black tracking-tight tabular-nums text-[var(--app-ink-strong)]">
            {totalTokens} <span className="text-xs sm:text-sm font-medium text-[var(--app-ink-muted)]">Unit</span>
          </p>
          <p className="mt-1 text-[10px] sm:text-[11px] font-medium text-[var(--app-ink-muted)] truncate">
            Distribusi token
          </p>
        </div>

        <div className="app-surface-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.06em] text-[var(--app-ink-muted)] truncate">
              Omzet Jual
            </span>
            <div className="rounded-[12px] bg-[var(--app-surface-subtle)] p-2 text-[var(--app-ink-strong)] shrink-0">
              <Coins className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-lg sm:text-2xl font-black tracking-tight tabular-nums text-[var(--app-ink-strong)] truncate">
            {formatRupiah(totalVolume)}
          </p>
          <p className="mt-1 text-[10px] sm:text-[11px] font-medium text-[var(--app-ink-muted)] truncate">
            Akumulasi penjualan
          </p>
        </div>

        <div className="obsidian-card col-span-2 sm:col-span-1 relative overflow-hidden rounded-[22px] p-4 sm:p-5 text-[#FFF3E5] hover:border-[#FFAD18]/50">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.06em] text-[#C8B5A5]">
              Laba Bersih Kost
            </span>
            <div className="rounded-[12px] bg-[#FFAD18] p-2 text-[#382317] shadow-xs shrink-0">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-xl sm:text-2xl font-black tracking-tight tabular-nums text-[#FFAD18]">
            +{formatRupiah(totalProfit)}
          </p>
          <p className="mt-1 text-[11px] font-medium text-[#C8B5A5]">
            Margin keuntungan bersih token
          </p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-subtle)]" />
        <input
          type="text"
          aria-label="Cari transaksi token listrik"
          placeholder="Cari nomor kamar, penghuni, atau kode token..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="app-input !rounded-full !pl-10 !text-sm shadow-spatial"
        />
      </div>

      {/* Mobile Native Grouped Token Feed (eliminates 7-column horizontal table scrolling) */}
      <div className="space-y-2 sm:hidden">
        {filtered.length === 0 ? (
          <div className="rounded-[22px] border border-[var(--app-border)] bg-[var(--app-surface)] p-6 text-center text-sm text-[var(--app-ink-muted)]">
            Belum ada transaksi token listrik tercatat.
          </div>
        ) : (
          <div className="app-feed-group app-feed-divider">
            {filtered.map((tx) => {
              const paymentInfo = getTokenPaymentStatusInfo(tx.payment_status);
              const isExpanded = expandedTxId === tx.id;
              return (
                <article key={tx.id} className="p-4">
                  <button
                    type="button"
                    data-compact-target="true"
                    aria-expanded={isExpanded}
                    onClick={() => {
                      triggerHaptic(5);
                      setExpandedTxId(isExpanded ? null : tx.id);
                    }}
                    className="flex w-full items-start justify-between gap-2 text-left transition-transform active:scale-[0.99]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black text-[var(--app-ink-strong)]">
                          Kamar {tx.room_number}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold whitespace-nowrap ${paymentInfo.color}`}
                        >
                          {paymentInfo.label}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs font-semibold text-[var(--app-ink-muted)]">
                        {tx.tenant_name} · {formatDateIndo(tx.created_at)}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 text-right">
                      <div>
                        <p className="text-sm font-black tabular-nums text-[var(--app-ink-strong)]">
                          {formatRupiah(tx.selling_price)}
                        </p>
                        <p className="text-[10px] font-black tabular-nums text-[#397A54] dark:text-[#FFAD18]">
                          +{formatRupiah(tx.profit_margin)}
                        </p>
                      </div>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-[var(--app-ink-subtle)] transition-transform duration-200 ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </button>

                  {/* Copyable 20-digit Token Pill */}
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-[var(--app-border-soft)] bg-[var(--app-surface-subtle)] p-2.5">
                    <code className="min-w-0 truncate font-mono text-xs font-black tracking-wider text-[var(--app-ink-strong)] tabular-nums">
                      {formatTokenPLN(tx.token_code)}
                    </code>
                    <button
                      type="button"
                      data-compact-target="true"
                      onClick={() => {
                        triggerHaptic(6);
                        handleCopySingleToken(tx.id, tx.token_code);
                      }}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-[var(--app-border)] bg-[var(--app-surface)] px-2.5 text-[11px] font-bold text-[var(--app-ink-strong)] active:scale-95"
                    >
                      {copiedTokenId === tx.id ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-500" />
                          <span>Tersalin</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Salin</span>
                        </>
                      )}
                    </button>
                  </div>

                  {isExpanded && (
                    <dl className="mt-3 space-y-1.5 border-t border-[var(--app-border-soft)] pt-2.5 text-xs tabular-nums animate-in fade-in slide-in-from-top-1 duration-150">
                      <div className="flex justify-between">
                        <dt className="text-[var(--app-ink-muted)]">Nominal Token</dt>
                        <dd className="font-bold text-[var(--app-ink-strong)]">
                          {formatRupiah(tx.nominal_amount)} {tx.kwh_units ? `(~${tx.kwh_units} kWh)` : ""}
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--app-ink-muted)]">Harga Beli Modal</dt>
                        <dd className="font-semibold text-[var(--app-ink-muted)]">{formatRupiah(tx.cost_price)}</dd>
                      </div>
                    </dl>
                  )}

                  <div className="mt-3 flex">
                    <Button
                      size="sm"
                      variant={tx.sent_at ? "outline" : "lime"}
                      onClick={() => {
                        triggerHaptic(6);
                        setSelectedTxForDispatch(tx);
                      }}
                      className="h-10 w-full gap-1.5 text-xs font-black"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>{tx.sent_at ? "Kirim Ulang ke WhatsApp" : "Kirim Token via WhatsApp"}</span>
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Transactions Table */}
      <div className="hidden sm:block overflow-hidden rounded-[22px] border border-[var(--app-border)] bg-[var(--app-surface)] shadow-spatial">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-100 bg-neutral-50/80 text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:bg-neutral-800/60 dark:border-white/10">
              <tr>
                <th className="px-5 py-4">Kamar & Penghuni</th>
                <th className="px-5 py-4">20 Digit Kode Token PLN</th>
                <th className="px-5 py-4">Nominal / kWh</th>
                <th className="px-5 py-4">Harga Beli / Jual</th>
                <th className="px-5 py-4">Laba (Margin)</th>
                <th className="px-5 py-4">Status Bayar</th>
                <th className="px-5 py-4 text-right">Dispatch WhatsApp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-white/5">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-neutral-400">
                    Belum ada transaksi token listrik tercatat.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const paymentInfo = getTokenPaymentStatusInfo(tx.payment_status);
                  return (
                    <tr
                      key={tx.id}
                      className="transition-colors hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40"
                    >
                      {/* Room & Tenant */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-neutral-900 dark:text-white text-sm">
                            Kamar {tx.room_number}
                          </span>
                        </div>
                        <p className="font-bold text-neutral-700 dark:text-neutral-300">
                          {tx.tenant_name}
                        </p>
                        <p className="text-[10px] font-medium text-neutral-400">
                          {formatDateIndo(tx.created_at)}
                        </p>
                      </td>

                      {/* 20 Digit Token Code */}
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2 font-mono">
                          <span className="rounded-xl bg-neutral-100 px-3 py-1.5 text-xs font-extrabold text-neutral-900 tracking-wider dark:bg-neutral-800 dark:text-white">
                            {formatTokenPLN(tx.token_code)}
                          </span>
                          <button
                            onClick={() =>
                              handleCopySingleToken(tx.id, tx.token_code)
                            }
                            title="Salin Kode Token"
                            className="rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900 transition-colors"
                          >
                            {copiedTokenId === tx.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* Nominal */}
                      <td className="px-5 py-4">
                        <p className="font-extrabold text-neutral-900 dark:text-white">
                          {formatRupiah(tx.nominal_amount)}
                        </p>
                        {tx.kwh_units && (
                          <p className="text-[11px] font-medium text-neutral-500">
                            ~{tx.kwh_units} kWh
                          </p>
                        )}
                      </td>

                      {/* Cost vs Selling */}
                      <td className="px-5 py-4">
                        <p className="text-[11px] font-medium text-neutral-400">
                          Beli: {formatRupiah(tx.cost_price)}
                        </p>
                        <p className="font-bold text-neutral-800 dark:text-neutral-200">
                          Jual: {formatRupiah(tx.selling_price)}
                        </p>
                      </td>

                      {/* Profit */}
                      <td className="px-5 py-4">
                        <span className="rounded-full bg-[#FFF0CE] dark:bg-[#FFAD18]/20 px-3 py-1 text-xs font-black text-[#B45D0E] dark:text-[#FFAD18]">
                          +{formatRupiah(tx.profit_margin)}
                        </span>
                      </td>

                      {/* Payment Status */}
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-0.5 text-[10px] font-extrabold ${paymentInfo.color}`}
                        >
                          {paymentInfo.label}
                        </span>
                      </td>

                      {/* WhatsApp Dispatch Button */}
                      <td className="px-5 py-4 text-right">
                        <Button
                          size="sm"
                          variant={tx.sent_at ? "outline" : "lime"}
                          onClick={() => setSelectedTxForDispatch(tx)}
                          className="h-8 gap-1.5 text-xs font-bold"
                        >
                          <Send className="h-3 w-3" />
                          <span>{tx.sent_at ? "Kirim Ulang WA" : "Kirim WA ⚡"}</span>
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modals */}
      <TokenPurchaseModal
        isOpen={isPurchaseModalOpen}
        onClose={() => setIsPurchaseModalOpen(false)}
        onSuccess={async (txId) => {
          await loadData();
          if (txId) {
            try {
              const list = await KostApiClient.getElectricityTransactions();
              const newlyCreated = list.find((t) => t.id === txId);
              if (newlyCreated) {
                setSelectedTxForDispatch(newlyCreated);
              }
            } catch {}
          }
        }}
      />

      <TokenDispatchDialog
        isOpen={!!selectedTxForDispatch}
        onClose={() => setSelectedTxForDispatch(null)}
        transaction={selectedTxForDispatch}
        onSentSuccess={loadData}
      />
    </div>
  );
}
