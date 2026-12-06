"use client";

import type { ReactNode } from "react";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import { localDate, monthRange, type DateRange } from "@/lib/finance";
import { formatRupiah } from "@/lib/utils";
import { SegmentedControl } from "@/components/ui/segmented-control";

export const inputClass = "min-h-11 w-full min-w-0 rounded-[13px] border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2.5 text-base sm:text-sm text-[var(--app-ink-strong)] outline-none transition-all focus:border-[#FFAD18] focus:shadow-[0_0_0_3px_rgba(255,173,24,0.22)] [color-scheme:light] dark:[color-scheme:dark]";
export const secondaryButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[var(--app-border)] bg-[var(--app-surface)] px-4 py-2.5 text-xs font-semibold text-[var(--app-ink-strong)] transition active:scale-[0.96] hover:bg-[var(--app-pill)] disabled:opacity-40";
export const primaryButton = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#FFDA91] via-[#FFBD45] to-[#FFA51C] px-5 py-2.5 text-xs font-bold text-[#382317] shadow-honey-glow transition active:scale-[0.96] hover:brightness-105 disabled:opacity-40";
export const chartTooltip = { backgroundColor: "var(--finance-chart-surface)", border: "1px solid var(--finance-border)", borderRadius: 12, color: "var(--finance-fg)", fontSize: 12 };
export const chartMoney = (value: number) => value === 0 ? "0" : Math.abs(value) >= 1000000 ? `${(value / 1000000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt` : `${(value / 1000).toLocaleString("id-ID", { maximumFractionDigits: 0 })} rb`;
export const moneyTooltip = (value: number) => formatRupiah(value);
export const percent = (value: number | null) => value === null ? "—" : `${value.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;

export function Panel({ title, description, action, children, className = "" }: { title?: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`min-w-0 rounded-2xl border border-[var(--app-border)] bg-[var(--app-surface)] p-4 sm:p-6 shadow-xs ${className}`}>
    {(title || action) && <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1"><h3 className="text-sm font-semibold text-[var(--app-ink-strong)]">{title}</h3>{description && <p className="mt-1 text-xs leading-relaxed text-[var(--app-muted)]">{description}</p>}</div>{action}</div>}
    {children}
  </section>;
}
export function Empty({ text = "Belum ada data pada periode ini." }: { text?: string }) {
  return <div className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--app-border)] bg-[var(--app-surface-2)]/50 px-5 py-8 text-center text-sm text-[var(--app-muted)]"><img src="/mascots/beekost-billing.webp" alt="" aria-hidden="true" className="h-14 w-14 object-contain" /><span>{text}</span></div>;
}
export function Kpi({ label, value, note, lime = false, icon }: { label: string; value: string; note: string; lime?: boolean; icon?: ReactNode }) {
  return <div className={`min-w-0 rounded-2xl border p-4 sm:p-5 ${lime ? "border-[#FFAD18] bg-gradient-to-br from-[#FFEBC1] via-[#FFD582] to-[#FFBD45] text-[#382317] shadow-honey-glow" : "border-[var(--app-border)] bg-[var(--app-surface)] text-[var(--app-ink-strong)]"}`}>
    <div className={`flex items-center justify-between gap-2 text-xs font-medium ${lime ? "text-[#6E4427]" : "text-[var(--app-muted)]"}`}><span>{label}</span>{icon || <ArrowUpRight size={15} />}</div>
    <p className="mt-3 break-words text-xl font-semibold tracking-tight tabular-nums sm:mt-4 sm:text-2xl xl:text-[27px]">{value}</p>
    <p className={`mt-3 text-[11px] leading-relaxed ${lime ? "text-[#6E4427]" : "text-[var(--app-muted)]"}`}>{note}</p>
  </div>;
}
export function MonthPicker({ month, onChange }: { month: string; onChange: (value: string) => void }) {
  return <label className="inline-flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface)] px-3 py-2 text-[var(--app-muted)] sm:flex-none"><CalendarDays size={15} className="shrink-0" /><span className="sr-only">Bulan laporan</span><input type="month" value={month} onChange={e => e.target.value && onChange(e.target.value)} className="min-w-0 w-full bg-transparent text-base sm:text-xs text-[var(--app-ink-strong)] outline-none [color-scheme:light] dark:[color-scheme:dark]" /></label>;
}
export function RangePicker({ month, mode, range, onMode, onRange }: { month: string; mode: string; range: DateRange; onMode: (value: string) => void; onRange: (value: DateRange) => void }) {
  return <div className="flex flex-wrap items-center gap-2.5">
    <SegmentedControl
      ariaLabel="Jenis periode laporan"
      shape="rounded"
      value={(mode === "ytd" || mode === "custom" ? mode : "month") as "month" | "ytd" | "custom"}
      onChange={(nextMode) => {
        onMode(nextMode);
        if (nextMode === "month") onRange(monthRange(month));
        if (nextMode === "ytd") onRange({ start: `${month.slice(0, 4)}-01-01`, end: monthRange(month).end > localDate() && month.slice(0, 4) === localDate().slice(0, 4) ? localDate() : monthRange(month).end });
      }}
      className="sm:w-[270px]"
      options={[
        { value: "month", label: "Bulanan" },
        { value: "ytd", label: "YTD" },
        { value: "custom", label: "Kustom" },
      ]}
    />
    {mode === "custom" && <div className="flex w-full items-center gap-2 sm:w-auto"><input aria-label="Tanggal mulai" type="date" value={range.start} max={range.end} onChange={e => e.target.value && onRange({ ...range, start: e.target.value })} className={`${inputClass} !text-xs sm:!w-auto`} /><span className="text-neutral-500">–</span><input aria-label="Tanggal selesai" type="date" value={range.end} min={range.start} onChange={e => e.target.value && onRange({ ...range, end: e.target.value })} className={`${inputClass} !text-xs sm:!w-auto`} /></div>}
  </div>;
}
