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
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
)

const (
	DefaultRepo        = "prostiate/onogitree"
	defaultAPIBaseURL  = "https://api.github.com"
	maxDownloadBytes   = 80 << 20 // 80 MiB safety cap
	checkHTTPTimeout   = 15 * time.Second
	installHTTPTimeout = 120 * time.Second
)

// UpdateInfo describes the latest release relative to the running version.
type UpdateInfo struct {
	CurrentVersion string `json:"currentVersion"`
	LatestVersion  string `json:"latestVersion"`
	HasUpdate      bool   `json:"hasUpdate"`
	ReleaseName    string `json:"releaseName"`
	ReleaseNotes   string `json:"releaseNotes"`
	ReleaseURL     string `json:"releaseUrl"`
	AssetName      string `json:"assetName"`
	AssetURL       string `json:"assetUrl"`
	ChecksumURL    string `json:"checksumUrl"`
	PublishedAt    string `json:"publishedAt"`
	CanAutoInstall bool   `json:"canAutoInstall"`
}

// Service checks GitHub Releases and performs SHA-256 verified binary self-updates.
type Service struct {
	currentVersion string
	repo           string
	apiBaseURL     string
	httpClient     *http.Client
	goos           string
	goarch         string
}

// NewService constructs a GitHub Releases updater service.
func NewService(currentVersion, repo string) *Service {
	if strings.TrimSpace(repo) == "" {
		repo = DefaultRepo
	}
	return &Service{
		currentVersion: strings.TrimSpace(currentVersion),
		repo:           strings.TrimSpace(repo),
		apiBaseURL:     defaultAPIBaseURL,
		httpClient:     &http.Client{},
		goos:           runtime.GOOS,
		goarch:         runtime.GOARCH,
	}
}

// CurrentVersion returns the running application version string.
func (s *Service) CurrentVersion() string {
	return s.currentVersion
}

// ExpectedAssetName returns the canonical release archive name for a target OS/arch.
func ExpectedAssetName(goos, goarch string) string {
	switch goos {
	case "linux":
		if goarch == "amd64" {
			return "onogitree-linux-amd64.tar.gz"
		}
	case "windows":
		if goarch == "amd64" || goarch == "arm64" {
			return fmt.Sprintf("onogitree-windows-%s.zip", goarch)
		}
	case "darwin":
		return "onogitree-macos-universal.zip"
	}
	return ""
}

// CompareSemver compares two semver strings (with optional leading "v").
// Returns -1 if a < b, 0 if a == b, 1 if a > b.
func CompareSemver(a, b string) int {
	pa := parseSemverParts(a)
	pb := parseSemverParts(b)
	for i := range 3 {
		if pa[i] < pb[i] {
			return -1
		}
		if pa[i] > pb[i] {
			return 1
		}
	}
	return 0
}

func parseSemverParts(v string) [3]int {
	v = strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(v), "v"))
	if dash := strings.IndexAny(v, "-+"); dash >= 0 {
		v = v[:dash]
	}
	var out [3]int
	parts := strings.Split(v, ".")
	for i := 0; i < len(parts) && i < 3; i++ {
		if n, err := strconv.Atoi(parts[i]); err == nil && n >= 0 {
			out[i] = n
		}
	}
	return out
}

type githubReleaseResponse struct {
	TagName     string `json:"tag_name"`
	Name        string `json:"name"`
	Body        string `json:"body"`
	HTMLURL     string `json:"html_url"`
	PublishedAt string `json:"published_at"`
	Assets      []struct {
		Name               string `json:"name"`
		BrowserDownloadURL string `json:"browser_download_url"`
	} `json:"assets"`
}

