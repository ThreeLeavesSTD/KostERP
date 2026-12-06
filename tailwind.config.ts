import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"SF Pro Text"',
          '"SF Pro Display"',
          "system-ui",
          '"Segoe UI"',
          "Roboto",
          '"Helvetica Neue"',
          "Arial",
          "sans-serif",
        ],
        display: [
          '"SF Pro Display"',
          "-apple-system",
          "BlinkMacSystemFont",
          '"SF Pro Text"',
          "system-ui",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
        mono: [
          '"SF Mono"',
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        honey: {
          DEFAULT: "#FFAD18",
          light: "#FFDA91",
          soft: "#FFF0CE",
          orange: "#F98419",
          deep: "#B45D0E",
        },
        cocoa: {
          DEFAULT: "#3A2419",
          ink: "#382317",
          muted: "#8F7968",
          dark: "#1A110E",
          surface: "#251915",
          raised: "#35231C",
          high: "#49322C",
          border: "#513C30",
        },
        cream: {
          DEFAULT: "#FFF8ED",
          paper: "#FFFDF8",
          soft: "#FFF0CE",
          border: "#EADBC8",
        },
        /* Backward-compatible semantic aliases bound to BeeKost Honey / Cocoa / Cream */
        lime: {
          DEFAULT: "#FFAD18",
          hover: "#F98419",
          dark: "#3A2419",
          light: "#FFF0CE",
        },
        obsidian: {
          DEFAULT: "#1A110E",
          surface: "#251915",
          card: "#35231C",
          border: "#513C30",
        },
        canvas: {
          DEFAULT: "#FFF8ED",
          subtle: "#FFF0CE",
          dark: "#1A110E",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        "2xl": "1rem",
        "3xl": "1.5rem",
        "4xl": "2rem",
      },
      boxShadow: {
        spatial: "0 8px 28px rgba(56, 35, 23, 0.06)",
        "spatial-lg": "0 14px 38px rgba(56, 35, 23, 0.10)",
        "lime-glow": "0 8px 22px rgba(194, 126, 28, 0.24)",
        "honey-glow": "0 10px 26px rgba(194, 126, 28, 0.22)",
      },
    },
  },
  plugins: [],
};
export default config;
