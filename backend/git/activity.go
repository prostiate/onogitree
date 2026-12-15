package git

import (
	"context"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

const maxDirtyFilesToStat = 200

type activityRunner interface {
	Run(ctx context.Context, repoPath string, args ...string) (string, error)
}

// ComputeLastActivityUnix returns the latest Unix timestamp (seconds) between
// the repository's HEAD commit timestamp and the newest modified working-tree
// file mtime. Returns 0 if neither is available.
func ComputeLastActivityUnix(ctx context.Context, runner activityRunner, repoPath string, files []FileStatus) int64 {
	var latest int64

	if out, err := runner.Run(ctx, repoPath, "log", "-1", "--format=%ct"); err == nil {
		if ts, parseErr := strconv.ParseInt(strings.TrimSpace(out), 10, 64); parseErr == nil && ts > latest {
			latest = ts
		}
	}

	limit := len(files)
	if limit > maxDirtyFilesToStat {
		limit = maxDirtyFilesToStat
	}
	for i := 0; i < limit; i++ {
		rel := strings.TrimSpace(files[i].Path)
		if rel == "" {
			continue
		}
		info, err := os.Stat(filepath.Join(repoPath, filepath.FromSlash(rel)))
		if err != nil {
			continue
		}
		if mod := info.ModTime().Unix(); mod > latest {
			latest = mod
		}
	}

	return latest
}
