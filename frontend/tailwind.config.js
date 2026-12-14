const themeColor = (role) =>
  `color-mix(in srgb, var(--theme-${role}) calc(<alpha-value> * 100%), transparent)`;

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["selector", ".theme-dark"],
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        theme: {
          canvas: themeColor("canvas"),
          surface: themeColor("surface"),
          elevated: themeColor("elevated"),
          hover: themeColor("hover"),
          border: themeColor("border"),
          "control-border": themeColor("control-border"),
          text: themeColor("foreground"),
          muted: themeColor("secondary"),
          accent: themeColor("accent"),
          "on-accent": themeColor("on-accent"),
          "accent-soft": themeColor("accent-soft"),
          added: themeColor("added"),
          "added-bg": themeColor("added-bg"),
          modified: themeColor("modified"),
          "modified-bg": themeColor("modified-bg"),
          deleted: themeColor("deleted"),
          "deleted-bg": themeColor("deleted-bg"),
        },
        carbon: {
          base: themeColor("canvas"),
          surface: themeColor("surface"),
          elevated: themeColor("elevated"),
          border: themeColor("border"),
          hover: themeColor("hover"),
        },
        git: {
          emerald: themeColor("added"),
          amber: themeColor("modified"),
          crimson: themeColor("deleted"),
          indigo: themeColor("accent"),
          cyan: themeColor("accent"),
        },
      },
      fontFamily: {
        sans: ["var(--ui-font)"],
        mono: ["var(--mono-font)"],
      },
      fontSize: {
        title: [
          "calc(var(--ui-font-size) * 18 / 16)",
          { lineHeight: "1.25", fontWeight: "600" },
        ],
        section: [
          "calc(var(--ui-font-size) * 15 / 16)",
          { lineHeight: "1.4", fontWeight: "600" },
        ],
        row: [
          "calc(var(--ui-font-size) * 14 / 16)",
          { lineHeight: "1.5", fontWeight: "400" },
        ],
        meta: [
          "calc(var(--ui-font-size) * 12.5 / 16)",
          { lineHeight: "1.5", fontWeight: "500" },
        ],
        code: [
          "var(--mono-font-size)",
          { lineHeight: "1.55", fontWeight: "400" },
        ],
      },
    },
  },
  plugins: [],
};
