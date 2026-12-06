import type { Metadata, Viewport } from "next";
import "./globals.css";
import { NotificationProvider } from "@/components/ui/notification-provider";
import { AuthProvider } from "@/lib/auth-context";

export const metadata: Metadata = {
  title: "BeeKost — Operasional & Keuangan Kost",
  description: "Platform Manajemen Operasional Kost, Inventaris Kamar, Token PLN & Keuangan Cloud",
  manifest: "/manifest.json",
  icons: {
    icon: "/mascots/beekost-icon.png",
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFF8ED" },
    { media: "(prefers-color-scheme: dark)", color: "#1A110E" },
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
    <html lang="id" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        {/* Opt in to OS-level Dynamic Type / accessibility text scaling */}
        <meta name="text-scale" content="scale" />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem("beekost_theme");var v=t==="dark"?"dark":"light";document.documentElement.classList.toggle("dark",v==="dark");document.documentElement.style.colorScheme=v;var m=document.querySelector('meta[name="color-scheme"]');if(m)m.setAttribute("content",t==="dark"?"dark":"light");}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-dvh bg-[#FFF8ED] font-sans text-[#382317] antialiased selection:bg-[#FFDA91] selection:text-[#382317] dark:bg-[#1A110E] dark:text-[#FFF3E5]">
        <AuthProvider>
          <NotificationProvider>{children}</NotificationProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
