import type { Config } from "tailwindcss";

// Colour scales read CSS variables (see globals.css) so a class like
// `bg-green-100` switches with the light/dark theme. Families the app already
// uses are mapped onto the Icestasy palette:
//   plum (brand) · raspberry (accent) · pistachio (ok) · mango (attention)
//   bad (errors) · neutral (warm greys)
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
const scale = (fam: string) =>
  Object.fromEntries(STEPS.map(s => [s, `rgb(var(--${fam}-${s}) / <alpha-value>)`]));

const plum = scale("plum");
const rasp = scale("rasp");
const pist = scale("pist");
const mango = scale("mango");
const bad = scale("bad");
const neutral = scale("neutral");

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-lato)", "Segoe UI", "system-ui", "sans-serif"],
        display: ["var(--font-lora)", "Georgia", "Times New Roman", "serif"],
        poppins: ["var(--font-lora)", "Georgia", "serif"],
      },
      colors: {
        canvas: "rgb(var(--canvas) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        brand: plum,
        ice: plum,
        orange: plum, blue: plum, indigo: plum, violet: plum, sky: plum, cyan: plum,
        purple: rasp, pink: rasp, rose: rasp, fuchsia: rasp,
        green: pist, emerald: pist, lime: pist,
        amber: mango, yellow: mango,
        red: bad,
        teal: neutral,
        gray: neutral, slate: neutral, zinc: neutral, stone: neutral, neutral,
      },
      borderRadius: { "3xl": "24px" },
    },
  },
  plugins: [],
};
export default config;
