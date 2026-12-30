package fn

import (
	"strings"
	"testing"
)

func TestIconModes(t *testing.T) {
	for raw, want := range map[string]string{"": "DEFAULT", "filling": "FILLING", "FILLING:duckduckgo": "FILLING:DUCKDUCKGO", " filling:google ": "FILLING:GOOGLE", "FILLING:FAVICONIM": "FILLING:FAVICONIM", "FILLING:EVIL": "DEFAULT", "other": "DEFAULT"} {
		if got := NormalizeIconMode(raw); got != want {
			t.Errorf("%q: %q, want %q", raw, got, want)
		}
	}
	for mode, want := range map[string]string{"FILLING": FaviconYandex, "FILLING:GOOGLE": FaviconGoogle, "FILLING:DUCKDUCKGO": FaviconDuckDuckGo} {
		if got, ok := FaviconProvider(mode); !ok || got != want {
			t.Errorf("%s: %q %v", mode, got, ok)
		}
	}
	if _, ok := FaviconProvider("DEFAULT"); ok {
		t.Error("DEFAULT fills in icons")
	}
}

func TestFaviconURLs(t *testing.T) {
	for provider, want := range map[string]string{
		FaviconYandex:     "https://favicon.yandex.net/favicon/github.com/",
		FaviconDuckDuckGo: "https://icons.duckduckgo.com/ip3/github.com.ico",
		FaviconGoogle:     "https://www.google.com/s2/favicons?sz=64&domain=github.com",
		FaviconFaviconIM:  "https://favicon.im/github.com?larger=true",
	} {
		if got := FaviconURL("https://GitHub.com/soulteary/flare?x=1", provider); got != want {
			t.Errorf("%s: %q, want %q", provider, got, want)
		}
	}
	// Addresses, local names and unsafe links have no public favicon.
	for _, link := range []string{"http://192.168.1.10:5005/", "http://[::1]/", "http://localhost:8080", "http://nas/", "http://nas.local/", "http://router.lan", "javascript:alert(1)", "ssh://host.example", ""} {
		if got := FaviconURL(link, FaviconGoogle); got != "" {
			t.Errorf("%q: %q", link, got)
		}
	}
}

func TestRemoteIconMarkupIsEscaped(t *testing.T) {
	out := RemoteIcon(`https://example.com/a.png?x="><script>`)
	if strings.Contains(out, "<script>") || !strings.Contains(out, `alt=""`) || !strings.Contains(out, `class="flare-remote-icon"`) || !strings.Contains(out, `referrerpolicy="no-referrer"`) {
		t.Fatal(out)
	}
	if GetFavicon("http://10.0.0.1/", FaviconYandex) != "" {
		t.Fatal("favicon for an address")
	}
	if !strings.Contains(GetFavicon("https://aitiy.com/", FaviconDuckDuckGo), "icons.duckduckgo.com/ip3/aitiy.com.ico") {
		t.Fatal("duckduckgo")
	}
}
