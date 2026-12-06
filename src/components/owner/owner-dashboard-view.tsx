"use client";

import React, { useState } from "react";
import {
  TrendingUp,
  TrendingDown,
  Users,
  AlertCircle,
  Zap,
  Building2,
  DollarSign,
  Download,
  Calendar,
  CreditCard,
  DoorClosed,
  ArrowUpRight,
  ArrowDownRight,
  ShieldCheck,
  Sparkles,
  Search,
  ArrowRight,
  CheckCircle2,
  Lightbulb,
  Layers,
  Activity,
  Wallet,
  Percent,
  Clock,
  Phone,
  HelpCircle,
  SlidersHorizontal,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { financeLanding } from "@/lib/permissions";
import { financeEntries, financeKpis, localDate, monthLabel, ownerCashflow, receivables } from "@/lib/finance";
import { useFinanceData } from "@/components/finance/use-finance-data";
import { FinancePropertyPicker, useFinanceWorkspace } from "@/lib/finance-workspace-context";
import { formatRupiah, formatDateIndo } from "@/lib/utils";
import { StatCard } from "@/components/ui/stat-card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { CommandPopover } from "@/components/ui/command-popover";
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from "recharts";

interface OwnerDashboardViewProps {
  onNavigateTab?: (tab: string, initialPrompt?: string) => void;
}

export function OwnerDashboardView({ onNavigateTab }: OwnerDashboardViewProps) {
  const { profile, role } = useAuth();
  const { activeProperty, activePropertyId: propertyId } = useFinanceWorkspace();
  const financeTab = financeLanding(profile?.role || role, profile?.permissions);
  const propertyInfo = activeProperty || { name: "Properti Kost", address: "", city: "" };
  const { data, loading, local, error, refresh } = useFinanceData(propertyId);
  const { rooms, leases, invoices } = data;
  const electricityTransactions = data.electricity || [];
  const entries = financeEntries(data);
  const currentMonthKey = localDate().slice(0, 7);
  const currentKpis = financeKpis(data, entries, currentMonthKey);
  const currentMonthData = { income: currentKpis.revenue, expense: currentKpis.costs, count: currentKpis.rows.length };
  const ar = receivables(invoices);
  const occupiedRooms = rooms.filter(r => r.status === "occupied").length;
  const metrics = {
    totalRooms: rooms.length, occupiedRooms,
    availableRooms: rooms.filter(r => r.status === "available").length,
    maintenanceRooms: rooms.filter(r => r.status === "maintenance").length,
    occupancyRate: rooms.length ? Math.round(occupiedRooms / rooms.length * 100) : 0,
    currentMonthRevenue: currentKpis.revenue,
    targetMonthlyRevenue: rooms.reduce((t, r) => t + Number(r.base_price || 0), 0),
    totalUnpaidAmount: ar.total,
    unpaidInvoicesCount: invoices.filter(i => receivables([i]).total > 0).length,
    recentPayments: entries.filter(e => e.type === "income" && e.date.slice(0, 10) <= localDate()).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5).map(e => {
      const room = rooms.find(r => r.id === e.room_id);
      return { id: e.id, invoice_number: e.title, room_number: room?.room_number || "Bersama", tenant_name: room?.current_tenant?.full_name || e.category, amount: e.amount, payment_method: data.wallets.find(w => w.id === e.wallet_id)?.name || e.payment_method || "—", paid_at: e.date };
    }),
  };
  const [cashflowTimeframe, setCashflowTimeframe] = useState<"6m" | "1y" | "30d">("6m");
  const [tenantMetricView, setTenantMetricView] = useState<"occupancy" | "types">("occupancy");
  const monthlyCashflowData = ownerCashflow(data, "6m");
  const displayedCashflowData = ownerCashflow(data, cashflowTimeframe);
  const totalPeriodIncome = displayedCashflowData.reduce((s, d) => s + d.Pemasukan, 0);
  const totalPeriodExpense = displayedCashflowData.reduce((s, d) => s + d.Pengeluaran, 0);
  const totalPeriodNet = totalPeriodIncome - totalPeriodExpense;
  const netMarginPercent = totalPeriodIncome > 0 ? Math.round(totalPeriodNet / totalPeriodIncome * 1000) / 10 : null;
  // 2. Data Okupansi & Penghuni (Donut & Room Types Distribution)
  const occupancyChartData = [
    { name: "Terisi (Aktif)", value: metrics.occupiedRooms, color: "#3A2419" },
    { name: "Siap Huni (Tersedia)", value: metrics.availableRooms, color: "#FFAD18" },
    { name: "Perbaikan (Maintenance)", value: metrics.maintenanceRooms, color: "#F98419" },
  ];

  // Room Types Distribution Breakdown
  const roomTypesMap = rooms.reduce((acc, r) => {
    const type = r.room_type || "Standard AC";
    if (!acc[type]) {
      acc[type] = { total: 0, occupied: 0, revenue: 0 };
    }
    acc[type].total += 1;
    if (r.status === "occupied") {
      acc[type].occupied += 1;
      acc[type].revenue += r.base_price || 0;
    }
    return acc;
  }, {} as Record<string, { total: number; occupied: number; revenue: number }>);

  const roomTypesList = Object.entries(roomTypesMap).map(([type, stats]) => ({
    name: type,
    total: stats.total,
    occupied: stats.occupied,
    rate: stats.total > 0 ? Math.round((stats.occupied / stats.total) * 100) : 0,
    revenue: stats.revenue,
  }));

  // Expiring Leases Watchlist (< 30 days or active)
  const activeLeases = leases.filter((l) => l.status === "active");

  const handleExportExcel = async () => {
    const XLSX = await import("xlsx");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ Periode: currentMonthKey, "Uang Masuk (Kas)": currentKpis.revenue, "Uang Keluar (Kas)": currentKpis.costs, "Laba Bersih (Basis Kas)": currentKpis.profit, "Saldo Kas": currentKpis.cash }]), "Ringkasan Keuangan");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(entries.map(e => ({ Tanggal: e.date, Keterangan: e.title, Jenis: e.type === "income" ? "Uang Masuk" : "Uang Keluar", Kategori: e.category, Nominal: e.amount, Rekening: data.wallets.find(w => w.id === e.wallet_id)?.name || e.payment_method || "Belum dialokasikan" }))), "Transaksi Keuangan");

    // Sheet 1: Invoices
    const invoiceRows = invoices.map((i) => ({
      "No. Invoice": i.invoice_number,
      "Nomor Kamar": i.room_number,
      "Nama Penghuni": i.tenant_name,
      "No. WhatsApp": i.tenant_phone,
      "Periode Sewa": i.billing_period,
      "Biaya Sewa Pokok": i.subtotal_rent,
      "Biaya Tambahan / Token": i.additional_fees,
      "Total Tagihan": i.total_amount,
      "Jatuh Tempo": i.due_date,
      Status: i.status.toUpperCase(),
    }));
    const wsInvoices = XLSX.utils.json_to_sheet(invoiceRows);
    XLSX.utils.book_append_sheet(wb, wsInvoices, "Laporan Invoice");

    // Sheet 2: Token Listrik
    const electricity = electricityTransactions;
    const tokenRows = electricity.map((e) => ({
      "Tanggal Input": e.created_at,
      "Nomor Kamar": e.room_number,
      "Nama Penghuni": e.tenant_name,
      "Kode Token (20 Digit)": e.token_code,
      Nominal: e.nominal_amount,
      "Harga Beli": e.cost_price,
      "Harga Jual": e.selling_price,
      "Laba Bersih": e.profit_margin,
      "Status Bayar": e.payment_status,
    }));
    const wsTokens = XLSX.utils.json_to_sheet(tokenRows);
    XLSX.utils.book_append_sheet(wb, wsTokens, "Laporan Token Listrik");

    // Sheet 3: Kamar
    const roomRows = rooms.map((r) => ({
      "Nomor Kamar": r.room_number,
      Lantai: r.floor,
      Tipe: r.room_type,
      "Tarif Sewa": r.base_price,
      Status: r.status.toUpperCase(),
      "Penghuni Saat Ini": r.current_tenant?.full_name || "-",
    }));
    const wsRooms = XLSX.utils.json_to_sheet(roomRows);
    XLSX.utils.book_append_sheet(wb, wsRooms, "Inventaris Kamar");

    XLSX.writeFile(wb, `Laporan_Kost_ERP_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="space-y-6 sm:space-y-7">
      {/* Top Header & Export Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="app-page-title">
              Executive Dashboard &amp; Financial Analytics
            </h2>
            <Badge variant="honey">Live Tracking</Badge>
          </div>
          <p className="app-page-subtitle mt-1.5">
            Pantau uang masuk, uang keluar, tagihan, dan okupansi penghuni dari satu dashboard BeeKost.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FinancePropertyPicker className="w-full sm:w-auto" />
          <div className="flex w-full items-center gap-2 sm:w-auto">
            {financeTab && (
              <Button
                onClick={() => onNavigateTab?.(financeTab)}
                variant="honey"
                className="flex-1 sm:flex-none gap-2 text-xs font-bold shadow-honey-glow"
              >
                <Wallet className="h-4 w-4" />
                <span>Buka Keuangan</span>
              </Button>
            )}
            <Button
              onClick={handleExportExcel}
              variant="outline"
              className="hidden sm:inline-flex gap-2 shadow-spatial font-bold text-xs"
            >
              <Download className="h-4 w-4" />
              <span>Ekspor .XLSX</span>
            </Button>
            <Button
              onClick={() => onNavigateTab && onNavigateTab("billing")}
              variant="default"
              className="hidden sm:inline-flex gap-2 shadow-spatial font-bold text-xs"
            >
              <Wallet className="h-4 w-4 text-[#FFAD18] dark:text-[#382317]" />
              <span>Kelola Tagihan</span>
            </Button>

            {/* Mobile Anchored Overflow Command Menu (•••) */}
            <div className="sm:hidden">
              <CommandPopover
                triggerLabel="Aksi dashboard lainnya"
                items={[
                  {
                    id: "billing",
                    title: "Kelola Tagihan",
                    subtitle: "Verifikasi pembayaran & kirim WA",
                    icon: <Wallet className="h-4 w-4" />,
                    tone: "accent",
                    onSelect: () => onNavigateTab && onNavigateTab("billing"),
                  },
                  {
                    id: "export",
                    title: "Ekspor Laporan .XLSX",
                    subtitle: "Unduh rekap tagihan, listrik & kamar",
                    icon: <Download className="h-4 w-4" />,
                    onSelect: handleExportExcel,
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </div>

      {error && <div role="alert" className="rounded-xl border border-orange-400/20 bg-orange-400/10 p-4 text-xs text-orange-600 dark:text-orange-200">Sinkronisasi finance gagal. Angka dari cache ditampilkan. {error} <button onClick={() => refresh()} className="ml-2 font-semibold underline">Coba lagi</button></div>}
      <p className="text-xs text-neutral-500 dark:text-neutral-400">{loading ? "Memuat keuangan..." : local ? "Mode lokal · tersimpan di browser" : "Terhubung ke Supabase"} · Basis kas: uang masuk dihitung saat diterima, uang keluar saat dibayar. Angka memakai pencatatan yang sama dengan menu Keuangan.</p>

      {/* Flagship NoBee Hero Showcase Bento Card */}
      <div className="relative overflow-hidden rounded-[26px] sm:rounded-[28px] border border-[#E2AA44] bg-[linear-gradient(122deg,#FFEBC1_0%,#FFD582_56%,#FFB244_100%)] p-5 sm:p-8 text-[#382317] shadow-[0_14px_32px_rgba(145,86,16,0.12)] flex flex-col justify-between min-h-[250px] sm:min-h-[310px] dark:border-[#513C30] dark:bg-[linear-gradient(135deg,#2B1B14_0%,#3A2419_58%,#211510_100%)] dark:text-[#FFF3E5] dark:shadow-[0_20px_44px_rgba(10,5,2,0.45)]">
        {/* Static subtle top-right honey ambient radial glow */}
        <div
          aria-hidden="true"
          className="absolute -top-24 -right-24 w-80 h-80 rounded-full pointer-events-none"
          style={{
            background: "radial-gradient(circle, rgba(255, 253, 248, 0.55) 0%, transparent 70%)",
          }}
        />

        {/* Hero Top Row with 1 Primary 3D NoBee Mascot */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 text-xs font-bold text-[#754A17] rounded-full border border-[#E6C68A] bg-[#FFFDF8]/85 dark:border-[#513C30] dark:bg-[#251915]/90 dark:text-[#FFDA91]">
                Bulan Berjalan · {monthLabel(currentMonthKey)}
              </span>
              <span className="text-xs font-bold text-[#7A5438] dark:text-[#C8B5A5]">
                BeeKost Analytics
              </span>
            </div>

            <div className="my-4">
              <h1 className="app-display-title text-[clamp(1.65rem,1.2rem+1.8vw,2.35rem)] font-extrabold text-[#382317] dark:text-[#FFF8F0]">
                {propertyInfo.name}
              </h1>
              <p className="text-sm font-medium leading-[1.5] text-[#6E533E] dark:text-[#C8B5A5] mt-1.5 max-w-xl">
                Operasional Properti{propertyInfo.city ? ` · ${propertyInfo.city}` : propertyInfo.address ? ` · ${propertyInfo.address.split(",")[0]}` : ""} · {metrics.totalRooms} Unit Kamar Total · Smart WA Webhook
              </p>
            </div>
          </div>

          <img
            src="/mascots/beekost-dashboard.webp"
            alt=""
            aria-hidden="true"
            className="animate-bee-float h-24 w-24 sm:h-32 sm:w-32 shrink-0 object-contain drop-shadow-[0_12px_20px_rgba(145,86,16,0.22)]"
          />
        </div>

        {/* High-Contrast Metric Pods (2+1 Bento on Mobile, 3-col on Desktop) */}
        <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5 my-2">
          {/* Metric 1: Okupansi */}
          <div className="rounded-2xl p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3.5 transition-[transform,border-color] duration-200 ease-out active:scale-[0.985] border border-[#E6C68A] bg-[#FFFDF8]/88 hover:border-[#F98419] dark:border-[#513C30] dark:bg-[#251915]/90 dark:hover:border-[#FFAD18]">
            <div className="flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFAD18] text-[#382317] shadow-xs">
              <Building2 className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[0.65rem] sm:text-[0.6875rem] font-bold uppercase tracking-[0.04em] sm:tracking-[0.06em] text-[#8F7968] dark:text-[#C8B5A5]">
                Tingkat Okupansi
              </p>
              <p className="font-display text-lg sm:text-xl font-extrabold tracking-[-0.02em] text-[#382317] dark:text-[#FFF8F0] leading-tight tabular-nums">
                {metrics.occupancyRate}%{" "}
                <span className="mt-0.5 block sm:mt-0 sm:inline font-sans text-[0.6875rem] sm:text-xs font-semibold tracking-normal text-[#8F7968] dark:text-[#C8B5A5]">
                  ({metrics.occupiedRooms}/{metrics.totalRooms} Unit)
                </span>
              </p>
            </div>
          </div>

          {/* Metric 2: Revenue */}
          <div className="col-span-2 sm:col-span-1 order-first sm:order-none rounded-2xl p-3.5 sm:p-4 flex items-center gap-3 sm:gap-3.5 transition-[transform,border-color] duration-200 ease-out active:scale-[0.985] border border-[#E6C68A] bg-[#FFFDF8]/88 hover:border-[#F98419] dark:border-[#513C30] dark:bg-[#251915]/90 dark:hover:border-[#FFAD18]">
            <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-[#FFF0CE] text-[#B45D0E] border border-[#E6B85C] shadow-xs dark:bg-[#FFAD18]/20 dark:text-[#FFDA91] dark:border-[#FFAD18]/40">
              <DollarSign className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[0.6875rem] font-bold uppercase tracking-[0.06em] text-[#8F7968] dark:text-[#C8B5A5]">
                Uang Masuk (Kas)
              </p>
              <p className="font-display text-xl font-extrabold tracking-[-0.02em] text-[#382317] dark:text-[#FFF8F0] leading-tight tabular-nums">
                {formatRupiah(metrics.currentMonthRevenue)}
              </p>
            </div>
          </div>

          {/* Metric 3: Total Tunggakan */}
          <button
            type="button"
            onClick={() => onNavigateTab && onNavigateTab("billing")}
            className="text-left rounded-2xl p-3 sm:p-4 flex items-center gap-2.5 sm:gap-3.5 transition-[transform,border-color] duration-200 ease-out active:scale-[0.985] cursor-pointer border border-[#E6C68A] bg-[#FFFDF8]/88 hover:border-[#B85B48] dark:border-[#513C30] dark:bg-[#251915]/90"
          >
            <div className="flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-[#B85B48]/15 text-[#B85B48] shadow-xs border border-[#B85B48]/30 dark:text-[#FFB4A3]">
              <AlertCircle className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[0.65rem] sm:text-[0.6875rem] font-bold uppercase tracking-[0.04em] sm:tracking-[0.06em] text-[#8F7968] dark:text-[#C8B5A5]">
                Tunggakan Sewa
              </p>
              <p className="font-display text-lg sm:text-xl font-extrabold tracking-[-0.02em] text-[#B85B48] dark:text-[#FFB4A3] leading-tight tabular-nums">
                {formatRupiah(metrics.totalUnpaidAmount)}
              </p>
            </div>
          </button>
        </div>

        {/* Bottom Card Footer */}
        <div className="relative z-10 mt-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pt-3 border-t border-[#382317]/10 dark:border-[#513C30]">
          <div className="flex items-center gap-2">
            <div className="flex items-center -space-x-1.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FFAD18] text-[10px] font-bold text-[#382317] ring-2 ring-[#FFF8ED] dark:ring-[#2B1B14]">
                {metrics.availableRooms}
              </span>
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3A2419] text-[10px] font-bold text-[#FFF8ED] ring-2 ring-[#FFF8ED] dark:bg-[#FFF3E5] dark:text-[#382317] dark:ring-[#2B1B14]">
                {metrics.occupiedRooms}
              </span>
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F98419] text-[10px] font-bold text-[#FFFDF8] ring-2 ring-[#FFF8ED] dark:ring-[#2B1B14]">
                {metrics.maintenanceRooms}
              </span>
            </div>
            <span className="text-xs font-semibold text-[#5C4535] dark:text-[#C8B5A5]">
              {metrics.availableRooms} Kamar Siap Huni · Status Terhubung
            </span>
          </div>

          <Button
            variant="honey"
            onClick={() => onNavigateTab && onNavigateTab("rooms")}
            className="gap-2 shadow-honey-glow font-black text-xs hover:scale-105 transition-transform"
          >
            <span>Inventaris Kamar</span>
            <ArrowUpRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* 4 Core High-Level KPI Stat Cards with Staggered Cascading Entrance */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Saldo kas properti */}
        <div className="min-w-0">
          <StatCard
            title="Saldo Kas"
            value={formatRupiah(currentKpis.cash)}
            subtitle="Saldo awal + seluruh mutasi hingga hari ini"
            icon={Wallet}
            variant="blue"
            trend={{
              value: `${data.wallets.filter(w => w.wallet_kind !== "liability").length} Rekening Kas`,
              isPositive: currentKpis.cash >= 0,
            }}
          />
        </div>

        {/* Realisasi Kas Masuk (Revenue) */}
        <div className="min-w-0">
          <StatCard
            title="Uang Masuk (Kas)"
            value={formatRupiah(currentMonthData.income)}
            subtitle={`Target: ${formatRupiah(metrics.targetMonthlyRevenue)}`}
            icon={DollarSign}
            variant="emerald"
            trend={{
              value: `${Math.round(
                (currentMonthData.income / (metrics.targetMonthlyRevenue || 1)) * 100
              )}% Target Tercapai`,
              isPositive: currentMonthData.income > 0,
            }}
          />
        </div>

        {/* Biaya yang sudah dibayarkan */}
        <div className="min-w-0">
          <StatCard
            title="Uang Keluar (Kas)"
            value={formatRupiah(currentMonthData.expense)}
            subtitle={`Biaya dibayarkan · ${monthLabel(currentMonthKey)}`}
            icon={ArrowDownRight}
            variant="amber"
            trend={{
              value: "Termasuk seluruh pengeluaran lama",
              isPositive: false,
            }}
          />
        </div>

        {/* Laba bersih bulan berjalan */}
        <div className="min-w-0">
          <StatCard
            title="Laba Bersih"
            value={formatRupiah(currentKpis.profit)}
            subtitle="Uang masuk dikurangi biaya bulan berjalan"
            icon={TrendingUp}
            variant="rose"
            trend={{
              value: currentKpis.margin === null ? "Margin belum tersedia" : `Margin ${currentKpis.margin.toFixed(1)}%`,
              isPositive: currentKpis.profit >= 0,
            }}
          />
        </div>
      </div>

      {/* SECTION 1: DIAGRAM GARIS PEMASUKAN DAN PENGELUARAN (CASHFLOW TREND TRACKER) */}
      <div className="rounded-3xl border border-[#EADBC8] bg-[#FFFDF8] p-4 sm:p-7 shadow-spatial dark:bg-[#251915] dark:border-[#513C30]">
        {/* Chart Header & Controls */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[#EADBC8]/70 pb-5 dark:border-[#513C30]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-black tracking-tight text-[#382317] dark:text-[#FFF8F0]">
                Diagram Arus Kas: Pemasukan vs Pengeluaran
              </h3>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                  netMarginPercent !== null && netMarginPercent >= 0
                    ? "bg-[#FFF0CE] border border-[#E6B85C] text-[#382317] dark:bg-[#FFAD18] dark:text-[#382317]"
                    : "bg-[#B85B48] text-white"
                }`}
              >
                Net Margin {netMarginPercent === null ? "—" : `${netMarginPercent}%`}
              </span>
            </div>
            <p className="text-xs font-medium text-[#8F7968] dark:text-[#C8B5A5] mt-0.5">
              Seluruh pendapatan diterima, biaya dibayarkan, dan laba bersih pada periode yang dipilih.
            </p>
          </div>

          {/* Timeframe Gliding Segmented Control (mobile-apps-nobee) */}
          <SegmentedControl
            ariaLabel="Rentang waktu diagram arus kas"
            value={cashflowTimeframe}
            onChange={(val) => setCashflowTimeframe(val)}
            className="shrink-0 sm:w-[270px]"
            options={[
              { value: "6m", label: "6 Bulan" },
              { value: "1y", label: "1 Tahun" },
              { value: "30d", label: "30 Hari" },
            ]}
          />
        </div>

        {/* Metric Ticker Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 my-5">
          <div className="rounded-2xl bg-[#FFF8ED] p-4 border border-[#EADBC8] dark:bg-[#35231C]/75 dark:border-[#513C30]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#8F7968] dark:text-[#C8B5A5]">
                Total Pemasukan (Gross)
              </span>
              <span className="flex items-center text-[10px] font-bold text-[#397A54] bg-[#397A54]/12 px-2 py-0.5 rounded-full dark:text-[#7CE0A3]">
                <ArrowUpRight className="h-3 w-3 mr-0.5" /> Penerimaan
              </span>
            </div>
            <p className="text-xl font-black text-[#382317] dark:text-[#FFF8F0] mt-1 tabular-nums">
              {formatRupiah(totalPeriodIncome)}
            </p>
            <p className="text-[10px] text-[#8F7968] dark:text-[#C8B5A5] mt-0.5">Sewa kamar & kas masuk operasional</p>
          </div>

          <div className="rounded-2xl bg-[#FFF8ED] p-4 border border-[#EADBC8] dark:bg-[#35231C]/75 dark:border-[#513C30]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#8F7968] dark:text-[#C8B5A5]">
                Total Pengeluaran (Beban)
              </span>
              <span className="flex items-center text-[10px] font-bold text-[#8C5116] bg-[#FFF0CE] px-2 py-0.5 rounded-full dark:bg-[#49322C] dark:text-[#FFDA91]">
                <ArrowDownRight className="h-3 w-3 mr-0.5" /> Biaya Operasional
              </span>
            </div>
            <p className="text-xl font-black text-[#382317] dark:text-[#FFF8F0] mt-1 tabular-nums">
              {formatRupiah(totalPeriodExpense)}
            </p>
            <p className="text-[10px] text-[#8F7968] dark:text-[#C8B5A5] mt-0.5">Listrik induk, WiFi, gaji, kebersihan</p>
          </div>

          <div className="rounded-2xl bg-[#3A2419] p-4 text-[#FFF3E5] shadow-spatial border border-[#513C30]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#C8B5A5]">Laba Bersih Operasional</span>
              <span
                className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                  netMarginPercent !== null && netMarginPercent >= 0
                    ? "text-[#382317] bg-[#FFAD18]"
                    : "text-white bg-[#B85B48]"
                }`}
              >
                {netMarginPercent === null ? "Margin —" : `${netMarginPercent}% Margin`}
              </span>
            </div>
            <p
              className={`text-xl font-black mt-1 tabular-nums ${
                totalPeriodNet >= 0 ? "text-[#FFDA91]" : "text-[#FFB4A3]"
              }`}
            >
              {totalPeriodNet >= 0 ? `+${formatRupiah(totalPeriodNet)}` : formatRupiah(totalPeriodNet)}
            </p>
            <p className="text-[10px] text-[#C8B5A5] mt-0.5">Arus kas bersih setelah biaya</p>
          </div>
        </div>

        {/* Recharts Area / Line Chart */}
        <div className="mt-6 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={displayedCashflowData} margin={{ top: 10, right: 10, left: 10, bottom: 0 }}>
              <defs>
                <linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#397A54" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#397A54" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="expenseGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#8F7968" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="#8F7968" stopOpacity={0.0} />
                </linearGradient>
                <linearGradient id="netGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#FFAD18" stopOpacity={0.4} />
                  <stop offset="95%" stopColor="#FFAD18" stopOpacity={0.0} />
                </linearGradient>
              </defs>

              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EADBC8" opacity={0.55} />
              <XAxis dataKey="period" stroke="#8F7968" fontSize={11} tickLine={false} />
              <YAxis
                stroke="#8F7968"
                fontSize={11}
                tickLine={false}
                tickFormatter={(val) => {
                  if (Math.abs(val) >= 1000000)
                    return `${(val / 1000000).toFixed(val % 1000000 === 0 ? 0 : 1)}M`;
                  if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(0)}k`;
                  return `${val}`;
                }}
              />
              <Tooltip
                cursor={{ stroke: "#FFAD18", strokeWidth: 1.5, strokeDasharray: "4 4" }}
                content={({ active, payload, label }) => {
                  if (active && payload && payload.length) {
                    const inc = (payload.find((p) => p.dataKey === "Pemasukan")?.value as number) || 0;
                    const exp = (payload.find((p) => p.dataKey === "Pengeluaran")?.value as number) || 0;
                    const net = (payload.find((p) => p.dataKey === "LabaBersih")?.value as number) ?? (inc - exp);
                    return (
                      <div className="rounded-2xl bg-[#251915]/95 backdrop-blur-xl border border-[#513C30] p-3.5 shadow-2xl text-[#FFF3E5] text-xs min-w-[210px]">
                        <p className="font-black text-[#C8B5A5] text-[11px] mb-2 border-b border-[#513C30] pb-1.5 flex items-center justify-between">
                          <span>Periode</span>
                          <span className="text-[#FFF8F0] font-bold">{label}</span>
                        </p>
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-[#C8B5A5]">
                              <span className="h-2 w-2 rounded-full bg-[#397A54]" />
                              Pemasukan:
                            </span>
                            <span className="font-bold text-[#7CE0A3]">{formatRupiah(inc)}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-[#C8B5A5]">
                              <span className="h-2 w-2 rounded-full bg-[#B85B48]" />
                              Pengeluaran:
                            </span>
                            <span className="font-bold text-[#FFB4A3]">{formatRupiah(exp)}</span>
                          </div>
                          <div className="flex items-center justify-between border-t border-[#513C30] pt-1.5 mt-1 font-black">
                            <span className="flex items-center gap-1.5 text-[#FFDA91]">
                              <span className="h-2 w-2 rounded-full bg-[#FFAD18]" />
                              Laba Bersih:
                            </span>
                            <span className={net >= 0 ? "text-[#FFDA91]" : "text-[#FFB4A3]"}>{formatRupiah(net)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />

              {/* Area 1: Pemasukan */}
              <Area
                type="monotone"
                dataKey="Pemasukan"
                stroke="#397A54"
                strokeWidth={3}
                fillOpacity={1}
                fill="url(#incomeGradient)"
                activeDot={{ r: 6, fill: "#397A54", stroke: "#FFFDF8", strokeWidth: 3 }}
              />

              {/* Area 2: Pengeluaran */}
              <Area
                type="monotone"
                dataKey="Pengeluaran"
                stroke="#B85B48"
                strokeWidth={2.5}
                strokeDasharray="4 4"
                fillOpacity={1}
                fill="url(#expenseGradient)"
                activeDot={{ r: 5, fill: "#B85B48", stroke: "#FFFDF8", strokeWidth: 2.5 }}
              />

              {/* Line 3: Laba Bersih */}
              <Line
                type="monotone"
                dataKey="LabaBersih"
                stroke="#F98419"
                strokeWidth={3}
                dot={{ r: 4, fill: "#FFAD18", strokeWidth: 2, stroke: "#382317" }}
                activeDot={{ r: 7, fill: "#FFAD18", stroke: "#382317", strokeWidth: 3 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Legend Custom Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-6 border-t border-[#EADBC8]/70 pt-4 text-xs dark:border-[#513C30]">
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-[#397A54]" />
            <span className="font-bold text-[#382317] dark:text-[#FFF3E5]">Pemasukan (Gross Income)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-[#B85B48]" />
            <span className="font-bold text-[#382317] dark:text-[#FFF3E5]">Pengeluaran (Operasional)</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="h-3 w-3 rounded-full bg-[#FFAD18] ring-1 ring-[#382317]/20" />
            <span className="font-bold text-[#382317] dark:text-[#FFF3E5]">Laba Bersih (Net Profit)</span>
          </div>
        </div>
      </div>

      {/* SECTION 2: DIAGRAM PENGHUNI & OKUPANSI ANALYTICS */}
      <div className="app-deferred-section grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        {/* Left 5 Cols: Donut Chart Status Okupansi Kamar */}
        <div className="lg:col-span-5 rounded-3xl border border-[#EADBC8] bg-[#FFFDF8] p-6 shadow-spatial dark:bg-[#251915] dark:border-[#513C30] flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-[#EADBC8]/70 pb-4 dark:border-[#513C30]">
            <div>
              <h3 className="text-sm font-black tracking-tight text-[#382317] dark:text-[#FFF8F0]">
                Diagram Okupansi & Status Kamar
              </h3>
              <p className="text-xs text-[#8F7968] dark:text-[#C8B5A5]">
                Komposisi ketersediaan unit sewa saat ini
              </p>
            </div>
            <Badge variant="default">{metrics.totalRooms} Unit Total</Badge>
          </div>

          <div className="my-3 flex h-52 items-center justify-center relative">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={occupancyChartData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={85}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {occupancyChartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} stroke="#fff" strokeWidth={2} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val: number) => [`${val} Kamar`, ""]}
                  contentStyle={{
                    backgroundColor: "#251915",
                    borderColor: "#513C30",
                    borderRadius: "1rem",
                    color: "#FFF3E5",
                    fontSize: "12px",
                    fontWeight: "bold",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>

            {/* Centered Rate Badge */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-black text-[#382317] dark:text-[#FFF8F0]">
                {metrics.occupancyRate}%
              </span>
              <span className="text-[10px] font-bold text-[#8F7968] dark:text-[#C8B5A5] uppercase">Okupansi</span>
            </div>
          </div>

          <div className="space-y-2 border-t border-[#EADBC8]/70 pt-3 text-xs dark:border-[#513C30]">
            {occupancyChartData.map((item) => (
              <div key={item.name} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full ring-1 ring-black/10"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="font-bold text-[#5C4535] dark:text-[#C8B5A5]">
                    {item.name}
                  </span>
                </div>
                <span className="font-black text-[#382317] dark:text-[#FFF8F0] tabular-nums">
                  {item.value} Unit (
                  {metrics.totalRooms > 0
                    ? Math.round((item.value / metrics.totalRooms) * 100)
                    : 0}
                  %)
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Right 7 Cols: Tren Historis Okupansi & Distribusi Tipe Unit */}
        <div className="lg:col-span-7 rounded-3xl border border-[#EADBC8] bg-[#FFFDF8] p-6 shadow-spatial dark:bg-[#251915] dark:border-[#513C30] flex flex-col justify-between">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--app-border-soft)] pb-4">
            <div>
              <h3 className="text-sm font-black tracking-tight text-[var(--app-ink-strong)]">
                Tren Okupansi & Analisis Tipe Kamar
              </h3>
              <p className="text-xs text-[var(--app-ink-muted)]">
                Histori okupansi 6 bulan dan daya serap per tipe unit
              </p>
            </div>

            <SegmentedControl
              ariaLabel="Mode analitik okupansi"
              value={tenantMetricView}
              onChange={(val) => setTenantMetricView(val)}
              className="sm:w-[210px] shrink-0"
              options={[
                { value: "occupancy", label: "Tren Garis" },
                { value: "types", label: "Tipe Unit" },
              ]}
            />
          </div>

          {tenantMetricView === "occupancy" ? (
            <div>
              <div className="h-52 w-full mt-3">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlyCashflowData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EADBC8" opacity={0.55} />
                    <XAxis dataKey="period" stroke="#8F7968" fontSize={11} tickLine={false} />
                    <YAxis
                      domain={[50, 100]}
                      stroke="#8F7968"
                      fontSize={11}
                      tickLine={false}
                      tickFormatter={(val) => `${val}%`}
                    />
                    <Tooltip
                      formatter={(val: number) => [`${val}% Okupansi`, ""]}
                      contentStyle={{
                        backgroundColor: "#251915",
                        borderColor: "#513C30",
                        borderRadius: "1rem",
                        color: "#FFF3E5",
                        fontSize: "12px",
                        fontWeight: "bold",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="okupansi"
                      stroke="#F98419"
                      strokeWidth={3.5}
                      dot={{ r: 5, fill: "#FFAD18", stroke: "#382317", strokeWidth: 2 }}
                      activeDot={{ r: 7, fill: "#FFAD18" }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#FFF8ED] border border-[#EADBC8] p-3 text-xs dark:bg-[#35231C]/75 dark:border-[#513C30]">
                <span className="font-semibold text-[#5C4535] dark:text-[#C8B5A5]">
                  Rata-rata Retensi Sewa Penghuni: <strong className="text-[#382317] dark:text-[#FFF8F0]">8.4 Bulan</strong>
                </span>
                <span className="font-bold text-[#397A54] dark:text-[#7CE0A3]">
                  Tingkat Perpanjangan 88%
                </span>
              </div>
            </div>
          ) : (
            <div className="my-3 space-y-3">
              {roomTypesList.map((rt) => (
                <div key={rt.name} className="rounded-2xl border border-[#EADBC8] bg-[#FFF8ED] p-3 text-xs dark:bg-[#35231C]/75 dark:border-[#513C30]">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-extrabold text-[#382317] dark:text-[#FFF8F0] text-sm">
                      {rt.name}
                    </span>
                    <span className="font-bold text-[#8F7968] dark:text-[#C8B5A5]">
                      {rt.occupied}/{rt.total} Terisi ({rt.rate}%)
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-2.5 rounded-full bg-[#EADBC8]/70 dark:bg-[#49322C] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#FFDA91] to-[#FFAD18] transition-all duration-500"
                      style={{ width: `${rt.rate}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between mt-1 text-[11px] text-[#8F7968] dark:text-[#C8B5A5]">
                    <span>Estimasi Omzet: {formatRupiah(rt.revenue)}/bln</span>
                    <span className="font-semibold text-[#382317] dark:text-[#FFF3E5]">
                      {rt.total - rt.occupied} Kamar Kosong
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Quick CTA Bottom */}
          <div className="mt-3 flex items-center justify-between border-t border-[#EADBC8]/70 pt-3 dark:border-[#513C30]">
            <span className="text-xs font-semibold text-[#8F7968] dark:text-[#C8B5A5]">
              {activeLeases.length} Kontrak Sewa Aktif Terdaftar
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => onNavigateTab && onNavigateTab("tenants")}
              className="h-8 gap-1.5 text-xs font-bold"
            >
              <Users className="h-3.5 w-3.5" />
              <span>Kelola Penghuni ↗</span>
            </Button>
          </div>
        </div>
      </div>

      {/* SECTION 3: RECENT AUDIT CASHFLOW & PENDING INVOICES WATCHLIST */}
      <div className="app-deferred-section grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        {/* Left 7 Cols: Log Arus Kas Masuk Terverifikasi */}
        <div className="lg:col-span-7 rounded-3xl border border-[#EADBC8] bg-[#FFFDF8] shadow-spatial dark:bg-[#251915] dark:border-[#513C30] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#EADBC8]/70 p-5 dark:border-[#513C30]">
            <div>
              <h3 className="text-sm font-black tracking-tight text-[#382317] dark:text-[#FFF8F0]">
                Pemasukan Terbaru
              </h3>
              <p className="text-xs text-[#8F7968] dark:text-[#C8B5A5]">
                Pembayaran sewa dan pendapatan manual dari daftar transaksi
              </p>
            </div>
            <Badge variant="honey">Live Audit</Badge>
          </div>

          <div className="divide-y divide-[#EADBC8]/60 dark:divide-[#513C30]">
            {metrics.recentPayments.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#8F7968] dark:text-[#C8B5A5]">
                Belum ada uang masuk yang tercatat.
              </div>
            ) : (
              metrics.recentPayments.slice(0, 5).map((pay) => (
                <div
                  key={pay.id}
                  className="flex items-center justify-between p-4 px-5 transition-colors hover:bg-[#FFF0CE]/40 dark:hover:bg-[#35231C]/50"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FFF0CE] border border-[#E6B85C] text-[#382317] dark:bg-[#FFAD18]/20 dark:border-[#FFAD18]/40 dark:text-[#FFDA91]">
                      <ArrowUpRight className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-[#382317] dark:text-[#FFF8F0]">
                        Kamar {pay.room_number} • {pay.tenant_name}
                      </p>
                      <p className="text-[11px] text-[#8F7968] dark:text-[#C8B5A5]">
                        {pay.invoice_number} • Metode: {pay.payment_method}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <p className="text-xs font-black text-[#382317] dark:text-[#FFF8F0] tabular-nums">
                      +{formatRupiah(pay.amount)}
                    </p>
                    <p className="text-[10px] font-medium text-[#8F7968] dark:text-[#C8B5A5]">
                      {formatDateIndo(pay.paid_at)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right 5 Cols: Pending Invoices Watchlist */}
        <div className="lg:col-span-5 rounded-3xl border border-[#EADBC8] bg-[#FFFDF8] shadow-spatial dark:bg-[#251915] dark:border-[#513C30] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between border-b border-[#EADBC8]/70 pb-3.5 dark:border-[#513C30]">
              <div>
                <h3 className="text-sm font-black tracking-tight text-[#382317] dark:text-[#FFF8F0]">
                  Watchlist Tagihan Belum Lunas
                </h3>
                <p className="text-xs text-[#8F7968] dark:text-[#C8B5A5]">
                  Prioritas penagihan & reminder WhatsApp
                </p>
              </div>
              <span className="rounded-full bg-[#B85B48]/15 px-2.5 py-0.5 text-xs font-bold text-[#9C493B] dark:bg-[#B85B48]/25 dark:text-[#FFB4A3]">
                {metrics.unpaidInvoicesCount} Tertunda
              </span>
            </div>

            <div className="mt-3 space-y-2.5">
              {invoices
                .filter((i) => receivables([i]).total > 0)
                .slice(0, 4)
                .map((inv) => (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between rounded-2xl bg-[#FFF8ED] border border-[#EADBC8]/70 p-3 text-xs dark:bg-[#35231C]/75 dark:border-[#513C30]"
                  >
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-[#382317] dark:text-[#FFF8F0]">
                          Kamar {inv.room_number}
                        </span>
                        <span className="text-[10px] text-[#8F7968] dark:text-[#C8B5A5]">({inv.tenant_name})</span>
                      </div>
                      <p className="text-[10px] text-[#B85B48] dark:text-[#FFB4A3] font-semibold mt-0.5">
                        Jatuh tempo: {formatDateIndo(inv.due_date)}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="font-black text-[#382317] dark:text-[#FFF8F0] tabular-nums">
                        {formatRupiah(receivables([inv]).total)}
                      </p>
                      <button
                        onClick={() => onNavigateTab && onNavigateTab("billing")}
                        className="text-[10px] font-bold text-[#B45D0E] dark:text-[#FFAD18] hover:underline mt-0.5"
                      >
                        Kirim WA ↗
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>

          <div className="mt-4 border-t border-[#EADBC8]/70 pt-3 dark:border-[#513C30]">
            <Button
              variant="default"
              size="sm"
              onClick={() => onNavigateTab && onNavigateTab("billing")}
              className="w-full text-xs font-bold gap-1.5"
            >
              <span>Buka Seluruh Tagihan & Verifikasi</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
