"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Bot,
  Sparkles,
  Send,
  User,
  Zap,
  Building2,
  Receipt,
  Copy,
  Check,
  Trash2,
  RefreshCw,
  Volume2,
  VolumeX,
  X,
  Maximize2,
  Minimize2,
  ChevronDown,
  MessageSquare,
  Radio,
} from "lucide-react";
import { KostApiClient } from "@/lib/api-client";
import { formatRupiah, formatDateIndo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { notify } from "@/lib/notify";
import { sendChatbotMessageToN8n } from "@/lib/n8n/webhook-client";
import { AdaptiveMessageContent } from "@/components/assistant/adaptive-card";
import { AiIcon } from "@/components/ui/ai-icon";
import { triggerHaptic, useSwipeDownSheet } from "@/lib/fluid-motion";

interface Message {
  id: string;
  sender: "user" | "assistant";
  text: string;
  timestamp: string;
  source?: "n8n_webhook" | "local_concierge" | "connection_error";
  actionType?: "rooms" | "invoices" | "electricity" | "revenue" | "cashflow" | "general";
  actionData?: any;
}

interface FloatingAIChatbotProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  initialPrompt?: string;
  onClearInitialPrompt?: () => void;
  onNavigateTab?: (tab: string) => void;
}

const DEFAULT_WELCOME_MESSAGE: Message = {
  id: "msg-welcome",
  sender: "assistant",
  text: "Halo! Saya **BeeKost AI Concierge**, asisten cerdas untuk operasional kost Anda. Tanyakan tentang kamar kosong, tagihan sewa, token listrik, atau keuangan kas kapan saja sambil membuka menu lain.",
  timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
  source: "n8n_webhook",
};

