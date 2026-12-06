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
  WifiOff,
  Volume2,
  VolumeX,
  Info,
} from "lucide-react";
import { KostApiClient } from "@/lib/api-client";
import { formatRupiah, formatDateIndo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { notify } from "@/lib/notify";
import { sendChatbotMessageToN8n } from "@/lib/n8n/webhook-client";
import { AdaptiveMessageContent } from "@/components/assistant/adaptive-card";

interface Message {
  id: string;
  sender: "user" | "assistant";
  text: string;
  timestamp: string;
  source?: "n8n_webhook" | "local_concierge" | "connection_error";
  actionType?: "rooms" | "invoices" | "electricity" | "revenue" | "cashflow" | "general";
  actionData?: any;
}

interface AIAssistantViewProps {
  initialPrompt?: string;
  onNavigateTab?: (tab: string) => void;
  onClearInitialPrompt?: () => void;
}

export function AIAssistantView({
  initialPrompt,
  onNavigateTab,
  onClearInitialPrompt,
}: AIAssistantViewProps) {
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<
    "connected" | "standby" | "disconnected" | "checking" | "warning"
  >("standby");

  const [messages, setMessages] = useState<Message[]>([
    {
      id: "msg-welcome",
      sender: "assistant",
      text: "Halo! Saya **BeeKost AI Concierge**, asisten cerdas untuk otomasi operasional kost Anda. Terhubung langsung dengan sistem kamar, billing sewa, token listrik, dan n8n AI Agent. Ada yang bisa saya bantu hari ini?",
      timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
      source: "n8n_webhook",
    },
  ]);
  const [inputPrompt, setInputPrompt] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [userName, setUserName] = useState("Pengelola Kost");

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Load user profile name if available
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("kost_user_profile");
        if (stored) {
          const parsed = JSON.parse(stored);
          if (parsed.full_name || parsed.name) {
            setUserName(parsed.full_name || parsed.name);
          }
        }
      } catch {
        // Fallback default
      }
    }
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  // Handle incoming initial prompt from dashboard quick assistant
  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      handleUserSubmit(initialPrompt.trim());
      if (onClearInitialPrompt) {
        onClearInitialPrompt();
      }
    }
  }, [initialPrompt]);

  // Hero Quick Start Cards (3 Operational Cards matching BeeKost branding & features)
  const heroActionCards = [
    {
      title: "Kamar & Okupansi",
      desc: "Cek kamar kosong siap huni, fasilitas & okupansi unit.",
      query: "Cek kamar yang masih kosong dan siap huni",
      icon: Building2,
      sample: '“Cek kamar yang masih kosong dan siap huni”',
    },
    {
      title: "Tagihan & Piutang Sewa",
      desc: "Pantau invoice jatuh tempo & penagihan WhatsApp penghuni.",
      query: "Cek daftar tagihan sewa yang belum dibayar",
      icon: Receipt,
      sample: '“Cek daftar tagihan sewa yang belum dibayar”',
    },
    {
      title: "Distribusi Token Listrik",
      desc: "Hitung laba bersih token PLN & margin transaksi bulan ini.",
      query: "Berapa keuntungan distribusi token listrik bulan ini?",
      icon: Zap,
      sample: '“Berapa keuntungan distribusi token listrik bulan ini?”',
    },
  ];


  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    notify.success("Disalin", "Teks berhasil disalin ke clipboard.");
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
        notify.warning("No Item Returned", "Periksa node output/Respond to Webhook di alur n8n.");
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
      // 1. Fetch live metrics & property context to send along with prompt to n8n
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

      // 2. Dispatch query to n8n Webhook via env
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

      // 3. Fallback jika alur n8n belum merespons
      setConnectionStatus("disconnected");
      let disconnectText = "";
      if (n8nRes.isTestInactive) {
        disconnectText = `🔴 **Koneksi Terputus: Webhook n8n Belum Aktif (404)**\n\nAlur kerja n8n saat ini tidak aktif atau belum siap menerima trigger.\n\n👉 **Langkah Penanganan:**\n1. Buka kanvas n8n Anda (*kostChatbotz*).\n2. Klik tombol **'Execute workflow'** jika menggunakan Mode Test, atau aktifkan **Active = ON** di n8n.\n3. Kirim kembali pesan Anda untuk memproses melalui AI Agent.`;
      } else if (n8nRes.isNoItemFound) {
        disconnectText = `🔴 **Koneksi Terputus: Tidak Ada Respon Dari Alur n8n**\n\nPesan terkirim ke webhook n8n, namun alur kerja n8n selesai tanpa mengembalikan data balasan (*No item to return was found*).\n\n👉 Pastikan node **AI Agent** atau LLM Anda terhubung ke node **'Respond to Webhook'** di kanvas n8n.`;
      } else if (n8nRes.error || n8nRes.status) {
        const errorDetail = n8nRes.error || n8nRes.hint || "Terjadi error pada alur kerja n8n.";
        disconnectText = `🔴 **Koneksi Terputus: Terjadi Error pada Alur n8n (${n8nRes.status || 500})**\n\nWebhook n8n menerima request, namun terjadi error saat dieksekusi oleh AI Agent.\n\n⚠️ **Rincian Error:**\n\`\`\`\n${errorDetail.slice(0, 300)}\n\`\`\`\n👉 Periksa tab **Executions** di n8n untuk melihat node yang mengalami error.`;
      } else {
        disconnectText = `🔴 **Koneksi Terputus ke AI Agent n8n**\n\nTidak dapat terhubung ke webhook n8n yang terkonfigurasi di file environment (.env).\n\n👉 Pastikan server n8n Anda aktif dan parameter N8N_WEBHOOK_CHATBOT di file env sudah benar.`;
      }

      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: "assistant",
        text: disconnectText,
        source: "connection_error",
        timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } catch (err: unknown) {
      setConnectionStatus("disconnected");
      const errMsg = err instanceof Error ? err.message : "Network error";
      const aiMsg: Message = {
        id: `ai-${Date.now()}`,
        sender: "assistant",
        text: `🔴 **Koneksi Terputus: Gagal Menghubungi Host n8n**\n\nTerjadi kegagalan jaringan saat menghubungi webhook n8n:\n*${errMsg}*.\n\n👉 Periksa koneksi internet Anda atau pastikan server n8n sedang berjalan.`,
        source: "connection_error",
        timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
      };
      setMessages((prev) => [...prev, aiMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleClearChat = async () => {
    const ok = await notify.confirm({
      title: "Bersihkan Percakapan?",
      message: "Seluruh riwayat obrolan dengan AI Assistant akan diulang dari awal.",
      variant: "danger",
      confirmText: "Ya, Bersihkan",
      cancelText: "Batal",
    });
    if (ok) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      setSpeakingId(null);
      setMessages([
        {
          id: `msg-reset-${Date.now()}`,
          sender: "assistant",
          text: `Halo ${userName}! Percakapan telah diulang. Ada yang bisa saya bantu terkait operasional kost Anda?`,
          timestamp: new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }),
          source: "n8n_webhook",
        },
      ]);
      notify.success("Percakapan Diulang", "Chatbot AI telah direset ke kondisi awal.");
    }
  };

  return (
    <div className="w-full flex flex-col items-center gap-5 max-w-4xl lg:max-w-5xl mx-auto">
      {/* 1. Standalone Hero Quick Start Banner (Placed Outside Chat Window) */}
      <div className="w-full rounded-3xl bg-[#FFFDF8] dark:bg-[#251915] border border-[#EADBC8] dark:border-[#513C30] p-5 sm:p-6 shadow-spatial text-[#382317] dark:text-[#FFF3E5]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/mascots/beekost-assistant.png"
              alt=""
              aria-hidden="true"
              className="animate-bee-float h-14 w-14 shrink-0 object-contain"
            />
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase tracking-widest text-[#8F7968] dark:text-[#C8B5A5]">
                MULAI CEPAT & KONTROL BEEKOST
              </span>
              <h2 className="text-base sm:text-xl font-black tracking-tight text-[#382317] dark:text-[#FFF8F0] mt-0.5">
                Apa yang ingin Anda kelola hari ini?
              </h2>
              <p className="text-xs sm:text-sm text-[#6E533E] dark:text-[#C8B5A5] mt-0.5">
                Asisten BeeAI terhubung ke data kamar, penagihan sewa, distribusi token PLN, dan CS AI WhatsApp.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#382317] dark:text-[#FFDA91] bg-[#FFF0CE] dark:bg-[#35231C] border border-[#E6B85C] dark:border-[#513C30] px-3.5 py-1.5 rounded-full shrink-0 shadow-xs self-start sm:self-center">
            <Zap className="h-3.5 w-3.5 fill-current text-[#F98419] dark:text-[#FFAD18]" />
            <span>Otomasi n8n AI Real-Time</span>
          </div>
        </div>

        {/* 3 Horizontal Action Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3.5">
          {heroActionCards.map((card, idx) => {
            const Icon = card.icon;
            return (
              <button
                key={idx}
                onClick={() => handleUserSubmit(card.query)}
                className="group flex flex-col items-start text-left rounded-2xl border border-[#EADBC8] bg-[#FFF8ED] dark:border-[#513C30] dark:bg-[#35231C] p-3.5 transition-all hover:border-[#FFAD18] hover:shadow-honey-glow hover:-translate-y-0.5 cursor-pointer shadow-xs"
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#FFDA91] to-[#FFAD18] text-[#382317] group-hover:scale-105 transition-transform shadow-xs">
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <h4 className="text-xs sm:text-sm font-black text-[#382317] dark:text-[#FFF8F0] tracking-tight">
                    {card.title}
                  </h4>
                </div>
                <p className="text-[11px] font-medium text-[#8F7968] dark:text-[#C8B5A5] leading-snug">
                  {card.desc}
                </p>
                <p className="text-[11px] font-bold text-[#9A5A0A] dark:text-[#FFDA91] mt-2">
                  {card.sample}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Standalone Dedicated Chat Box Container */}
      <div className="w-full rounded-3xl bg-[#FFFDF8] dark:bg-[#251915] border border-[#EADBC8] dark:border-[#513C30] p-4 sm:p-6 shadow-spatial text-[#382317] dark:text-[#FFF3E5] flex flex-col h-[580px] sm:h-[640px] overflow-hidden">
        
        {/* Header Bar */}
        <div className="flex items-center justify-between pb-4 border-b border-[#EADBC8] dark:border-[#513C30] shrink-0">
          <div className="flex items-center gap-3">
            {/* Brand Mascot Avatar */}
            <div className="relative flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FFF0CE] border border-[#E6B85C] dark:bg-[#35231C] dark:border-[#513C30] shadow-xs">
              <img
                src="/mascots/beekost-assistant.png"
                alt=""
                aria-hidden="true"
                className="h-8 w-8 object-contain"
              />
              <span
                className={`absolute -bottom-1 -right-1 h-3 w-3 rounded-full border-2 border-[#FFFDF8] dark:border-[#251915] ${
                  connectionStatus === "connected"
                    ? "bg-[#397A54] animate-pulse"
                    : connectionStatus === "checking" || connectionStatus === "warning"
                    ? "bg-[#FFAD18]"
                    : connectionStatus === "standby"
                    ? "bg-[#8F7968]"
                    : "bg-[#B85B48]"
                }`}
              />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-black tracking-tight text-[#382317] dark:text-[#FFF8F0]">
                  BeeKost AI Concierge
                </h3>
                <span className="inline-flex items-center rounded-full border border-[#E6B85C] bg-[#FFF0CE] px-2 py-0.5 text-[10px] font-black text-[#382317] dark:border-[#FFAD18]/40 dark:bg-[#FFAD18]/20 dark:text-[#FFDA91]">
                  AI OPERASIONAL
                </span>
              </div>
              <p className={`flex items-center gap-1.5 text-[10px] font-extrabold tracking-wider uppercase mt-0.5 ${
                connectionStatus === "connected"
                  ? "text-[#397A54] dark:text-[#7CE0A3]"
                  : connectionStatus === "checking"
                  ? "text-[#B45D0E] dark:text-[#FFDA91]"
                  : "text-[#8F7968] dark:text-[#C8B5A5]"
              }`}>
                <span className={`h-1.5 w-1.5 rounded-full ${
                  connectionStatus === "connected"
                    ? "bg-[#397A54] animate-pulse"
                    : connectionStatus === "checking"
                    ? "bg-[#FFAD18] animate-pulse"
                    : connectionStatus === "standby"
                    ? "bg-[#8F7968]"
                    : "bg-[#B85B48]"
                }`} />
                <span>{
                  connectionStatus === "connected"
                    ? "ONLINE • N8N AI"
                    : connectionStatus === "checking"
                    ? "MEMERIKSA KONEKSI..."
                    : connectionStatus === "standby"
                    ? "BELUM TERHUBUNG"
                    : connectionStatus === "warning"
                    ? "N8N MEMBERI PERINGATAN"
                    : "N8N TIDAK TERHUBUNG"
                }</span>
              </p>
            </div>
          </div>

          {/* Right Header Actions: User Profile Pill, Ping Test & Reset Chat */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:flex items-center gap-2 rounded-full border border-[#EADBC8] bg-[#FFF8ED] dark:border-[#513C30] dark:bg-[#35231C] px-3.5 py-1.5 text-xs font-bold text-[#382317] dark:text-[#FFF3E5] shadow-xs">
              <div className="h-5 w-5 rounded-full bg-[#FFAD18] text-[#382317] flex items-center justify-center">
                <User className="h-3 w-3" />
              </div>
              <span className="text-xs font-semibold">{userName}</span>
            </div>

            <button
              onClick={handleTestWebhook}
              className="rounded-full border border-[#EADBC8] bg-[#FFF8ED] dark:border-[#513C30] dark:bg-[#35231C] p-2 text-[#8F7968] hover:text-[#382317] dark:text-[#C8B5A5] dark:hover:text-[#FFDA91] transition-colors"
              title="Ping Test Webhook n8n"
            >
              <RefreshCw className={`h-4 w-4 ${isTestingWebhook ? "animate-spin" : ""}`} />
            </button>

            <button
              onClick={handleClearChat}
              className="rounded-full border border-[#EADBC8] bg-[#FFF8ED] dark:border-[#513C30] dark:bg-[#35231C] p-2 text-[#8F7968] hover:text-[#B85B48] dark:text-[#C8B5A5] dark:hover:text-[#FFB4A3] transition-colors"
              title="Ulangi Percakapan"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Dedicated Scrollable Chat Feed */}
        <div className="flex-1 min-h-0 overflow-y-auto py-3 space-y-4 pr-1.5 scroll-smooth">

          {/* Messages Feed */}
          {messages.map((msg) => {
            const isAssistant = msg.sender === "assistant";
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-3 ${
                  isAssistant ? "justify-start" : "justify-end"
                }`}
              >
                {/* Bot Avatar on Left */}
                {isAssistant && (
                  <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF0CE] border border-[#E6B85C] dark:bg-[#35231C] dark:border-[#513C30] mt-1 shadow-xs">
                    {msg.source === "connection_error" ? (
                      <WifiOff className="h-4 w-4 text-[#B85B48]" />
                    ) : (
                      <img src="/mascots/beekost-assistant.png" alt="" aria-hidden="true" className="h-6 w-6 object-contain" />
                    )}
                  </div>
                )}

                <div className="flex flex-col space-y-1.5 max-w-[85%]">
                  {/* Bubble Container */}
                  <div
                    className={`rounded-2xl p-4 text-xs sm:text-sm shadow-xs ${
                      isAssistant
                        ? msg.source === "connection_error"
                          ? "bg-[#B85B48]/10 text-[#9C493B] border border-[#B85B48]/30 dark:bg-[#B85B48]/20 dark:text-[#FFB4A3] rounded-tl-sm"
                          : "bg-[#FFF8ED] text-[#382317] border border-[#EADBC8] dark:bg-[#35231C] dark:text-[#FFF3E5] dark:border-[#513C30] rounded-tl-sm"
                        : "bg-gradient-to-br from-[#FFDA91] to-[#FFAD18] text-[#382317] border border-[#E6A83A] rounded-tr-sm self-end font-medium"
                    }`}
                  >
                    {isAssistant ? (
                      <AdaptiveMessageContent
                        content={msg.text}
                        onNavigateTab={onNavigateTab}
                      />
                    ) : (
                      <p className="whitespace-pre-wrap leading-relaxed font-medium">
                        {msg.text}
                      </p>
                    )}

                    {/* Interactive Action Card: Vacant Rooms */}
                    {msg.actionType === "rooms" && msg.actionData && (
                      <div className="mt-3.5 space-y-2 border-t border-neutral-200 dark:border-neutral-800 pt-3">
                        {msg.actionData.map((room: any) => (
                          <div
                            key={room.id}
                            className="flex items-center justify-between rounded-xl bg-white dark:bg-[#0E0E10] p-3 border border-neutral-200 dark:border-neutral-800 shadow-xs"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-extrabold text-neutral-900 dark:text-white text-sm">
                                  Kamar {room.room_number}
                                </span>
                                <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                  {room.room_type}
                                </span>
                              </div>
                              <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 mt-0.5">
                                Tarif: {formatRupiah(room.base_price)}/bln · Lantai {room.floor}
                              </p>
                            </div>

                            <Button
                              size="sm"
                              variant="honey"
                              onClick={() => onNavigateTab && onNavigateTab("rooms")}
                              className="h-8 gap-1 text-[11px] font-black shadow-honey-glow"
                            >
                              <span>Check-in ↗</span>
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Interactive Action Card: Unpaid Invoices */}
                    {msg.actionType === "invoices" && msg.actionData && (
                      <div className="mt-3.5 space-y-2 border-t border-neutral-200 dark:border-neutral-800 pt-3">
                        {msg.actionData.slice(0, 3).map((inv: any) => (
                          <div
                            key={inv.id}
                            className="flex items-center justify-between rounded-xl bg-white dark:bg-[#0E0E10] p-3 border border-neutral-200 dark:border-neutral-800 shadow-xs"
                          >
                            <div>
                              <p className="font-extrabold text-neutral-900 dark:text-white text-xs">
                                Kamar {inv.room_number} · {inv.tenant_name}
                              </p>
                              <p className="text-[10px] text-rose-600 dark:text-rose-400 font-bold mt-0.5">
                                Tagihan: {formatRupiah(inv.total_amount)} (Jatuh tempo: {formatDateIndo(inv.due_date)})
                              </p>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() =>
                                  handleCopyText(
                                    `Halo Kak ${inv.tenant_name} (Kamar ${inv.room_number}), pengingat tagihan sewa kost sebesar ${formatRupiah(inv.total_amount)} telah terbit dengan jatuh tempo ${inv.due_date}. Mohon konfirmasi pembayaran. Terima kasih!`,
                                    inv.id
                                  )
                                }
                                className="rounded-lg border border-neutral-200 bg-neutral-50 p-2 text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
                                title="Salin Pesan WA"
                              >
                                {copiedId === inv.id ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                              </button>

                              <Button
                                size="sm"
                                variant="default"
                                onClick={() => onNavigateTab && onNavigateTab("billing")}
                                className="h-8 text-[11px] font-bold"
                              >
                                <span>Kirim WA ⚡</span>
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Interactive Action: Cash Flow Deep Link */}
                    {msg.actionType === "cashflow" && (
                      <div className="mt-3 pt-3 border-t border-neutral-200 dark:border-neutral-800 flex justify-end">
                        <Button
                          size="sm"
                          variant="honey"
                          onClick={() => onNavigateTab && onNavigateTab("cashflow")}
                          className="h-8 text-xs font-black shadow-honey-glow"
                        >
                          <span>Buka Menu Kas Operasional ↗</span>
                        </Button>
                      </div>
                    )}
                  </div>

                  {/* Footer Action Icons: Timestamp, Salin, Baca */}
                  {isAssistant && (
                    <div className="flex items-center gap-3 px-1 text-[11px] text-neutral-500 font-medium">
                      <span>{msg.timestamp}</span>

                      <button
                        onClick={() => handleCopyText(msg.text, msg.id)}
                        className="flex items-center gap-1 hover:text-neutral-900 dark:hover:text-neutral-200 transition-colors cursor-pointer"
                        title="Salin teks balasan"
                      >
                        {copiedId === msg.id ? (
                          <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>{copiedId === msg.id ? "Tersalin" : "Salin"}</span>
                      </button>

                      <button
                        onClick={() => handleSpeakText(msg.text, msg.id)}
                        className={`flex items-center gap-1 transition-colors cursor-pointer ${
                          speakingId === msg.id
                            ? "text-[#B45D0E] dark:text-[#FFAD18] font-bold"
                            : "hover:text-[#382317] dark:hover:text-[#FFF3E5]"
                        }`}
                        title="Dengarkan teks balasan"
                      >
                        {speakingId === msg.id ? (
                          <VolumeX className="h-3 w-3" />
                        ) : (
                          <Volume2 className="h-3 w-3" />
                        )}
                        <span>{speakingId === msg.id ? "Berhenti" : "Baca"}</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* User Avatar on Right */}
                {!isAssistant && (
                  <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF0CE] dark:bg-[#35231C] text-[#382317] dark:text-[#FFDA91] mt-1 text-xs font-bold border border-[#EADBC8] dark:border-[#513C30]">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            );
          })}

          {/* Typing Indicator */}
          {isTyping && (
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFF0CE] border border-[#E6B85C] dark:bg-[#35231C] dark:border-[#513C30]">
                <img src="/mascots/beekost-assistant.png" alt="" aria-hidden="true" className="h-6 w-6 object-contain" />
              </div>
              <div className="rounded-2xl rounded-tl-sm bg-[#FFF8ED] dark:bg-[#35231C] p-3.5 border border-[#EADBC8] dark:border-[#513C30] text-xs font-semibold text-[#8F7968] dark:text-[#C8B5A5] flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#F98419] dark:bg-[#FFAD18] animate-bounce" />
                <span className="h-2 w-2 rounded-full bg-[#F98419] dark:bg-[#FFAD18] animate-bounce [animation-delay:0.2s]" />
                <span className="h-2 w-2 rounded-full bg-[#F98419] dark:bg-[#FFAD18] animate-bounce [animation-delay:0.4s]" />
                <span className="ml-1">BeeAI sedang memproses instruksi kost...</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* 3. Bottom Pinned Section: Input Bar & Disclaimer */}
        <div className="shrink-0 pt-3 space-y-2 border-t border-[#EADBC8]/70 dark:border-[#513C30]">
          {/* Modern Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleUserSubmit(inputPrompt);
            }}
            className="flex items-center rounded-full border border-[#EADBC8] dark:border-[#513C30] bg-[#FFF8ED] dark:bg-[#35231C] p-1.5 pl-4 focus-within:border-[#F98419] focus-within:ring-2 focus-within:ring-[#FFAD18]/25 shadow-spatial transition-all gap-2"
          >
            <input
              type="text"
              placeholder="Ketik instruksi operasional, tagihan sewa, token listrik, atau pertanyaan..."
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              className="flex-1 bg-transparent text-xs sm:text-sm text-[#382317] dark:text-[#FFF3E5] placeholder:text-[#A6907E] dark:placeholder:text-[#C8B5A5]/70 !border-0 !shadow-none !ring-0 outline-none font-medium"
            />

            {/* Send Button with Honey Gradient */}
            <Button
              type="submit"
              disabled={!inputPrompt.trim() && isTyping}
              className="h-9 w-9 sm:h-10 sm:w-10 rounded-full border border-[#EFA928] bg-gradient-to-r from-[#FFDA91] via-[#FFBD45] to-[#FFA51C] text-[#382317] p-0 flex items-center justify-center shrink-0 shadow-honey-glow transition-all font-black cursor-pointer"
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>

          {/* Disclaimer Footer */}
          <p className="text-[10px] sm:text-[11px] font-medium text-[#8F7968] dark:text-[#C8B5A5] text-center flex items-center justify-center gap-1.5 pt-0.5">
            <Info className="h-3 w-3" />
            <span>BeeKost AI Concierge terhubung ke database Supabase & webhook n8n. Harap verifikasi transaksi penting.</span>
          </p>
        </div>
      </div>
    </div>
  );
}
