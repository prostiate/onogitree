package git

import (
	"cmp"
	"context"
	"fmt"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
)

const (
	historyConcurrency = 6
	historyFormat      = "%H%x00%h%x00%an%x00%ae%x00%aI%x00%cr%x00%s%x00%D%x00%P%x00%ct%x00%S"
)

// GetMultiRepoHistory merges the latest commits from each repository.
// Individual repository failures are returned alongside healthy commits.
// A non-positive per-repository limit defaults to 25.
func GetMultiRepoHistory(ctx context.Context, runner Runner, repoPaths []string, limitPerRepo int, allBranches bool) (*MultiRepoHistoryResult, error) {
	if limitPerRepo <= 0 {
		limitPerRepo = 25
	}
	// With -z and tformat, NUL also terminates each commit record.
	args := []string{"log", fmt.Sprintf("-n%d", limitPerRepo), "-z", "--no-show-signature", "--no-notes", "--pretty=tformat:" + historyFormat}
	if allBranches {
		// Use explicit branch/remote/tag selectors instead of --all so hidden tool refs
		// (e.g. refs/t3/*, refs/stash, refs/notes/*) do not pollute commit history.
		args = append(args, "--source", "--branches", "--remotes", "--tags")
	}

	results := make([][]MultiRepoCommit, len(repoPaths))
	repoErrors := make([]error, len(repoPaths))
	parser := NewPorcelainParser()
	slots := make(chan struct{}, historyConcurrency)
	var workers sync.WaitGroup
schedule:
	for i, path := range repoPaths {
		select {
		case slots <- struct{}{}:
		case <-ctx.Done():
			break schedule
		}
		if ctx.Err() != nil {
			<-slots
			break
		}

		workers.Go(func() {
			defer func() { <-slots }()
			if ctx.Err() != nil {
				return
			}
			output, err := runner.RunBatch(ctx, path, args...)
			if err == nil {
				results[i], err = parser.parseRepoHistory(path, output)
			}
			repoErrors[i] = err
		})
	}
	workers.Wait()
	if err := ctx.Err(); err != nil {
		return nil, err
	}

	merged := &MultiRepoHistoryResult{
		Commits: []MultiRepoCommit{},
		Errors:  []RepoHistoryError{},
	}
	for i, path := range repoPaths {
		merged.Commits = append(merged.Commits, results[i]...)
		if err := repoErrors[i]; err != nil {
			merged.Errors = append(merged.Errors, RepoHistoryError{
				RepoPath: path,
				RepoName: filepath.Base(path),
				Error:    err.Error(),
			})
		}
	}
	slices.SortStableFunc(merged.Commits, func(a, b MultiRepoCommit) int {
		return cmp.Compare(b.TimestampUnix, a.TimestampUnix)
	})
	return merged, nil
}

func (p *PorcelainParser) parseRepoHistory(repoPath, output string) ([]MultiRepoCommit, error) {
	// Git log --all can succeed with no output when there are no commits.
	if output == "" {
		return nil, fmt.Errorf("no commits found")
	}
	const fieldsPerCommit = 11
	fields := strings.Split(strings.TrimSuffix(output, "\x00"), "\x00")
	if len(fields)%fieldsPerCommit != 0 {
		return nil, fmt.Errorf("unexpected Git log output")
	}

	repoName := filepath.Base(repoPath)
	commits := make([]MultiRepoCommit, 0, len(fields)/fieldsPerCommit)
	for len(fields) > 0 {
		timestamp, err := strconv.ParseInt(fields[9], 10, 64)
		if err != nil {
			return nil, fmt.Errorf("invalid commit timestamp for %s: %w", fields[0], err)
		}
		commits = append(commits, MultiRepoCommit{
			CommitSummary: CommitSummary{
				Hash:         fields[0],
				ShortHash:    fields[1],
				AuthorName:   fields[2],
				AuthorEmail:  fields[3],
				Date:         fields[4],
				RelativeDate: fields[5],
				Subject:      fields[6],
				Refs:         fields[7],
				Parents:      strings.Fields(fields[8]),
			},
			RepoPath:      repoPath,
			RepoName:      repoName,
			TimestampUnix: timestamp,
			SourceRef:     strings.TrimSpace(fields[10]),
		})
		fields = fields[fieldsPerCommit:]
	}
	return commits, nil
}
