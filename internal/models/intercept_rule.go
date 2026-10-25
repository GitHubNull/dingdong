package models

import (
	"regexp"
	"strings"
	"time"
)

// InterceptRule defines a rule for intercepting requests
type InterceptRule struct {
	ID      string `json:"id" gorm:"primaryKey"`
	Pattern string `json:"pattern" gorm:"not null"`
	Method  string `json:"method" gorm:"default:''"`
	Enabled bool   `json:"enabled" gorm:"default:true"`
	
	// Additional filters
	ContentType string `json:"content_type" gorm:"default:''"`
	Hostname    string `json:"hostname" gorm:"default:''"`
	
	CreatedAt time.Time `json:"created_at" gorm:"autoCreateTime"`
	UpdatedAt time.Time `json:"updated_at" gorm:"autoUpdateTime"`
}

// MatchesRequest checks if this rule matches the given request parameters
func (r *InterceptRule) MatchesRequest(method, url, contentType, hostname string) bool {
	if !r.Enabled {
		return false
	}
	
	// Check HTTP method
	if r.Method != "" && strings.ToUpper(r.Method) != strings.ToUpper(method) {
		return false
	}
	
	// Check hostname
	if r.Hostname != "" && !r.matchesPattern(r.Hostname, hostname) {
		return false
	}
	
	// Check content type
	if r.ContentType != "" && !strings.Contains(strings.ToLower(contentType), strings.ToLower(r.ContentType)) {
		return false
	}
	
	// Check URL pattern
	if r.Pattern != "" {
		return r.matchesPattern(r.Pattern, url)
	}
	
	return true
}

// matchesPattern checks if a pattern matches a given string
// Supports wildcards: * (any characters) and ? (single character)
func (r *InterceptRule) matchesPattern(pattern, target string) bool {
	if pattern == "" {
		return true
	}
	
	if pattern == "*" {
		return true
	}
	
	// Convert wildcard pattern to regex
	// Escape regex special characters except * and ?
	escaped := regexp.QuoteMeta(pattern)
	// Replace escaped wildcards with regex equivalents
	escaped = strings.ReplaceAll(escaped, "\\*", ".*")
	escaped = strings.ReplaceAll(escaped, "\\?", ".")
	
	// Add anchors for exact matching
	regexPattern := "^" + escaped + "$"
	
	regex, err := regexp.Compile(regexPattern)
	if err != nil {
		// If regex compilation fails, fall back to simple string matching
		return strings.Contains(target, strings.ReplaceAll(pattern, "*", ""))
	}
	
	return regex.MatchString(target)
}

// InterceptRuleSet manages a collection of intercept rules
type InterceptRuleSet struct {
	Rules []InterceptRule `json:"rules"`
}

// ShouldIntercept checks if any rule matches the request
func (rs *InterceptRuleSet) ShouldIntercept(method, url, contentType, hostname string) bool {
	// If no rules are defined, intercept all requests (default behavior)
	if len(rs.Rules) == 0 {
		return true
	}
	
	// Check if any enabled rule matches
	for _, rule := range rs.Rules {
		if rule.MatchesRequest(method, url, contentType, hostname) {
			return true
		}
	}
	
	return false
}

// GetEnabledRules returns only the enabled rules
func (rs *InterceptRuleSet) GetEnabledRules() []InterceptRule {
	var enabled []InterceptRule
	for _, rule := range rs.Rules {
		if rule.Enabled {
			enabled = append(enabled, rule)
		}
	}
	return enabled
}

// ValidateRule validates a rule's pattern and other fields
func (r *InterceptRule) Validate() error {
	// Test if the pattern can be compiled as a regex
	if r.Pattern != "" {
		escaped := regexp.QuoteMeta(r.Pattern)
		escaped = strings.ReplaceAll(escaped, "\\*", ".*")
		escaped = strings.ReplaceAll(escaped, "\\?", ".")
		regexPattern := "^" + escaped + "$"
		
		_, err := regexp.Compile(regexPattern)
		if err != nil {
			return err
		}
	}
	
	return nil
}