export function FloatingAIChatbot({
  isOpen,
  onToggle,
  onClose,
  initialPrompt,
  onClearInitialPrompt,
  onNavigateTab,
}: FloatingAIChatbotProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<
    "connected" | "standby" | "disconnected" | "checking" | "warning"
  >("standby");

  // Load saved session messages from localStorage if available
  const [messages, setMessages] = useState<Message[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("kost_ai_chat_session");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {}
    }
    return [DEFAULT_WELCOME_MESSAGE];
  });

  const [inputPrompt, setInputPrompt] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const headerGrabRef = useRef<HTMLDivElement>(null);

  useSwipeDownSheet(sheetRef, headerGrabRef, isOpen, onClose);

  // Persist messages to localStorage whenever they change
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("kost_ai_chat_session", JSON.stringify(messages));
      } catch {}
    }
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [messages, isTyping, isOpen]);

  // Handle incoming initial prompt from other components
  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      handleUserSubmit(initialPrompt.trim());
      if (onClearInitialPrompt) {
        onClearInitialPrompt();
      }
    }
  }, [initialPrompt]);

  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    notify.success("Disalin", "Teks balasan disalin ke clipboard.");
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleSpeakText = (text: string, id: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      notify.warning("Fitur Audio", "Browser Anda tidak mendukung text-to-speech.");
      return;
    }
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const cleanText = text.replace(/[*_#`~[\]()]/g, "");
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = "id-ID";
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    setSpeakingId(id);
    window.speechSynthesis.speak(utterance);
  };

  const handleClearHistory = () => {
    const fresh = [
      {
        ...DEFAULT_WELCOME_MESSAGE,
        id: `msg-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
      },
    ];
    setMessages(fresh);
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("kost_ai_chat_session");
      } catch {}
    }
    notify.success("Riwayat Dibersihkan", "Sesi chat telah disetel ulang.");
  };

  const handleTestWebhook = async () => {
    setIsTestingWebhook(true);
    setConnectionStatus("checking");
    try {
      const data = await sendChatbotMessageToN8n(
        "Ping connection test from Kost Concierge ERP"
      );
      if (data.success) {
        setConnectionStatus("connected");
        notify.success("n8n AI Terhubung", "Workflow n8n aktif dan merespons dengan sukses.");
      } else if (data.isTestInactive) {
        setConnectionStatus("standby");
        notify.warning("Mode Test Standby", "Workflow n8n belum di-trigger atau sedang standby.");
      } else if (data.isNoItemFound) {
        setConnectionStatus("warning");
        notify.warning("No Item Returned", "Periksa node output/Respond to Webhook di n8n.");
      } else {
        setConnectionStatus("disconnected");
        notify.error("Koneksi Gagal", data.error || data.hint || "Gagal menghubungi n8n.");
      }
    } catch (err: unknown) {
      setConnectionStatus("disconnected");
      const msg = err instanceof Error ? err.message : "Error saat ping test";
      notify.error("Koneksi Gagal", msg);
    } finally {
      setIsTestingWebhook(false);
    }
  };

  const handleUserSubmit = async (userText: string) => {
    if (!userText.trim()) return;

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: userText,
      timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputPrompt("");
    setIsTyping(true);

    try {
      const [rooms, invoices, metrics, electricity, complaints, cash] = await Promise.all([
        KostApiClient.getRooms().catch(() => []),
        KostApiClient.getInvoices().catch(() => []),
        KostApiClient.getDashboardSummary().catch(() => null),
        KostApiClient.getElectricityTransactions().catch(() => []),
        KostApiClient.getComplaints().catch(() => []),
        KostApiClient.getCashTransactions().catch(() => []),
      ]);

      const contextPayload = {
        totalRooms: rooms.length,
        availableRooms: rooms.filter((r) => r.status === "available").length,
        occupiedRooms: rooms.filter((r) => r.status === "occupied").length,
        unpaidInvoicesCount: invoices.filter((i) => i.status === "unpaid" || i.status === "overdue").length,
        totalUnpaidAmount: metrics?.totalUnpaidAmount || 0,
        occupancyRate: metrics?.occupancyRate || 0,
        electricityTransactionsCount: electricity.length,
        activeComplaintsCount: complaints.filter((c) => c.status === "pending" || c.status === "in_progress").length,
      };

      const n8nRes = await sendChatbotMessageToN8n(userText, contextPayload);

      if (n8nRes.success && n8nRes.reply) {
        setConnectionStatus("connected");
        const aiMsg: Message = {
          id: `ai-${Date.now()}`,
          sender: "assistant",
          text: n8nRes.reply,
          source: "n8n_webhook",
          actionType: n8nRes.actionType,
          actionData: n8nRes.actionData,
          timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
        };
        setMessages((prev) => [...prev, aiMsg]);
        return;
      }

      setConnectionStatus("disconnected");
      let disconnectText = "";
      if (n8nRes.isTestInactive) {
        disconnectText = `🔴 **Koneksi Terputus: Webhook n8n Belum Aktif (404)**\n\nAlur kerja n8n saat ini tidak aktif atau belum siap menerima trigger.\n\n👉 **Langkah:**\n1. Buka kanvas n8n Anda (*kostChatbotz*).\n2. Klik **'Execute workflow'** jika menggunakan Mode Test, atau aktifkan **Active = ON** di n8n.\n3. Kirim kembali pesan Anda.`;
      } else {
        disconnectText = `🔴 **Koneksi Terputus ke Server AI Agent**\n\nSistem tidak dapat terhubung ke webhook n8n (${n8nRes.error || "Gagal menjangkau server"}).\n\nSilakan periksa koneksi webhook n8n Anda.`;
      }

      const disconnectMsg: Message = {
        id: `ai-err-${Date.now()}`,
        sender: "assistant",
        text: disconnectText,
        source: "connection_error",
        timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, disconnectMsg]);
    } catch (err: any) {
      setConnectionStatus("disconnected");
      const errReply: Message = {
        id: `ai-err-${Date.now()}`,
        sender: "assistant",
        text: `🔴 **Koneksi Terputus:** ${err.message || "Gagal memproses permintaan."}`,
        source: "connection_error",
        timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, errReply]);
    } finally {
      setIsTyping(false);
    }
  };



  return (
    <>
      {/* 1. FLOATING LAUNCHER BUTTON (Desktop BeeAI Orb) */}
      {!isOpen && (
        <div className="fixed bottom-7 right-7 z-50 hidden md:flex items-center justify-center">
          <button
            type="button"
            onClick={onToggle}
            title="Buka BeeKost AI Concierge"
            aria-label="Buka BeeKost AI Concierge"
            className="relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-[#EFA928] bg-gradient-to-br from-[#FFF0CE] via-[#FFDA91] to-[#FFAD18] text-[#382317] shadow-[0_12px_28px_rgba(194,126,28,0.34),inset_0_1px_0_rgba(255,255,255,0.8)] hover:scale-[1.06] active:scale-95 transition-[transform,box-shadow,border-color] duration-200 cursor-pointer group"
          >
            <img
              src="/mascots/beekost-assistant.png"
              alt=""
              aria-hidden="true"
              className="h-10 w-10 object-contain transition-transform duration-200 group-hover:scale-110"
            />
          </button>
        </div>
      )}

      {/* 2. FLOATING CHAT POP-UP / MOBILE BOTTOM SHEET (When Opened) */}
      {isOpen && (
        <>
          {/* Mobile backdrop scrim */}
          <div
            aria-hidden="true"
            onClick={() => {
              triggerHaptic(5);
              onClose();
            }}
            className="fixed inset-0 z-40 bg-[#1A110E]/45 backdrop-blur-xs md:hidden animate-in fade-in duration-200"
          />
          <div
            ref={sheetRef}
            data-no-ptr="true"
            className={`fixed z-50 transition-[transform,opacity,width,height] duration-300 ease-out flex flex-col bg-[#FFFDF8]/96 dark:bg-[#251915]/96 backdrop-blur-[28px] border border-[#EADBC8] dark:border-[#513C30] border-b-0 md:border-b shadow-[0_24px_64px_rgba(56,35,23,0.28)] overflow-hidden ${
              isExpanded
                ? "inset-x-0 bottom-0 top-auto h-[92dvh] rounded-t-[28px] rounded-b-none md:inset-auto md:bottom-7 md:right-7 md:w-[680px] md:h-[calc(100dvh-80px)] md:max-h-[780px] md:rounded-[28px]"
                : "inset-x-0 bottom-0 top-auto h-[88dvh] rounded-t-[28px] rounded-b-none md:inset-auto md:bottom-7 md:right-7 md:w-[420px] md:h-[590px] md:max-h-[82dvh] md:rounded-[28px]"
            }`}
            style={{ animation: "popupSpringIn 0.34s var(--app-spring-sheet)" }}
          >
            {/* Top Laser Sweep Beam */}
            <div className="popup-laser-beam shrink-0" />

            {/* Mobile Swipe-Down Grabber + Header Bar */}
            <div ref={headerGrabRef} className="app-sheet-grabber-zone border-b border-[#EADBC8] dark:border-[#513C30] bg-[#FFF8ED]/90 dark:bg-[#35231C]/90 shrink-0">
              <div className="mx-auto mt-2.5 h-1 w-[38px] rounded-full bg-[#8F7968]/35 md:hidden" aria-hidden="true" />
              <div className="flex items-center justify-between px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF0CE] border border-[#E6B85C] dark:bg-[#251915] dark:border-[#513C30]">
                    <img src="/mascots/beekost-assistant.png" alt="" aria-hidden="true" className="h-7 w-7 object-contain" />
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#FFF8ED] dark:ring-[#35231C] ${
                        connectionStatus === "connected"
                          ? "bg-[#397A54]"
                          : connectionStatus === "checking" || connectionStatus === "warning"
                          ? "bg-[#FFAD18]"
                          : connectionStatus === "standby"
                          ? "bg-[#8F7968]"
                          : "bg-[#B85B48]"
                      }`}
                    />
                  </div>

                  <div>
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-xs font-black text-[#382317] dark:text-[#FFF8F0] leading-none">
                        BeeKost AI Concierge
                      </h3>
                      <span className="rounded-full border border-[#E6A83A] bg-gradient-to-r from-[#FFDA91] to-[#FFAD18] px-1.5 py-0.5 text-[9px] font-black text-[#382317] leading-tight">
                        PRO
                      </span>
                    </div>
                    <p className="text-[10px] font-semibold text-[#8F7968] dark:text-[#C8B5A5] mt-0.5">
                      {connectionStatus === "connected"
                        ? "Online • n8n Spatial Agent"
                        : connectionStatus === "checking"
                        ? "Memeriksa Koneksi..."
                        : connectionStatus === "standby"
                        ? "Belum terhubung"
                        : connectionStatus === "warning"
                        ? "n8n memberi peringatan"
                        : "Koneksi Terputus"}
                    </p>
                  </div>
                </div>

                {/* Header Control Action Buttons */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleTestWebhook}
                    disabled={isTestingWebhook}
                    title="Ping Test Koneksi Webhook"
                    aria-label="Uji koneksi webhook AI"
                    className="flex h-9 w-9 items-center justify-center rounded-full text-[#8F7968] hover:text-[#382317] hover:bg-[#FFF0CE] dark:text-[#C8B5A5] dark:hover:text-[#FFF8F0] dark:hover:bg-[#49322C] transition-colors active:scale-90"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isTestingWebhook ? "animate-spin text-[#F98419]" : ""}`} />
                  </button>

                  <button
                    type="button"
                    onClick={handleClearHistory}
                    title="Hapus Riwayat Chat"
                    aria-label="Hapus riwayat chat"
                    className="flex h-9 w-9 items-center justify-center rounded-full text-[#8F7968] hover:text-[#B85B48] hover:bg-[#B85B48]/10 dark:text-[#C8B5A5] dark:hover:text-[#FFB4A3] transition-colors active:scale-90"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsExpanded(!isExpanded)}
                    title={isExpanded ? "Kecilkan Tampilan" : "Perbesar Tampilan"}
                    aria-label={isExpanded ? "Kecilkan tampilan chat" : "Perbesar tampilan chat"}
                    className="hidden h-9 w-9 items-center justify-center rounded-full text-[#8F7968] hover:text-[#382317] hover:bg-[#FFF0CE] dark:text-[#C8B5A5] dark:hover:text-[#FFF8F0] dark:hover:bg-[#49322C] transition-colors md:inline-flex active:scale-90"
                  >
                    {isExpanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(5);
                      onClose();
                    }}
                    aria-label="Tutup chatbot"
                    title="Tutup / Minimalkan Pop-up"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-[#FFF0CE] text-[#382317] hover:brightness-95 dark:bg-[#49322C] dark:text-[#FFF3E5] transition-colors active:scale-90"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 p-3.5 sm:p-4 overflow-y-auto space-y-3.5 hide-scrollbar">
            {messages.map((msg) => {
              const isAssistant = msg.sender === "assistant";
              return (
                <div
                  key={msg.id}
                  className={`flex gap-2.5 ${isAssistant ? "items-start" : "items-start justify-end"}`}
                >
                  {isAssistant && (
                    <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#FFF0CE] border border-[#E6B85C] dark:bg-[#35231C] dark:border-[#513C30] mt-0.5 shadow-xs">
                      <img src="/mascots/beekost-assistant.png" alt="" aria-hidden="true" className="h-5 w-5 object-contain" />
                    </div>
                  )}

                  <div className={`max-w-[85%] space-y-1.5 ${isAssistant ? "items-start" : "items-end"}`}>
                    <div
                      className={
                        isAssistant
                          ? "chat-bubble-assistant"
                          : "chat-bubble-user"
                      }
                    >
                      {isAssistant ? (
                        <AdaptiveMessageContent
                          content={msg.text}
                          onNavigateTab={onNavigateTab}
                        />
                      ) : (
                        <div className="whitespace-pre-wrap">{msg.text}</div>
                      )}

                      {/* Interactive Action: Unpaid Invoices */}
                      {msg.actionType === "invoices" && msg.actionData && (
                        <div className="mt-2.5 space-y-1.5 border-t border-[var(--app-border-soft)] pt-2">
                          {msg.actionData.slice(0, 2).map((inv: any) => (
                            <div
                              key={inv.id}
                              className="flex items-center justify-between rounded-xl bg-[var(--app-canvas)] p-2 border border-[var(--app-border)] text-[11px]"
                            >
                              <div>
                                <p className="font-bold text-[var(--app-ink-strong)] truncate max-w-[140px]">
                                  Kamar {inv.room_number} · {inv.tenant_name}
                                </p>
                                <p className="text-[10px] text-[#B85B48] dark:text-[#FFB4A3] font-bold">
                                  {formatRupiah(inv.total_amount)}
                                </p>
                              </div>
                              <Button
                                size="sm"
                                variant="default"
                                onClick={() => onNavigateTab && onNavigateTab("billing")}
                                className="h-6 px-2 text-[10px] font-bold"
                              >
                                Buka
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Interactive Action: Cashflow */}
                      {msg.actionType === "cashflow" && (
                        <div className="mt-2 pt-2 border-t border-[var(--app-border-soft)] flex justify-end">
                          <Button
                            size="sm"
                            variant="honey"
                            onClick={() => onNavigateTab && onNavigateTab("cashflow")}
                            className="h-6 px-2.5 text-[10px] font-black shadow-honey-glow"
                          >
                            Buka Menu Kas ↗
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* Footer icons for Assistant */}
                    {isAssistant && (
                      <div className="flex items-center gap-2.5 px-1 text-[10px] text-[var(--app-ink-muted)] font-medium">
                        <span>{msg.timestamp}</span>
                        <button
                          onClick={() => handleCopyText(msg.text, msg.id)}
                          className="hover:text-[var(--app-ink-strong)] flex items-center gap-0.5 cursor-pointer"
                          title="Salin balasan"
                        >
                          {copiedId === msg.id ? (
                            <Check className="h-2.5 w-2.5 text-[#397A54]" />
                          ) : (
                            <Copy className="h-2.5 w-2.5" />
                          )}
                          <span>{copiedId === msg.id ? "Tersalin" : "Salin"}</span>
                        </button>
                        <button
                          onClick={() => handleSpeakText(msg.text, msg.id)}
                          className="hover:text-[var(--app-ink-strong)] flex items-center gap-0.5 cursor-pointer"
                          title="Bacakan teks"
                        >
                          {speakingId === msg.id ? (
                            <VolumeX className="h-2.5 w-2.5 text-[#F98419]" />
                          ) : (
                            <Volume2 className="h-2.5 w-2.5" />
                          )}
                          <span>{speakingId === msg.id ? "Stop" : "Baca"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isTyping && (
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#FFF0CE] border border-[#E6B85C] dark:bg-[#35231C] dark:border-[#513C30]">
                  <img src="/mascots/beekost-assistant.png" alt="" aria-hidden="true" className="h-5 w-5 object-contain" />
                </div>
                <div className="rounded-2xl bg-[var(--app-surface-subtle)] p-2.5 text-xs text-[var(--app-ink)] flex items-center gap-1.5 border border-[var(--app-border)]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#F98419] animate-bounce" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#F98419] animate-bounce [animation-delay:0.2s]" />
                  <span className="h-1.5 w-1.5 rounded-full bg-[#F98419] animate-bounce [animation-delay:0.4s]" />
                  <span className="ml-1 text-[11px] font-semibold">BeeAI sedang menganalisis...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Form */}
          <div className="p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-[#EADBC8] dark:border-[#513C30] bg-[#FFF8ED]/90 dark:bg-[#35231C]/90 shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                triggerHaptic(6);
                handleUserSubmit(inputPrompt);
              }}
              className="flex items-center rounded-full border border-[#EADBC8] dark:border-[#513C30] bg-[#FFFDF8] dark:bg-[#251915] p-1 pl-4 focus-within:border-[#F98419] focus-within:ring-2 focus-within:ring-[#FFAD18]/25 shadow-spatial transition-all gap-1.5"
            >
              <input
                ref={inputRef}
                type="text"
                enterKeyHint="send"
                placeholder="Tanyakan kamar, tagihan, token, dll..."
                value={inputPrompt}
                onChange={(e) => setInputPrompt(e.target.value)}
                className="flex-1 bg-transparent text-base md:text-xs text-[#382317] dark:text-[#FFF3E5] placeholder:text-[#A6907E] dark:placeholder:text-[#C8B5A5]/70 !border-0 !shadow-none !ring-0 outline-none font-medium"
              />

              <Button
                type="submit"
                disabled={!inputPrompt.trim() && isTyping}
                className="h-10 w-10 md:h-8 md:w-8 rounded-full border border-[#EFA928] bg-gradient-to-r from-[#FFDA91] via-[#FFBD45] to-[#FFA51C] text-[#382317] p-0 flex items-center justify-center shrink-0 shadow-honey-glow font-black cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            </form>
          </div>
        </div>
        </>
      )}
    </>
  );
}

