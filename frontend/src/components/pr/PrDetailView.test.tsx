// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render } from "solid-js/web";

vi.mock("../../services/githubBridge", () => ({
  githubBridge: {
    getPullRequestDetail: vi.fn().mockResolvedValue({
      repoPath: "/repo/demo",
      repo: "demo",
      number: 30,
      title: "feat(monitoring): add stack",
      state: "OPEN",
      isDraft: false,
      author: "tester",
      url: "https://github.com/org/demo/pull/30",
      nodeId: "PR_1",
      body: "Summary text",
      baseRefName: "main",
      headRefName: "feat/monitoring",
      mergeable: "MERGEABLE",
      files: [{ path: "a.ts", additions: 5, deletions: 2, viewerViewedState: "UNVIEWED" }],
      checks: [],
      labels: [],
      reviewers: [],
      conversation: [],
      reviewThreads: [],
    }),
    getPullRequestDiff: vi.fn().mockResolvedValue(""),
  },
}));

describe("PrDetailView", () => {
  it("mounts without throwing a temporal dead zone ReferenceError", async () => {
    const { default: PrDetailView } = await import("./PrDetailView");
    const container = document.createElement("div");
    document.body.appendChild(container);

    const dispose = render(
      () => (
        <PrDetailView
          tab={{
            id: "pr:/repo/demo:30",
            kind: "pr",
            title: "#30 feat(monitoring): add stack",
            repoPath: "/repo/demo",
            number: 30,
          }}
        />
      ),
      container,
    );

    expect(container.textContent).toContain("#30 feat(monitoring): add stack");
    dispose();
    container.remove();
  }, 15_000);
});
