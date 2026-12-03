import type { Metadata, Viewport } from "next";
import "./globals.css";
import { NotificationProvider } from "@/components/ui/notification-provider";
import { AuthProvider } from "@/lib/auth-context";

export const metadata: Metadata = {
  title: "ERP Operasional Kost Pro",
  description: "Platform Manajemen Operasional Kost, Inventaris Kamar, Token PLN & Penagihan Sewa",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F6F3" },
    { media: "(prefers-color-scheme: dark)", color: "#0A0A0A" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#F6F6F3] text-[#0A0A0A] antialiased selection:bg-[#D9FF43] selection:text-[#0A0A0A] dark:bg-[#0A0A0A] dark:text-white">
        <AuthProvider>
          <NotificationProvider>{children}</NotificationProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
