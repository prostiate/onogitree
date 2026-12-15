package git

import (
	"bufio"
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// BranchAuditEntry contains branch metadata, creation info (from local reflog),
// and merge status against the repository's detected main and staging branches.
type BranchAuditEntry struct {
	Name              string `json:"name"`
	IsCurrent         bool   `json:"isCurrent"`
	IsRemote          bool   `json:"isRemote"`
	Upstream          string `json:"upstream,omitempty"`
	CommitHash        string `json:"commitHash"`
	LastCommitAt      string `json:"lastCommitAt"`
	LastCommitUnix    int64  `json:"lastCommitUnix"`
	Subject           string `json:"subject"`
	CreatedAt         string `json:"createdAt,omitempty"`
	CreatedUnix       int64  `json:"createdUnix,omitempty"`
	CreatedFrom       string `json:"createdFrom,omitempty"`
	MergedIntoMain    bool   `json:"mergedIntoMain"`
	MergedIntoStaging bool   `json:"mergedIntoStaging"`
}

// BranchAuditResult summarizes all branches in a repository along with the detected
// main and staging target refs used for merge status checks.
type BranchAuditResult struct {
	RepoPath      string             `json:"repoPath"`
	MainTarget    string             `json:"mainTarget,omitempty"`
	StagingTarget string             `json:"stagingTarget,omitempty"`
	Branches      []BranchAuditEntry `json:"branches"`
}

const branchAuditFormat = "%(HEAD)%00%(refname)%00%(refname:short)%00%(upstream:short)%00%(objectname:short)%00%(committerdate:relative)%00%(committerdate:unix)%00%(contents:subject)"

// AuditBranches inspects local and remote branches, detects main/staging targets,
// checks merged status in parallel, and reads local reflog creation metadata directly from disk.
func AuditBranches(ctx context.Context, runner Runner, repoPath string) (*BranchAuditResult, error) {
	out, err := runner.Run(
		ctx,
		repoPath,
		"for-each-ref",
		"--sort=-committerdate",
		"--format="+branchAuditFormat,
		"refs/heads",
		"refs/remotes",
	)
	if err != nil {
		return nil, fmt.Errorf("failed to audit branches: %w", err)
	}

	result := &BranchAuditResult{
		RepoPath: repoPath,
		Branches: []BranchAuditEntry{},
	}
	if strings.TrimSpace(out) == "" {
		return result, nil
	}

	refSet := make(map[string]bool)
	entries := make([]BranchAuditEntry, 0)
	for line := range strings.SplitSeq(out, "\n") {
		if strings.TrimSpace(line) == "" {
			continue
		}
		parts := strings.Split(line, "\x00")
		if len(parts) < 8 {
			continue
		}
		fullRef := parts[1]
		shortName := parts[2]
		// Skip symbolic remote HEAD pointers like origin/HEAD
		if strings.HasSuffix(fullRef, "/HEAD") || shortName == "origin/HEAD" {
			continue
		}
		isRemote := strings.HasPrefix(fullRef, "refs/remotes/")
		unixTs, _ := strconv.ParseInt(parts[6], 10, 64)
		refSet[shortName] = true
		entries = append(entries, BranchAuditEntry{
			Name:           shortName,
			IsCurrent:      parts[0] == "*",
			IsRemote:       isRemote,
			Upstream:       parts[3],
			CommitHash:     parts[4],
			LastCommitAt:   parts[5],
			LastCommitUnix: unixTs,
			Subject:        parts[7],
		})
	}

	result.MainTarget = detectTargetRef(refSet, []string{"origin/main", "main", "origin/master", "master"})
	result.StagingTarget = detectTargetRef(refSet, []string{"origin/staging", "staging", "origin/develop", "develop", "origin/dev", "dev"})

	var mergedMain, mergedStaging map[string]bool
	var wg sync.WaitGroup
	if result.MainTarget != "" {
		wg.Go(func() {
			mergedMain = listMergedBranches(ctx, runner, repoPath, result.MainTarget)
		})
	}
	if result.StagingTarget != "" {
		wg.Go(func() {
			mergedStaging = listMergedBranches(ctx, runner, repoPath, result.StagingTarget)
		})
	}
	wg.Wait()

	gitDir := resolveGitDir(repoPath)
	for i := range entries {
		e := &entries[i]
		e.MergedIntoMain = mergedMain[e.Name]
		e.MergedIntoStaging = mergedStaging[e.Name]
		if !e.IsRemote && gitDir != "" {
			if createdUnix, createdFrom := readBranchReflogCreation(gitDir, e.Name); createdUnix > 0 || createdFrom != "" {
				e.CreatedUnix = createdUnix
				e.CreatedFrom = createdFrom
				if createdUnix > 0 {
					e.CreatedAt = formatRelativeTime(time.Since(time.Unix(createdUnix, 0)))
				}
			}
		}
	}

	result.Branches = entries
	return result, nil
}

// DeleteBranch deletes a local branch (safe -d by default, or -D when force is true).
func (s *BranchService) DeleteBranch(ctx context.Context, repoPath string, branchName string, force bool) error {
	flag := "-d"
	if force {
		flag = "-D"
	}
	_, err := s.runner.Run(ctx, repoPath, "branch", flag, "--", branchName)
	return err
}

func detectTargetRef(refSet map[string]bool, candidates []string) string {
	for _, c := range candidates {
		if refSet[c] {
			return c
		}
	}
	return ""
}

func listMergedBranches(ctx context.Context, runner Runner, repoPath string, targetRef string) map[string]bool {
	out, err := runner.Run(
		ctx,
		repoPath,
		"branch",
		"-a",
		"--merged",
		targetRef,
		"--format=%(refname:short)",
	)
	if err != nil || strings.TrimSpace(out) == "" {
		return nil
	}
	merged := make(map[string]bool)
	for line := range strings.SplitSeq(out, "\n") {
		name := strings.TrimSpace(line)
		if name != "" {
			merged[name] = true
		}
	}
	return merged
}

func readBranchReflogCreation(gitDir string, branchName string) (int64, string) {
	logPath := filepath.Join(gitDir, "logs", "refs", "heads", filepath.FromSlash(branchName))
	f, err := os.Open(logPath)
	if err != nil {
		return 0, ""
	}
	defer f.Close()

	scanner := bufio.NewScanner(f)
	if !scanner.Scan() {
		return 0, ""
	}
	return parseReflogCreationLine(scanner.Text())
}

// parseReflogCreationLine parses the first line of a Git reflog file:
// "<old> <new> Author <email> <unix> <tz>\tbranch: Created from <ref>"
func parseReflogCreationLine(line string) (int64, string) {
	meta, msg, hasTab := strings.Cut(line, "\t")
	var unixTs int64
	fields := strings.Fields(meta)
	if len(fields) >= 2 {
		if ts, err := strconv.ParseInt(fields[len(fields)-2], 10, 64); err == nil {
			unixTs = ts
		}
	}
	if !hasTab {
		return unixTs, ""
	}
	msg = strings.TrimSpace(msg)
	const createdPrefix = "branch: Created from "
	if strings.HasPrefix(msg, createdPrefix) {
		return unixTs, strings.TrimSpace(strings.TrimPrefix(msg, createdPrefix))
	}
	return unixTs, ""
}
