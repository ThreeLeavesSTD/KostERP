"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Activity, RefreshCw, ArrowUpRight, CircleAlert, Plus } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { FinancePropertyPicker, useFinanceWorkspace } from "@/lib/finance-workspace-context";
import { hasPermission } from "@/lib/permissions";
import { FINANCE_PAGES, type FinanceWorkspacePage } from "@/types/finance";
import { financeEntries, localDate, monthRange, type DateRange, type FinanceEntry } from "@/lib/finance";
import { useFinanceData } from "./use-finance-data";
import { MonthPicker, RangePicker, secondaryButton, primaryButton } from "./finance-ui";

const FinancePanelFallback = () => (
  <div className="h-64 rounded-[22px] border border-[var(--app-border)] bg-[var(--app-surface-2)]/60" aria-busy="true" />
);

const FinanceDashboard = dynamic(
  () => import("./finance-dashboard").then((m) => m.FinanceDashboard),
  { loading: FinancePanelFallback }
);
const TransactionsView = dynamic(
  () => import("./transactions-view").then((m) => m.TransactionsView),
  { loading: FinancePanelFallback }
);
const TransactionForm = dynamic(
  () => import("./transaction-form").then((m) => m.TransactionForm),
  { ssr: false }
);
const PnlView = dynamic(
  () => import("./pnl-view").then((m) => m.PnlView),
  { loading: FinancePanelFallback }
);
const UnitEconomicsView = dynamic(
  () => import("./unit-economics-view").then((m) => m.UnitEconomicsView),
  { loading: FinancePanelFallback }
);
const BudgetView = dynamic(
  () => import("./budget-view").then((m) => m.BudgetView),
  { loading: FinancePanelFallback }
);
const ReportsView = dynamic(
  () => import("./reports-view").then((m) => m.ReportsView),
  { loading: FinancePanelFallback }
);

