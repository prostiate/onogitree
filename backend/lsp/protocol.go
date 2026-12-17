package lsp

import (
	"encoding/json"
	"fmt"
	"net/url"
	"path/filepath"
	"runtime"
	"strings"
)

// maxCompletionItems caps completion payloads sent over IPC.
const maxCompletionItems = 300

type lspPosition struct {
	Line      int `json:"line"`
	Character int `json:"character"`
}

type lspRange struct {
	Start lspPosition `json:"start"`
	End   lspPosition `json:"end"`
}

type lspLocation struct {
	URI   string   `json:"uri"`
	Range lspRange `json:"range"`
	// LocationLink fields.
	TargetURI            string    `json:"targetUri"`
	TargetSelectionRange *lspRange `json:"targetSelectionRange"`
}

type lspDiagnostic struct {
	Range    lspRange `json:"range"`
	Severity int      `json:"severity"`
	Source   string   `json:"source"`
	Message  string   `json:"message"`
}

type publishDiagnosticsParams struct {
	URI         string          `json:"uri"`
	Diagnostics []lspDiagnostic `json:"diagnostics"`
}

type textDocumentPositionParams struct {
	TextDocument struct {
		URI string `json:"uri"`
	} `json:"textDocument"`
	Position lspPosition `json:"position"`
}

func newPositionParams(uri string, line, col int) textDocumentPositionParams {
	var p textDocumentPositionParams
	p.TextDocument.URI = uri
	p.Position = lspPosition{Line: line, Character: col}
	return p
}

// pathToURI converts an absolute filesystem path to a file:// URI.
func pathToURI(absPath string) string {
	p := filepath.ToSlash(absPath)
	if !strings.HasPrefix(p, "/") {
		p = "/" + p // Windows drive paths: C:/x -> /C:/x
	}
	return (&url.URL{Scheme: "file", Path: p}).String()
}

// uriToPath converts a file:// URI back to an absolute filesystem path.
func uriToPath(uri string) (string, error) {
	u, err := url.Parse(uri)
	if err != nil {
		return "", fmt.Errorf("lsp: parse uri: %w", err)
	}
	if u.Scheme != "file" {
		return "", fmt.Errorf("lsp: unsupported uri scheme %q", u.Scheme)
	}
	p := u.Path
	if runtime.GOOS == "windows" && len(p) >= 3 && p[0] == '/' && p[2] == ':' {
		p = p[1:]
	}
	return filepath.Clean(filepath.FromSlash(p)), nil
}

// resolveDocPath joins a repo-relative path to repoPath, rejecting escapes.
func resolveDocPath(repoPath, relPath string) (string, error) {
	rel := filepath.Clean(filepath.FromSlash(relPath))
	if relPath == "" || !filepath.IsLocal(rel) {
		return "", ErrInvalidPath
	}
	return filepath.Join(repoPath, rel), nil
}

// relInsideRepo returns the slash-separated path of absPath relative to
// repoPath, or ErrOutsideRepo. Symlinked repo roots are also accepted.
func relInsideRepo(repoPath, absPath string) (string, error) {
	roots := []string{repoPath}
	if resolved, err := filepath.EvalSymlinks(repoPath); err == nil && resolved != repoPath {
		roots = append(roots, resolved)
	}
	targets := []string{absPath}
	if resolved, err := filepath.EvalSymlinks(absPath); err == nil && resolved != absPath {
		targets = append(targets, resolved)
	}
	for _, root := range roots {
		for _, target := range targets {
			rel, err := filepath.Rel(root, target)
			if err == nil && filepath.IsLocal(rel) {
				return filepath.ToSlash(rel), nil
			}
		}
	}
	return "", ErrOutsideRepo
}

func severityName(s int) string {
	switch s {
	case 2:
		return "warning"
	case 3:
		return "info"
	case 4:
		return "hint"
	default:
		return "error"
	}
}

func convertDiagnostics(in []lspDiagnostic) []Diagnostic {
	out := make([]Diagnostic, 0, len(in))
	for _, d := range in {
		out = append(out, Diagnostic{
			Line:     d.Range.Start.Line,
			Col:      d.Range.Start.Character,
			EndLine:  d.Range.End.Line,
			EndCol:   d.Range.End.Character,
			Severity: severityName(d.Severity),
			Message:  d.Message,
			Source:   d.Source,
		})
	}
	return out
}

