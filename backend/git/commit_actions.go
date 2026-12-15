package git

import (
	"context"
	"fmt"
	"strings"
)

// CompareCommitsDiff returns the unified diff between baseHash and targetHash (baseHash..targetHash).
func CompareCommitsDiff(ctx context.Context, runner Runner, repoPath, baseHash, targetHash string) (string, error) {
	baseHash = strings.TrimSpace(baseHash)
	targetHash = strings.TrimSpace(targetHash)
	if baseHash == "" || targetHash == "" {
		return "", fmt.Errorf("both base and target commit hashes are required")
	}
	return runner.Run(ctx, repoPath, "diff", baseHash+".."+targetHash)
}

// CompareCommitsFiles returns changed files and line stats between baseHash and targetHash.
func CompareCommitsFiles(ctx context.Context, runner Runner, repoPath, baseHash, targetHash string) ([]CommitFileChange, error) {
	baseHash = strings.TrimSpace(baseHash)
	targetHash = strings.TrimSpace(targetHash)
	if baseHash == "" || targetHash == "" {
		return nil, fmt.Errorf("both base and target commit hashes are required")
	}
	out, err := runner.Run(ctx, repoPath, "diff", "--numstat", baseHash+".."+targetHash)
	if err != nil {
		return nil, err
	}
	files := make([]CommitFileChange, 0)
	for line := range strings.SplitSeq(out, "\n") {
		line = strings.TrimSpace(line)
		if line == "" {
			continue
		}
		cols := strings.Split(line, "\t")
		if len(cols) < 3 {
			continue
		}
		var adds, dels int
		_, _ = fmt.Sscanf(cols[0], "%d", &adds)
		_, _ = fmt.Sscanf(cols[1], "%d", &dels)
		status := "modified"
		if dels == 0 && adds > 0 {
			status = "added"
		} else if adds == 0 && dels > 0 {
			status = "deleted"
		}
		files = append(files, CommitFileChange{
			Path:      cols[2],
			Status:    status,
			Additions: adds,
			Deletions: dels,
		})
	}
	return files, nil
}

// CheckoutCommit checks out a specific commit hash (detached HEAD).
func CheckoutCommit(ctx context.Context, runner Runner, repoPath, commitHash string) error {
	commitHash = strings.TrimSpace(commitHash)
	if commitHash == "" {
		return fmt.Errorf("commit hash is required")
	}
	_, err := runner.Run(ctx, repoPath, "checkout", commitHash)
	return err
}

// CherryPickCommit applies the changes introduced by commitHash onto the current branch.
func CherryPickCommit(ctx context.Context, runner Runner, repoPath, commitHash string) error {
	commitHash = strings.TrimSpace(commitHash)
	if commitHash == "" {
		return fmt.Errorf("commit hash is required")
	}
	_, err := runner.Run(ctx, repoPath, "cherry-pick", commitHash)
	return err
}

// RevertCommit creates a new commit reverting the changes from commitHash.
func RevertCommit(ctx context.Context, runner Runner, repoPath, commitHash string) error {
	commitHash = strings.TrimSpace(commitHash)
	if commitHash == "" {
		return fmt.Errorf("commit hash is required")
	}
	_, err := runner.Run(ctx, repoPath, "revert", "--no-edit", commitHash)
	return err
}

// ResetToCommit resets the current branch to commitHash using soft, mixed, or hard mode.
func ResetToCommit(ctx context.Context, runner Runner, repoPath, commitHash, mode string) error {
	commitHash = strings.TrimSpace(commitHash)
	if commitHash == "" {
		return fmt.Errorf("commit hash is required")
	}
	switch mode {
	case "soft", "mixed", "hard":
	default:
		return fmt.Errorf("invalid reset mode %q: expected soft, mixed, or hard", mode)
	}
	_, err := runner.Run(ctx, repoPath, "reset", "--"+mode, commitHash)
	return err
}