const pageTitles: Record<FinanceWorkspacePage, { title: string; description: string }> = {
  finance: { title: "Keuangan", description: "Pencatatan, saldo kas, dan laporan dalam satu tempat." },
  cashflow: { title: "Transaksi Keuangan", description: "Satu daftar untuk uang masuk dan uang keluar. Langsung terhubung ke dashboard owner." },
  expenses: { title: "Transaksi Pengeluaran", description: "Uang keluar dari pencatatan keuangan yang sama." },
  pnl: { title: "Laporan Laba-Rugi", description: "Pendapatan, beban, dan profit dalam format yang jelas." },
  "unit-ekonomi": { title: "Ekonomi per Kamar", description: "Lihat kontribusi tiap kamar terhadap profit properti." },
  budget: { title: "Proyeksi & Budgeting", description: "Rencanakan biaya dan simulasikan tiga bulan ke depan." },
  reports: { title: "Finance Reports", description: "Ringkasan keuangan yang siap dianalisis dan dibagikan." },
};
export function FinanceWorkspace({ page, onNavigate }: { page: FinanceWorkspacePage; onNavigate: (tab: string) => void }) {
  const { profile, role } = useAuth();
  const { activeProperty: property, activePropertyId: propertyId } = useFinanceWorkspace();
  const { data, loading, local, error, refresh } = useFinanceData(propertyId);
  const [month, setMonth] = useState(() => localDate().slice(0, 7));
  const [mode, setMode] = useState("month");
  const [transactionOpen, setTransactionOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceEntry | undefined>();
  const [range, setRange] = useState<DateRange>(() => monthRange(localDate().slice(0, 7)));
  useEffect(() => { if (mode !== "custom") setRange(mode === "ytd" ? { start: `${month.slice(0, 4)}-01-01`, end: monthRange(month).end > localDate() && month.slice(0, 4) === localDate().slice(0, 4) ? localDate() : monthRange(month).end } : monthRange(month)); }, [month, mode]);
  const entries = useMemo(() => financeEntries(data), [data]);
  const unitRange = { start: `${month.slice(0, 4)}-01-01`, end: monthRange(month).end > localDate() && month.slice(0, 4) === localDate().slice(0, 4) ? localDate() : monthRange(month).end };
  const enabled = !loading && !error && local !== null && !!propertyId;
  const canRecordIncome = hasPermission(profile?.role || role, "cashflow", profile?.permissions);
  const canRecordExpense = canRecordIncome || hasPermission(profile?.role || role, "expenses", profile?.permissions);
  const tabs = FINANCE_PAGES.filter(p => hasPermission(profile?.role || role, p.id, profile?.permissions));
  const transactionTab = canRecordIncome ? "cashflow" : "expenses";
  const navigation = [...tabs, ...(!canRecordIncome && canRecordExpense ? [{ id: "expenses", label: "Transaksi" }] : []), ...(hasPermission(profile?.role || role, "owner-audit", profile?.permissions) ? [{ id: "owner-audit", label: "Audit" }] : [])];
  const activePage = page === "expenses" && canRecordIncome ? transactionTab : page;
  const showRange = page === "pnl" || page === "reports";
  return <div className="finance-workspace space-y-6 text-[var(--app-ink-strong)]">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="app-section-eyebrow mb-2.5 flex items-center gap-2 text-[#B45D0E] dark:text-[#FFAD18]">
          <Activity size={13} />BEEKOST / FINANCE
        </div>
        <h2 className="app-page-title">{pageTitles[page].title}</h2>
        <p className="app-page-subtitle mt-1.5">{pageTitles[page].description}</p>
      </div>
      <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto"><FinancePropertyPicker className="w-full sm:w-auto" /><MonthPicker month={month} onChange={setMonth} /><button aria-label="Segarkan data finance" onClick={() => refresh()} disabled={loading} className={`${secondaryButton} !px-3`}><RefreshCw size={14} className={loading ? "animate-spin" : ""} /></button>{canRecordExpense && <button disabled={!enabled} onClick={() => { setEditing(undefined); setTransactionOpen(true); }} className={`${primaryButton} w-full sm:w-auto`}><Plus size={16} />Catat Transaksi</button>}</div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--app-border)] pb-3">
      <nav aria-label="Halaman finance" className="flex w-full max-w-full gap-1.5 overflow-x-auto pb-1 hide-scrollbar sm:w-auto">
        {navigation.map(p => (
          <button
            key={p.id}
            type="button"
            data-compact-target="true"
            onClick={() => onNavigate(p.id)}
            className={`whitespace-nowrap rounded-full px-3.5 py-2 text-xs font-bold transition active:scale-95 ${
              activePage === p.id
                ? "bg-gradient-to-b from-[#FFDA91] to-[#FFAD18] text-[#382317] shadow-xs"
                : "border border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-muted)] hover:bg-[var(--app-pill)] hover:text-[var(--app-ink-strong)]"
            }`}
          >
            {p.label}
          </button>
        ))}
      </nav>
      <span className="flex items-center gap-1.5 text-[10px] text-[var(--app-muted)]"><span className={`h-1.5 w-1.5 rounded-full ${error ? "bg-[#F98419]" : "bg-[#397A54]"}`} />{loading ? "Memuat data..." : error ? "Sinkronisasi gagal" : local ? "Mode lokal · tersimpan di browser" : "Terhubung ke Supabase"}</span>
    </div>
    {error && <div role="alert" className="flex items-start gap-3 rounded-xl border border-[#F98419]/30 bg-[#FFF0CE] dark:bg-[#F98419]/10 p-4 text-xs text-[#8C5116] dark:text-[#FFDA91]"><CircleAlert size={16} className="shrink-0" /><div><p>Data cache ditampilkan. Penulisan dinonaktifkan sampai sinkronisasi berhasil.</p><p className="mt-1 opacity-75">{error}</p></div><button onClick={() => refresh()} className="ml-auto shrink-0 font-bold underline">Coba lagi</button></div>}
    {showRange && <RangePicker month={month} mode={mode} range={range} onMode={setMode} onRange={setRange} />}
    {page === "finance" && <FinanceDashboard data={data} entries={entries} month={month} onNavigate={onNavigate} />}
    {(page === "cashflow" || page === "expenses") && <TransactionsView key={page} data={data} month={month} propertyId={propertyId} enabled={enabled && canRecordExpense} expenseOnly={page === "expenses" || !canRecordIncome} canManageWallets={canRecordIncome} onEdit={entry => { setEditing(entry); setTransactionOpen(true); }} onNavigate={onNavigate} />}
    {page === "pnl" && <PnlView entries={entries} range={range} propertyName={property?.name || "Properti Kost"} />}
    {page === "unit-ekonomi" && <UnitEconomicsView data={data} entries={entries} range={unitRange} propertyId={propertyId} enabled={enabled} />}
    {page === "budget" && <BudgetView data={data} entries={entries} month={month} propertyId={propertyId} enabled={enabled} />}
    {page === "reports" && <ReportsView data={data} entries={entries} range={range} propertyName={property?.name || "Properti Kost"} />}
    {transactionOpen && <TransactionForm key={editing ? `${editing.source}-${editing.id}` : "new"} data={data} propertyId={propertyId} recordedBy={profile?.full_name || "Admin"} entry={editing} enabled={enabled && canRecordExpense} allowIncome={canRecordIncome} initialType={page === "expenses" ? "expense" : "income"} onClose={() => setTransactionOpen(false)} onNavigate={onNavigate} />}
    <div className="flex items-center justify-between border-t border-[var(--app-border)] pt-4 text-[10px] text-[var(--app-muted)]"><span>{property?.name || "Properti BeeKost"} · BeeKost Finance</span><span className="flex items-center gap-1">IDR <ArrowUpRight size={11} /></span></div>
  </div>;
}
