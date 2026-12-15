package github

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"strconv"
	"strings"
)

type prFilePatch struct {
	Filename         string `json:"filename"`
	PreviousFilename string `json:"previous_filename"`
	Status           string `json:"status"`
	Patch            string `json:"patch"`
}

// GetPullRequestDiff returns the unified diff emitted by gh, falling back to
// the paginated REST files endpoint when GitHub rejects large PR diffs (HTTP 406).
func (c *Client) GetPullRequestDiff(ctx context.Context, repoPath string, number int) (string, error) {
	owner, repo, err := c.resolvePRRepo(ctx, repoPath, number)
	if err != nil {
		return "", err
	}
	diff, diffErr := c.ghRunner.RunGH(
		ctx,
		repoPath,
		"pr",
		"diff",
		strconv.Itoa(number),
		"--repo",
		githubHost+"/"+owner+"/"+repo,
		"--color",
		"never",
	)
	if diffErr == nil {
		return diff, nil
	}
	if ctx.Err() != nil {
		return "", fmt.Errorf("get pull request diff: %w", diffErr)
	}

	fallbackDiff, apiErr := c.getPullRequestDiffViaFilesAPI(ctx, repoPath, owner, repo, number)
	if apiErr != nil {
		return "", fmt.Errorf("get pull request diff: %w (files API fallback failed: %v)", diffErr, apiErr)
	}
	return fallbackDiff, nil
}

func (c *Client) getPullRequestDiffViaFilesAPI(
	ctx context.Context,
	repoPath, owner, repo string,
	number int,
) (string, error) {
	endpoint := fmt.Sprintf("repos/%s/%s/pulls/%d/files", owner, repo, number)
	raw, err := c.ghRunner.RunGH(ctx, repoPath, "api", "--paginate", endpoint)
	if err != nil {
		return "", err
	}

	dec := json.NewDecoder(strings.NewReader(raw))
	var builder strings.Builder
	for {
		var page []prFilePatch
		if err := dec.Decode(&page); err != nil {
			if err == io.EOF {
				break
			}
			return "", fmt.Errorf("decode pull request files response: %w", err)
		}
		for _, file := range page {
			if file.Filename == "" || file.Patch == "" {
				continue
			}
			oldName := file.Filename
			if file.Status == "renamed" && file.PreviousFilename != "" {
				oldName = file.PreviousFilename
			}
			oldHeader := "a/" + oldName
			newHeader := "b/" + file.Filename
			switch file.Status {
			case "added":
				oldHeader = "/dev/null"
			case "removed":
				newHeader = "/dev/null"
			}
			builder.WriteString("diff --git a/")
			builder.WriteString(oldName)
			builder.WriteString(" b/")
			builder.WriteString(file.Filename)
			builder.WriteString("\n--- ")
			builder.WriteString(oldHeader)
			builder.WriteString("\n+++ ")
			builder.WriteString(newHeader)
			builder.WriteByte('\n')
			builder.WriteString(file.Patch)
			if !strings.HasSuffix(file.Patch, "\n") {
				builder.WriteByte('\n')
			}
		}
	}
	return builder.String(), nil
}