// CheckForUpdate queries the latest GitHub Release and compares it against the running version.
func (s *Service) CheckForUpdate(ctx context.Context) (*UpdateInfo, error) {
	ctx, cancel := context.WithTimeout(ctx, checkHTTPTimeout)
	defer cancel()

	url := fmt.Sprintf("%s/repos/%s/releases/latest", strings.TrimRight(s.apiBaseURL, "/"), s.repo)
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "OnoGitTree-Updater")

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("check latest release: %w", err)
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("github release check returned status %d", resp.StatusCode)
	}

	var rel githubReleaseResponse
	if err := json.NewDecoder(io.LimitReader(resp.Body, 2<<20)).Decode(&rel); err != nil {
		return nil, fmt.Errorf("decode release metadata: %w", err)
	}

	wantAsset := ExpectedAssetName(s.goos, s.goarch)
	var assetURL, checksumURL string
	for _, a := range rel.Assets {
		if a.Name == wantAsset {
			assetURL = a.BrowserDownloadURL
		}
		if a.Name == "SHA256SUMS.txt" {
			checksumURL = a.BrowserDownloadURL
		}
	}

	isDev := s.currentVersion == "" || s.currentVersion == "dev"
	hasUpdate := !isDev && rel.TagName != "" && CompareSemver(s.currentVersion, rel.TagName) < 0
	canAuto := hasUpdate && assetURL != "" && (s.goos == "linux" || s.goos == "windows")

	return &UpdateInfo{
		CurrentVersion: s.currentVersion,
		LatestVersion:  rel.TagName,
		HasUpdate:      hasUpdate,
		ReleaseName:    rel.Name,
		ReleaseNotes:   rel.Body,
		ReleaseURL:     rel.HTMLURL,
		AssetName:      wantAsset,
		AssetURL:       assetURL,
		ChecksumURL:    checksumURL,
		PublishedAt:    rel.PublishedAt,
		CanAutoInstall: canAuto,
	}, nil
}

// VerifySHA256 verifies that data matches the SHA-256 hex entry for assetName in SHA256SUMS.txt.
func VerifySHA256(data []byte, checksumsText, assetName string) error {
	var expected string
	for line := range strings.SplitSeq(checksumsText, "\n") {
		fields := strings.Fields(line)
		if len(fields) >= 2 {
			name := strings.TrimPrefix(fields[1], "*")
			if name == assetName {
				expected = strings.ToLower(fields[0])
				break
			}
		}
	}
	if expected == "" {
		return fmt.Errorf("checksum for %s not found in SHA256SUMS.txt", assetName)
	}
	sum := sha256.Sum256(data)
	actual := hex.EncodeToString(sum[:])
	if actual != expected {
		return fmt.Errorf("checksum mismatch for %s: got %s, want %s", assetName, actual, expected)
	}
	return nil
}

// DownloadAndInstall downloads the release archive, verifies SHA-256, extracts the binary,
// and atomically replaces the running executable.
func (s *Service) DownloadAndInstall(ctx context.Context, info *UpdateInfo) error {
	if info == nil || !info.HasUpdate {
		return errors.New("no update available")
	}
	if !info.CanAutoInstall || info.AssetURL == "" {
		return errors.New("automatic install is not supported for this platform; please download from GitHub Releases")
	}

	ctx, cancel := context.WithTimeout(ctx, installHTTPTimeout)
	defer cancel()

	archiveBytes, err := s.downloadBytes(ctx, info.AssetURL, maxDownloadBytes)
	if err != nil {
		return fmt.Errorf("download update archive: %w", err)
	}

	if info.ChecksumURL != "" {
		checksumBytes, cErr := s.downloadBytes(ctx, info.ChecksumURL, 1<<20)
		if cErr != nil {
			return fmt.Errorf("download checksums: %w", cErr)
		}
		if err := VerifySHA256(archiveBytes, string(checksumBytes), info.AssetName); err != nil {
			return err
		}
	}

	var binaryBytes []byte
	switch {
	case strings.HasSuffix(info.AssetName, ".tar.gz"):
		binaryBytes, err = extractBinaryFromTarGz(archiveBytes, "onogitree")
	case strings.HasSuffix(info.AssetName, ".zip"):
		binaryBytes, err = extractBinaryFromZip(archiveBytes, "onogitree.exe")
	default:
		return fmt.Errorf("unsupported archive format: %s", info.AssetName)
	}
	if err != nil {
		return fmt.Errorf("extract update binary: %w", err)
	}

	exePath, err := os.Executable()
	if err != nil {
		return fmt.Errorf("locate executable: %w", err)
	}
	if resolved, rErr := filepath.EvalSymlinks(exePath); rErr == nil {
		exePath = resolved
	}

	return replaceExecutable(exePath, binaryBytes, s.goos)
}

