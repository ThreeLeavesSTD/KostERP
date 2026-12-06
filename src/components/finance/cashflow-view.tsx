"use client";

import React, { useState, useEffect } from "react";
import {
  TrendingDown,
  TrendingUp,
  Wallet,
  Plus,
  Search,
  Download,
  Calendar,
  CreditCard,
  Edit2,
  Trash2,
  Receipt,
  Layers,
  ArrowUpRight,
  ArrowDownLeft,
  DollarSign,
  Percent,
  CheckCircle2,
  MoreVertical,
  SlidersHorizontal,
  FolderKanban,
  ArrowRight,
  Building2,
  Scan,
} from "lucide-react";
import { FinanceWallet, CashTransaction, UserRole, WalletKind, FinanceCategory } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { formatRupiah, formatDateIndo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { CashTransactionModal } from "./cash-transaction-modal";
import { WalletModal } from "./wallet-modal";
import { WalletCategoriesModal } from "./wallet-categories-modal";
import { notify } from "@/lib/notify";

interface CashFlowViewProps {
  currentRole?: UserRole;
}

type MainViewMode = "wallets" | "transactions";
type TimeFilter = "all" | "today" | "week" | "month" | "year" | "custom";

function computeBalances(wals: FinanceWallet[], list: CashTransaction[]) {
  return wals.map((w) => {
    const txs = list.filter((tx) => tx.wallet_id === w.id || tx.payment_method === w.name);
    let income = 0;
    let expense = 0;
    txs.forEach((tx) => {
      if (tx.type === "income") income += tx.amount;
      else expense += tx.amount;
    });
    const balance = (w.initial_balance || 0) + income - expense;
    return { wallet: w, balance, totalIncome: income, totalExpense: expense };
  });
}

export function CashFlowView({ currentRole = "owner" }: CashFlowViewProps) {
  // Main View Toggle: "wallets" (Screenshot 1) vs "transactions" (Screenshot 4)
  const [mainViewMode, setMainViewMode] = useState<MainViewMode>("wallets");

  // State Data - Cloud API loaded per active workspace
  const [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const [wallets, setWallets] = useState<FinanceWallet[]>([]);
  const [walletBalances, setWalletBalances] = useState<
    { wallet: FinanceWallet; balance: number; totalIncome: number; totalExpense: number }[]
  >([]);

  // Modals
  const [isTransactionModalOpen, setIsTransactionModalOpen] = useState(false);
  const [transactionToEdit, setTransactionToEdit] = useState<CashTransaction | null>(null);

  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);
  const [walletToEdit, setWalletToEdit] = useState<FinanceWallet | null>(null);
  const [walletModalKind, setWalletModalKind] = useState<WalletKind>("asset");

  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);

  // Filters for Transactions View (Screenshot 4)
  const [searchQuery, setSearchQuery] = useState("");
  const [timeFilter, setTimeFilter] = useState<TimeFilter>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [walletFilter, setWalletFilter] = useState("all");
  const [txCategories, setTxCategories] = useState<FinanceCategory[]>([]);

  const [isLoading, setIsLoading] = useState(true);

  const loadData = async () => {
    try {
      const [list, wals, cats] = await Promise.all([
        KostApiClient.getCashTransactions(),
        KostApiClient.getWallets(),
        KostApiClient.getFinanceCategories("transaction"),
      ]);

      const balances = computeBalances(wals, list);

      setTransactions(list);
      setWallets(wals);
      setWalletBalances(balances);
      setTxCategories(cats);
    } catch (err) {
      console.error("Gagal memuat data keuangan:", err);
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

  // Assets and Liabilities Separation
  const assetWallets = walletBalances.filter((wb) => wb.wallet.wallet_kind !== "liability");
  const liabilityWallets = walletBalances.filter((wb) => wb.wallet.wallet_kind === "liability");

  const totalAssets = assetWallets.reduce((acc, wb) => acc + wb.balance, 0);
  const totalLiabilities = liabilityWallets.reduce((acc, wb) => acc + wb.balance, 0);
  const netWorth = totalAssets - totalLiabilities;

  // Filtered Transactions
  const filteredTransactions = transactions.filter((tx) => {
    // Search Query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchTitle = tx.title.toLowerCase().includes(q);
      const matchNotes = tx.notes?.toLowerCase().includes(q);
      const matchCat = tx.category_name?.toLowerCase().includes(q) || tx.category.toLowerCase().includes(q);
      const matchWallet = tx.wallet_name?.toLowerCase().includes(q) || tx.payment_method.toLowerCase().includes(q);
      if (!matchTitle && !matchNotes && !matchCat && !matchWallet) return false;
    }

    // Category Filter
    if (categoryFilter !== "all") {
      const matchCat = tx.category === categoryFilter || tx.category_name === categoryFilter;
      if (!matchCat) return false;
    }

    // Wallet Filter
    if (walletFilter !== "all") {
      const matchWallet =
        tx.wallet_id === walletFilter ||
        (tx.wallet_name && walletFilter ? tx.wallet_name.toLowerCase() === walletFilter.toLowerCase() : false);
      if (!matchWallet) return false;
    }

    // Time Filters
    if (timeFilter === "custom") {
      if (fromDate && tx.date < fromDate) return false;
      if (toDate && tx.date > toDate) return false;
    } else if (timeFilter === "today") {
      const today = new Date().toISOString().slice(0, 10);
      if (tx.date !== today) return false;
    } else if (timeFilter === "month") {
      const currentMonth = new Date().toISOString().slice(0, 7);
      if (!tx.date.startsWith(currentMonth)) return false;
    } else if (timeFilter === "year") {
      const currentYear = new Date().getFullYear().toString();
      if (!tx.date.startsWith(currentYear)) return false;
    }

    return true;
  });

  // Calculate Income, Expense, and Net Margin for Transactions View
  let totalIncome = 0;
  let totalExpense = 0;
  filteredTransactions.forEach((tx) => {
    if (tx.type === "income") totalIncome += tx.amount;
    else totalExpense += tx.amount;
  });
  const netMargin = totalIncome > 0 ? Math.round(((totalIncome - totalExpense) / totalIncome) * 1000) / 10 : 0;

  const handleDeleteTransaction = async (tx: CashTransaction) => {
    const ok = await notify.confirmDelete({
      title: "Hapus Catatan Transaksi?",
      itemName: tx.title,
      itemType: tx.type === "income" ? "Pemasukan Kas" : "Pengeluaran Kas",
      itemDetails: `${tx.category_name || tx.category} • ${formatRupiah(tx.amount)} • ${tx.date}`,
      message: `Apakah Anda yakin ingin menghapus catatan pembukuan "${tx.title}" senilai ${formatRupiah(tx.amount)}?`,
      warningNote: "Saldo dompet kas/rekening terkait akan dihitung ulang secara otomatis.",
      confirmText: "Hapus Transaksi Permanen",
      cancelText: "Batalkan",
    });
    if (ok) {
      try {
        await KostApiClient.deleteCashTransaction(tx.id);
        await loadData();
        notify.deleted(tx.title, "Transaksi");
      } catch (err: any) {
        notify.alert({ title: "Gagal Menghapus Transaksi", message: err.message, variant: "danger" });
      }
    }
  };

  const handleExportCsv = () => {
    const headers = ["ID", "Tanggal", "Tipe", "Kategori", "Dompet/Rekening", "Keterangan", "Nominal (Rp)", "Pencatat", "Catatan"];
    const rows = filteredTransactions.map((tx) => [
      tx.id,
      tx.date,
      tx.type === "income" ? "Pemasukan" : "Pengeluaran",
      tx.category_name || tx.category,
      tx.wallet_name || tx.payment_method || "-",
      `"${tx.title.replace(/"/g, '""')}"`,
      tx.amount,
      tx.recorded_by || "-",
      `"${(tx.notes || "").replace(/"/g, '""')}"`,
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `laporan_transaksi_kas_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-20 relative">
      {/* Top View Mode Switcher Capsule */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-[#EADBC8] dark:border-[#513C30]">
        <SegmentedControl
          ariaLabel="Mode tampilan kas"
          shape="rounded"
          value={mainViewMode}
          onChange={(val) => setMainViewMode(val)}
          className="sm:w-[320px]"
          options={[
            {
              value: "wallets",
              label: "Wallets & Aset",
              icon: <Wallet className="h-3.5 w-3.5" />,
            },
            {
              value: "transactions",
              label: "Transaksi",
              badge: transactions.length,
              icon: <Receipt className="h-3.5 w-3.5" />,
            },
          ]}
        />

        {/* Global Quick Actions */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsCategoriesModalOpen(true)}
            className="rounded-2xl border-[#EADBC8] bg-[#FFFDF8] font-bold text-xs shadow-spatial dark:bg-[#251915] dark:border-[#513C30]"
          >
            <FolderKanban className="h-3.5 w-3.5 mr-1.5 text-[#8F7968] dark:text-[#C8B5A5]" />
            <span>Kategori Dompet</span>
          </Button>

          <Button
            variant="honey"
            size="sm"
            onClick={() => {
              setTransactionToEdit(null);
              setIsTransactionModalOpen(true);
            }}
            className="rounded-2xl font-black text-xs shadow-honey-glow"
          >
            <Plus className="h-4 w-4 mr-1" />
            <span>+ New Transaction</span>
          </Button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 1. WALLETS VIEW (LAYOUT & CONCEPT MATCHING SCREENSHOT 1) */}
      {/* ========================================================================= */}
      {mainViewMode === "wallets" && (
        <div className="space-y-6">
          {/* Header Title matching Screenshot 1 */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#3A2419] text-[#FFAD18] font-black text-lg shadow-spatial dark:bg-[#FFAD18] dark:text-[#382317]">
                💳
              </div>
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#382317] dark:text-[#FFF3E5]">
                  Wallets
                </h2>
                <p className="text-xs text-[#8F7968] dark:text-[#C8B5A5]">
                  Manage your assets and liabilities.
                </p>
              </div>
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCategoriesModalOpen(true)}
              className="rounded-2xl border-[#EADBC8] bg-[#FFFDF8] font-black text-xs shadow-spatial dark:bg-[#251915] dark:border-[#513C30]"
            >
              <FolderKanban className="h-3.5 w-3.5 mr-1.5 text-[#F98419] dark:text-[#FFAD18] fill-[#FFAD18]/20" />
              <span>Kategori Dompet</span>
            </Button>
          </div>

          {/* NET WORTH HERO BANNER */}
          <div className="obsidian-card relative overflow-hidden rounded-[24px] p-5 sm:p-7 text-[#FFF3E5]">
            <div
              aria-hidden="true"
              className="absolute -top-16 right-1/4 w-80 h-80 rounded-full pointer-events-none"
              style={{
                background: "radial-gradient(circle, rgba(255, 173, 24, 0.20) 0%, rgba(249, 132, 25, 0.04) 55%, transparent 72%)",
              }}
            />

            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              {/* Left 7 Cols: Net Worth */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex items-center gap-2 text-[#FFDA91] font-black text-xs tracking-wider uppercase">
                  <span>💵</span>
                  <span>NET WORTH</span>
                </div>

                <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[#FFF3E5] font-mono">
                  {formatRupiah(netWorth)}
                </h1>

                <div className="space-y-1 pt-1">
                  <div className="h-1.5 w-full rounded-full bg-[#49322C] overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#FFDA91] via-[#FFAD18] to-[#F98419] rounded-full"
                      style={{ width: "100%" }}
                    />
                  </div>
                  <p className="text-[11px] font-bold text-[#C8B5A5]">
                    100% of total assets
                  </p>
                </div>
              </div>

              {/* Right 5 Cols: Total Assets & Liabilities Pods */}
              <div className="lg:col-span-5 grid grid-cols-2 gap-4 border-t lg:border-t-0 lg:border-l border-[#513C30] lg:pl-6 pt-4 lg:pt-0">
                {/* Total Assets */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[#7DD3A2] text-xs font-black">
                    <ArrowUpRight className="h-4 w-4" />
                    <span>TOTAL ASSETS</span>
                  </div>
                  <p className="text-lg sm:text-xl font-black text-[#FFF3E5] font-mono">
                    {formatRupiah(totalAssets)}
                  </p>
                  <p className="text-[11px] text-[#C8B5A5] font-medium">
                    {assetWallets.length} accounts
                  </p>
                </div>

                {/* Total Liabilities */}
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-[#FF9E8A] text-xs font-black">
                    <ArrowDownLeft className="h-4 w-4" />
                    <span>TOTAL LIABILITIES</span>
                  </div>
                  <p className="text-lg sm:text-xl font-black text-[#FFF3E5] font-mono">
                    {formatRupiah(totalLiabilities)}
                  </p>
                  <p className="text-[11px] text-[#C8B5A5] font-medium">
                    {liabilityWallets.length} accounts
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* ASSETS SECTION */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#397A54]/15 text-[#397A54] dark:text-[#7DD3A2] border border-[#397A54]/25">
                  <ArrowUpRight className="h-4 w-4" />
                </div>
                <h3 className="text-base font-black text-[#382317] dark:text-[#FFF3E5]">
                  Assets
                </h3>
                <span className="rounded-full bg-[#FFF0CE] dark:bg-[#35231C] px-2 py-0.5 text-xs font-black text-[#6E4427] dark:text-[#FFDA91]">
                  {assetWallets.length}
                </span>
              </div>

              <button
                onClick={() => {
                  setWalletToEdit(null);
                  setWalletModalKind("asset");
                  setIsWalletModalOpen(true);
                }}
                className="flex items-center gap-1.5 text-xs font-black text-[#B45D0E] hover:text-[#382317] dark:text-[#FFAD18] hover:underline"
              >
                <Plus className="h-4 w-4" />
                <span>Add Asset</span>
              </button>
            </div>

            {/* Assets Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {assetWallets.map(({ wallet, balance }) => {
                const portion = totalAssets > 0 ? Math.round((balance / totalAssets) * 1000) / 10 : 0;
                return (
                  <div
                    key={wallet.id}
                    onClick={() => {
                      setWalletToEdit(wallet);
                      setWalletModalKind("asset");
                      setIsWalletModalOpen(true);
                    }}
                    className="p-5 rounded-3xl bg-[#FFFDF8] dark:bg-[#251915] border border-[#EADBC8] dark:border-[#513C30] shadow-spatial hover:border-[#FFAD18] transition-all cursor-pointer group space-y-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FFF0CE] text-[#B45D0E] text-lg font-black dark:bg-[#35231C] dark:text-[#FFAD18] shadow-xs group-hover:scale-105 transition-transform">
                        {wallet.icon === "bank" ? "🏦" : wallet.icon === "cash" ? "💵" : wallet.icon === "ewallet" ? "📱" : "💵"}
                      </div>
                      <div>
                        <h4 className="text-sm font-black text-[#382317] dark:text-[#FFF3E5]">
                          {wallet.name}
                        </h4>
                        <p className="text-xs font-medium text-[#8F7968] dark:text-[#C8B5A5]">
                          {wallet.category_name || "Business"}
                        </p>
                      </div>
                    </div>

                    <div>
                      <p className="text-xl font-black font-mono text-[#382317] dark:text-[#FFF3E5]">
                        {formatRupiah(balance)}
                      </p>
                    </div>

                    <div className="space-y-1">
                      <div className="h-1.5 w-full rounded-full bg-[#FFF0CE] dark:bg-[#35231C] overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#FFAD18] to-[#397A54] rounded-full transition-all duration-500"
                          style={{ width: `${Math.min(portion, 100)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#8F7968] dark:text-[#C8B5A5] font-bold">
                        <span>Porsi aset</span>
                        <span>{portion}%</span>
                      </div>
                    </div>
                  </div>
                );
              })}

              <div
                onClick={() => {
                  setWalletToEdit(null);
                  setWalletModalKind("asset");
                  setIsWalletModalOpen(true);
                }}
                className="p-6 rounded-3xl border-2 border-dashed border-[#EADBC8] dark:border-[#513C30] hover:border-[#FFAD18] flex flex-col items-center justify-center gap-2 text-[#8F7968] hover:text-[#382317] dark:text-[#C8B5A5] dark:hover:text-[#FFF3E5] transition-all cursor-pointer min-h-[160px]"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FFF0CE] dark:bg-[#35231C] text-lg text-[#B45D0E] dark:text-[#FFAD18]">
                  +
                </div>
                <span className="text-xs font-black">Add Asset</span>
              </div>
            </div>
          </div>

          {/* LIABILITIES SECTION */}
          <div className="space-y-4 pt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#B85B48]/15 text-[#B85B48] dark:text-[#FF9E8A] border border-[#B85B48]/25">
                  <ArrowDownLeft className="h-4 w-4" />
                </div>
                <h3 className="text-base font-black text-[#382317] dark:text-[#FFF3E5]">
                  Liabilities
                </h3>
                <span className="rounded-full bg-[#FFF0CE] dark:bg-[#35231C] px-2 py-0.5 text-xs font-black text-[#6E4427] dark:text-[#FFDA91]">
                  {liabilityWallets.length}
                </span>
              </div>

              <button
                onClick={() => {
                  setWalletToEdit(null);
                  setWalletModalKind("liability");
                  setIsWalletModalOpen(true);
                }}
                className="flex items-center gap-1.5 text-xs font-black text-[#B85B48] dark:text-[#FF9E8A] hover:underline"
              >
                <Plus className="h-4 w-4" />
                <span>Add Liability</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {liabilityWallets.map(({ wallet, balance }) => (
                <div
                  key={wallet.id}
                  onClick={() => {
                    setWalletToEdit(wallet);
                    setWalletModalKind("liability");
                    setIsWalletModalOpen(true);
                  }}
                  className="p-5 rounded-3xl bg-[#FFFDF8] dark:bg-[#251915] border border-[#EADBC8] dark:border-[#513C30] shadow-spatial hover:border-[#B85B48] transition-all cursor-pointer group space-y-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#B85B48]/15 text-[#B85B48] text-lg font-black dark:bg-[#B85B48]/20 dark:text-[#FF9E8A]">
                      📉
                    </div>
                    <div>
                      <h4 className="text-sm font-black text-[#382317] dark:text-[#FFF3E5]">
                        {wallet.name}
                      </h4>
                      <p className="text-xs font-medium text-[#8F7968] dark:text-[#C8B5A5]">
                        {wallet.category_name || "Hutang Vendor"}
                      </p>
                    </div>
                  </div>

                  <div>
                    <p className="text-xl font-black font-mono text-[#B85B48] dark:text-[#FF9E8A]">
                      {formatRupiah(balance)}
                    </p>
                  </div>
                </div>
              ))}

              <div
                onClick={() => {
                  setWalletToEdit(null);
                  setWalletModalKind("liability");
                  setIsWalletModalOpen(true);
                }}
                className="p-6 rounded-3xl border-2 border-dashed border-[#EADBC8] dark:border-[#513C30] hover:border-[#B85B48] flex flex-col items-center justify-center gap-2 text-[#8F7968] hover:text-[#B85B48] transition-all cursor-pointer min-h-[140px]"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FFF0CE] dark:bg-[#35231C] text-lg">
                  +
                </div>
                <span className="text-xs font-black">Add Liability</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. TRANSACTIONS VIEW */}
      {/* ========================================================================= */}
      {mainViewMode === "transactions" && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#3A2419] text-[#FFAD18] font-black text-lg shadow-spatial dark:bg-[#FFAD18] dark:text-[#382317]">
                🧾
              </div>
              <div>
                <h2 className="text-2xl font-black tracking-tight text-[#382317] dark:text-[#FFF3E5]">
                  Transactions
                </h2>
                <p className="text-xs text-[#8F7968] dark:text-[#C8B5A5]">
                  Where does your money go?
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setIsCategoriesModalOpen(true)}
                className="rounded-2xl border-[#EADBC8] bg-[#FFFDF8] font-bold text-xs shadow-spatial dark:bg-[#251915] dark:border-[#513C30]"
              >
                <FolderKanban className="h-3.5 w-3.5 mr-1.5" />
                <span>Kategori</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setMainViewMode("wallets")}
                className="rounded-2xl border-[#EADBC8] bg-[#FFFDF8] font-bold text-xs shadow-spatial dark:bg-[#251915] dark:border-[#513C30]"
              >
                <Wallet className="h-3.5 w-3.5 mr-1.5" />
                <span>Wallet</span>
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleExportCsv}
                className="rounded-2xl border-[#EADBC8] bg-[#FFFDF8] font-bold text-xs shadow-spatial dark:bg-[#251915] dark:border-[#513C30]"
              >
                <Download className="h-3.5 w-3.5 mr-1.5" />
                <span>Export</span>
              </Button>

              <Button
                variant="honey"
                size="sm"
                onClick={() => {
                  setTransactionToEdit(null);
                  setIsTransactionModalOpen(true);
                }}
                className="rounded-2xl font-black text-xs shadow-honey-glow"
              >
                <Plus className="h-4 w-4 mr-1" />
                <span>+ New Transaction</span>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="obsidian-card rounded-3xl p-5 shadow-spatial border border-[#513C30] relative overflow-hidden">
              <div className="flex items-center gap-2 mb-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#397A54]/25 text-[#7DD3A2]">
                  <ArrowDownLeft className="h-4 w-4" />
                </div>
                <span className="text-xs font-black tracking-wider uppercase text-[#C8B5A5]">
                  INCOME
                </span>
              </div>
              <h3 className="text-2xl font-black text-[#7DD3A2] font-mono">
                {formatRupiah(totalIncome)}
              </h3>
            </div>

            <div className="obsidian-card rounded-3xl p-5 shadow-spatial border border-[#513C30] relative overflow-hidden">
              <div className="flex items-center gap-2 mb-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#B85B48]/25 text-[#FF9E8A]">
                  <ArrowUpRight className="h-4 w-4" />
                </div>
                <span className="text-xs font-black tracking-wider uppercase text-[#C8B5A5]">
                  EXPENSE
                </span>
              </div>
              <h3 className="text-2xl font-black text-[#FF9E8A] font-mono">
                {formatRupiah(totalExpense)}
              </h3>
            </div>

            <div className="obsidian-card rounded-3xl p-5 shadow-spatial border border-[#513C30] relative overflow-hidden">
              <div className="flex items-center gap-2 mb-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-xl bg-[#FFAD18]/20 text-[#FFAD18]">
                  <Percent className="h-4 w-4" />
                </div>
                <span className="text-xs font-black tracking-wider uppercase text-[#C8B5A5]">
                  NET MARGIN
                </span>
              </div>
              <h3 className="text-2xl font-black text-[#FFAD18] font-mono">
                {netMargin}%
              </h3>
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-3xl bg-[#FFFDF8] dark:bg-[#251915] border border-[#EADBC8] dark:border-[#513C30] shadow-spatial space-y-4">
            <div className="relative">
              <Search className="h-4 w-4 text-[#8F7968] absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search notes, categories, wallets, or recorder..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-2xl border border-[#EADBC8] bg-[#FFF6E3] dark:bg-[#35231C] py-3 pl-11 pr-4 text-xs font-bold focus:ring-2 focus:ring-[#FFAD18] focus:outline-none dark:border-[#513C30] dark:text-[#FFF3E5] text-[#382317]"
              />
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                {(
                  [
                    { id: "all", label: "ALL" },
                    { id: "today", label: "TODAY" },
                    { id: "month", label: "THIS MONTH" },
                    { id: "year", label: "THIS YEAR" },
                    { id: "custom", label: "📅 CUSTOM" },
                  ] as const
                ).map((tf) => (
                  <button
                    key={tf.id}
                    onClick={() => setTimeFilter(tf.id)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-black transition-all ${
                      timeFilter === tf.id
                        ? "bg-gradient-to-b from-[#FFDA91] to-[#FFAD18] text-[#382317] shadow-honey-glow"
                        : "bg-[#FFF0CE] text-[#6E4427] hover:bg-[#FFE5A3] dark:bg-[#35231C] dark:text-[#C8B5A5]"
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>

              {timeFilter === "custom" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 animate-in fade-in duration-200">
                  <div>
                    <label className="block text-[10px] font-black uppercase text-[#8F7968] dark:text-[#C8B5A5] mb-1">
                      FROM
                    </label>
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="w-full rounded-2xl border border-[#EADBC8] bg-[#FFF6E3] dark:bg-[#35231C] px-3.5 py-2 text-xs font-bold dark:border-[#513C30] dark:text-[#FFF3E5] text-[#382317]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black uppercase text-[#8F7968] dark:text-[#C8B5A5] mb-1">
                      TO
                    </label>
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="w-full rounded-2xl border border-[#EADBC8] bg-[#FFF6E3] dark:bg-[#35231C] px-3.5 py-2 text-xs font-bold dark:border-[#513C30] dark:text-[#FFF3E5] text-[#382317]"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2.5 flex-wrap pt-2 border-t border-[#EADBC8]/70 dark:border-[#513C30]">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase text-[#8F7968] dark:text-[#C8B5A5]">
                    Kategori Transaksi:
                  </span>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="rounded-xl border border-[#EADBC8] bg-[#FFF6E3] px-2.5 py-1 text-xs font-bold text-[#382317] focus:outline-none dark:bg-[#35231C] dark:border-[#513C30] dark:text-[#FFF3E5]"
                  >
                    <option value="all">Semua Kategori</option>
                    {txCategories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.type === "expense" ? "💸" : "💰"} {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-black uppercase text-[#8F7968] dark:text-[#C8B5A5]">
                    Dompet/Rekening:
                  </span>
                  <select
                    value={walletFilter}
                    onChange={(e) => setWalletFilter(e.target.value)}
                    className="rounded-xl border border-[#EADBC8] bg-[#FFF6E3] px-2.5 py-1 text-xs font-bold text-[#382317] focus:outline-none dark:bg-[#35231C] dark:border-[#513C30] dark:text-[#FFF3E5]"
                  >
                    <option value="all">Semua Rekening/Dompet</option>
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.category_name || w.type.toUpperCase()})
                      </option>
                    ))}
                  </select>
                </div>

                {(categoryFilter !== "all" || walletFilter !== "all") && (
                  <button
                    onClick={() => {
                      setCategoryFilter("all");
                      setWalletFilter("all");
                    }}
                    className="text-[10px] font-bold text-[#B85B48] hover:underline ml-1"
                  >
                    Reset Filter
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="rounded-3xl bg-[#FFFDF8] shadow-spatial border border-[#EADBC8] dark:bg-[#251915] dark:border-[#513C30] overflow-hidden">
            <div className="p-4 border-b border-[#EADBC8] dark:border-[#513C30] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#8F7968] dark:text-[#C8B5A5]" />
                <h3 className="text-xs font-black uppercase tracking-wider text-[#382317] dark:text-[#FFF3E5]">
                  Transactions ({filteredTransactions.length})
                </h3>
              </div>
            </div>

            {filteredTransactions.length === 0 ? (
              <div className="p-12 text-center text-[#8F7968] dark:text-[#C8B5A5] space-y-2">
                <img src="/mascots/beekost-savings.png" alt="" aria-hidden="true" className="h-16 w-16 mx-auto object-contain" />
                <p className="text-sm font-bold text-[#382317] dark:text-[#FFF3E5]">
                  No transactions found.
                </p>
                <p className="text-xs">
                  Click <strong>+ New Transaction</strong> to add expenses or incomes.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#EADBC8]/70 dark:divide-[#513C30]">
                {filteredTransactions.map((tx) => {
                  const isExpense = tx.type === "expense";
                  return (
                    <div
                      key={tx.id}
                      className="p-4 hover:bg-[#FFF6E3]/60 transition-colors dark:hover:bg-[#35231C]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-xs font-black ${
                            isExpense
                              ? "bg-[#B85B48]/15 text-[#B85B48] dark:text-[#FF9E8A]"
                              : "bg-[#397A54]/15 text-[#397A54] dark:text-[#7DD3A2]"
                          }`}
                        >
                          {isExpense ? (
                            <ArrowUpRight className="h-4 w-4" />
                          ) : (
                            <ArrowDownLeft className="h-4 w-4" />
                          )}
                        </div>

                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-xs font-black text-[#382317] dark:text-[#FFF3E5]">
                              {tx.title}
                            </h4>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                isExpense
                                  ? "bg-[#B85B48]/15 text-[#B85B48] dark:bg-[#B85B48]/25 dark:text-[#FF9E8A]"
                                  : "bg-[#397A54]/15 text-[#397A54] dark:bg-[#397A54]/25 dark:text-[#7DD3A2]"
                              }`}
                            >
                              {tx.category_name || tx.category}
                            </span>
                            <span className="rounded-full bg-[#FFF0CE] px-2 py-0.5 text-[10px] font-bold text-[#6E4427] dark:bg-[#35231C] dark:text-[#FFDA91] flex items-center gap-1">
                              <Wallet className="h-3 w-3" />
                              <span>{tx.wallet_name || tx.payment_method}</span>
                            </span>
                          </div>

                          <div className="flex items-center gap-2 text-[11px] text-[#8F7968] dark:text-[#C8B5A5] flex-wrap">
                            <span>{formatDateIndo(tx.date)}</span>
                            <span>•</span>
                            <span>Recorded by: <strong className="text-[#382317] dark:text-[#FFF3E5]">{tx.recorded_by || "Owner"}</strong></span>
                            {tx.notes && (
                              <>
                                <span>•</span>
                                <span className="italic opacity-80">"{tx.notes}"</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pl-13 sm:pl-0">
                        <div className="text-right">
                          <span
                            className={`text-sm font-black font-mono ${
                              isExpense
                                ? "text-[#B85B48] dark:text-[#FF9E8A]"
                                : "text-[#397A54] dark:text-[#7DD3A2]"
                            }`}
                          >
                            {isExpense ? `-${formatRupiah(tx.amount)}` : `+${formatRupiah(tx.amount)}`}
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              setTransactionToEdit(tx);
                              setIsTransactionModalOpen(true);
                            }}
                            title="Edit Transaksi"
                            className="p-1.5 rounded-xl text-[#8F7968] hover:text-[#382317] hover:bg-[#FFF0CE] dark:hover:text-[#FFF3E5] dark:hover:bg-[#35231C] transition-colors"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteTransaction(tx)}
                            title="Hapus Catatan"
                            className="p-1.5 rounded-xl text-[#8F7968] hover:text-[#B85B48] hover:bg-[#B85B48]/10 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* FLOATING ACTION BUTTON (FAB) */}
      <button
        onClick={() => {
          setTransactionToEdit(null);
          setIsTransactionModalOpen(true);
        }}
        title="Quick Add Transaction"
        className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-b from-[#FFDA91] to-[#FFAD18] text-[#382317] shadow-honey-glow hover:scale-110 active:scale-95 transition-all text-2xl font-black"
      >
        +
      </button>

      {/* TRANSACTION MODAL */}
      <CashTransactionModal
        isOpen={isTransactionModalOpen}
        onClose={() => {
          setIsTransactionModalOpen(false);
          setTransactionToEdit(null);
        }}
        transactionToEdit={transactionToEdit}
        onSuccess={loadData}
        currentRole={currentRole}
      />

      {/* WALLET / ASSET / LIABILITY MODAL (SCREENSHOT 2) */}
      <WalletModal
        isOpen={isWalletModalOpen}
        onClose={() => {
          setIsWalletModalOpen(false);
          setWalletToEdit(null);
        }}
        walletToEdit={walletToEdit}
        defaultKind={walletModalKind}
        onSuccess={loadData}
      />

      {/* WALLET CATEGORIES MODAL (SCREENSHOT 3) */}
      <WalletCategoriesModal
        isOpen={isCategoriesModalOpen}
        onClose={() => setIsCategoriesModalOpen(false)}
        onUpdate={loadData}
      />
    </div>
  );
}
