"use client";

import React, { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import {
  Receipt,
  Search,
  CheckCircle2,
  AlertCircle,
  Clock,
  Send,
  Plus,
  Zap,
  Printer,
  Edit2,
  Trash2,
  ExternalLink,
  MessageSquare,
  Users,
  BellRing,
  Check,
  Building2,
  Calendar,
  Sparkles,
} from "lucide-react";
import { Invoice, InvoiceStatus } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { formatRupiah, formatDateIndo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { notify } from "@/lib/notify";
import { InvoiceMobileList } from "./invoice-mobile-list";
import { FinancePropertyPicker, useFinanceWorkspace } from "@/lib/finance-workspace-context";
import { invoicePaymentSummary } from "@/lib/finance";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { CommandPopover } from "@/components/ui/command-popover";

const PaymentVerificationModal = dynamic(
  () => import("./payment-verification-modal").then((m) => m.PaymentVerificationModal),
  { ssr: false }
);
const InvoiceFormModal = dynamic(
  () => import("./invoice-form-modal").then((m) => m.InvoiceFormModal),
  { ssr: false }
);
const InvoiceReminderModal = dynamic(
  () => import("./invoice-reminder-modal").then((m) => m.InvoiceReminderModal),
  { ssr: false }
);
const InvoiceDetailModal = dynamic(
  () => import("./invoice-detail-modal").then((m) => m.InvoiceDetailModal),
  { ssr: false }
);
const BroadcastReminderModal = dynamic(
  () => import("./broadcast-reminder-modal").then((m) => m.BroadcastReminderModal),
  { ssr: false }
);

function normalizedInvoice(invoice: Invoice): Invoice {
  const summary = invoicePaymentSummary(invoice);
  return { ...invoice, status: summary.settled ? "paid" : invoice.due_date < new Date().toISOString().slice(0, 10) ? "overdue" : "unpaid" };
}

export function BillingView() {
  const { activePropertyId } = useFinanceWorkspace();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTab, setSelectedTab] = useState<InvoiceStatus | "all">("all");

  // Modals
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [invoiceToEdit, setInvoiceToEdit] = useState<Invoice | null>(null);

  const [selectedInvoiceForDetail, setSelectedInvoiceForDetail] = useState<Invoice | null>(null);
  const [selectedInvoiceForReminder, setSelectedInvoiceForReminder] = useState<Invoice | null>(null);
  const [selectedInvoiceForVerify, setSelectedInvoiceForVerify] = useState<Invoice | null>(null);

  const [isBroadcastModalOpen, setIsBroadcastModalOpen] = useState(false);

  const [isLoading, setIsLoading] = useState(true);

  const loadData = async () => {
    if (!activePropertyId) { setInvoices([]); setIsLoading(false); return; }
    setIsLoading(true);
    try {
      const data = await KostApiClient.getInvoices(activePropertyId);
      setInvoices(data.filter(invoice => invoice.property_id === activePropertyId).map(normalizedInvoice));
    } catch (err) {
      console.error("Gagal memuat invoice:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setInvoices([]);
    void loadData();

    const handleWorkspaceRefresh = () => {
      void loadData();
    };
    window.addEventListener("kost_workspace_changed", handleWorkspaceRefresh);
    window.addEventListener("kost_storage_change", handleWorkspaceRefresh);
    return () => {
      window.removeEventListener("kost_workspace_changed", handleWorkspaceRefresh);
      window.removeEventListener("kost_storage_change", handleWorkspaceRefresh);
    };
  }, [activePropertyId]);

  const filteredInvoices = invoices.filter((inv) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      inv.invoice_number.toLowerCase().includes(q) ||
      inv.room_number?.toLowerCase().includes(q) ||
      inv.tenant_name?.toLowerCase().includes(q) ||
      inv.billing_period?.toLowerCase().includes(q);
    const matchesStatus = selectedTab === "all" || inv.status === selectedTab;
    return matchesSearch && matchesStatus;
  });

  const unpaidInvoices = invoices.filter((i) => invoicePaymentSummary(i).outstanding > 0);
  const unpaidCount = invoices.filter((i) => i.status === "unpaid").length;
  const overdueCount = invoices.filter((i) => i.status === "overdue").length;
  const paidCount = invoices.filter((i) => i.status === "paid").length;

  const totalUnpaidNominal = unpaidInvoices.reduce((s, i) => s + invoicePaymentSummary(i).outstanding, 0);
  const totalRemindersDispatched = invoices.reduce((s, i) => s + (i.reminder_count || 0), 0);

  const handleBatchGenerateInvoices = async () => {
    try {
      const allLeases = await KostApiClient.getLeases();
      const activeLeases = allLeases.filter((l) => l.property_id === activePropertyId && l.status === "active");
      const currentMonth = new Date().toISOString().slice(0, 7);
      let createdCount = 0;

      for (const lease of activeLeases) {
        const exists = invoices.some(
          (i) => i.lease_id === lease.id && i.billing_period === currentMonth
        );
        if (!exists) {
          const invNum = `INV/${currentMonth.replace("-", "")}/${Math.floor(
            100 + Math.random() * 900
          )}`;
          const dueDate = new Date();
          dueDate.setDate(lease.billing_cycle_day || 1);
          dueDate.setDate(dueDate.getDate() + 5);

          await KostApiClient.createInvoice({
            property_id: activePropertyId,
            lease_id: lease.id,
            invoice_number: invNum,
            billing_period: currentMonth,
            subtotal_rent: lease.rent_amount,
            additional_fees: 0,
            notes: `Tagihan Sewa Kamar ${lease.room_number} Periode ${currentMonth}`,
            total_amount: lease.rent_amount,
            due_date: dueDate.toISOString().slice(0, 10),
            status: "unpaid",
          });
          createdCount++;
        }
      }

      await loadData();
      notify.success(
        "Generate Tagihan Selesai",
        `Berhasil menerbitkan ${createdCount} invoice bulanan baru untuk seluruh kamar aktif.`
      );
    } catch (err: any) {
      notify.alert({ title: "Gagal Generate Tagihan", message: err.message, variant: "danger" });
    }
  };

  const handleDeleteInvoice = async (inv: Invoice) => {
    if (inv.status === "paid") {
      notify.alert({
        title: "Faktur Lunas Terkunci",
        message: "Faktur yang sudah berstatus Lunas tidak dapat dihapus demi menjaga integritas pembukuan & audit finansial.",
        variant: "warning",
      });
      return;
    }

    const ok = await notify.confirmDelete({
      title: `Hapus Faktur ${inv.invoice_number}?`,
      itemName: inv.invoice_number,
      itemType: "Faktur Tagihan",
      itemDetails: `Kamar ${inv.room_number} • ${inv.tenant_name} • ${formatRupiah(inv.total_amount)}`,
      message: `Apakah Anda yakin ingin membatalkan & menghapus faktur tagihan ini? Data tagihan akan dihapus dari server database.`,
      warningNote: "Faktur yang dihapus tidak akan dapat diterbitkan ulang dengan nomor yang sama.",
      confirmText: "Hapus Faktur Permanen",
      cancelText: "Batalkan",
    });

    if (ok) {
      try {
        await KostApiClient.deleteInvoice(inv.id);
        await loadData();
        notify.deleted(inv.invoice_number, "Faktur Tagihan");
      } catch (err: any) {
        notify.alert({ title: "Gagal Menghapus Faktur", message: err.message, variant: "danger" });
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Actions */}
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="app-page-title">
              Penagihan & Invoice
            </h2>
            <span className="app-count-pill">
              {invoices.length} Faktur
            </span>
          </div>
          <p className="app-page-subtitle mt-1">
            Sistem penagihan otomatis, multi-tier pengingat WhatsApp n8n, dan kwitansi digital.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FinancePropertyPicker className="w-full sm:w-auto" />
          {unpaidInvoices.length > 0 && (
            <Button
              onClick={() => setIsBroadcastModalOpen(true)}
              variant="outline"
              className="hidden sm:inline-flex gap-2 shadow-spatial text-xs font-bold border-[#FFAD18]/45 text-[#8C5116] dark:text-[#FFDA91] bg-[#FFFDF8] dark:bg-[#251915] hover:bg-[#FFF0CE]"
            >
              <BellRing className="h-4 w-4 text-[#F98419] dark:text-[#FFAD18]" />
              <span>Broadcast Pengingat ({unpaidInvoices.length})</span>
            </Button>
          )}

          <Button
            onClick={handleBatchGenerateInvoices}
            variant="outline"
            className="hidden sm:inline-flex gap-2 shadow-spatial text-xs font-bold"
          >
            <Zap className="h-4 w-4 text-[#8F7968] dark:text-[#C8B5A5]" />
            <span>Generate Bulanan Otomatis</span>
          </Button>

          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Button
              onClick={() => {
                setInvoiceToEdit(null);
                setIsFormModalOpen(true);
              }}
              variant="honey"
              className="flex-1 sm:flex-none gap-2 font-black text-xs shadow-honey-glow"
            >
              <Plus className="h-4 w-4" />
              <span>Buat Invoice Baru</span>
            </Button>

            {/* Mobile Anchored Overflow Command Menu (•••) */}
            <div className="sm:hidden">
              <CommandPopover
                triggerLabel="Alat penagihan lainnya"
                items={[
                  ...(unpaidInvoices.length > 0
                    ? [
                        {
                          id: "broadcast",
                          title: `Broadcast Pengingat (${unpaidInvoices.length})`,
                          subtitle: "Kirim pengingat WA massal",
                          icon: <BellRing className="h-4 w-4" />,
                          tone: "accent" as const,
                          onSelect: () => setIsBroadcastModalOpen(true),
                        },
                      ]
                    : []),
                  {
                    id: "generate",
                    title: "Generate Bulanan Otomatis",
                    subtitle: "Terbitkan tagihan untuk semua penghuni aktif",
                    icon: <Zap className="h-4 w-4" />,
                    onSelect: handleBatchGenerateInvoices,
                  },
                ]}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bento Metric Summary Strip (2+1+1 Bento on mobile, 2x2 on tablet, 4-col on desktop) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        {/* Total Unpaid */}
        <div className="obsidian-card col-span-2 sm:col-span-1 rounded-[22px] p-4 sm:p-5 text-[#FFF3E5]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.06em] text-[#C8B5A5] truncate">Belum Terbayar</span>
            <div className="rounded-[12px] bg-[#FFAD18] p-2 text-[#382317] shrink-0">
              <AlertCircle className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-lg sm:text-2xl font-black tracking-tight tabular-nums text-[#FFAD18] truncate">
            {formatRupiah(totalUnpaidNominal)}
          </p>
          <p className="mt-1 text-[10px] sm:text-[11px] font-medium text-[#C8B5A5] tabular-nums truncate">
            {unpaidCount + overdueCount} kamar menunggak
          </p>
        </div>

        {/* Overdue */}
        <div className="app-surface-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.06em] text-[var(--app-ink-muted)] truncate">Jatuh Tempo</span>
            <div className="rounded-[12px] bg-rose-500/15 p-2 text-rose-600 dark:text-rose-400 shrink-0">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-lg sm:text-2xl font-black tracking-tight tabular-nums text-rose-600 dark:text-rose-400">
            {overdueCount} <span className="text-xs sm:text-sm font-semibold text-[var(--app-ink-muted)]">Kamar</span>
          </p>
          <p className="mt-1 text-[10px] sm:text-[11px] font-medium text-[var(--app-ink-muted)] truncate">Perlu pengingat segera</p>
        </div>

        {/* Paid This Month */}
        <div className="app-surface-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.06em] text-[var(--app-ink-muted)] truncate">Lunas</span>
            <div className="rounded-[12px] bg-emerald-500/15 p-2 text-emerald-600 dark:text-emerald-400 shrink-0">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-lg sm:text-2xl font-black tracking-tight tabular-nums text-emerald-600 dark:text-emerald-400">
            {paidCount} <span className="text-xs sm:text-sm font-semibold text-[var(--app-ink-muted)]">Invoice</span>
          </p>
          <p className="mt-1 text-[10px] sm:text-[11px] font-medium text-[var(--app-ink-muted)] truncate">Masuk kas operasional</p>
        </div>

        {/* Reminders Dispatched */}
        <div className="app-surface-card col-span-2 sm:col-span-1 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] sm:text-xs font-bold uppercase tracking-[0.06em] text-[var(--app-ink-muted)] truncate">Pengingat WA</span>
            <div className="rounded-[12px] bg-[var(--app-surface-subtle)] p-2 text-[var(--app-ink-strong)] shrink-0">
              <MessageSquare className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-lg sm:text-2xl font-black tracking-tight tabular-nums text-[var(--app-ink-strong)]">
            {totalRemindersDispatched}× <span className="text-xs sm:text-sm font-semibold text-[var(--app-ink-muted)]">Terkirim</span>
          </p>
          <p className="mt-1 text-[10px] sm:text-[11px] font-medium text-[var(--app-ink-muted)] truncate">Via WhatsApp n8n</p>
        </div>
      </div>

      {/* Filter Tabs & Search Bar */}
      <div className="flex min-w-0 flex-col gap-3 items-stretch justify-between rounded-[22px] bg-[var(--app-surface)] p-3 shadow-spatial border border-[var(--app-border)] sm:flex-row sm:flex-wrap sm:items-center">
        <SegmentedControl
          ariaLabel="Filter status tagihan"
          shape="rounded"
          value={selectedTab}
          onChange={(val) => setSelectedTab(val)}
          className="w-full sm:w-auto sm:min-w-[400px]"
          options={[
            { value: "all", label: "Semua", badge: invoices.length },
            { value: "unpaid", label: "Belum", badge: unpaidCount },
            { value: "overdue", label: "Telat", badge: overdueCount },
            { value: "paid", label: "Lunas", badge: paidCount },
          ]}
        />

        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-subtle)]" />
          <input
            type="text"
            aria-label="Cari tagihan"
            placeholder="Cari no faktur, kamar, atau penghuni..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="app-input !rounded-full !pl-10 !text-sm"
          />
        </div>
      </div>

      {/* Invoice Data Table */}
      <InvoiceMobileList invoices={filteredInvoices} loading={isLoading} onDetail={setSelectedInvoiceForDetail} onReminder={setSelectedInvoiceForReminder} onVerify={setSelectedInvoiceForVerify} onEdit={invoice => { setInvoiceToEdit(invoice); setIsFormModalOpen(true); }} onDelete={handleDeleteInvoice} />
      <div className="hidden overflow-hidden rounded-3xl border border-white/80 bg-white shadow-spatial dark:bg-[#18181B] dark:border-white/10 sm:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-neutral-100 bg-neutral-50/80 text-[11px] font-bold uppercase tracking-wider text-neutral-500 dark:bg-neutral-800/60 dark:border-white/10">
              <tr>
                <th className="px-5 py-4">No. Faktur & Periode</th>
                <th className="px-5 py-4">Kamar & Penghuni</th>
                <th className="px-5 py-4">Jatuh Tempo</th>
                <th className="px-5 py-4">Rincian Pos Tagihan</th>
                <th className="px-5 py-4">Total Tagihan</th>
                <th className="px-5 py-4">Status & Pengingat</th>
                <th className="px-5 py-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-white/5">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-neutral-400">
                    <Receipt className="mx-auto h-10 w-10 text-neutral-300 dark:text-neutral-600 mb-2" />
                    <p className="font-bold text-neutral-700 dark:text-neutral-300">Tidak ada faktur tagihan ditemukan</p>
                    <p className="text-[11px] text-neutral-400 mt-0.5">Silakan buat invoice baru atau generate tagihan bulanan.</p>
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const isPaid = inv.status === "paid";
                  const isOverdue = inv.status === "overdue";

                  return (
                    <tr
                      key={inv.id}
                      className="transition-colors hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40"
                    >
                      {/* Invoice Number & Period */}
                      <td className="px-5 py-4">
                        <button
                          onClick={() => setSelectedInvoiceForDetail(inv)}
                          className="font-mono font-black text-[#382317] hover:text-[#B45D0E] dark:text-[#FFF3E5] dark:hover:text-[#FFAD18] transition-colors text-left"
                        >
                          {inv.invoice_number}
                        </button>
                        <p className="text-[11px] font-medium text-neutral-400 mt-0.5">
                          Periode: <span className="font-semibold text-neutral-700 dark:text-neutral-300">{inv.billing_period}</span>
                        </p>
                      </td>

                      {/* Room & Tenant */}
                      <td className="px-5 py-4">
                        <span className="font-black text-neutral-900 dark:text-white text-sm block">
                          Kamar {inv.room_number}
                        </span>
                        <p className="font-bold text-neutral-700 dark:text-neutral-300">
                          {inv.tenant_name}
                        </p>
                        <p className="text-[10px] font-medium text-neutral-400">{inv.tenant_phone}</p>
                      </td>

                      {/* Due Date */}
                      <td className="px-5 py-4">
                        <p className="font-bold text-neutral-800 dark:text-neutral-200">
                          {formatDateIndo(inv.due_date)}
                        </p>
                        <p className="text-[10px] text-neutral-400 mt-0.5">
                          Terbit: {formatDateIndo(inv.created_at)}
                        </p>
                      </td>

                      {/* Details */}
                      <td className="px-5 py-4">
                        <p className="font-medium text-neutral-600 dark:text-neutral-400">
                          Sewa Pokok: <span className="font-bold text-neutral-800 dark:text-neutral-200">{formatRupiah(inv.subtotal_rent)}</span>
                        </p>
                        {inv.additional_fees > 0 && (
                          <p className="text-[11px] font-semibold text-[#B45D0E] dark:text-[#FFAD18] mt-0.5">
                            + Biaya/Token: {formatRupiah(inv.additional_fees)}
                          </p>
                        )}
                        {inv.items && inv.items.length > 1 && (
                          <span className="text-[10px] text-neutral-400">({inv.items.length} rincian item)</span>
                        )}
                      </td>

                      {/* Total */}
                      <td className="px-5 py-4">
                        <p className="text-sm font-black text-neutral-900 dark:text-white">
                          {formatRupiah(inv.total_amount)}
                        </p>
                        {invoicePaymentSummary(inv).paid > 0 && invoicePaymentSummary(inv).outstanding > 0 && <p className="mt-1 text-[10px] text-neutral-500">Sisa {formatRupiah(invoicePaymentSummary(inv).outstanding)}</p>}
                      </td>

                      {/* Status & Reminder Tracker */}
                      <td className="px-5 py-4">
                        <div className="space-y-1">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-black ${
                              isPaid
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                : isOverdue
                                ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isPaid ? "bg-emerald-500" : isOverdue ? "bg-rose-500" : "bg-amber-500"
                              }`}
                            />
                            {isPaid ? "Lunas" : isOverdue ? "Jatuh Tempo" : "Belum Bayar"}
                          </span>

                          {/* Contextual Status Reason */}
                          {isOverdue && (
                            <span className="block text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                              Lewat jatuh tempo {formatDateIndo(inv.due_date)}
                            </span>
                          )}

                          {/* Reminder History Indicator */}
                          {inv.reminder_count && inv.reminder_count > 0 ? (
                            <p className="text-[10px] font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                              <BellRing className="h-3 w-3" />
                              <span>{inv.reminder_count}x Pengingat</span>
                            </p>
                          ) : !isPaid ? (
                            <p className="text-[10px] text-neutral-400">Belum diingatkan</p>
                          ) : null}
                        </div>
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Struk / Detail Button */}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSelectedInvoiceForDetail(inv)}
                            title="Lihat Struk / Faktur Digital"
                            className="h-8 w-8 p-0 rounded-full"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </Button>

                          {!isPaid ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setSelectedInvoiceForReminder(inv)}
                                className="h-8 gap-1 text-xs font-bold"
                              >
                                <Send className="h-3 w-3" />
                                <span>Reminder</span>
                              </Button>

                              <Button
                                size="sm"
                                variant="honey"
                                onClick={() => setSelectedInvoiceForVerify(inv)}
                                className="h-8 gap-1 text-xs font-black shadow-honey-glow"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Verifikasi ↗</span>
                              </Button>
                            </>
                          ) : (
                            <span className="text-xs font-extrabold text-emerald-600 flex items-center gap-1">
                              <CheckCircle2 className="h-4 w-4" />
                              <span>Lunas</span>
                            </span>
                          )}

                          {/* Edit & Delete Actions */}
                          <button
                            onClick={() => {
                              setInvoiceToEdit(inv);
                              setIsFormModalOpen(true);
                            }}
                            title="Edit Faktur"
                            className="rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 transition-colors"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>

                          {!isPaid && (
                            <button
                              onClick={() => handleDeleteInvoice(inv)}
                              title="Hapus Faktur"
                              className="rounded-full p-1.5 text-neutral-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 1. Modal Form Buat & Edit Invoice */}
      <InvoiceFormModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        invoiceToEdit={invoiceToEdit}
        propertyId={activePropertyId}
        onSuccess={loadData}
      />

      {/* 2. Modal Struk & Faktur Digital */}
      <InvoiceDetailModal
        isOpen={!!selectedInvoiceForDetail}
        onClose={() => setSelectedInvoiceForDetail(null)}
        invoice={selectedInvoiceForDetail}
        onOpenReminder={(inv) => setSelectedInvoiceForReminder(inv)}
      />

      {/* 3. Modal Smart Multi-Stage Reminder WhatsApp */}
      <InvoiceReminderModal
        isOpen={!!selectedInvoiceForReminder}
        onClose={() => setSelectedInvoiceForReminder(null)}
        invoice={selectedInvoiceForReminder}
        onSuccess={loadData}
      />

      {/* 4. Modal Broadcast Reminder Massal */}
      <BroadcastReminderModal
        isOpen={isBroadcastModalOpen}
        onClose={() => setIsBroadcastModalOpen(false)}
        unpaidInvoices={unpaidInvoices}
        onSuccess={loadData}
      />

      {/* 5. Modal Verifikasi Pembayaran */}
      <PaymentVerificationModal
        isOpen={!!selectedInvoiceForVerify}
        onClose={() => setSelectedInvoiceForVerify(null)}
        invoice={selectedInvoiceForVerify}
        onSuccess={loadData}
      />
    </div>
  );
}
