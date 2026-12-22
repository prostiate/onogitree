package workspace

import (
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

const (
	RepoAssetRoutePrefix = "/__repo_asset"
	maxRepoAssetBytes    = 20 << 20 // 20 MiB
)

var allowedAssetMIME = map[string]string{
	".png":  "image/png",
	".jpg":  "image/jpeg",
	".jpeg": "image/jpeg",
	".gif":  "image/gif",
	".webp": "image/webp",
	".svg":  "image/svg+xml",
	".avif": "image/avif",
	".ico":  "image/x-icon",
	".bmp":  "image/bmp",
	".html": "text/html; charset=utf-8",
	".htm":  "text/html; charset=utf-8",
}

// NewRepoAssetHandler returns an http.Handler that serves local image files
// from registered workspace repositories via os.OpenRoot containment.
func NewRepoAssetHandler(isAllowedRepo func(repoPath string) bool) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != RepoAssetRoutePrefix {
			http.NotFound(w, r)
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}

		repoPath := filepath.Clean(strings.TrimSpace(r.URL.Query().Get("repo")))
		relPath := strings.TrimSpace(r.URL.Query().Get("path"))
		if repoPath == "" || repoPath == "." || relPath == "" {
			http.Error(w, "missing repo or path", http.StatusBadRequest)
			return
		}
		if isAllowedRepo == nil || !isAllowedRepo(repoPath) {
			http.Error(w, "repository not registered", http.StatusForbidden)
			return
		}

		cleanRel := filepath.Clean(filepath.FromSlash(relPath))
		if filepath.IsAbs(cleanRel) || cleanRel == "." || strings.HasPrefix(cleanRel, "..") {
			http.Error(w, "invalid relative path", http.StatusBadRequest)
			return
		}

		ext := strings.ToLower(filepath.Ext(cleanRel))
		mimeType, ok := allowedAssetMIME[ext]
		if !ok {
			http.Error(w, "unsupported asset type", http.StatusUnsupportedMediaType)
			return
		}

		root, err := os.OpenRoot(repoPath)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer root.Close()

		file, err := root.Open(cleanRel)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer file.Close()

		info, err := file.Stat()
		if err != nil || info.IsDir() || info.Size() > maxRepoAssetBytes {
			http.NotFound(w, r)
			return
		}

		w.Header().Set("Content-Type", mimeType)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "private, max-age=60")
		if ext == ".html" || ext == ".htm" {
			w.Header().Set("Content-Security-Policy", "sandbox allow-scripts allow-forms allow-popups")
		}
		if r.Method == http.MethodHead {
			return
		}
		_, _ = io.Copy(w, io.LimitReader(file, maxRepoAssetBytes))
	})
}
