import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

export default defineConfig({
  site: "https://voice.euiyun.com",
  trailingSlash: "always",
  build: { format: "directory" },
  server: { allowedHosts: [".ts.net"] },
  integrations: [sitemap({ filter: (p) => !p.includes("/404"), i18n: { defaultLocale: "ko", locales: { ko: "ko-KR", en: "en-US" } } })],
  vite: {
    // AudioWorklet은 모듈 하나로 묶인 스크립트를 불러온다
    worker: { format: "es" },
  },
});
