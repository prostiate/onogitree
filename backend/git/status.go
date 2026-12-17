package git

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const defaultRefreshWorkers = 8

type quietAdapter struct {
	runner QuietRunner
}

func (q quietAdapter) Run(ctx context.Context, repoPath string, args ...string) (string, error) {
	return q.runner.RunQuiet(ctx, repoPath, args...)
}

func runStatusCommand(ctx context.Context, runner Runner, repoPath string, quiet bool, args ...string) (string, error) {
	if quiet {
		if qr, ok := runner.(QuietRunner); ok {
			return qr.RunQuiet(ctx, repoPath, args...)
		}
	}
	return runner.Run(ctx, repoPath, args...)
}

// GetRepoStatus returns the detailed Git status of a repository without spawning
// redundant subprocesses for FETCH_HEAD metadata.
func GetRepoStatus(ctx context.Context, runner Runner, parser *PorcelainParser, repoPath string, quiet bool) (*RepoStatus, error) {
	out, err := runStatusCommand(ctx, runner, repoPath, quiet, "status", "--porcelain=v2", "--branch")
	if err != nil {
		return nil, fmt.Errorf("failed to get status for %s: %w", repoPath, err)
	}

	status, err := parser.ParseStatus(repoPath, out)
	if err != nil {
		return nil, err
	}

	status.LastFetchedAt = readFetchHeadRelativeTime(repoPath)

	var actRunner activityRunner = runner
	if quiet {
		if qr, ok := runner.(QuietRunner); ok {
			actRunner = quietAdapter{runner: qr}
		}
	}
	status.LastActivityUnix = ComputeLastActivityUnix(ctx, actRunner, repoPath, status.Files)
	status.Worktrees = listLinkedWorktrees(ctx, runner, repoPath, quiet)

	return status, nil
}

// RefreshAllStatuses refreshes statuses for all given repository paths concurrently
// using a bounded worker pool while preserving input order.
func RefreshAllStatuses(ctx context.Context, runner Runner, parser *PorcelainParser, repoPaths []string, maxWorkers int) []*RepoStatus {
	if len(repoPaths) == 0 {
		return []*RepoStatus{}
	}
	if maxWorkers <= 0 {
		maxWorkers = defaultRefreshWorkers
	}
	if maxWorkers > len(repoPaths) {
		maxWorkers = len(repoPaths)
	}

	results := make([]*RepoStatus, len(repoPaths))
	jobs := make(chan int, len(repoPaths))
	for i := range repoPaths {
		jobs <- i
	}
	close(jobs)

	var wg sync.WaitGroup
	for range maxWorkers {
		wg.Go(func() {
			for idx := range jobs {
				if ctx.Err() != nil {
					return
				}
				if s, err := GetRepoStatus(ctx, runner, parser, repoPaths[idx], true); err == nil {
					results[idx] = s
				}
			}
		})
	}
	wg.Wait()

	return results
}

func resolveGitDir(repoPath string) string {
	dotGit := filepath.Join(repoPath, ".git")
	info, err := os.Stat(dotGit)
	if err != nil {
		return ""
	}
	if info.IsDir() {
		return dotGit
	}
	// Support worktrees / submodules where .git is a file containing "gitdir: <path>".
	data, err := os.ReadFile(dotGit)
	if err != nil {
		return ""
	}
	line := strings.TrimSpace(string(data))
	if !strings.HasPrefix(line, "gitdir:") {
		return ""
	}
	target := strings.TrimSpace(strings.TrimPrefix(line, "gitdir:"))
	if target == "" {
		return ""
	}
	target = filepath.FromSlash(target)
	if !filepath.IsAbs(target) {
		target = filepath.Join(repoPath, target)
	}
	return filepath.Clean(target)
}

func readFetchHeadRelativeTime(repoPath string) string {
	gitDir := resolveGitDir(repoPath)
	if gitDir == "" {
		return "Never"
	}
	info, err := os.Stat(filepath.Join(gitDir, "FETCH_HEAD"))
	if err != nil || info.Size() == 0 {
		return "Never"
	}
	return formatRelativeTime(time.Since(info.ModTime()))
}

func formatRelativeTime(d time.Duration) string {
	if d < 0 {
		d = 0
	}
	switch {
	case d < time.Minute:
		secs := int(d.Seconds())
		if secs <= 1 {
			return "just now"
		}
		return fmt.Sprintf("%d seconds ago", secs)
	case d < time.Hour:
		mins := int(d.Minutes())
		if mins == 1 {
			return "1 minute ago"
		}
		return fmt.Sprintf("%d minutes ago", mins)
	case d < 24*time.Hour:
		hours := int(d.Hours())
		if hours == 1 {
			return "1 hour ago"
		}
		return fmt.Sprintf("%d hours ago", hours)
	case d < 30*24*time.Hour:
		days := int(d.Hours() / 24)
		if days == 1 {
			return "1 day ago"
		}
		return fmt.Sprintf("%d days ago", days)
	default:
		months := int(d.Hours() / (24 * 30))
		if months <= 1 {
			return "1 month ago"
		}
		return fmt.Sprintf("%d months ago", months)
	}
}
