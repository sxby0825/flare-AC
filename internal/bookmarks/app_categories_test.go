package bookmarks

import (
	"strings"
	"testing"

	"github.com/soulteary/flare/config/model"
)

const appsWithCategories = `categories:
  - id: network
    title: 网络工具
  - id: system
    title: 系统优化
  - id: empty
    title: 空分类
links:
  - name: NETworkManager
    link: https://github.com/BornToBeRoot/NETworkManager
    category: network
  - name: aitiy
    link: https://aitiy.com/
    desc: 鼠标增强工具
    category: system
  - name: motty
    link: https://github.com/t8y2/motty
`

func TestAppYAMLImportKeepsCategories(t *testing.T) {
	entries, err := Parse([]byte(appsWithCategories), "yaml")
	if err != nil {
		t.Fatal(err)
	}
	plan, err := Build(model.Bookmarks{}, entries, Options{Strategy: "skip", Apps: true})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Added != 3 || plan.Categories != 3 || len(plan.Result.Categories) != 3 {
		t.Fatalf("plan: %+v", plan)
	}
	names := []string{}
	for _, c := range plan.Result.Categories {
		names = append(names, c.Name)
	}
	if strings.Join(names, ",") != "网络工具,系统优化,空分类" {
		t.Fatalf("order: %v", names)
	}
	byID := map[string]string{}
	for _, c := range plan.Result.Categories {
		byID[c.ID] = c.Name
	}
	got := map[string]string{}
	for _, a := range plan.Result.Items {
		got[a.Name] = byID[a.Category]
	}
	if got["NETworkManager"] != "网络工具" || got["aitiy"] != "系统优化" || got["motty"] != "" {
		t.Fatalf("categories of apps: %v", got)
	}
	again, err := Build(plan.Result, entries, Options{Strategy: "skip", Apps: true})
	if err != nil || again.Added != 0 || again.Categories != 0 || again.Skipped != 3 {
		t.Fatalf("not idempotent: %+v %v", again, err)
	}
}

func TestAppImportMatchesExistingCategoryByName(t *testing.T) {
	current := model.Bookmarks{Categories: []model.Category{{ID: "mine", Name: "系统优化"}}, Items: []model.Bookmark{{Name: "aitiy", URL: "https://aitiy.com/"}}}
	entries, err := Parse([]byte(appsWithCategories), "yaml")
	if err != nil {
		t.Fatal(err)
	}
	plan, err := Build(current, entries, Options{Strategy: "update", Apps: true})
	if err != nil {
		t.Fatal(err)
	}
	if plan.Updated != 1 || plan.Added != 2 || plan.Result.Items[0].Category != "mine" || plan.Result.Items[0].Desc != "鼠标增强工具" {
		t.Fatalf("update: %+v", plan)
	}
	if plan.Categories != 2 {
		t.Fatalf("existing category recreated: %+v", plan.Result.Categories)
	}
}

func TestCategoriesOnlyYAML(t *testing.T) {
	entries, err := Parse([]byte("categories:\n  - id: a\n    title: 开发\n  - id: b\n    title: 运维\n    private: true\n"), "yaml")
	if err != nil {
		t.Fatal(err)
	}
	for _, apps := range []bool{true, false} {
		plan, err := Build(model.Bookmarks{}, entries, Options{Strategy: "skip", Apps: apps})
		if err != nil || plan.Categories != 2 || plan.Added != 0 || len(plan.Rows) != 2 || plan.Rows[0].Action != "category" || !plan.Result.Categories[1].Private {
			t.Fatalf("apps=%v: %+v %v", apps, plan, err)
		}
	}
	if _, err = Parse([]byte("title: nothing\n"), "yaml"); err == nil {
		t.Fatal("a file without links or categories was accepted")
	}
}

func TestAppHTMLImportAndExport(t *testing.T) {
	src := model.Bookmarks{Categories: []model.Category{{ID: "n", Name: "网络工具"}}, Items: []model.Bookmark{{Name: "NPS", URL: "https://nps.example/", Category: "n"}, {Name: "motty", URL: "https://motty.example/"}}}
	raw, err := HTML(src)
	if err != nil || !strings.Contains(string(raw), "<H3>网络工具</H3>") {
		t.Fatalf("export: %s %v", raw, err)
	}
	entries, err := Parse(raw, "html")
	if err != nil {
		t.Fatal(err)
	}
	plan, err := Build(model.Bookmarks{}, entries, Options{Strategy: "skip", Apps: true})
	if err != nil || plan.Added != 2 || len(plan.Result.Categories) != 1 || plan.Result.Categories[0].Name != "网络工具" {
		t.Fatalf("import: %+v %v", plan, err)
	}
	for _, a := range plan.Result.Items {
		if (a.Name == "NPS") != (a.Category == plan.Result.Categories[0].ID) {
			t.Fatalf("category of %s: %q", a.Name, a.Category)
		}
	}
	plan, err = Build(model.Bookmarks{}, entries, Options{Strategy: "skip", Apps: true, Flatten: true, Folder: "导入应用"})
	if err != nil || len(plan.Result.Categories) != 1 || plan.Result.Categories[0].Name != "导入应用" || plan.Result.Items[1].Category == "" {
		t.Fatalf("folder: %+v %v", plan, err)
	}
}

func TestFlareExportKeepsCategoriesWhenTheRootIsLeftOut(t *testing.T) {
	src := model.Bookmarks{Categories: []model.Category{{ID: "n", Name: "网络工具"}, {ID: "s", Name: "系统优化"}, {ID: "e", Name: "空分类"}}, Items: []model.Bookmark{{Name: "NPS", URL: "https://nps.example/", Category: "n"}, {Name: "aitiy", URL: "https://aitiy.com/", Category: "s"}}}
	raw, err := HTML(src)
	if err != nil {
		t.Fatal(err)
	}
	entries, err := Parse(raw, "html")
	if err != nil {
		t.Fatal(err)
	}
	// "Leave out the top folder" is on, as for a browser file; a Flare file has
	// its categories at the top, which must stay.
	plan, err := Build(model.Bookmarks{}, entries, Options{Strategy: "skip", Apps: true, StripRoot: true})
	if err != nil {
		t.Fatal(err)
	}
	names := []string{}
	for _, c := range plan.Result.Categories {
		names = append(names, c.Name)
	}
	if strings.Join(names, ",") != "网络工具,系统优化,空分类" {
		t.Fatalf("categories: %v", names)
	}
	for _, a := range plan.Result.Items {
		if a.Category == "" {
			t.Fatalf("%s lost its category", a.Name)
		}
	}
}

func TestBrowserFileCreatesNoCategoryForFoldersOfFolders(t *testing.T) {
	input := `<DL><p><DT><H3>书签栏</H3><DL><p><DT><H3>开发</H3><DL><p><DT><A HREF="https://go.dev">Go</A></DL><p><DT><H3>空的</H3><DL><p></DL><p></DL><p></DL>`
	entries, err := Parse([]byte(input), "html")
	if err != nil {
		t.Fatal(err)
	}
	plan, err := Build(model.Bookmarks{}, entries, Options{Strategy: "skip", Apps: true, StripRoot: true})
	if err != nil {
		t.Fatal(err)
	}
	names := []string{}
	for _, c := range plan.Result.Categories {
		names = append(names, c.Name)
	}
	if strings.Join(names, ",") != "开发,空的" {
		t.Fatalf("categories: %v", names)
	}
}
