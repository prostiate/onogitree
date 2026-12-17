package git

import (
	"bytes"
	"context"
	"fmt"
	"os/exec"
	"strings"
	"sync"
	"time"

	"onogitree/backend/system"
)

// GitCommandLog records executed Git CLI command metadata and outputs for developer debugging.
type GitCommandLog struct {
	ID         string `json:"id"`
	Timestamp  string `json:"timestamp"`
	RepoPath   string `json:"repoPath"`
	Command    string `json:"command"`
	DurationMs int64  `json:"durationMs"`
	Success    bool   `json:"success"`
	Stdout     string `json:"stdout"`
	Stderr     string `json:"stderr"`
	Error      string `json:"error,omitempty"`
}

// Runner defines the interface for executing Git commands.
type Runner interface {
	Run(ctx context.Context, repoPath string, args ...string) (string, error)
	RunBatch(ctx context.Context, repoPath string, args ...string) (string, error)
}

// QuietRunner is an optional extension for runners that support silent background polling
// without flooding the interactive command console or disk log on success.
type QuietRunner interface {
	RunQuiet(ctx context.Context, repoPath string, args ...string) (string, error)
}

// CommandRunner executes system Git CLI commands with read/write lock protection and timeout management.
type CommandRunner struct {
	gitBinary string
	locksMu   sync.Mutex
	repoLocks map[string]*sync.RWMutex

	logsMu   sync.RWMutex
	logs     [maxCommandLogs]GitCommandLog
	logHead  int // index of next write
	logCount int
}

const maxCommandLogs = 150

// NewCommandRunner initializes a new Git CommandRunner.
func NewCommandRunner(gitBinary string) *CommandRunner {
	if gitBinary == "" {
		gitBinary = "git"
	}
	return &CommandRunner{
		gitBinary: gitBinary,
		repoLocks: make(map[string]*sync.RWMutex),
	}
}

func (r *CommandRunner) getRepoLock(repoPath string) *sync.RWMutex {
	r.locksMu.Lock()
	defer r.locksMu.Unlock()

	lock, exists := r.repoLocks[repoPath]
	if !exists {
		lock = &sync.RWMutex{}
		r.repoLocks[repoPath] = lock
	}
	return lock
}

// isReadOnlyGitCommand returns true when the Git invocation does not mutate
// the repository index, working tree, refs, or config, allowing concurrent reads.
func isReadOnlyGitCommand(args []string) bool {
	if len(args) == 0 {
		return false
	}
	// Skip leading global flags like --literal-pathspecs or -c key=val.
	idx := 0
	for idx < len(args) && strings.HasPrefix(args[idx], "-") {
		if args[idx] == "--version" || args[idx] == "-v" {
			return true
		}
		if args[idx] == "-c" || args[idx] == "-C" || args[idx] == "--git-dir" || args[idx] == "--work-tree" {
			idx += 2
			continue
		}
		idx++
	}
	if idx >= len(args) {
		return false
	}
	switch args[idx] {
	case "status", "log", "diff", "show", "ls-files", "rev-parse", "version", "check-ignore", "for-each-ref":
		return true
	case "branch":
		for _, a := range args[idx+1:] {
			if a == "-a" || a == "--all" || a == "-vv" || a == "--list" || a == "--show-current" || a == "-r" {
				return true
			}
		}
		return false
	case "worktree":
		return idx+1 < len(args) && args[idx+1] == "list"
	case "remote":
		if idx+1 >= len(args) {
			return true
		}
		switch args[idx+1] {
		case "-v", "get-url", "show":
			return true
		}
		return false
	default:
		return false
	}
}

// Run executes a standard Git command on a repository.
func (r *CommandRunner) Run(ctx context.Context, repoPath string, args ...string) (string, error) {
	return r.execute(ctx, repoPath, false, false, args...)
}

// RunBatch executes a Git command with non-interactive batch environment variables.
func (r *CommandRunner) RunBatch(ctx context.Context, repoPath string, args ...string) (string, error) {
	return r.execute(ctx, repoPath, true, false, args...)
}