// parseHover flattens MarkupContent, MarkedString, and MarkedString[] into Markdown.
func parseHover(raw json.RawMessage) (*HoverResult, error) {
	if isNullJSON(raw) {
		return nil, nil
	}
	var hover struct {
		Contents json.RawMessage `json:"contents"`
	}
	if err := json.Unmarshal(raw, &hover); err != nil {
		return nil, fmt.Errorf("lsp: decode hover: %w", err)
	}
	text := strings.TrimSpace(markedText(hover.Contents))
	if text == "" {
		return nil, nil
	}
	return &HoverResult{Contents: text}, nil
}

func markedText(raw json.RawMessage) string {
	var s string
	if json.Unmarshal(raw, &s) == nil {
		return s
	}
	var list []json.RawMessage
	if json.Unmarshal(raw, &list) == nil {
		parts := make([]string, 0, len(list))
		for _, item := range list {
			if t := strings.TrimSpace(markedText(item)); t != "" {
				parts = append(parts, t)
			}
		}
		return strings.Join(parts, "\n\n")
	}
	var obj struct {
		Kind     string `json:"kind"`
		Language string `json:"language"`
		Value    string `json:"value"`
	}
	if json.Unmarshal(raw, &obj) != nil {
		return ""
	}
	if obj.Language != "" {
		return "```" + obj.Language + "\n" + obj.Value + "\n```"
	}
	return obj.Value
}

var completionKinds = [...]string{
	"", "text", "method", "function", "constructor", "field", "variable", "class",
	"interface", "module", "property", "unit", "value", "enum", "keyword", "snippet",
	"color", "file", "reference", "folder", "enumMember", "constant", "struct",
	"event", "operator", "typeParameter",
}

func completionKindName(k int) string {
	if k > 0 && k < len(completionKinds) {
		return completionKinds[k]
	}
	return "text"
}

// parseCompletions accepts CompletionItem[] or CompletionList.
func parseCompletions(raw json.RawMessage) ([]CompletionItem, error) {
	type rawItem struct {
		Label      string `json:"label"`
		Kind       int    `json:"kind"`
		Detail     string `json:"detail"`
		InsertText string `json:"insertText"`
		TextEdit   *struct {
			NewText string `json:"newText"`
		} `json:"textEdit"`
	}
	out := []CompletionItem{}
	if isNullJSON(raw) {
		return out, nil
	}
	var items []rawItem
	if err := json.Unmarshal(raw, &items); err != nil {
		var list struct {
			Items []rawItem `json:"items"`
		}
		if err := json.Unmarshal(raw, &list); err != nil {
			return nil, fmt.Errorf("lsp: decode completion: %w", err)
		}
		items = list.Items
	}
	for _, it := range items {
		if len(out) >= maxCompletionItems {
			break
		}
		insert := it.InsertText
		if it.TextEdit != nil && it.TextEdit.NewText != "" {
			insert = it.TextEdit.NewText
		}
		if insert == "" {
			insert = it.Label
		}
		out = append(out, CompletionItem{
			Label: it.Label, Kind: completionKindName(it.Kind), Detail: it.Detail, InsertText: insert,
		})
	}
	return out, nil
}

// parseDefinition accepts Location, Location[], or LocationLink[] and
// returns the first target, or nil when the server found nothing.
func parseDefinition(raw json.RawMessage) (*lspLocation, error) {
	if isNullJSON(raw) {
		return nil, nil
	}
	var locs []lspLocation
	if err := json.Unmarshal(raw, &locs); err != nil {
		var single lspLocation
		if err := json.Unmarshal(raw, &single); err != nil {
			return nil, fmt.Errorf("lsp: decode definition: %w", err)
		}
		locs = []lspLocation{single}
	}
	for _, l := range locs {
		if l.TargetURI != "" {
			l.URI = l.TargetURI
			if l.TargetSelectionRange != nil {
				l.Range = *l.TargetSelectionRange
			}
		}
		if l.URI != "" {
			return &l, nil
		}
	}
	return nil, nil
}

func isNullJSON(raw json.RawMessage) bool {
	t := strings.TrimSpace(string(raw))
	return t == "" || t == "null"
}
