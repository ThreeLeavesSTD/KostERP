"use client";

import React, { useState } from "react";
import { ChevronDown, Edit2, FileText, Phone, Trash2, DoorClosed } from "lucide-react";
import type { Lease, Room, Tenant } from "@/types";
import { SwipeableRow, type SwipeAction } from "@/components/ui/swipeable-row";
import { triggerHaptic } from "@/lib/fluid-motion";

export function TenantMobileList({
  tenants,
  leases,
  rooms,
  loading,
  onEdit,
  onDelete,
  onPreviewId,
}: {
  tenants: Tenant[];
  leases: Lease[];
  rooms: Room[];
  loading: boolean;
  onEdit: (tenant: Tenant) => void;
  onDelete: (tenant: Tenant) => void;
  onPreviewId: (url: string) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (!tenants.length) {
    return (
      <p
        role="status"
        className="rounded-[22px] border border-[var(--app-border)] bg-[var(--app-surface)] p-6 text-center text-sm text-[var(--app-ink-muted)] sm:hidden"
      >
        {loading ? "Memuat penghuni..." : "Tidak ada penghuni sesuai pencarian."}
      </p>
    );
  }

  return (
    <div className="space-y-2 sm:hidden">
      <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-[var(--app-ink-muted)]">
        <span className="tabular-nums">{tenants.length} Penghuni</span>
        <span>Geser kiri untuk Edit / Hapus</span>
      </div>

      <div className="app-feed-group app-feed-divider">
        {tenants.map((tenant) => {
          const lease = leases.find(
            (row) => row.tenant_id === tenant.id && row.status === "active"
          );
          const room = rooms.find(
            (row) => row.tenant_id === tenant.id || row.current_tenant?.id === tenant.id
          );
          const roomNumber = lease?.room_number || room?.room_number;
          const isExpanded = expandedId === tenant.id;
          const initials =
            tenant.full_name
              .split(" ")
              .filter(Boolean)
              .map((p) => p[0] || "")
              .slice(0, 2)
              .join("")
              .toUpperCase() || "P";

          const swipeActions: SwipeAction[] = [
            {
              id: "edit",
              label: "Edit",
              icon: <Edit2 className="h-4 w-4" />,
              tone: "neutral",
              onClick: () => onEdit(tenant),
            },
            {
              id: "delete",
              label: "Hapus",
              confirmLabel: "Yakin?",
              icon: <Trash2 className="h-4 w-4" />,
              tone: "danger",
              onClick: () => onDelete(tenant),
            },
          ];

          return (
            <SwipeableRow key={tenant.id} actions={swipeActions}>
              <article className="min-w-0 p-4">
                <div className="flex items-center gap-3">
                  {/* Circular Avatar */}
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#3A2419] text-xs font-black text-[#FFAD18] border border-[#513C30]/40">
                    {initials}
                  </div>

                  {/* Tap-to-Expand Identity */}
                  <button
                    type="button"
                    data-compact-target="true"
                    aria-expanded={isExpanded}
                    onClick={() => {
                      triggerHaptic(5);
                      setExpandedId(isExpanded ? null : tenant.id);
                    }}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left transition-transform active:scale-[0.99]"
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-extrabold text-[var(--app-ink-strong)]">
                        {tenant.full_name}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {roomNumber ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FFAD18] px-2 py-0.5 text-[10px] font-black text-[#382317] tabular-nums">
                            <DoorClosed className="h-2.5 w-2.5" />
                            Kamar {roomNumber}
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 rounded-full bg-[var(--app-surface-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--app-ink-muted)]">
                            Belum aktif sewa
                          </span>
                        )}
                      </div>
                    </div>

                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-[var(--app-ink-subtle)] transition-transform duration-200 ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </div>

                {/* Direct WhatsApp Quick Action Pill */}
                <div className="mt-3 flex items-center gap-2">
                  <a
                    href={`https://wa.me/${tenant.phone_number.replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-b from-[#FFDA91] to-[#FFAD18] px-3.5 text-xs font-black text-[#382317] shadow-xs transition-transform active:scale-[0.97] tabular-nums"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>{tenant.phone_number}</span>
                  </a>

                  {tenant.id_card_url && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(5);
                        onPreviewId(tenant.id_card_url!);
                      }}
                      className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3.5 text-xs font-bold text-[var(--app-ink-strong)] transition-transform active:scale-95 shrink-0"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>KTP</span>
                    </button>
                  )}
                </div>

                {/* Expandable Details */}
                {isExpanded && (
                  <div className="mt-3 space-y-2.5 border-t border-[var(--app-border-soft)] pt-3 animate-in fade-in slide-in-from-top-1 duration-150">
                    <dl className="space-y-1.5 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="text-[var(--app-ink-muted)]">NIK</dt>
                        <dd className="font-mono font-semibold text-[var(--app-ink-strong)] tabular-nums break-all">
                          {tenant.id_card_number || "Belum diisi"}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-[var(--app-ink-muted)]">Kontak darurat</dt>
                        <dd className="text-right font-semibold text-[var(--app-ink-strong)]">
                          {tenant.emergency_contact_name
                            ? `${tenant.emergency_contact_name} (${tenant.emergency_contact_relation || "Keluarga"})`
                            : "Belum diisi"}
                        </dd>
                      </div>
                      {tenant.emergency_contact_phone && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-[var(--app-ink-muted)]">No. darurat</dt>
                          <dd className="font-mono font-semibold text-[var(--app-ink-strong)] tabular-nums">
                            {tenant.emergency_contact_phone}
                          </dd>
                        </div>
                      )}
                    </dl>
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
