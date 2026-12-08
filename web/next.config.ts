import path from "node:path";
import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// next запускается из web/, корень монорепозитория — уровнем выше
const repoRoot = path.join(process.cwd(), "..");
const isDev = process.env.NODE_ENV !== "production";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Без сторонних доменов: ни аналитики, ни трекеров, ни внешних шрифтов.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  // Docker-образ для сервера в РК собирается с NEXT_OUTPUT=standalone; Railway запускает обычный next start.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  outputFileTracingRoot: repoRoot,
  // PDF-отчёты: шрифты Noto Sans (с казахскими буквами) читаются с диска — без этого standalone-сборка их не несёт.
  outputFileTracingIncludes: { "/api/reports/*": ["./assets/fonts/*.ttf"] },
  // @react-pdf/renderer исполняется в Node без бандлинга (есть и в списке Next по умолчанию — держим явно).
  serverExternalPackages: ["@react-pdf/renderer"],
  turbopack: { root: repoRoot },
  // Позволяет параллельно запускать несколько dev-серверов из одной папки (у каждого свой distDir).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  transpilePackages: ["@nuks/engine"],
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
};

export default withNextIntl(nextConfig);
