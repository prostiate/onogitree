package git

import (
	"context"
	"reflect"
	"testing"
)

type repoActionMockRunner struct {
	calls [][]string
	out   string
	err   error
}

func (m *repoActionMockRunner) Run(_ context.Context, _ string, args ...string) (string, error) {
	m.calls = append(m.calls, append([]string(nil), args...))
	return m.out, m.err
}

func (m *repoActionMockRunner) RunBatch(ctx context.Context, repoPath string, args ...string) (string, error) {
	return m.Run(ctx, repoPath, args...)
}

func TestRepoActions_Commands(t *testing.T) {
	cases := []struct {
		name      string
		fn        func(s *BranchService, ctx context.Context, repo string) error
		wantCalls [][]string
	}{
		{
			name:      "Pull",
			fn:        (*BranchService).Pull,
			wantCalls: [][]string{{"pull"}},
		},
		{
			name:      "PullRebase",
			fn:        (*BranchService).PullRebase,
			wantCalls: [][]string{{"pull", "--rebase"}},
		},
		{
			name:      "PushForce",
			fn:        (*BranchService).PushForce,
			wantCalls: [][]string{{"push", "--force-with-lease"}},
		},
		{
			name:      "Sync",
			fn:        (*BranchService).Sync,
			wantCalls: [][]string{{"pull"}, {"push"}},
		},
		{
			name:      "SyncRebase",
			fn:        (*BranchService).SyncRebase,
			wantCalls: [][]string{{"pull", "--rebase"}, {"push"}},
		},
		{
			name:      "Fetch",
			fn:        (*BranchService).Fetch,
			wantCalls: [][]string{{"fetch"}},
		},
		{
			name:      "FetchPrune",
			fn:        (*BranchService).FetchPrune,
			wantCalls: [][]string{{"fetch", "--prune"}},
		},
		{
			name:      "FetchAll",
			fn:        (*BranchService).FetchAll,
			wantCalls: [][]string{{"fetch", "--all", "--prune"}},
		},
		{
			name:      "Stash",
			fn:        (*BranchService).Stash,
			wantCalls: [][]string{{"stash", "push"}},
		},
		{
			name:      "StashIncludeUntracked",
			fn:        (*BranchService).StashIncludeUntracked,
			wantCalls: [][]string{{"stash", "push", "--include-untracked"}},
		},
		{
			name:      "StashStaged",
			fn:        (*BranchService).StashStaged,
			wantCalls: [][]string{{"stash", "push", "--staged"}},
		},
		{
			name:      "StashApplyLatest",
			fn:        (*BranchService).StashApplyLatest,
			wantCalls: [][]string{{"stash", "apply"}},
		},
		{
			name:      "StashPopLatest",
			fn:        (*BranchService).StashPopLatest,
			wantCalls: [][]string{{"stash", "pop"}},
		},
		{
			name:      "StashDropAll",
			fn:        (*BranchService).StashDropAll,
			wantCalls: [][]string{{"stash", "clear"}},
		},
		{
			name:      "DiscardAllChanges",
			fn:        (*BranchService).DiscardAllChanges,
			wantCalls: [][]string{{"restore", "--staged", "--worktree", "."}, {"clean", "-fd"}},
		},
		{
			name:      "UndoLastCommit",
			fn:        (*BranchService).UndoLastCommit,
			wantCalls: [][]string{{"reset", "--soft", "HEAD~1"}},
		},
		{
			name:      "AbortRebase",
			fn:        (*BranchService).AbortRebase,
			wantCalls: [][]string{{"rebase", "--abort"}},
		},
		{
			name:      "PushTags",
			fn:        (*BranchService).PushTags,
			wantCalls: [][]string{{"push", "--tags"}},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			runner := &repoActionMockRunner{}
			svc := NewBranchService(runner, NewPorcelainParser())
			if err := tc.fn(svc, context.Background(), "/tmp/repo"); err != nil {
				t.Fatalf("%s failed: %v", tc.name, err)
			}
			if !reflect.DeepEqual(runner.calls, tc.wantCalls) {
				t.Fatalf("%s calls = %v, want %v", tc.name, runner.calls, tc.wantCalls)
			}
		})
	}
}
