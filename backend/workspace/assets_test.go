package workspace

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"testing"
)

func TestRepoAssetHandler(t *testing.T) {
	repoDir := t.TempDir()
	imgDir := filepath.Join(repoDir, "docs", "img")
	if err := os.MkdirAll(imgDir, 0o755); err != nil {
		t.Fatal(err)
	}
	pngBytes := []byte("\x89PNG\r\n\x1a\nfake-png")
	if err := os.WriteFile(filepath.Join(imgDir, "logo.png"), pngBytes, 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(repoDir, ".env"), []byte("SECRET=1"), 0o644); err != nil {
		t.Fatal(err)
	}

	handler := NewRepoAssetHandler(func(repoPath string) bool {
		return repoPath == repoDir
	})

	t.Run("serves valid image inside registered repo", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/__repo_asset?repo="+url.QueryEscape(repoDir)+"&path=docs/img/logo.png", nil)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d (%s)", rec.Code, rec.Body.String())
		}
		if ct := rec.Header().Get("Content-Type"); ct != "image/png" {
			t.Fatalf("expected image/png, got %q", ct)
		}
		if rec.Body.String() != string(pngBytes) {
			t.Fatalf("body mismatch")
		}
	})

	t.Run("rejects unregistered repo", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/__repo_asset?repo=/tmp/other&path=logo.png", nil)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", rec.Code)
		}
	})

	t.Run("rejects non-image files", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/__repo_asset?repo="+url.QueryEscape(repoDir)+"&path=.env", nil)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusUnsupportedMediaType {
			t.Fatalf("expected 415, got %d", rec.Code)
		}
	})

	t.Run("serves sandboxed HTML preview inside registered repo", func(t *testing.T) {
		html := "<!doctype html><h1>Preview</h1>"
		if err := os.WriteFile(filepath.Join(repoDir, "docs", "demo.html"), []byte(html), 0o644); err != nil {
			t.Fatal(err)
		}
		req := httptest.NewRequest(http.MethodGet, "/__repo_asset?repo="+url.QueryEscape(repoDir)+"&path=docs/demo.html", nil)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d (%s)", rec.Code, rec.Body.String())
		}
		if ct := rec.Header().Get("Content-Type"); ct != "text/html; charset=utf-8" {
			t.Fatalf("expected text/html, got %q", ct)
		}
		if csp := rec.Header().Get("Content-Security-Policy"); csp == "" {
			t.Fatal("expected sandbox CSP header on HTML response")
		}
		if rec.Body.String() != html {
			t.Fatalf("body mismatch")
		}
	})

	t.Run("rejects path traversal", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/__repo_asset?repo="+url.QueryEscape(repoDir)+"&path=../outside.png", nil)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusBadRequest && rec.Code != http.StatusNotFound {
			t.Fatalf("expected 400 or 404, got %d", rec.Code)
		}
	})
}
