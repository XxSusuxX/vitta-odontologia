import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        vitta: {
          50: "#effaf8",
          100: "#d7f2ec",
          200: "#b2e4da",
          300: "#7fcfc0",
          400: "#4db3a1",
          500: "#2f9786",
          600: "#217a6d",
          700: "#1d6259",
          800: "#1a4f49",
          900: "#17423e",
          950: "#0a2724",
        },
        areia: {
          50: "#fbf7ef",
          100: "#f5ecd9",
          200: "#ead9b8",
          300: "#ddc08d",
        },
      },
      fontFamily: {
        sans: ["system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      boxShadow: {
        soft: "0 18px 45px -18px rgba(10,39,36,.28)",
      },
    },
  },
  plugins: [],
};
export default config;
