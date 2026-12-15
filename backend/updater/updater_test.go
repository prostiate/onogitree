package updater

import (
	"archive/tar"
	"archive/zip"
	"bytes"
	"compress/gzip"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestCompareSemver(t *testing.T) {
	if CompareSemver("v0.4.0", "v0.5.0") != -1 {
		t.Fatal("expected v0.4.0 < v0.5.0")
	}
	if CompareSemver("0.4.0", "v0.4.0") != 0 {
		t.Fatal("expected 0.4.0 == v0.4.0")
	}
	if CompareSemver("v1.0.0", "v0.9.9") != 1 {
		t.Fatal("expected v1.0.0 > v0.9.9")
	}
}

func TestVerifySHA256(t *testing.T) {
	payload := []byte("fake binary payload")
	sum := sha256.Sum256(payload)
	hexSum := hex.EncodeToString(sum[:])

	sums := hexSum + "  onogitree-linux-amd64.tar.gz\n"
	if err := VerifySHA256(payload, sums, "onogitree-linux-amd64.tar.gz"); err != nil {
		t.Fatalf("expected valid checksum, got: %v", err)
	}
	if err := VerifySHA256([]byte("tampered"), sums, "onogitree-linux-amd64.tar.gz"); err == nil {
		t.Fatal("expected checksum mismatch error")
	}
	if err := VerifySHA256(payload, sums, "missing.zip"); err == nil {
		t.Fatal("expected missing checksum error")
	}
}

func TestCheckForUpdate_DetectsNewerRelease(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_ = json.NewEncoder(w).Encode(map[string]any{
			"tag_name":     "v0.5.0",
			"name":         "OnoGitTree v0.5.0",
			"body":         "New auto-updater!",
			"html_url":     "https://github.com/prostiate/onogitree/releases/tag/v0.5.0",
			"published_at": "2026-12-15T08:00:00Z",
			"assets": []map[string]string{
				{"name": "onogitree-linux-amd64.tar.gz", "browser_download_url": "https://example.test/linux.tar.gz"},
				{"name": "SHA256SUMS.txt", "browser_download_url": "https://example.test/SHA256SUMS.txt"},
			},
		})
	}))
	defer srv.Close()

	svc := NewService("v0.4.0", "prostiate/onogitree")
	svc.apiBaseURL = srv.URL
	svc.goos = "linux"
	svc.goarch = "amd64"

	info, err := svc.CheckForUpdate(context.Background())
	if err != nil {
		t.Fatalf("CheckForUpdate failed: %v", err)
	}
	if !info.HasUpdate || !info.CanAutoInstall || info.LatestVersion != "v0.5.0" {
		t.Fatalf("unexpected UpdateInfo: %+v", info)
	}
}

func TestExtractArchives(t *testing.T) {
	// tar.gz
	var tgz bytes.Buffer
	gw := gzip.NewWriter(&tgz)
	tw := tar.NewWriter(gw)
	body := []byte("linux-elf")
	_ = tw.WriteHeader(&tar.Header{Name: "onogitree", Mode: 0o755, Size: int64(len(body)), Typeflag: tar.TypeReg})
	_, _ = tw.Write(body)
	_ = tw.Close()
	_ = gw.Close()

	got, err := extractBinaryFromTarGz(tgz.Bytes(), "onogitree")
	if err != nil || string(got) != "linux-elf" {
		t.Fatalf("extractBinaryFromTarGz = %q, %v", string(got), err)
	}

	// zip
	var zb bytes.Buffer
	zw := zip.NewWriter(&zb)
	fw, _ := zw.Create("onogitree.exe")
	_, _ = fw.Write([]byte("win-pe"))
	_ = zw.Close()

	gotWin, err := extractBinaryFromZip(zb.Bytes(), "onogitree.exe")
	if err != nil || string(gotWin) != "win-pe" {
		t.Fatalf("extractBinaryFromZip = %q, %v", string(gotWin), err)
	}
}
