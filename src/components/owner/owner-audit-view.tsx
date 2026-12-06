"use client";

import React, { useState, useEffect } from "react";
import { Search, Download } from "lucide-react";
import { Invoice } from "@/types";
import { KostApiClient } from "@/lib/api-client";
import { formatRupiah, formatDateIndo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { triggerHaptic } from "@/lib/fluid-motion";

export function OwnerAuditView() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const loadData = async () => {
    try {
      const data = await KostApiClient.getInvoices();
      setInvoices(data);
    } catch (err) {
      console.error("Gagal memuat invoice audit:", err);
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

  const paidInvoices = invoices.filter((i) => i.status === "paid");

  const filtered = paidInvoices.filter((inv) => {
    const q = searchQuery.toLowerCase();
    return (
      inv.invoice_number.toLowerCase().includes(q) ||
      inv.room_number?.toLowerCase().includes(q) ||
      inv.tenant_name?.toLowerCase().includes(q)
    );
  });

  const totalCollected = paidInvoices.reduce((s, i) => s + i.total_amount, 0);

  const handleExportAudit = async () => {
    const XLSX = await import("xlsx");
    const rows = paidInvoices.map((inv) => {
      const p = inv.payments?.[0];
      return {
        "Waktu Pembayaran": p ? p.paid_at : inv.created_at,
        "No. Invoice": inv.invoice_number,
        "Nomor Kamar": inv.room_number,
        "Nama Penghuni": inv.tenant_name,
        "Metode Pembayaran": p ? p.payment_method : "Transfer",
        "Diverifikasi Oleh": p ? p.verified_by : "Admin",
        "Sewa Pokok": inv.subtotal_rent,
        "Biaya Tambahan / Token": inv.additional_fees,
        "Total Diterima (Rp)": inv.total_amount,
        "Status Audit": "TERVERIFIKASI",
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Audit Arus Kas");
    XLSX.writeFile(wb, `Audit_Arus_Kas_${new Date().toISOString().slice(0, 10)}.xlsx`);
    triggerHaptic([8, 18, 10]);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="app-page-title">
              Audit Arus Kas
            </h2>
            <span className="app-count-pill">
              {paidInvoices.length} Terverifikasi
            </span>
          </div>
          <p className="app-page-subtitle mt-1">
            Daftar lengkap transaksi penerimaan sewa yang telah tervalidasi oleh pengelola kost.
          </p>
        </div>

        <Button
          onClick={handleExportAudit}
          variant="honey"
          className="w-full sm:w-auto gap-2 shadow-honey-glow text-xs font-black shrink-0"
        >
          <Download className="h-4 w-4" />
          <span>Ekspor Buku Kas (.XLSX)</span>
        </Button>
      </div>

      {/* Cocoa Audit Summary */}
      <div className="obsidian-card p-5 sm:p-6 text-[#FFF3E5]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#C8B5A5]">
              Total Kas Masuk Terverifikasi
            </p>
            <p className="mt-2 text-2xl sm:text-3xl font-black tracking-tight tabular-nums text-[#FFAD18]">
              {formatRupiah(totalCollected)}
            </p>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-full border border-[#513C30] bg-[#35231C]/80 px-4 py-1.5 text-xs font-bold tabular-nums text-[#FFDA91] backdrop-blur-md">
            {paidInvoices.length} Transaksi Lunas
          </span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-ink-subtle)]" />
        <input
          type="text"
          aria-label="Cari transaksi audit"
          placeholder="Cari invoice, nomor kamar, atau penghuni..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="app-input !rounded-full !pl-10 !text-sm shadow-spatial"
        />
      </div>

      {/* Mobile Grouped Audit Feed */}
      <div className="space-y-2 sm:hidden">
        {filtered.length === 0 ? (
          <div className="rounded-[22px] border border-[var(--app-border)] bg-[var(--app-surface)] p-8 text-center text-sm text-[var(--app-ink-muted)]">
            {isLoading ? "Memuat audit..." : "Tidak ada log arus kas ditemukan."}
          </div>
        ) : (
          <div className="app-feed-group app-feed-divider">
            {filtered.map((inv) => {
              const payment = inv.payments?.[0];
              return (
                <article key={inv.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-black text-[var(--app-ink-strong)]">
                        Kamar {inv.room_number} · {inv.tenant_name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[var(--app-ink-muted)]">
                        {inv.invoice_number}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-black tabular-nums text-[#397A54] dark:text-[#FFAD18]">
                      +{formatRupiah(inv.total_amount)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--app-ink-muted)]">
                    <span className="rounded-full bg-[var(--app-surface-subtle)] px-2.5 py-0.5 font-bold text-[var(--app-ink-strong)]">
                      {payment?.payment_method || "Transfer"}
                    </span>
                    <span className="tabular-nums">
                      {payment ? formatDateIndo(payment.paid_at) : formatDateIndo(inv.created_at)} ·{" "}
                      {payment?.verified_by || "Admin"}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden sm:block overflow-hidden rounded-[22px] border border-[var(--app-border)] bg-[var(--app-surface)] shadow-spatial">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--app-border-soft)] bg-[var(--app-surface-subtle)] text-[11px] font-bold uppercase tracking-wider text-[var(--app-ink-muted)]">
              <tr>
                <th className="px-5 py-4">Waktu & No. Invoice</th>
                <th className="px-5 py-4">Kamar & Penyewa</th>
                <th className="px-5 py-4">Metode Bayar</th>
                <th className="px-5 py-4">Diverifikasi Oleh</th>
                <th className="px-5 py-4">Rincian Sewa</th>
                <th className="px-5 py-4 text-right">Nominal Diterima</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--app-border-soft)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[var(--app-ink-muted)]">
                    Tidak ada log arus kas ditemukan.
                  </td>
                </tr>
              ) : (
                filtered.map((inv) => {
                  const payment = inv.payments?.[0];
                  return (
                    <tr
                      key={inv.id}
                      className="transition-colors hover:bg-[var(--app-surface-subtle)]"
                    >
                      <td className="px-5 py-4">
                        <p className="font-mono font-extrabold text-[var(--app-ink-strong)]">
                          {inv.invoice_number}
                        </p>
                        <p className="text-[10px] font-medium text-[var(--app-ink-muted)] tabular-nums">
                          {payment ? formatDateIndo(payment.paid_at) : formatDateIndo(inv.created_at)}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="font-black text-[var(--app-ink-strong)] text-sm">
                          Kamar {inv.room_number}
                        </span>
                        <p className="font-bold text-[var(--app-ink-muted)]">{inv.tenant_name}</p>
                      </td>

                      <td className="px-5 py-4">
                        <span className="rounded-full bg-[var(--app-surface-subtle)] px-3 py-1 text-xs font-bold text-[var(--app-ink-strong)]">
                          {payment?.payment_method || "BCA Transfer"}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="font-medium text-[var(--app-ink)]">
                          {payment?.verified_by || "Admin Kost"}
                        </span>
                      </td>

                      <td className="px-5 py-4 tabular-nums">
                        <p className="text-[var(--app-ink-muted)] font-medium">
                          Pokok: {formatRupiah(inv.subtotal_rent)}
                        </p>
                        {inv.additional_fees > 0 && (
                          <p className="text-[#B45D0E] dark:text-[#FFAD18] font-bold text-[11px]">
                            + Biaya/Token: {formatRupiah(inv.additional_fees)}
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-4 text-right font-black tabular-nums text-[#382317] dark:text-[#FFAD18] text-sm">
                        +{formatRupiah(inv.total_amount)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
