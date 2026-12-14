package github

// GHAuthStatus describes the GitHub CLI and its active github.com account.
type GHAuthStatus struct {
	Installed     bool   `json:"installed"`
	Authenticated bool   `json:"authenticated"`
	Username      string `json:"username"`
}

// PullRequestSummary is a pull request in the multi-repository list.
type PullRequestSummary struct {
	RepoPath       string `json:"repoPath"`
	Owner          string `json:"owner"`
	Repo           string `json:"repo"`
	Number         int    `json:"number"`
	Title          string `json:"title"`
	URL            string `json:"url"`
	Author         string `json:"author"`
	State          string `json:"state"`
	IsDraft        bool   `json:"isDraft"`
	ReviewDecision string `json:"reviewDecision"`
	CheckStatus    string `json:"checkStatus"`
	UpdatedAt      string `json:"updatedAt"`
}

// PullRequestDetail adds the review data and node IDs used by PR actions.
type PullRequestDetail struct {
	PullRequestSummary
	NodeID        string                `json:"nodeId"`
	Body          string                `json:"body"`
	BaseRefName   string                `json:"baseRefName"`
	HeadRefName   string                `json:"headRefName"`
	Mergeable     string                `json:"mergeable"`
	Labels        []string              `json:"labels"`
	Reviewers     []string              `json:"reviewers"`
	Conversation  []PRConversationEntry `json:"conversation"`
	Checks        []PRCheckRun          `json:"checks"`
	Files         []PRFile              `json:"files"`
	ReviewThreads []PRReviewThread      `json:"reviewThreads"`
	PendingReview *PRPendingReview      `json:"pendingReview,omitempty"`
}

// PRConversationEntry is a general comment or submitted review in the PR timeline.
type PRConversationEntry struct {
	PRComment
	ReviewState string `json:"reviewState,omitempty"`
}

// PRCheckRun represents a CI check or status context on the pull request.
type PRCheckRun struct {
	Name        string `json:"name"`
	Status      string `json:"status"`
	Conclusion  string `json:"conclusion"`
	DetailsURL  string `json:"detailsUrl"`
	StartedAt   string `json:"startedAt"`
	CompletedAt string `json:"completedAt"`
}

// PRFile stores change counts and the current viewer's file review state.
type PRFile struct {
	Path              string `json:"path"`
	Additions         int    `json:"additions"`
	Deletions         int    `json:"deletions"`
	ChangeType        string `json:"changeType"`
	ViewerViewedState string `json:"viewerViewedState"`
}

// PRReviewThread locates a discussion on either side of a file diff.
type PRReviewThread struct {
	NodeID        string      `json:"nodeId"`
	Path          string      `json:"path"`
	Line          *int        `json:"line"`
	StartLine     *int        `json:"startLine"`
	OriginalLine  *int        `json:"originalLine"`
	DiffSide      string      `json:"diffSide"`
	StartDiffSide string      `json:"startDiffSide"`
	IsResolved    bool        `json:"isResolved"`
	IsOutdated    bool        `json:"isOutdated"`
	Comments      []PRComment `json:"comments"`
}

// PRComment is a submitted or draft review comment.
type PRComment struct {
	NodeID    string `json:"nodeId"`
	Author    string `json:"author"`
	Body      string `json:"body"`
	URL       string `json:"url"`
	CreatedAt string `json:"createdAt"`
}

// PRPendingReview stores the current viewer's pending review and its drafts.
type PRPendingReview struct {
	NodeID   string      `json:"nodeId"`
	Body     string      `json:"body"`
	Comments []PRComment `json:"comments"`
}

// MergeMethod selects the strategy used by gh pr merge.
type MergeMethod string

const (
	MergeMethodMerge  MergeMethod = "merge"
	MergeMethodSquash MergeMethod = "squash"
	MergeMethodRebase MergeMethod = "rebase"
)

// ReviewEvent is a GitHub GraphQL review submission event.
type ReviewEvent string

const (
	ReviewEventApprove        ReviewEvent = "APPROVE"
	ReviewEventRequestChanges ReviewEvent = "REQUEST_CHANGES"
	ReviewEventComment        ReviewEvent = "COMMENT"
)
