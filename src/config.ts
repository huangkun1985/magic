/**
 * Web edition (GitHub Pages and other static hosts): there is no local AI agent server there, so
 * everything that talks to it (ask bar, photo counting, "AI designs one for me") is left out.
 * Built with `npm run build:web` (Vite mode "web", see .env.web). `npm run dev` keeps the AI.
 */
export const WEB_ONLY = import.meta.env.VITE_WEB === '1';
