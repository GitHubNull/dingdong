package interceptor

import (
	"fmt"
	"net/http"
	"time"

	"goditing-wails/internal/models"
	"goditing-wails/internal/utils/logger"
)

// shouldInterceptByRules checks if the request should be intercepted based on a rule snapshot
func shouldInterceptByRules(rules []models.InterceptRule, req *http.Request) bool {
	if len(rules) == 0 {
		return true // Default behavior: intercept all
	}

	ruleSet := &models.InterceptRuleSet{Rules: rules}
	return ruleSet.ShouldIntercept(
		req.Method,
		req.URL.String(),
		req.Header.Get("Content-Type"),
		req.URL.Hostname(),
	)
}

// Rule management methods
func (i *RequestInterceptor) AddInterceptRule(rule models.InterceptRule) error {
	if err := rule.Validate(); err != nil {
		return fmt.Errorf("invalid rule: %w", err)
	}

	// Generate ID if not provided
	if rule.ID == "" {
		rule.ID = fmt.Sprintf("rule_%d", time.Now().UnixNano())
	}

	i.stateMu.Lock()
	if i.interceptRules == nil {
		i.interceptRules = &models.InterceptRuleSet{}
	}
	i.interceptRules.Rules = append(i.interceptRules.Rules, rule)
	i.stateMu.Unlock()

	logger.Info("Intercept rule added", map[string]interface{}{
		"rule_id": rule.ID,
		"pattern": rule.Pattern,
		"method":  rule.Method,
		"enabled": rule.Enabled,
	})

	return nil
}

func (i *RequestInterceptor) UpdateInterceptRule(ruleID string, updatedRule models.InterceptRule) error {
	if err := updatedRule.Validate(); err != nil {
		return fmt.Errorf("invalid rule: %w", err)
	}

	found := false
	i.stateMu.Lock()
	if i.interceptRules != nil {
		for idx, rule := range i.interceptRules.Rules {
			if rule.ID == ruleID {
				updatedRule.ID = ruleID // Ensure ID remains the same
				i.interceptRules.Rules[idx] = updatedRule
				found = true
				break
			}
		}
	}
	i.stateMu.Unlock()

	if !found {
		return fmt.Errorf("rule not found: %s", ruleID)
	}

	logger.Info("Intercept rule updated", map[string]interface{}{
		"rule_id": ruleID,
		"pattern": updatedRule.Pattern,
		"method":  updatedRule.Method,
		"enabled": updatedRule.Enabled,
	})

	return nil
}

func (i *RequestInterceptor) DeleteInterceptRule(ruleID string) error {
	found := false
	i.stateMu.Lock()
	if i.interceptRules != nil {
		for idx, rule := range i.interceptRules.Rules {
			if rule.ID == ruleID {
				i.interceptRules.Rules = append(i.interceptRules.Rules[:idx], i.interceptRules.Rules[idx+1:]...)
				found = true
				break
			}
		}
	}
	i.stateMu.Unlock()

	if !found {
		return fmt.Errorf("rule not found: %s", ruleID)
	}

	logger.Info("Intercept rule deleted", map[string]interface{}{"rule_id": ruleID})
	return nil
}

func (i *RequestInterceptor) GetInterceptRules() []models.InterceptRule {
	i.stateMu.RLock()
	defer i.stateMu.RUnlock()

	if i.interceptRules == nil {
		return []models.InterceptRule{}
	}
	return append([]models.InterceptRule(nil), i.interceptRules.Rules...)
}

func (i *RequestInterceptor) SetInterceptRules(rules []models.InterceptRule) {
	rulesCopy := append([]models.InterceptRule(nil), rules...)

	i.stateMu.Lock()
	if i.interceptRules == nil {
		i.interceptRules = &models.InterceptRuleSet{}
	}
	i.interceptRules.Rules = rulesCopy
	i.stateMu.Unlock()

	logger.Info("Intercept rules updated", map[string]interface{}{"rule_count": len(rules)})
}