// RunQuiet executes a non-interactive background Git command without recording successful
// poll noise into the command log buffer or disk log.
func (r *CommandRunner) RunQuiet(ctx context.Context, repoPath string, args ...string) (string, error) {
	return r.execute(ctx, repoPath, true, true, args...)
}

func (r *CommandRunner) execute(ctx context.Context, repoPath string, isBatch bool, quiet bool, args ...string) (string, error) {
	startTime := time.Now()
	cmdStr := fmt.Sprintf("git %s", strings.Join(args, " "))

	lock := r.getRepoLock(repoPath)
	if isReadOnlyGitCommand(args) {
		lock.RLock()
		defer lock.RUnlock()
	} else {
		lock.Lock()
		defer lock.Unlock()
	}

	// Default 30s timeout if context has no deadline
	var cancel context.CancelFunc
	if _, hasDeadline := ctx.Deadline(); !hasDeadline {
		ctx, cancel = context.WithTimeout(ctx, 30*time.Second)
		defer cancel()
	}

	cmd := exec.CommandContext(ctx, r.gitBinary, args...)
	system.ConfigureHiddenCommand(cmd)
	if repoPath != "" {
		cmd.Dir = repoPath
	}

	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	// Environment setup
	env := cmd.Environ()
	if isBatch {
		env = append(env,
			"GIT_TERMINAL_PROMPT=0",
			"GIT_SSH_COMMAND=ssh -o BatchMode=yes",
		)
	}
	cmd.Env = env

	err := cmd.Run()
	duration := time.Since(startTime).Milliseconds()
	outStr := strings.TrimSpace(stdout.String())
	errStr := strings.TrimSpace(stderr.String())

	var finalErr error
	if err != nil {
		if ctx.Err() == context.DeadlineExceeded {
			finalErr = fmt.Errorf("git command timed out: %s", cmdStr)
		} else if errStr != "" {
			finalErr = fmt.Errorf("%s failed: %s (%w)", cmdStr, errStr, err)
		} else {
			finalErr = fmt.Errorf("%s failed: %w", cmdStr, err)
		}
	}

	if !quiet || finalErr != nil {
		errMsg := ""
		if finalErr != nil {
			errMsg = finalErr.Error()
		}
		r.recordLog(GitCommandLog{
			ID:         fmt.Sprintf("log-%d", time.Now().UnixNano()),
			Timestamp:  startTime.Format(time.RFC3339),
			RepoPath:   repoPath,
			Command:    cmdStr,
			DurationMs: duration,
			Success:    finalErr == nil,
			Stdout:     outStr,
			Stderr:     errStr,
			Error:      errMsg,
		})
	}

	if finalErr != nil {
		return outStr, finalErr
	}

	return outStr, nil
}

func (r *CommandRunner) recordLog(entry GitCommandLog) {
	fileLogger := system.GetDefaultLogger()
	if entry.Success {
		fileLogger.Log("INFO", entry.RepoPath, fmt.Sprintf("%s (%dms)", entry.Command, entry.DurationMs))
	} else {
		fileLogger.Log("ERROR", entry.RepoPath, fmt.Sprintf("%s (%dms) -> %s", entry.Command, entry.DurationMs, entry.Error))
	}

	r.logsMu.Lock()
	r.logs[r.logHead] = entry
	r.logHead = (r.logHead + 1) % maxCommandLogs
	if r.logCount < maxCommandLogs {
		r.logCount++
	}
	r.logsMu.Unlock()
}

// GetLogs returns the most recent Git command logs, newest first.
func (r *CommandRunner) GetLogs(limit int) []GitCommandLog {
	r.logsMu.RLock()
	defer r.logsMu.RUnlock()

	if limit <= 0 || limit > r.logCount {
		limit = r.logCount
	}
	result := make([]GitCommandLog, limit)
	for i := range limit {
		idx := (r.logHead - 1 - i + maxCommandLogs) % maxCommandLogs
		result[i] = r.logs[idx]
	}
	return result
}

// ClearLogs clears all command history.
func (r *CommandRunner) ClearLogs() {
	r.logsMu.Lock()
	r.logs = [maxCommandLogs]GitCommandLog{}
	r.logHead = 0
	r.logCount = 0
	r.logsMu.Unlock()
}
