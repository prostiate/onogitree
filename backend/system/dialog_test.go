package system

import (
	"reflect"
	"testing"
)

func TestParseMultiPathOutput_SplitsTrimsAndDeduplicates(t *testing.T) {
	raw := "/home/user/repo-a\n/home/user/repo-b\n\n /home/user/repo-a \n/home/user/repo-c\n"
	got := ParseMultiPathOutput(raw, "\n")
	want := []string{"/home/user/repo-a", "/home/user/repo-b", "/home/user/repo-c"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v, want %v", got, want)
	}
}

func TestParseMultiPathOutput_EmptyReturnsNil(t *testing.T) {
	got := ParseMultiPathOutput("   \n\n  ", "\n")
	if len(got) != 0 {
		t.Fatalf("expected empty slice, got %v", got)
	}
}

func TestBuildZenityMultiDirEnv_DisablesPortals(t *testing.T) {
	env := buildZenityMultiDirEnv([]string{
		"PATH=/usr/bin",
		"GTK_USE_PORTAL=1",
		"GDK_DEBUG=portals",
	})
	want := []string{
		"PATH=/usr/bin",
		"GTK_USE_PORTAL=0",
		"GDK_DEBUG=no-portals",
	}
	if !reflect.DeepEqual(env, want) {
		t.Fatalf("buildZenityMultiDirEnv() = %v, want %v", env, want)
	}
}
