"use client";

import React, { useEffect, useState, useId } from "react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FinanceWallet, Invoice } from "@/types";
import { FinanceApi } from "@/lib/finance-api";
import { invoicePaymentSummary, walletCategoryLabel } from "@/lib/finance";
import { formatRupiah, formatRupiahInput, parseRupiahInput } from "@/lib/utils";
import {
  WhatsAppTemplates,
  sendWebhookToN8n,
} from "@/lib/n8n/webhook-client";
import { CheckCircle2, UploadCloud, Copy, Check } from "lucide-react";

interface PaymentVerificationModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoice: Invoice | null;
  onSuccess: () => void;
}

export function PaymentVerificationModal({
  isOpen,
  onClose,
  invoice,
  onSuccess,
}: PaymentVerificationModalProps) {
  const formId = useId();
  const [verifiedBy, setVerifiedBy] = useState("Admin Kost");
  const [proofUrl, setProofUrl] = useState(
    "https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=400&auto=format&fit=crop&q=80"
  );
  const [notes, setNotes] = useState("");
  const [isCopied, setIsCopied] = useState(false);
  const [wallets, setWallets] = useState<FinanceWallet[]>([]);
  const [walletId, setWalletId] = useState("");
  const [amount, setAmount] = useState(0);
  const [loadingWallets, setLoadingWallets] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const summary = invoice ? invoicePaymentSummary(invoice) : { paid: 0, outstanding: 0, settled: false };
  const selectedWallet = wallets.find((wallet) => wallet.id === walletId);

  useEffect(() => {
    if (!isOpen || !invoice) return;
    let cancelled = false;
    setAmount(summary.outstanding);
    setError("");
    setLoadingWallets(true);
    FinanceApi.getWallets(invoice.property_id)
      .then((rows) => {
        if (cancelled) return;
        const eligible = rows.filter((wallet) => wallet.property_id === invoice.property_id && wallet.wallet_kind !== "liability");
        setWallets(eligible);
        setWalletId((current) => eligible.some((wallet) => wallet.id === current) ? current : eligible.find((wallet) => wallet.is_default)?.id || eligible[0]?.id || "");
      })
      .catch((loadError) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Wallet tidak dapat dimuat.");
      })
      .finally(() => { if (!cancelled) setLoadingWallets(false); });
    return () => { cancelled = true; };
  }, [isOpen, invoice?.id, invoice?.property_id, summary.outstanding]);

  if (!invoice) return null;

  const handleSimulateProofUpload = () => {
    setProofUrl(
      "https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?w=400&auto=format&fit=crop&q=80"
    );
  };

  const receiptPayload = {
    tenant_name: invoice.tenant_name || "Penghuni",
    tenant_phone: invoice.tenant_phone || "",
    room_number: invoice.room_number || "-",
    invoice_number: invoice.invoice_number,
    amount_paid: amount,
    payment_method: selectedWallet?.name || "Belum dipilih",
    paid_at: new Date().toISOString(),
  };

  const receiptMessage = WhatsAppTemplates.paymentReceipt(receiptPayload);

  const handleCopyReceipt = () => {
    navigator.clipboard.writeText(receiptMessage);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletId || !selectedWallet) { setError("Pilih wallet penerimaan terlebih dahulu."); return; }
    if (!Number.isFinite(amount) || amount <= 0 || amount > summary.outstanding) { setError("Nominal harus positif dan tidak boleh melebihi sisa tagihan."); return; }

    try {
      setError("");
      setIsSaving(true);
      await FinanceApi.recordInvoicePayment({
        invoice_id: invoice.id,
        amount_paid: amount,
        wallet_id: walletId,
        proof_url: proofUrl,
        verified_by: verifiedBy,
        notes,
      });

      // Optionally trigger n8n receipt webhook
      const webhookUrl =
        process.env.NEXT_PUBLIC_N8N_WEBHOOK_PAYMENT_RECEIPT ||
        "https://n8n.webhook.internal/payment-receipt";

      sendWebhookToN8n(webhookUrl, {
        event: "payment.verified",
        payload: receiptPayload,
        formatted_message: receiptMessage,
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || "Pembayaran gagal dicatat.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Verifikasi: ${invoice.invoice_number}`}
      description="Catat nominal yang diterima ke wallet. Pembayaran dapat dicicil sebagian."
      maxWidth="md"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose} className="shrink-0 font-bold">
            Batal
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={loadingWallets || isSaving || !wallets.length || summary.outstanding <= 0}
            variant="lime"
            className="flex-1 sm:flex-initial gap-1.5 font-black shadow-lime-glow"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>
              {isSaving
                ? "Menyimpan..."
                : amount >= summary.outstanding
                ? "Catat & Lunas"
                : "Catat Pembayaran"}
            </span>
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleVerify} className="space-y-4">
        {/* Invoice Summary */}
        <div className="rounded-[18px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-4 text-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="font-medium text-[var(--app-ink-muted)]">Penyewa & Kamar</span>
            <span className="text-right font-extrabold text-[var(--app-ink-strong)]">
              {invoice.tenant_name || "Penghuni"} · {invoice.room_number || "—"}
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-[var(--app-border-soft)] pt-2.5 text-[11px] tabular-nums">
            <div>
              <span className="block text-[var(--app-ink-muted)]">Tagihan</span>
              <strong className="mt-1 block font-extrabold text-[var(--app-ink-strong)]">
                {formatRupiah(invoice.total_amount)}
              </strong>
            </div>
            <div>
              <span className="block text-[var(--app-ink-muted)]">Terbayar</span>
              <strong className="mt-1 block font-extrabold text-[var(--app-ink-strong)]">
                {formatRupiah(summary.paid)}
              </strong>
            </div>
            <div>
              <span className="block text-[var(--app-ink-muted)]">Sisa</span>
              <strong className="mt-1 block font-black text-emerald-700 dark:text-[#D9FF43]">
                {formatRupiah(summary.outstanding)}
              </strong>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-amount`}>Nominal Diterima (Rp) *</label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-[var(--app-ink-muted)]">
                Rp
              </span>
              <input
                id={`${formId}-amount`}
                required
                type="text"
                inputMode="numeric"
                maxLength={20}
                value={formatRupiahInput(amount)}
                onChange={(event) => setAmount(parseRupiahInput(event.target.value))}
                className="app-input pl-10 tabular-nums"
              />
            </div>
            <span className="text-[11px] font-medium tabular-nums text-[var(--app-ink-muted)]">
              Maksimum {formatRupiah(summary.outstanding)}
            </span>
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-wallet`}>Masuk ke Wallet *</label>
            <select
              id={`${formId}-wallet`}
              required
              value={walletId}
              disabled={loadingWallets || !wallets.length}
              onChange={(event) => setWalletId(event.target.value)}
              className="app-select"
            >
              <option value="">{loadingWallets ? "Memuat wallet..." : "Pilih wallet / rekening"}</option>
              {wallets.map((wallet) => (
                <option key={wallet.id} value={wallet.id}>
                  {walletCategoryLabel(wallet)} · {wallet.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!wallets.length && !loadingWallets && (
          <p className="rounded-[14px] border border-orange-400/25 bg-orange-400/10 p-3 text-xs font-medium text-orange-700 dark:text-orange-200">
            Belum ada wallet kas untuk properti ini. Tambahkan wallet di Keuangan → Transaksi → Rekening & Kas.
          </p>
        )}

        {/* Proof of Payment Preview */}
        <div className="app-field">
          <span className="app-label">Bukti Struk Transfer / Kuitansi</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSimulateProofUpload}
              className="flex min-h-[44px] sm:min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[13px] border border-dashed border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3.5 py-2.5 text-xs font-bold text-[var(--app-ink-strong)] transition-colors active:scale-[0.98] hover:bg-[var(--app-surface)]"
            >
              <UploadCloud className="h-4 w-4 text-[var(--app-ink)]" />
              <span>{proofUrl ? "Bukti Terlampir (Demo)" : "Upload Bukti Transfer"}</span>
            </button>
            {proofUrl && (
              <Badge variant="success" className="gap-1 text-[10px]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Terlampir
              </Badge>
            )}
          </div>
        </div>

        {/* Verified By & Notes */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="app-field">
            <label htmlFor={`${formId}-verifier`}>Diverifikasi Oleh</label>
            <input
              id={`${formId}-verifier`}
              type="text"
              value={verifiedBy}
              onChange={(e) => setVerifiedBy(e.target.value)}
              className="app-input"
            />
          </div>

          <div className="app-field">
            <label htmlFor={`${formId}-notes`}>Catatan Internal</label>
            <input
              id={`${formId}-notes`}
              type="text"
              placeholder="Sesuai mutasi bank"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="app-input"
            />
          </div>
        </div>

        {/* WhatsApp Receipt Preview */}
        <div className="rounded-[16px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-3.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[var(--app-ink-strong)]">
              Format Kuitansi Digital WA
            </span>
            <button
              type="button"
              data-compact-target="true"
              onClick={handleCopyReceipt}
              className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[var(--app-ink-strong)] hover:underline dark:text-[#D9FF43]"
            >
              {isCopied ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              <span>{isCopied ? "Tersalin!" : "Salin Kuitansi"}</span>
            </button>
          </div>
          <p className="mt-1.5 whitespace-pre-wrap font-mono text-[11px] text-[var(--app-ink-muted)]">
            {receiptMessage.slice(0, 150)}...
          </p>
        </div>

        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-500">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
