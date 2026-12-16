package github

import (
	"html"
	"regexp"
	"strings"
)

var (
	// Matches private GitHub attachment URLs in Markdown/HTML PR bodies:
	// - https://github.com/user-attachments/assets/<uuid>
	// - https://github.com/<owner>/<repo>/assets/<user-id>/<uuid>
	githubAttachmentURLRe = regexp.MustCompile(
		`https://github\.com/(?:user-attachments/assets/[0-9a-fA-F-]+|[^/\s"'()<>]+/[^/\s"'()<>]+/assets/\d+/[0-9a-fA-F-]+)`,
	)

	// Matches signed private-user-images CDN URLs produced by GitHub GraphQL bodyHTML.
	signedPrivateImageRe = regexp.MustCompile(
		`https://private-user-images\.githubusercontent\.com/[^\s"'<>]+`,
	)
)

// rewritePrivateGitHubImages replaces unauthenticated github.com attachment URLs
// in Markdown body text with the short-lived JWT-signed CDN URLs from GitHub's bodyHTML.
func rewritePrivateGitHubImages(body, bodyHTML string) string {
	if body == "" || bodyHTML == "" || !strings.Contains(body, "github.com/") {
		return body
	}
	rawSigned := signedPrivateImageRe.FindAllString(bodyHTML, -1)
	if len(rawSigned) == 0 {
		return body
	}

	signed := make([]string, 0, len(rawSigned))
	for _, u := range rawSigned {
		signed = append(signed, html.UnescapeString(u))
	}

	used := make([]bool, len(signed))
	return githubAttachmentURLRe.ReplaceAllStringFunc(body, func(rawURL string) string {
		// Extract the trailing asset ID / UUID segment for exact matching.
		lastSlash := strings.LastIndexByte(rawURL, '/')
		token := ""
		if lastSlash >= 0 && lastSlash+1 < len(rawURL) {
			token = strings.ToLower(rawURL[lastSlash+1:])
		}
		if token != "" {
			for i, candidate := range signed {
				if !used[i] && strings.Contains(strings.ToLower(candidate), token) {
					used[i] = true
					return candidate
				}
			}
		}
		// Fallback: consume the next unused signed URL in document order.
		for i, candidate := range signed {
			if !used[i] {
				used[i] = true
				return candidate
			}
		}
		return rawURL
	})
}
