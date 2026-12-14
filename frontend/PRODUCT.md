# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

OnoGitTree is a native desktop app with a SolidJS interface rendered in the Wails v2 webview.

## Users

The primary user is a daily multi-repo engineer managing 10+ Git repositories. A typical session moves between checking what landed across related repositories, reviewing a GitHub pull request, and reading a file to understand the change.

## Product Purpose

OnoGitTree is a personal Git command center. It brings multi-repo history, GitHub pull request review, and read-only code browsing into one native window. Success means keeping the repository selection and current work in context while moving between those tasks.

## Positioning

A shared repository selection scopes history, uncommitted changes, and GitHub pull requests. The workspace-wide code explorer stays available alongside those views. Focusing one repository opens its graph and provides a direct return to the checked set.

## Operating Context

- **Multi-repo history.** Inspect one repository in a full commit graph or several in a unified chronological timeline or grouped histories. Open a commit's file list and diff without changing selection. Stage and commit changes in the repository they belong to.
- **GitHub pull request review.** Find PRs across the selected repositories, inspect checks and diffs, mark files viewed, and comment or submit a pending review. Checkout and merge are explicit actions.
- **Read-only code explorer.** Browse the workspace's repository roots, quick-open files across repositories, find text in a syntax-highlighted file, and hand off editing to an external editor.

## Capabilities and Constraints

The GitHub review workflow targets github.com and the `origin` remote through the locally authenticated `gh` CLI. Raw GitHub tokens stay out of app storage and logs. Workspace and repository data use embedded SQLite.

The redesign excludes file editing, language services, debugging, an embedded terminal IDE, and GitLab or Bitbucket review. Commit ancestry stays within each repository. The unified timeline interleaves activity by timestamp.

The [approved redesign spec](../docs/superpowers/specs/2026-12-14-multi-repo-command-center-design.md) defines the planned workflow behavior. [DESIGN.md](./DESIGN.md) defines the Operate surface and appearance.

## Product Principles

- Keep repository, branch, and file context visible where users inspect a change or take an action.
- Keep cross-repository switching responsive with cached history and incremental refresh.
- Keep common actions close to the work, with secondary controls revealed when relevant.
- Support long review sessions with keyboard access and a one-action switch to the high-focus light theme.
