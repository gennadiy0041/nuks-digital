import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { KID_MANIFEST_LOCALES, kidManifestPath } from "./manifest";

const root = process.cwd();
const readJson = (file: string) => JSON.parse(readFileSync(path.join(root, file), "utf8")) as Record<string, unknown>;

describe("манифест экрана ребёнка на языке интерфейса", () => {
  it("файл выбирается по языку запроса; незнакомый язык — русский", () => {
    expect(kidManifestPath("ru")).toBe("/kid.webmanifest");
    expect(kidManifestPath("kk")).toBe("/kid.kk.webmanifest");
    expect(kidManifestPath("en")).toBe("/kid.en.webmanifest");
    expect(kidManifestPath("de")).toBe("/kid.webmanifest");
    expect(kidManifestPath(undefined)).toBe("/kid.webmanifest");
  });

  it("одно приложение на всех языках: отличаются только name, short_name, description и lang", () => {
    const ru = readJson("public/kid.webmanifest");
    for (const locale of KID_MANIFEST_LOCALES) {
      const m = readJson(path.join("public", kidManifestPath(locale)));
      expect(m.lang).toBe(locale);
      const strip = (x: Record<string, unknown>) =>
        Object.fromEntries(Object.entries(x).filter(([k]) => !["name", "short_name", "description", "lang"].includes(k)));
      expect(strip(m)).toEqual(strip(ru));
    }
  });

  it("название значка совпадает с pwa.kidApp — на него ссылаются подсказки по установке", () => {
    for (const locale of KID_MANIFEST_LOCALES) {
      const m = readJson(path.join("public", kidManifestPath(locale)));
      const pwa = readJson(`messages/${locale}/pwa.json`) as { kidApp: { name: string; shortName: string } };
      expect(m.name).toBe(pwa.kidApp.name);
      expect(m.short_name).toBe(pwa.kidApp.shortName);
    }
  });
});
