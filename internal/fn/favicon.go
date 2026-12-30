package fn

import (
	"html"
	"net"
	"net/url"
	"strings"
)

// Favicon providers for entries without an icon. The icon mode "FILLING"
// keeps the original Yandex service; "FILLING:<PROVIDER>" selects another.
const (
	FaviconYandex     = "YANDEX"
	FaviconDuckDuckGo = "DUCKDUCKGO"
	FaviconGoogle     = "GOOGLE"
	FaviconFaviconIM  = "FAVICONIM"
)

// IconModeDefault shows only the icons an entry names.
const IconModeDefault = "DEFAULT"

// IconModes lists every valid icon mode, in the order the settings offer them.
var IconModes = []string{IconModeDefault, "FILLING", "FILLING:" + FaviconDuckDuckGo, "FILLING:" + FaviconGoogle, "FILLING:" + FaviconFaviconIM}

// NormalizeIconMode returns the valid icon mode that raw names, or DEFAULT.
func NormalizeIconMode(raw string) string {
	mode := strings.ToUpper(strings.TrimSpace(raw))
	for _, valid := range IconModes {
		if mode == valid {
			return mode
		}
	}
	return IconModeDefault
}

// FaviconProvider reports which public service fills in missing icons.
func FaviconProvider(mode string) (string, bool) {
	switch mode = NormalizeIconMode(mode); {
	case mode == "FILLING":
		return FaviconYandex, true
	case strings.HasPrefix(mode, "FILLING:"):
		return strings.TrimPrefix(mode, "FILLING:"), true
	default:
		return "", false
	}
}

// publicHost returns the host name of a web link that a public favicon
// service can look up: not an address, not localhost and not a bare name.
func publicHost(link string) string {
	if !IsSafeImageURL(link) {
		return ""
	}
	u, err := url.Parse(link)
	if err != nil {
		return ""
	}
	host := strings.ToLower(strings.TrimSuffix(u.Hostname(), "."))
	if host == "" || net.ParseIP(host) != nil || !strings.Contains(host, ".") || host == "localhost" || strings.HasSuffix(host, ".localhost") || strings.HasSuffix(host, ".local") || strings.HasSuffix(host, ".lan") || strings.HasSuffix(host, ".internal") {
		return ""
	}
	return host
}

// FaviconURL returns the address of the favicon of link at provider, or ""
// when the link has no public host name.
func FaviconURL(link, provider string) string {
	host := publicHost(link)
	if host == "" {
		return ""
	}
	escaped := url.PathEscape(host)
	switch provider {
	case FaviconDuckDuckGo:
		return "https://icons.duckduckgo.com/ip3/" + escaped + ".ico"
	case FaviconGoogle:
		return "https://www.google.com/s2/favicons?sz=64&domain=" + url.QueryEscape(host)
	case FaviconFaviconIM:
		return "https://favicon.im/" + escaped + "?larger=true"
	default:
		return "https://favicon.yandex.net/favicon/" + escaped + "/"
	}
}

// RemoteIcon returns the markup of a remote icon image. The address must be
// validated by the caller. An image that cannot load is replaced by the
// placeholder of the stylesheets (class flare-remote-icon), not a broken mark.
func RemoteIcon(src string) string {
	return `<img class="flare-remote-icon" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="` + html.EscapeString(src) + `"/>`
}

// GetFavicon returns the favicon image of link at provider, or "".
func GetFavicon(link, provider string) string {
	if src := FaviconURL(link, provider); src != "" {
		return RemoteIcon(src)
	}
	return ""
}

// GetYandexFavicon is kept for callers of earlier releases.
func GetYandexFavicon(bookmarkLink string, fallback string) string {
	u, err := url.Parse(bookmarkLink)
	if err != nil || !IsSafeImageURL(bookmarkLink) {
		return fallback
	}

	return `<img src="https://favicon.yandex.net/favicon/` + html.EscapeString(u.Hostname()) + `/"/>`
}
