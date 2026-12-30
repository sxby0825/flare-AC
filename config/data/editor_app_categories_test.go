package data

import (
	"testing"

	"github.com/soulteary/flare/config/model"
)

func TestValidateEditorDocumentApplicationCategories(t *testing.T) {
	doc := EditorDocument{
		AppCategories: []model.Category{{ID: "net", Name: "Net"}},
		Apps:          []model.Bookmark{{Name: "a", URL: "https://a.example", Category: "net"}, {Name: "b", URL: "https://b.example"}},
	}
	if err := ValidateEditorDocument(doc); err != nil {
		t.Fatal(err)
	}
	doc.Apps[1].Category = "missing"
	err := ValidateEditorDocument(doc)
	if invalid, ok := err.(*EditorValidationError); !ok || invalid.Field != "apps.1.Category" {
		t.Fatalf("missing category: %v", err)
	}
	doc.Apps[1].Category = ""
	doc.AppCategories = append(doc.AppCategories, model.Category{ID: "net", Name: "Other"})
	if err := ValidateEditorDocument(doc); err == nil {
		t.Fatal("duplicate application category ID accepted")
	}
	doc.AppCategories = []model.Category{{ID: "net", Name: "Net"}, {ID: "sys", Name: " Net "}}
	if err := ValidateEditorDocument(doc); err == nil {
		t.Fatal("duplicate application category name accepted")
	}
}