func (s *Service) downloadBytes(ctx context.Context, url string, maxBytes int64) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "OnoGitTree-Updater")
	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("download failed with status %d", resp.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxBytes+1))
	if err != nil {
		return nil, err
	}
	if int64(len(data)) > maxBytes {
		return nil, fmt.Errorf("downloaded file exceeds safety limit (%d bytes)", maxBytes)
	}
	return data, nil
}

func extractBinaryFromTarGz(archive []byte, targetName string) ([]byte, error) {
	gz, err := gzip.NewReader(bytes.NewReader(archive))
	if err != nil {
		return nil, err
	}
	defer gz.Close()

	tr := tar.NewReader(gz)
	for {
		hdr, err := tr.Next()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return nil, err
		}
		if hdr.Typeflag == tar.TypeReg && filepath.Base(hdr.Name) == targetName {
			return io.ReadAll(io.LimitReader(tr, maxDownloadBytes))
		}
	}
	return nil, fmt.Errorf("binary %q not found in tar.gz archive", targetName)
}

func extractBinaryFromZip(archive []byte, targetName string) ([]byte, error) {
	zr, err := zip.NewReader(bytes.NewReader(archive), int64(len(archive)))
	if err != nil {
		return nil, err
	}
	for _, f := range zr.File {
		if filepath.Base(f.Name) == targetName {
			rc, err := f.Open()
			if err != nil {
				return nil, err
			}
			defer rc.Close()
			return io.ReadAll(io.LimitReader(rc, maxDownloadBytes))
		}
	}
	return nil, fmt.Errorf("binary %q not found in zip archive", targetName)
}

func replaceExecutable(exePath string, newBinary []byte, goos string) error {
	dir := filepath.Dir(exePath)
	tmpFile, err := os.CreateTemp(dir, ".onogitree-update-*")
	if err != nil {
		return fmt.Errorf("create temp update file (check directory write permissions): %w", err)
	}
	tmpPath := tmpFile.Name()
	cleanupTmp := true
	defer func() {
		if cleanupTmp {
			_ = os.Remove(tmpPath)
		}
	}()

	if _, err := tmpFile.Write(newBinary); err != nil {
		_ = tmpFile.Close()
		return err
	}
	if err := tmpFile.Close(); err != nil {
		return err
	}
	if err := os.Chmod(tmpPath, 0o755); err != nil {
		return err
	}

	if goos == "windows" {
		oldPath := exePath + ".old"
		_ = os.Remove(oldPath)
		if err := os.Rename(exePath, oldPath); err != nil {
			return fmt.Errorf("move running windows executable aside: %w", err)
		}
		if err := os.Rename(tmpPath, exePath); err != nil {
			_ = os.Rename(oldPath, exePath)
			return fmt.Errorf("install new windows executable: %w", err)
		}
		cleanupTmp = false
		return nil
	}

	if err := os.Rename(tmpPath, exePath); err != nil {
		return fmt.Errorf("replace executable: %w", err)
	}
	cleanupTmp = false
	return nil
}

// CleanupOldBinary removes any leftover .old executable created during a Windows update.
func CleanupOldBinary() {
	exePath, err := os.Executable()
	if err != nil {
		return
	}
	_ = os.Remove(exePath + ".old")
}

// SpawnRestart launches a fresh instance of the updated executable.
func SpawnRestart() error {
	exePath, err := os.Executable()
	if err != nil {
		return err
	}
	cmd := exec.Command(exePath, os.Args[1:]...)
	return cmd.Start()
}
