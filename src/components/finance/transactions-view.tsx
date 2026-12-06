"use client";

import { useState } from "react";
import {
  Download,
  Search,
  Pencil,
  Trash2,
  ArrowRight,
  SlidersHorizontal,
  ChevronDown,
  ArrowDownLeft,
  ArrowUpRight,
} from "lucide-react";
import {
  financeEntries,
  pnl,
  transactionInvoice,
  walletCategoryLabel,
  type FinanceData,
  type FinanceEntry,
} from "@/lib/finance";
import { FinanceApi } from "@/lib/finance-api";
import { formatDateIndo, formatRupiah } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { SwipeableRow, type SwipeAction } from "@/components/ui/swipeable-row";
import { triggerHaptic } from "@/lib/fluid-motion";
import { Panel, Empty, Kpi, inputClass, secondaryButton } from "./finance-ui";
import { WalletAccounts } from "./wallet-accounts";

export function TransactionsView({
  data,
  month,
  propertyId,
  enabled,
  expenseOnly = false,
  canManageWallets = true,
  onEdit,
  onNavigate,
}: {
  data: FinanceData;
  month: string;
  propertyId: string;
  enabled: boolean;
  expenseOnly?: boolean;
  canManageWallets?: boolean;
  onEdit: (entry: FinanceEntry) => void;
  onNavigate: (tab: string) => void;
}) {
  const [type, setType] = useState<"" | "income" | "expense">(expenseOnly ? "expense" : "");
  const [category, setCategory] = useState("");
  const [walletCategoryFilter, setWalletCategoryFilter] = useState("");
  const [walletFilter, setWalletFilter] = useState("");
  const [search, setSearch] = useState("");
  const [allMonths, setAllMonths] = useState(false);
  const [busy, setBusy] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);

  const filterCount =
    Number(!!category) + Number(!!walletCategoryFilter) + Number(!!walletFilter) + Number(allMonths);
  const entries = financeEntries(data);
  const activeWallets = data.wallets.filter((wallet) => wallet.wallet_kind !== "liability");
  const walletCategories = [...new Set(activeWallets.map(walletCategoryLabel))].sort();
  const walletForEntry = (entry: FinanceEntry) =>
    activeWallets.find((wallet) => wallet.id === entry.wallet_id) ||
    activeWallets.find((wallet) => wallet.name === entry.payment_method);

  const filtered = entries
    .filter((e) => {
      const wallet = walletForEntry(e);
      const matchesWalletCategory =
        !walletCategoryFilter || walletCategoryLabel(wallet) === walletCategoryFilter;
      const matchesWallet =
        !walletFilter || (walletFilter === "unassigned" ? !wallet : wallet?.id === walletFilter);
      return (
        (allMonths || e.date.startsWith(month)) &&
        (!type || e.type === type) &&
        (!category || e.category === category) &&
        matchesWalletCategory &&
        matchesWallet &&
        `${e.title} ${e.category} ${e.notes || ""} ${wallet?.name || e.payment_method || ""} ${walletCategoryLabel(wallet)}`
          .toLowerCase()
          .includes(search.toLowerCase())
      );
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  const totals = pnl(filtered, { start: "0000-01-01", end: "9999-12-31" });
  const categories = [
    ...new Set(entries.filter((e) => !type || e.type === type).map((e) => e.category)),
  ].sort();

  const remove = async (entry: FinanceEntry, skipConfirm = false) => {
    if (!enabled || busy) return;
    if (
      !skipConfirm &&
      !(await notify.confirm({
        title: "Hapus transaksi?",
        message: `${entry.title} · ${formatRupiah(entry.amount)}. Dashboard dan laporan akan dihitung ulang.`,
        confirmText: "Hapus",
        variant: "danger",
      }))
    ) {
      return;
    }
    setBusy(true);
    try {
      if (entry.source === "expense") {
        const row = data.expenses.find((e) => e.id === entry.id);
        if (row) await FinanceApi.deleteExpense(row);
      } else {
        const row = data.transactions.find((t) => t.id === entry.id);
        if (row) await FinanceApi.deleteTransaction(row);
      }
      triggerHaptic([8, 18, 10]);
      notify.success("Transaksi dihapus");
    } catch (e) {
      notify.error("Gagal menghapus", (e as { message?: string }).message);
    } finally {
      setBusy(false);
    }
  };

  const exportRows = async () => {
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        workbook,
        XLSX.utils.json_to_sheet(
          filtered.map((e) => {
            const wallet = walletForEntry(e);
            return {
              Tanggal: e.date,
              Keterangan: e.title,
              Jenis: e.type === "income" ? "Uang Masuk" : "Uang Keluar",
              Kategori: e.category,
              Wallet: wallet?.name || e.payment_method || "Belum dialokasikan",
              "Kategori Wallet": walletCategoryLabel(wallet),
              Kamar: data.rooms.find((r) => r.id === e.room_id)?.room_number || "Bersama",
              Nominal: e.amount,
              Catatan: e.notes || "",
              "Dicatat oleh": e.recorded_by || "",
            };
          })
        ),
        "Transaksi"
      );
      XLSX.writeFile(workbook, `Transaksi-${allMonths ? "semua" : month}.xlsx`);
      triggerHaptic([8, 18, 10]);
    } catch (e) {
      notify.error("Ekspor gagal", (e as { message?: string }).message);
    }
  };

  const entryActions = (entry: FinanceEntry, mobile = false) => {
    const autoInvoice =
      entry.source === "cash" && entry.type === "income"
        ? transactionInvoice(entry, data)
        : undefined;
    const linkedInvoice = entry.source === "payment" || !!autoInvoice;
    return linkedInvoice ? (
      <button onClick={() => onNavigate("billing")} className={secondaryButton}>
        Buka Tagihan <ArrowRight size={14} />
      </button>
    ) : (
      <div className="flex justify-end gap-2">
        <button
          aria-label={`Edit ${entry.title}`}
          disabled={!enabled || busy}
          onClick={() => onEdit(entry)}
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-3 text-xs text-[var(--app-muted)] hover:bg-[var(--app-pill)] hover:text-[#B45D0E] dark:hover:text-[#FFAD18] disabled:opacity-40"
        >
          <Pencil size={14} />
          {mobile && "Edit"}
        </button>
        <button
          aria-label={`Hapus ${entry.title}`}
          disabled={!enabled || busy}
          onClick={() => remove(entry)}
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-3 text-xs text-neutral-400 hover:bg-red-400/10 hover:text-red-300 disabled:opacity-40"
        >
          <Trash2 size={14} />
          {mobile && "Hapus"}
        </button>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi
          label="Uang Masuk"
          value={formatRupiah(totals.revenue)}
          note="Sesuai filter transaksi"
          lime
        />
        <Kpi
          label="Uang Keluar"
          value={formatRupiah(totals.costs)}
          note="Biaya yang sudah dibayarkan"
        />
        <Kpi
          label="Selisih / Laba Bersih"
          value={formatRupiah(totals.profit)}
          note="Uang masuk dikurangi uang keluar"
        />
      </div>

      {canManageWallets && (
        <WalletAccounts data={data} propertyId={propertyId} enabled={enabled} />
      )}

      <Panel
        title="Daftar Transaksi"
        description={`${filtered.length} transaksi · pencatatan dan laporan menggunakan data yang sama`}
        action={
          <button disabled={!filtered.length} onClick={exportRows} className={secondaryButton}>
            <Download size={14} />
            XLSX
          </button>
        }
      >
        <div className="mb-5 space-y-3">
          {/* Exposed 3-Way Gliding Segmented Filter (mobile-apps-nobee pattern) */}
          {!expenseOnly && (
            <SegmentedControl
              ariaLabel="Filter jenis transaksi"
              shape="rounded"
              value={type || "all"}
              onChange={(val) => {
                setType(val === "all" ? "" : val);
                setCategory("");
              }}
              className="sm:max-w-md"
              options={[
                { value: "all", label: "Semua" },
                { value: "income", label: "Uang Masuk" },
                { value: "expense", label: "Uang Keluar" },
              ]}
            />
          )}

          <div className="flex min-w-0 gap-2">
            <label className="relative min-w-0 flex-1">
              <Search size={15} className="absolute left-3.5 top-3.5 text-neutral-500" />
              <input
                aria-label="Cari transaksi"
                placeholder="Cari transaksi..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${inputClass} !pl-10`}
              />
            </label>
            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-controls="transaction-filters"
              onClick={() => {
                triggerHaptic(5);
                setFiltersOpen(!filtersOpen);
              }}
              className={`${secondaryButton} !px-3.5 sm:hidden`}
            >
              <SlidersHorizontal size={16} />
              Filter
              {filterCount > 0 && (
                <span className="rounded-full bg-[#FFAD18] px-1.5 text-[10px] font-black text-[#382317] tabular-nums">
                  {filterCount}
                </span>
              )}
            </button>
          </div>

          <div
            id="transaction-filters"
            className={`${
              filtersOpen ? "grid" : "hidden"
            } gap-3 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface-2)]/60 p-3 sm:flex sm:flex-wrap sm:border-0 sm:bg-transparent sm:p-0`}
          >
            <select
              aria-label="Filter kategori transaksi"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={`${inputClass} sm:!w-44`}
            >
              <option value="">Semua kategori transaksi</option>
              {categories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              aria-label="Filter kategori wallet"
              value={walletCategoryFilter}
              onChange={(e) => setWalletCategoryFilter(e.target.value)}
              className={`${inputClass} sm:!w-40`}
            >
              <option value="">Semua kategori wallet</option>
              {walletCategories.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <select
              aria-label="Filter wallet atau rekening"
              value={walletFilter}
              onChange={(e) => setWalletFilter(e.target.value)}
              className={`${inputClass} sm:!w-48`}
            >
              <option value="">Semua wallet</option>
              {activeWallets.map((wallet) => (
                <option key={wallet.id} value={wallet.id}>
                  {walletCategoryLabel(wallet)} · {wallet.name}
                </option>
              ))}
              <option value="unassigned">Belum dialokasikan</option>
            </select>
            <label className="flex min-h-11 items-center gap-3 text-xs text-[var(--app-muted)]">
              <input
                type="checkbox"
                checked={allMonths}
                onChange={(e) => setAllMonths(e.target.checked)}
                className="h-5 w-5 accent-[#FFAD18]"
              />
              Semua bulan
            </label>
            {filterCount > 0 && (
              <button
                onClick={() => {
                  setCategory("");
                  setWalletCategoryFilter("");
                  setWalletFilter("");
                  setAllMonths(false);
                }}
                className={secondaryButton}
              >
                Reset filter
              </button>
            )}
          </div>
        </div>

        {!filtered.length ? (
          <Empty text="Belum ada transaksi sesuai filter. Gunakan Catat Transaksi untuk mencatat uang masuk atau keluar." />
        ) : (
          <>
            {/* Mobile Grouped Swipe-to-Reveal Feed (mobile-apps-nobee signature) */}
            <div className="space-y-2 sm:hidden">
              <div className="flex items-center justify-between px-1 text-[11px] font-medium text-[var(--app-muted)]">
                <span className="tabular-nums">{filtered.length} entri</span>
                <span>Geser kiri untuk Edit / Hapus</span>
              </div>

              <div className="app-feed-group app-feed-divider">
                {filtered.map((e) => {
                  const rowKey = `${e.source}-${e.id}`;
                  const wallet = walletForEntry(e);
                  const autoInvoice =
                    e.source === "payment" ||
                    (e.source === "cash" &&
                      e.type === "income" &&
                      !!transactionInvoice(e, data));
                  const isExpanded = expandedRowKey === rowKey;
                  const roomNum = data.rooms.find((r) => r.id === e.room_id)?.room_number;

                  const swipeActions: SwipeAction[] = autoInvoice
                    ? [
                        {
                          id: "billing",
                          label: "Tagihan",
                          icon: <ArrowRight className="h-4 w-4" />,
                          tone: "accent",
                          onClick: () => onNavigate("billing"),
                        },
                      ]
                    : [
                        {
                          id: "edit",
                          label: "Edit",
                          icon: <Pencil className="h-4 w-4" />,
                          tone: "neutral",
                          disabled: !enabled || busy,
                          onClick: () => onEdit(e),
                        },
                        {
                          id: "delete",
                          label: "Hapus",
                          confirmLabel: "Yakin?",
                          icon: <Trash2 className="h-4 w-4" />,
                          tone: "danger",
                          disabled: !enabled || busy,
                          onClick: () => void remove(e, true),
                        },
                      ];

                  return (
                    <SwipeableRow
                      key={rowKey}
                      actions={swipeActions}
                      contentClassName="!bg-[var(--app-surface)]"
                    >
                      <article className="p-3.5">
                        <button
                          type="button"
                          data-compact-target="true"
                          aria-expanded={isExpanded}
                          onClick={() => {
                            triggerHaptic(5);
                            setExpandedRowKey(isExpanded ? null : rowKey);
                          }}
                          className="flex w-full items-center gap-3 text-left transition-transform active:scale-[0.99]"
                        >
                          <span
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] ${
                              e.type === "income"
                                ? "bg-[#397A54]/15 text-[#397A54] dark:bg-[#FFAD18]/18 dark:text-[#FFAD18]"
                                : "bg-[#FFF0CE] text-[#B45D0E] dark:bg-[#F98419]/15 dark:text-[#FFDA91]"
                            }`}
                          >
                            {e.type === "income" ? (
                              <ArrowDownLeft className="h-4 w-4" />
                            ) : (
                              <ArrowUpRight className="h-4 w-4" />
                            )}
                          </span>

                          <div className="min-w-0 flex-1">
                            <h4 className="truncate text-sm font-bold text-[var(--app-ink-strong)]">{e.title}</h4>
                            <p className="mt-0.5 truncate text-[11px] font-medium text-[var(--app-muted)]">
                              {e.category} · {wallet?.name || e.payment_method || "Kas"}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 text-right">
                            <div>
                              <p
                                className={`text-sm font-extrabold tabular-nums ${
                                  e.type === "income" ? "text-[#397A54] dark:text-[#FFAD18]" : "text-[var(--app-ink-strong)]"
                                }`}
                              >
                                {e.type === "income" ? "+" : "-"}
                                {formatRupiah(e.amount)}
                              </p>
                              <time className="text-[10px] font-medium text-[var(--app-muted)]">
                                {formatDateIndo(e.date)}
                              </time>
                            </div>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-[var(--app-muted)] transition-transform duration-200 ${
                                isExpanded ? "rotate-180" : ""
                              }`}
                            />
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="mt-3 space-y-3 border-t border-[var(--app-border)] pt-3 animate-in fade-in slide-in-from-top-1 duration-150">
                            <dl className="space-y-1.5 text-xs">
                              <div className="flex justify-between gap-3">
                                <dt className="text-[var(--app-muted)]">Kategori</dt>
                                <dd className="text-right font-medium text-[var(--app-ink-strong)]">
                                  {e.category}
                                </dd>
                              </div>
                              <div className="flex justify-between gap-3">
                                <dt className="text-[var(--app-muted)]">Wallet</dt>
                                <dd className="text-right font-medium text-[var(--app-ink-strong)]">
                                  {wallet?.name || e.payment_method || "Belum dialokasikan"} ·{" "}
                                  {walletCategoryLabel(wallet)}
                                </dd>
                              </div>
                              <div className="flex justify-between gap-3">
                                <dt className="text-[var(--app-muted)]">Kamar</dt>
                                <dd className="font-medium text-[var(--app-ink-strong)]">
                                  {roomNum ? `Kamar ${roomNum}` : "Bersama"}
                                </dd>
                              </div>
                              {e.notes && (
                                <div className="flex justify-between gap-3">
                                  <dt className="text-[var(--app-muted)]">Catatan</dt>
                                  <dd className="text-right text-[var(--app-ink)]">{e.notes}</dd>
                                </div>
                              )}
                            </dl>
                            {autoInvoice && (
                              <p className="text-[11px] text-[var(--app-muted)]">
                                Penerimaan invoice · terhubung ke menu Tagihan
                              </p>
                            )}
                            <div className="flex justify-end border-t border-[var(--app-border)] pt-2">
                              {entryActions(e, true)}
                            </div>
                          </div>
                        )}
                      </article>
                    </SwipeableRow>
                  );
                })}
              </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="finance-table">
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Transaksi / Kategori</th>
                    <th>Rekening</th>
                    <th>Kamar</th>
                    <th>Jenis</th>
                    <th className="!text-right">Nominal</th>
                    <th className="!text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((e) => {
                    const autoInvoice =
                      e.source === "payment" ||
                      (e.source === "cash" &&
                        e.type === "income" &&
                        !!transactionInvoice(e, data));
                    const wallet = walletForEntry(e);
                    return (
                      <tr key={`${e.source}-${e.id}`}>
                        <td className="whitespace-nowrap">{formatDateIndo(e.date)}</td>
                        <td className="min-w-48">
                          <span className="font-medium text-[var(--app-ink-strong)]">{e.title}</span>
                          <p className="mt-1 text-[11px] text-[var(--app-muted)]">
                            {e.category}
                            {autoInvoice ? " · Dari invoice" : ""}
                          </p>
                        </td>
                        <td className="whitespace-nowrap">
                          <span>{wallet?.name || e.payment_method || "Belum dialokasikan"}</span>
                          <p className="mt-1 text-[10px] text-[var(--app-muted)]">
                            {walletCategoryLabel(wallet)}
                          </p>
                        </td>
                        <td>
                          {data.rooms.find((r) => r.id === e.room_id)?.room_number || "Bersama"}
                        </td>
                        <td>
                          <span
                            className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-semibold ${
                              e.type === "income"
                                ? "bg-[#397A54]/15 text-[#397A54] dark:bg-[#FFAD18]/18 dark:text-[#FFAD18]"
                                : "bg-[#FFF0CE] text-[#B45D0E] dark:bg-[#F98419]/15 dark:text-[#FFDA91]"
                            }`}
                          >
                            {e.type === "income" ? "Uang Masuk" : "Uang Keluar"}
                          </span>
                        </td>
                        <td className="!text-right whitespace-nowrap font-semibold tabular-nums text-[var(--app-ink-strong)]">
                          {formatRupiah(e.amount)}
                        </td>
                        <td>{entryActions(e)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
        <p className="mt-4 text-[11px] leading-relaxed text-neutral-500">
          Catat setiap transaksi sekali. Data kas dan pengeluaran lama tampil di sini, lalu langsung
          diperhitungkan di dashboard owner, laba-rugi, budget, dan laporan.
        </p>
      </Panel>
    </div>
  );
}
