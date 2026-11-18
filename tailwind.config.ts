import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: [
    "./pages/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./app/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: ['Open Sans', 'sans-serif'],
        heading: ['Montserrat', 'sans-serif'],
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
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: {
            height: "0",
          },
          to: {
            height: "var(--radix-accordion-content-height)",
          },
        },
        "accordion-up": {
          from: {
            height: "var(--radix-accordion-content-height)",
          },
          to: {
            height: "0",
          },
        },
        // Fundo do painel da barra lateral: nasce nos 96 px da barra e cresce para a direita
        "rail-expand": {
          "0%": { clipPath: "inset(0 calc(100% - 96px) 0 0)", opacity: "0" },
          "45%": { opacity: "1" },
          "100%": { clipPath: "inset(0 0 0 0)", opacity: "1" },
        },
        "rail-collapse": {
          "0%": { clipPath: "inset(0 0 0 0)", opacity: "1" },
          "70%": { opacity: "1" },
          "100%": { clipPath: "inset(0 calc(100% - 96px) 0 0)", opacity: "0" },
        },
        "cascade-in": {
          from: { opacity: "0", transform: "translateY(-8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "cascade-out": {
          from: { opacity: "1", transform: "translateY(0)" },
          to: { opacity: "0", transform: "translateY(-8px)" },
        },
        // --rail-slide: 0px no botão de origem (o fundo só faz fade, sem deslizar)
        "rail-icon-out": {
          from: { opacity: "1", transform: "translateX(0)" },
          to: { opacity: "0", transform: "translateX(var(--rail-slide, -12px))" },
        },
        "rail-icon-in": {
          from: { opacity: "0", transform: "translateX(var(--rail-slide, -12px))" },
          to: { opacity: "1", transform: "translateX(0)" },
        },
        "rail-fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "rail-fade-out": {
          from: { opacity: "1" },
          to: { opacity: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "rail-expand": "rail-expand 320ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "rail-collapse": "rail-collapse 380ms cubic-bezier(0.4, 0, 1, 1) both",
        "cascade-in": "cascade-in 260ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "cascade-out": "cascade-out 150ms cubic-bezier(0.4, 0, 1, 1) both",
        "rail-icon-out": "rail-icon-out 200ms cubic-bezier(0.4, 0, 1, 1) both",
        "rail-icon-in": "rail-icon-in 220ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "rail-fade-in": "rail-fade-in 150ms ease-out both",
        "rail-fade-out": "rail-fade-out 150ms ease-in both",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;