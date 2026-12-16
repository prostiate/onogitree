package github

import (
	"strings"
	"testing"
)

func TestRewritePrivateGitHubImages(t *testing.T) {
	body := `| Before | After |
| --- | --- |
| ![shot1](https://github.com/user-attachments/assets/11111111-2222-3333-4444-555555555555) | <img alt="shot2" src="https://github.com/user-attachments/assets/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee" /> |

Public: ![pub](https://example.com/logo.png)`

	bodyHTML := `<table><tbody><tr>
<td><img src="https://private-user-images.githubusercontent.com/99/11111111-2222-3333-4444-555555555555.png?jwt=tok1&amp;foo=1"></td>
<td><img src="https://private-user-images.githubusercontent.com/99/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.png?jwt=tok2&amp;foo=2"></td>
</tr></tbody></table>`

	got := rewritePrivateGitHubImages(body, bodyHTML)

	if !strings.Contains(got, "https://private-user-images.githubusercontent.com/99/11111111-2222-3333-4444-555555555555.png?jwt=tok1&foo=1") {
		t.Fatalf("expected first private image URL to be rewritten with decoded JWT, got:\n%s", got)
	}
	if !strings.Contains(got, "https://private-user-images.githubusercontent.com/99/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.png?jwt=tok2&foo=2") {
		t.Fatalf("expected second private image URL to be rewritten with decoded JWT, got:\n%s", got)
	}
	if !strings.Contains(got, "https://example.com/logo.png") {
		t.Fatalf("expected public URL to remain unchanged, got:\n%s", got)
	}
}

func TestRewritePrivateGitHubImagesSequentialFallback(t *testing.T) {
	body := `![shot](https://github.com/user-attachments/assets/abcdef01-2345-6789-abcd-ef0123456789)`
	bodyHTML := `<p><img src="https://private-user-images.githubusercontent.com/12345/987654321-renamed.png?jwt=abc123"></p>`

	got := rewritePrivateGitHubImages(body, bodyHTML)
	if !strings.Contains(got, "https://private-user-images.githubusercontent.com/12345/987654321-renamed.png?jwt=abc123") {
		t.Fatalf("expected sequential fallback rewrite when filename differs from UUID, got:\n%s", got)
	}
}
