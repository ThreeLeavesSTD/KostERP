"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Edit2,
  Receipt,
  Send,
  Trash2,
  AlertCircle,
  Info,
  Clock,
  ChevronDown,
} from "lucide-react";
import type { Invoice } from "@/types";
import { invoicePaymentSummary } from "@/lib/finance";
import { formatDateIndo, formatRupiah } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SwipeableRow, type SwipeAction } from "@/components/ui/swipeable-row";
import { triggerHaptic } from "@/lib/fluid-motion";

export function InvoiceMobileList({
  invoices,
  loading,
  onDetail,
  onReminder,
  onVerify,
  onEdit,
  onDelete,
}: {
  invoices: Invoice[];
  loading: boolean;
  onDetail: (invoice: Invoice) => void;
  onReminder: (invoice: Invoice) => void;
  onVerify: (invoice: Invoice) => void;
  onEdit: (invoice: Invoice) => void;
  onDelete: (invoice: Invoice) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!invoices.length) {
    return (
      <div
        role="status"
        className="rounded-[22px] border border-[var(--app-border)] bg-[var(--app-surface)] p-6 text-center text-sm text-[var(--app-ink-muted)] sm:hidden"
      >
        {loading ? "Memuat tagihan..." : "Tidak ada tagihan sesuai pencarian."}
      </div>
    );
  }

  return (
    <div className="space-y-2 sm:hidden">
      <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-[var(--app-ink-muted)]">
        <span className="tabular-nums">{invoices.length} Faktur</span>
        <span>Geser kiri untuk Edit / Hapus</span>
      </div>

      <div className="app-feed-group app-feed-divider">
        {invoices.map((invoice) => {
          const paid = invoice.status === "paid";
          const overdue = invoice.status === "overdue";
          const cancelled = (invoice.status as string) === "cancelled";
          const paymentSummary = invoicePaymentSummary(invoice);
          const isExpanded = expandedId === invoice.id;

          const swipeActions: SwipeAction[] = [
            {
              id: "edit",
              label: "Edit",
              icon: <Edit2 className="h-4 w-4" />,
              tone: "neutral",
              onClick: () => onEdit(invoice),
            },
            ...(!paid
              ? [
                  {
                    id: "delete",
                    label: "Hapus",
                    confirmLabel: "Yakin?",
                    icon: <Trash2 className="h-4 w-4" />,
                    tone: "danger" as const,
                    onClick: () => onDelete(invoice),
                  },
                ]
              : []),
          ];

          return (
            <SwipeableRow key={invoice.id} actions={swipeActions}>
              <article className="app-deferred-row min-w-0 p-4">
                {/* Whole-Row Tap Header to Expand/Collapse */}
                <button
                  type="button"
                  data-compact-target="true"
                  aria-expanded={isExpanded}
                  onClick={() => {
                    triggerHaptic(5);
                    setExpandedId(isExpanded ? null : invoice.id);
                  }}
                  className="flex w-full items-start justify-between gap-3 text-left transition-transform active:scale-[0.99]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-[var(--app-ink-strong)]">
                        Kamar {invoice.room_number || "—"}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                          paid
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : overdue
                            ? "bg-rose-500/15 text-rose-700 dark:text-rose-300"
                            : cancelled
                            ? "bg-neutral-200 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                            : "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                        }`}
                      >
                        {paid ? "Lunas" : overdue ? "Jatuh Tempo" : cancelled ? "Dibatalkan" : "Belum Bayar"}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs font-semibold text-[var(--app-ink-muted)]">
                      {invoice.tenant_name || "Penghuni"} · {invoice.billing_period}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 text-right">
                    <div>
                      <p className="text-base font-black tabular-nums text-[var(--app-ink-strong)]">
                        {formatRupiah(
                          paymentSummary.outstanding > 0
                            ? paymentSummary.outstanding
                            : invoice.total_amount
                        )}
                      </p>
                      <p className="text-[10px] font-semibold text-[var(--app-ink-muted)]">
                        {formatDateIndo(invoice.due_date)}
                      </p>
                    </div>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--app-ink-subtle)] transition-transform duration-200 ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {/* Inline Contextual Status Reason Pill */}
                <div className="mt-2.5">
                  {overdue && (
                    <div className="flex items-center gap-1.5 rounded-xl border border-rose-500/20 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                      <span>Jatuh tempo terlewat: perlu pengingat WhatsApp segera.</span>
                    </div>
                  )}
                  {cancelled && (
                    <div className="flex items-center gap-1.5 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--app-ink-muted)]">
                      <Info className="h-3.5 w-3.5 shrink-0" />
                      <span>Dibatalkan ({invoice.notes || "Faktur tidak dilanjutkan"}).</span>
                    </div>
                  )}
                  {paid && (
                    <div className="flex items-center gap-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>Terverifikasi lunas ke kas operasional kost.</span>
                    </div>
                  )}
                  {!paid && !overdue && !cancelled && (
                    <div className="flex items-center gap-1.5 rounded-xl border border-amber-500/20 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {paymentSummary.paid > 0 && paymentSummary.outstanding > 0
                          ? `${formatRupiah(paymentSummary.paid)} sudah dibayar · sisa ${formatRupiah(paymentSummary.outstanding)}`
                          : `Jatuh tempo: ${formatDateIndo(invoice.due_date)}.`}
                      </span>
                    </div>
                  )}
                </div>

                {/* Expanded Inline Details & Quick Action Strip */}
                {isExpanded && (
                  <div className="mt-3 space-y-3 border-t border-[var(--app-border-soft)] pt-3 animate-in fade-in slide-in-from-top-1 duration-150">
                    <dl className="space-y-1.5 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="text-[var(--app-ink-muted)]">No. faktur</dt>
                        <dd className="font-mono text-[11px] font-semibold text-[var(--app-ink-strong)]">
                          {invoice.invoice_number}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-[var(--app-ink-muted)]">Periode</dt>
                        <dd className="font-semibold text-[var(--app-ink-strong)]">
                          {invoice.billing_period}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-[var(--app-ink-muted)]">Jatuh tempo</dt>
                        <dd
                          className={
                            overdue
                              ? "font-bold text-rose-600 dark:text-rose-400"
                              : "font-semibold text-[var(--app-ink-strong)]"
                          }
                        >
                          {formatDateIndo(invoice.due_date)}
                        </dd>
                      </div>
                      {!!invoice.reminder_count && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-[var(--app-ink-muted)]">Pengingat WA</dt>
                          <dd className="font-semibold tabular-nums text-[var(--app-ink-strong)]">
                            {invoice.reminder_count}× terkirim
                          </dd>
                        </div>
                      )}
                    </dl>

                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant="outline"
                        className="gap-1.5 text-xs font-bold"
                        onClick={() => onDetail(invoice)}
                      >
                        <Receipt size={14} /> Detail
                      </Button>
                      {!paid ? (
                        <Button
                          variant="honey"
                          className="gap-1.5 text-xs font-black shadow-honey-glow"
                          onClick={() => onVerify(invoice)}
                        >
                          <CheckCircle2 size={14} /> Verifikasi
                        </Button>
                      ) : (
                        <Button
                          variant="outline"
                          className="gap-1.5 text-xs font-bold"
                          onClick={() => onEdit(invoice)}
                        >
                          <Edit2 size={14} /> Edit
                        </Button>
                      )}
                      {!paid && (
                        <Button
                          variant="outline"
                          className="col-span-2 gap-1.5 text-xs font-bold"
                          onClick={() => onReminder(invoice)}
                        >
                          <Send size={14} /> Kirim Pengingat WhatsApp
                        </Button>
                      )}
                    </div>
                  </div>
                )}

                {/* Compact primary CTA row when collapsed on unpaid invoices */}
                {!isExpanded && !paid && (
                  <div className="mt-3 flex items-center gap-2">
                    <Button
                      variant="honey"
                      size="sm"
                      className="flex-1 gap-1.5 text-xs font-black shadow-honey-glow"
                      onClick={() => {
                        triggerHaptic(6);
                        onVerify(invoice);
                      }}
                    >
                      <CheckCircle2 size={14} /> Verifikasi
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-xs font-bold"
                      onClick={() => {
                        triggerHaptic(5);
                        onReminder(invoice);
                      }}
                    >
                      <Send size={13} /> WA
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 text-xs font-bold"
                      onClick={() => {
                        triggerHaptic(5);
                        onDetail(invoice);
                      }}
                    >
                      <Receipt size={13} /> Detail
                    </Button>
                  </div>
                )}
              </article>
            </SwipeableRow>
          );
        })}
      </div>
    </div>
  );
}
