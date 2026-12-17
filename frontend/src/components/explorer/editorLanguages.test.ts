import { LanguageSupport } from "@codemirror/language";
import { describe, expect, it } from "vitest";
import { languageExtensionForPath, languageIdForPath } from "./editorLanguages";

describe("languageIdForPath", () => {
  it.each([
    ["src/app.ts", "typescript"],
    ["src/App.tsx", "tsx"],
    ["index.js", "javascript"],
    ["view.jsx", "jsx"],
    ["build.mjs", "javascript"],
    ["config.cjs", "javascript"],
    ["main.go", "go"],
    ["tool.py", "python"],
    ["lib.rs", "rust"],
    ["package.json", "json"],
    ["tsconfig.jsonc", "json"],
    ["ci.yml", "yaml"],
    ["compose.yaml", "yaml"],
    ["index.html", "html"],
    ["App.vue", "html"],
    ["Button.svelte", "html"],
    ["styles.css", "css"],
    ["theme.scss", "css"],
    ["README.md", "markdown"],
    ["docs/page.mdx", "markdown"],
    ["schema.sql", "sql"],
  ])("maps %s to %s", (path, id) => {
    expect(languageIdForPath(path)).toBe(id);
  });

  it("is case-insensitive on the extension", () => {
    expect(languageIdForPath("MAIN.GO")).toBe("go");
  });

  it("uses only the last extension segment", () => {
    expect(languageIdForPath("dir.go/file.test.ts")).toBe("typescript");
  });

  it("returns undefined for unknown or missing extensions", () => {
    expect(languageIdForPath("Makefile")).toBeUndefined();
    expect(languageIdForPath("image.png")).toBeUndefined();
    expect(languageIdForPath(".gitignore")).toBeUndefined();
  });
});

describe("languageExtensionForPath", () => {
  it.each([
    ["a.ts", "typescript"],
    ["a.tsx", "typescript"],
    ["a.js", "javascript"],
    ["a.go", "go"],
    ["a.py", "python"],
    ["a.rs", "rust"],
    ["a.json", "json"],
    ["a.yaml", "yaml"],
    ["a.html", "html"],
    ["a.css", "css"],
    ["a.md", "markdown"],
    ["a.sql", "sql"],
  ])("returns a %s language support named %s", (path, name) => {
    const ext = languageExtensionForPath(path);
    expect(ext).toBeInstanceOf(LanguageSupport);
    expect((ext as LanguageSupport).language.name).toBe(name);
  });

  it("returns an empty extension for unknown files", () => {
    expect(languageExtensionForPath("notes.txt")).toEqual([]);
  });
});
