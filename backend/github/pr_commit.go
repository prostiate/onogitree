package github

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"strings"

	"onogitree/backend/git"
)

var validCommitSHARe = regexp.MustCompile(`^[0-9a-fA-F]{4,64}$`)

// IsMissingLocalCommitError reports whether a local git error indicates that
// the commit object does not exist in the local repository (e.g. unfetched PR
// branch or squash-merged PR commit).
func IsMissingLocalCommitError(err error) bool {
	if err == nil {
		return false
	}
	msg := strings.ToLower(err.Error())
	return strings.Contains(msg, "bad object") ||
		strings.Contains(msg, "unknown revision") ||
		strings.Contains(msg, "not a valid object") ||
		strings.Contains(msg, "ambiguous argument")
}

type ghCommitAPIResponse struct {
	SHA    string `json:"sha"`
	Commit struct {
		Message string `json:"message"`
		Author  struct {
			Name  string `json:"name"`
			Email string `json:"email"`
			Date  string `json:"date"`
		} `json:"author"`
	} `json:"commit"`
	Parents []struct {
		SHA string `json:"sha"`
	} `json:"parents"`
	Stats struct {
		Additions int `json:"additions"`
		Deletions int `json:"deletions"`
	} `json:"stats"`
	Files []struct {
		Filename  string `json:"filename"`
		Status    string `json:"status"`
		Additions int    `json:"additions"`
		Deletions int    `json:"deletions"`
	} `json:"files"`
}

func mapGHFileStatus(status string) string {
	switch strings.ToLower(status) {
	case "added":
		return "A"
	case "removed":
		return "D"
	case "renamed":
		return "R"
	case "copied":
		return "C"
	default:
		return "M"
	}
}

// GetCommitDetails fetches commit metadata and changed files from GitHub REST API
// as a fallback when a PR commit is not present in the local git object database.
func (c *Client) GetCommitDetails(ctx context.Context, repoPath, sha string) (*git.CommitDetail, error) {
	sha = strings.TrimSpace(sha)
	if !validCommitSHARe.MatchString(sha) {
		return nil, errors.New("invalid commit SHA")
	}
	ctx, cancel := context.WithTimeout(ctx, commandTimeout)
	defer cancel()

	owner, repo, ok := c.ResolveRepoSlug(ctx, repoPath)
	if !ok {
		return nil, errors.New("repository has no GitHub origin")
	}
	endpoint := fmt.Sprintf("repos/%s/%s/commits/%s", owner, repo, sha)
	out, err := c.ghRunner.RunGH(ctx, repoPath, "api", "--hostname", githubHost, endpoint)
	if err != nil {
		return nil, fmt.Errorf("fetch commit from GitHub: %w", err)
	}
	var resp ghCommitAPIResponse
	if err := json.Unmarshal([]byte(out), &resp); err != nil || resp.SHA == "" {
		return nil, errors.New("invalid GitHub commit response")
	}

	subject, body, _ := strings.Cut(resp.Commit.Message, "\n")
	body = strings.TrimSpace(body)
	shortHash := resp.SHA
	if len(shortHash) > 7 {
		shortHash = shortHash[:7]
	}
	parents := make([]string, 0, len(resp.Parents))
	for _, p := range resp.Parents {
		parents = append(parents, p.SHA)
	}
	files := make([]git.CommitFileChange, 0, len(resp.Files))
	for _, f := range resp.Files {
		files = append(files, git.CommitFileChange{
			Path:      f.Filename,
			Status:    mapGHFileStatus(f.Status),
			Additions: f.Additions,
			Deletions: f.Deletions,
		})
	}
	return &git.CommitDetail{
		Hash:           resp.SHA,
		ShortHash:      shortHash,
		AuthorName:     resp.Commit.Author.Name,
		AuthorEmail:    resp.Commit.Author.Email,
		Date:           resp.Commit.Author.Date,
		RelativeDate:   resp.Commit.Author.Date,
		Subject:        strings.TrimSpace(subject),
		Body:           body,
		Parents:        parents,
		Files:          files,
		TotalAdditions: resp.Stats.Additions,
		TotalDeletions: resp.Stats.Deletions,
	}, nil
}

// GetCommitFileDiff fetches the unified diff for a commit from GitHub REST API,
// optionally filtered to a single filePath when filePath is not "" or "__ALL__".
func (c *Client) GetCommitFileDiff(ctx context.Context, repoPath, sha, filePath string) (string, error) {
	sha = strings.TrimSpace(sha)
	if !validCommitSHARe.MatchString(sha) {
		return "", errors.New("invalid commit SHA")
	}
	ctx, cancel := context.WithTimeout(ctx, commandTimeout)
	defer cancel()

	owner, repo, ok := c.ResolveRepoSlug(ctx, repoPath)
	if !ok {
		return "", errors.New("repository has no GitHub origin")
	}
	endpoint := fmt.Sprintf("repos/%s/%s/commits/%s", owner, repo, sha)
	diff, err := c.ghRunner.RunGH(ctx, repoPath, "api", "--hostname", githubHost, "-H", "Accept: application/vnd.github.v3.diff", endpoint)
	if err != nil {
		return "", fmt.Errorf("fetch commit diff from GitHub: %w", err)
	}
	if filePath == "" || filePath == "__ALL__" {
		return diff, nil
	}
	return extractSingleFileDiff(diff, filePath), nil
}

func extractSingleFileDiff(fullDiff, targetPath string) string {
	clean := strings.TrimPrefix(strings.ReplaceAll(targetPath, "\\", "/"), "/")
	lines := strings.Split(fullDiff, "\n")
	var out []string
	capturing := false
	for _, line := range lines {
		if strings.HasPrefix(line, "diff --git ") {
			capturing = strings.HasSuffix(line, " b/"+clean) ||
				strings.Contains(line, " a/"+clean+" ")
		}
		if capturing {
			out = append(out, line)
		}
	}
	return strings.Join(out, "\n")
}
