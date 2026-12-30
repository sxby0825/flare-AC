package home

import (
	"strings"
	"testing"

	"github.com/soulteary/flare/config/model"
)

var categoryTestApps = []model.Bookmark{
	{Name: "net-1", URL: "https://net-1.example", Desc: "first", Category: "net"},
	{Name: "sys-1", URL: "https://sys-1.example", Desc: "second", Category: "sys"},
	{Name: "loose", URL: "https://loose.example", Desc: "third"},
	{Name: "net-2", URL: "https://net-2.example", Desc: "fourth", Category: "net"},
	{Name: "orphan", URL: "https://orphan.example", Desc: "fifth", Category: "gone"},
}

var categoryTestCategories = []model.Category{{ID: "net", Name: "Net <tools>"}, {ID: "sys", Name: "System"}, {ID: "empty", Name: "Empty"}}

func renderCategoryTest(mode, filter string, matches []int, categories []model.Category) (string, bool) {
	options := &model.Application{Homepage: &model.HomepageOptions{AppCategoryLayout: mode}, Locale: "en"}
	markup, grouped := renderApplicationCategories(nil, options, categories, func(i int) model.Bookmark { return categoryTestApps[i] }, matches, filter, nil)
	return string(markup), grouped
}

func allCategoryTestApps() []int {
	matches := make([]int, len(categoryTestApps))
	for i := range matches {
		matches[i] = i
	}
	return matches
}

func TestApplicationCategoriesOffKeepsTheFlatList(t *testing.T) {
	for _, mode := range []string{"", "off", "unknown"} {
		if _, grouped := renderCategoryTest(mode, "", allCategoryTestApps(), categoryTestCategories); grouped {
			t.Fatalf("mode %q grouped the applications", mode)
		}
	}
	if _, grouped := renderCategoryTest("groups", "", allCategoryTestApps(), nil); grouped {
		t.Fatal("applications without categories were grouped")
	}
	options := &model.Application{}
	if _, grouped := renderApplicationCategories(nil, options, categoryTestCategories, func(i int) model.Bookmark { return categoryTestApps[i] }, allCategoryTestApps(), "", nil); grouped {
		t.Fatal("options without a homepage grouped the applications")
	}
}

func TestApplicationCategoriesGroups(t *testing.T) {
	markup, grouped := renderCategoryTest("groups", "", allCategoryTestApps(), categoryTestCategories)
	if !grouped {
		t.Fatal("not grouped")
	}
	net, sys, rest := strings.Index(markup, `data-category="net"`), strings.Index(markup, `data-category="sys"`), strings.Index(markup, `data-category=""`)
	if net < 0 || net > sys || sys > rest {
		t.Fatalf("groups out of order: %d %d %d", net, sys, rest)
	}
	if strings.Contains(markup, "Empty") || !strings.Contains(markup, "Net &lt;tools&gt;") {
		t.Fatal("empty group shown or name not escaped")
	}
	if strings.Count(markup, `class="app-container"`) != len(categoryTestApps) {
		t.Fatal("applications lost")
	}
	if strings.Index(markup, "net-2") > sys || !strings.Contains(markup, `<span class="app-group-count">2</span>`) {
		t.Fatal("applications not in their group")
	}
}

func TestApplicationCategoriesTabsAndCollapse(t *testing.T) {
	markup, _ := renderCategoryTest("tabs", "", allCategoryTestApps(), categoryTestCategories)
	if strings.Count(markup, `class="app-tab-radio"`) != 4 || strings.Count(markup, " checked") != 1 {
		t.Fatal("tabs: ", markup)
	}
	markup, _ = renderCategoryTest("tabs", "net", []int{0, 3}, categoryTestCategories)
	if strings.Contains(markup, "app-tab-radio") || !strings.Contains(markup, "app-categories-groups") {
		t.Fatal("a search shows tabs")
	}
	markup, _ = renderCategoryTest("collapse", "", allCategoryTestApps(), categoryTestCategories)
	if strings.Count(markup, "<details") != 3 || strings.Count(markup, " open>") != 1 {
		t.Fatal("collapse: ", markup)
	}
	if markup, grouped := renderCategoryTest("groups", "x", nil, categoryTestCategories); !grouped || markup != "" {
		t.Fatal("no matches")
	}
}
