// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  resolveMarkdownImageSrc,
  rewriteRelativeMarkdownImages,
} from "./markdownImages";

describe("markdownImages", () => {
  it("resolves relative paths against the markdown file directory", () => {
    expect(
      resolveMarkdownImageSrc("./build/appicon.png", "/ws/onogitree", "README.md"),
    ).toBe(
      "/__repo_asset?repo=%2Fws%2Fonogitree&path=build%2Fappicon.png",
    );

    expect(
      resolveMarkdownImageSrc(
        "../assets/diagram.svg",
        "/ws/onogitree",
        "docs/arch/overview.md",
      ),
    ).toBe(
      "/__repo_asset?repo=%2Fws%2Fonogitree&path=docs%2Fassets%2Fdiagram.svg",
    );

    expect(
      resolveMarkdownImageSrc(
        "/build/appicon.png",
        "/ws/onogitree",
        "docs/guide.md",
      ),
    ).toBe(
      "/__repo_asset?repo=%2Fws%2Fonogitree&path=build%2Fappicon.png",
    );
  });

  it("leaves external URLs, data URIs, and traversal escapes untouched", () => {
    expect(
      resolveMarkdownImageSrc(
        "https://private-user-images.githubusercontent.com/a.png?jwt=1",
        "/ws/repo",
        "README.md",
      ),
    ).toBe("https://private-user-images.githubusercontent.com/a.png?jwt=1");

    expect(
      resolveMarkdownImageSrc("data:image/png;base64,AAA", "/ws/repo", "README.md"),
    ).toBe("data:image/png;base64,AAA");

    expect(
      resolveMarkdownImageSrc("../../outside.png", "/ws/repo", "README.md"),
    ).toBe("../../outside.png");
  });

  it("rewrites img src attributes in sanitized HTML", () => {
    const html =
      '<p><img src="./build/appicon.png" alt="logo"><img src="https://example.com/a.png"></p>';
    const rewritten = rewriteRelativeMarkdownImages(
      html,
      "/ws/onogitree",
      "README.md",
    );
    expect(rewritten).toContain(
      'src="/__repo_asset?repo=%2Fws%2Fonogitree&amp;path=build%2Fappicon.png"',
    );
    expect(rewritten).toContain('src="https://example.com/a.png"');
  });
});
