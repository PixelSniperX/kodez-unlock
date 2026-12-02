import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: "#080F20",
          surface: "#0D172D",
          card: "#111E36",
          elevated: "#162644",
          border: "#1E3256",
          primary: "#1769FF",
          primaryHover: "#2B79FF",
          accent: "#60A5FA",
          text: "#FFFFFF",
          muted: "#94A3B8",
        },
      },
      boxShadow: {
        glow: "0 0 30px -5px rgba(23, 105, 255, 0.35)",
        card: "0 10px 30px -10px rgba(2, 6, 23, 0.7)",
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      },
    },
  },
  plugins: [],
};

export default config;
