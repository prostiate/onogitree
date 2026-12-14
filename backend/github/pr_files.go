package github

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
)

const prFilePageFields = `
	nodes { path additions deletions changeType viewerViewedState }
	pageInfo { hasNextPage endCursor }
`

const prFilesQuery = `query($owner: String!, $repo: String!, $number: Int!, $cursor: String!) {
	repository(owner: $owner, name: $repo) {
		pullRequest(number: $number) {
			files(first: 100, after: $cursor) { ` + prFilePageFields + ` }
		}
	}
}`

type prFilePage struct {
	Nodes    []PRFile
	PageInfo struct {
		HasNextPage bool
		EndCursor   string
	}
}

func (c *Client) readPRFiles(ctx context.Context, repoPath, owner, repo string, number int, page prFilePage) ([]PRFile, error) {
	files := append([]PRFile{}, page.Nodes...)
	cursors := map[string]bool{}
	for page.PageInfo.HasNextPage {
		cursor := page.PageInfo.EndCursor
		if cursor == "" || cursors[cursor] {
			return nil, errors.New("invalid GitHub pull request file cursor")
		}
		cursors[cursor] = true
		output, err := c.ghRunner.RunGH(ctx, repoPath, "api", "graphql", "--hostname", githubHost,
			"-f", "query="+prFilesQuery, "-f", "owner="+owner, "-f", "repo="+repo,
			"-F", "number="+strconv.Itoa(number), "-f", "cursor="+cursor)
		if err != nil {
			return nil, fmt.Errorf("get pull request files: %w", err)
		}
		var response struct {
			Data struct {
				Repository struct {
					PullRequest *struct{ Files prFilePage }
				}
			}
			Errors []json.RawMessage
		}
		if err := json.Unmarshal([]byte(output), &response); err != nil || len(response.Errors) != 0 || response.Data.Repository.PullRequest == nil {
			return nil, errors.New("invalid GitHub pull request files response")
		}
		page = response.Data.Repository.PullRequest.Files
		files = append(files, page.Nodes...)
	}
	return files, nil
}
