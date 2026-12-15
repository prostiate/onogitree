import { describe, expect, it } from "vitest";
import {
  getLanguageForFile,
  highlightCode,
  highlightLines,
} from "./syntaxHighlight";

describe("highlightLines", () => {
  it('highlights TypeScript inside Vue <script setup lang="ts"> blocks, HTML in <template>, and CSS in <style>', () => {
    const lines = [
      '<script setup lang="ts">',
      "// comment line",
      "import { ref } from 'vue';",
      "const count = ref<number>(0);",
      "</script>",
      "<template>",
      '  <div class="box">{{ count }}</div>',
      "</template>",
      '<style scoped lang="scss">',
      ".box { color: #ff00aa; }",
      "</style>",
    ];

    const out = highlightLines(
      lines,
      "apps/dashboard/app/pages/forgot-password.vue",
    );
    expect(out).toHaveLength(lines.length);

    // Line 1: markup tag
    expect(out[0]).toContain("token tag");
    // Line 2: TS comment
    expect(out[1]).toContain("token comment");
    // Line 3: TS import keyword + string
    expect(out[2]).toContain("token keyword");
    expect(out[2]).toContain("token string");
    // Line 4: TS const keyword + function/number
    expect(out[3]).toContain("token keyword");
    expect(out[3]).toContain("token number");
    // Line 7: template markup tag & attr
    expect(out[6]).toContain("token tag");
    expect(out[6]).toContain("token attr-name");
    // Line 10: style selector & property
    expect(out[9]).toContain("token selector");
    expect(out[9]).toContain("token property");
  });

  it("preserves token spans across multi-line block comments", () => {
    const lines = [
      "/* start of comment",
      "   middle line",
      "   end of comment */",
      "const x = 42;",
    ];

    const out = highlightLines(lines, "src/example.ts");
    expect(out).toHaveLength(4);
    expect(out[0]).toContain("token comment");
    expect(out[1]).toContain("token comment");
    expect(out[2]).toContain("token comment");
    expect(out[3]).toContain("token keyword");
    expect(out[3]).toContain("token number");
  });

  it("handles empty lines and returns exact line count", () => {
    const lines = ["const a = 1;", "", "export default a;"];
    const out = highlightLines(lines, "index.ts");
    expect(out).toHaveLength(3);
    expect(out[1]).toBe("");
    expect(out[2]).toContain("token keyword");
  });

  it("highlights Vue/Svelte diff hunk lines even when <script> tag is outside the hunk", () => {
    const file = "apps/dashboard/app/components/documents/DocumentLines.vue";
    expect(
      highlightCode("function onQty(l: DocumentLineValue, qty: string) {", file),
    ).toContain("token keyword");
    expect(
      highlightCode(
        "const json = await readApi(client.api.products[':id'].$get());",
        file,
      ),
    ).toContain("token string");
    expect(highlightCode("  if (!json.success) return;", file)).toContain(
      "token keyword",
    );
    expect(
      highlightCode("  l.autoPrice = l.unitPrice = tierPrice(l);", file),
    ).toContain("token function");
    expect(
      highlightCode('  <button class="primary" @click="save">Save</button>', file),
    ).toContain("token tag");
  });

  it("supports additional common languages (php, ruby, java, kotlin, swift, c, cpp, csharp, graphql)", () => {
    expect(getLanguageForFile("app/Models/User.php")).toBe("php");
    expect(getLanguageForFile("src/Main.java")).toBe("java");
    expect(getLanguageForFile("src/App.kt")).toBe("kotlin");
    expect(getLanguageForFile("ios/App.swift")).toBe("swift");
    expect(getLanguageForFile("schema.graphql")).toBe("graphql");
    expect(getLanguageForFile("Makefile")).toBe("makefile");
    expect(highlightCode("type Query { user(id: ID!): User }", "schema.graphql")).toContain(
      "token keyword",
    );
  });
});
