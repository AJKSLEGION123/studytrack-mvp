import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { localApi } from "./scripts/localApi.js";

// `npm run preview` отвечает с теми же заголовками, что и Vercel: нарушения CSP видны до выкладки.
const { headers } = JSON.parse(readFileSync(new URL("./vercel.json", import.meta.url), "utf8"));
const siteHeaders = Object.fromEntries(headers.find(({ source }) => source === "/(.*)").headers.map(({ key, value }) => [key, value]));

export default defineConfig({
  // STUDYTRACK_DB=memory — чистая база на каждый запуск (так работают e2e-тесты).
  plugins: [react(), localApi({ directory: process.env.STUDYTRACK_DB === "memory" ? undefined : ".data/postgres" })],
  preview: { headers: siteHeaders },
});
