package home

import (
	"html"
	"html/template"
	"strconv"
	"strings"

	"github.com/soulteary/flare/config/define"
	"github.com/soulteary/flare/config/model"
	"github.com/soulteary/flare/internal/fn"
	"github.com/soulteary/flare/internal/i18n"
)

// maxApplicationTabs is the number of category tabs the stylesheet has rules
// for, besides the tab that shows every group. With more categories the
// groups are shown one after another instead.
const maxApplicationTabs = 16

// applicationGroup is a category of the applications with the matching
// applications in it, in their order.
type applicationGroup struct {
	id, name string
	indexes  []int
}

// groupApplications sorts the matching applications into the categories,
// in the order the categories are declared. Applications without a category,
// or with one that is not shown, form a last group without an ID. Empty
// groups are left out.
func groupApplications(categories []model.Category, item func(int) model.Bookmark, matches []int, uncategorized string) []applicationGroup {
	position := make(map[string]int, len(categories))
	groups := make([]applicationGroup, len(categories), len(categories)+1)
	for i, category := range categories {
		position[category.ID] = i
		groups[i] = applicationGroup{id: category.ID, name: category.Name}
	}
	rest := applicationGroup{name: uncategorized}
	for _, index := range matches {
		if i, known := position[item(index).Category]; known && item(index).Category != "" {
			groups[i].indexes = append(groups[i].indexes, index)
		} else {
			rest.indexes = append(rest.indexes, index)
		}
	}
	result := groups[:0]
	for _, group := range groups {
		if len(group.indexes) > 0 {
			result = append(result, group)
		}
	}
	if len(rest.indexes) > 0 {
		result = append(result, rest)
	}
	return result
}

// renderApplicationCategories writes the applications in groups when the
// administrator has turned the category layout on and apps.yml declares
// categories. It reports false when the flat list applies instead.
//
// The tabs need no script: each tab is a radio button, and the stylesheet
// shows the groups of the checked one. A search shows every matching group.
func renderApplicationCategories(items *define.ThemeItems, options *model.Application, categories []model.Category, item func(int) model.Bookmark, matches []int, filter string, info *fn.DynamicURL) (template.HTML, bool) {
	mode := options.Homepage.AppCategoryMode()
	if mode == model.AppCategoryLayoutOff || len(categories) == 0 {
		return "", false
	}
	groups := groupApplications(categories, item, matches, i18n.T(options.Locale, "apps_uncategorized"))
	if len(groups) == 0 {
		return "", true
	}
	if filter != "" || (mode == model.AppCategoryLayoutTabs && len(groups) > maxApplicationTabs) {
		mode = model.AppCategoryLayoutGroups
	}
	var b strings.Builder
	b.WriteString(`<div class="app-categories app-categories-`)
	b.WriteString(mode)
	b.WriteString(`"`)
	if mode == model.AppCategoryLayoutTabs {
		b.WriteString(` role="group" aria-label="`)
		b.WriteString(html.EscapeString(i18n.T(options.Locale, "apps_categories")))
		b.WriteString(`"`)
	}
	b.WriteString(`>`)
	if mode == model.AppCategoryLayoutTabs {
		// Each radio button is followed by its label, so that the checked
		// tab can be styled without knowing its position.
		for i := 0; i <= len(groups); i++ {
			name, count := i18n.T(options.Locale, "apps_category_all"), len(matches)
			if i > 0 {
				name, count = groups[i-1].name, len(groups[i-1].indexes)
			}
			id := "app-tab-" + strconv.Itoa(i)
			b.WriteString(`<input type="radio" class="app-tab-radio" name="app-category-tab" id="`)
			b.WriteString(id)
			b.WriteString(`"`)
			if i == 0 {
				b.WriteString(` checked`)
			}
			b.WriteString(`><label for="`)
			b.WriteString(id)
			b.WriteString(`">`)
			b.WriteString(html.EscapeString(name))
			b.WriteString(`<span class="app-group-count">`)
			b.WriteString(strconv.Itoa(count))
			b.WriteString(`</span></label>`)
		}
	}
	for i, group := range groups {
		markup, _ := renderApplicationSelectionWith(items, options, item, group.indexes, info)
		collapse := mode == model.AppCategoryLayoutCollapse
		if collapse {
			b.WriteString(`<details class="app-group" data-category="`)
		} else {
			b.WriteString(`<section class="app-group" data-category="`)
		}
		b.WriteString(html.EscapeString(group.id))
		b.WriteString(`"`)
		if collapse && i == 0 {
			b.WriteString(` open`)
		}
		if collapse {
			b.WriteString(`><summary class="app-group-title">`)
		} else {
			b.WriteString(`><h3 class="app-group-title">`)
		}
		b.WriteString(`<span class="app-group-name">`)
		b.WriteString(html.EscapeString(group.name))
		b.WriteString(`</span><span class="app-group-count">`)
		b.WriteString(strconv.Itoa(len(group.indexes)))
		if collapse {
			b.WriteString(`</span></summary>`)
		} else {
			b.WriteString(`</span></h3>`)
		}
		b.WriteString(`<div class="app-group-items clearfix">`)
		b.WriteString(string(markup))
		if collapse {
			b.WriteString(`</div></details>`)
		} else {
			b.WriteString(`</div></section>`)
		}
	}
	b.WriteString(`</div>`)
	// #nosec G203 -- Category names, IDs and counts are HTML-escaped or numeric; the entries come from renderApplicationSelectionWith.
	return template.HTML(b.String()), true
}
