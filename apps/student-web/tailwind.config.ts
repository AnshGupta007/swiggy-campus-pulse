import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          orange: "#FC8019",
          "orange-ink": "#C25500",
          "orange-soft": "#FFF2E6",
          charcoal: "#1C1C24",
          "charcoal-soft": "#2A2A35",
        },
        canvas: "#F6F6F9",
        surface: "#FFFFFF",
        line: "#E4E4EC",
        status: {
          green: "#0F7B4F",
          "green-soft": "#E9F7F0",
          amber: "#A65100",
          "amber-soft": "#FFF3E0",
          red: "#B42318",
          "red-soft": "#FEECEB",
        },
      },
      fontFamily: {
        sans: ["var(--font-plus-jakarta-sans)", "system-ui", "-apple-system", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Monaco", "Consolas", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(28, 28, 36, 0.04), 0 4px 16px rgba(28, 28, 36, 0.04)",
        float: "0 10px 30px rgba(28, 28, 36, 0.14)",
      },
    },
  },
  plugins: [],
};

export default config;
