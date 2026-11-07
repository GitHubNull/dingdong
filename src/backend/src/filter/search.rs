use std::collections::HashMap;

use regex::Regex;

use crate::db::queries::FilterRecord;
use crate::utils::http_decode::{decode_body, header_value};

use super::AdvancedSearchConfig;

pub struct SearchMatcher {
    regex: Regex,
    negative: bool,
    fields: super::AdvancedSearchFields,
}

impl SearchMatcher {
    pub fn compile(config: &AdvancedSearchConfig) -> Result<Option<Self>, String> {
        if config.term.trim().is_empty() {
            if config.negative {
                return Err("negative advanced search requires a term".to_string());
            }
            return Ok(None);
        }
        if !has_selected_field(config) {
            return Err("advanced search requires at least one field".to_string());
        }
        let term = if config.regex {
            config.term.clone()
        } else {
            regex::escape(&config.term)
        };
        let pattern = if config.whole_word {
            format!(r"\b(?:{term})\b")
        } else {
            term
        };
        let pattern = if config.case_sensitive {
            pattern
        } else {
            format!("(?i:{pattern})")
        };
        let regex = Regex::new(&pattern)
            .map_err(|error| format!("invalid advanced search regex: {error}"))?;
        Ok(Some(Self {
            regex,
            negative: config.negative,
            fields: config.fields.clone(),
        }))
    }

    pub fn matches(&self, record: &FilterRecord) -> bool {
        let mut matched = self.fields.url && self.regex.is_match(&record.url);
        matched |= self.fields.request_headers && self.headers_match(&record.request_headers);
        matched |= self.fields.response_headers && self.headers_match(&record.response_headers);
        matched |= self.fields.request_body
            && self.regex.is_match(&String::from_utf8_lossy(
                record.request_body.as_deref().unwrap_or_default(),
            ));
        matched |= self.fields.response_body && self.response_body_matches(record);
        matched |= self.fields.note && self.regex.is_match(&record.note);
        if self.negative {
            !matched
        } else {
            matched
        }
    }

    fn headers_match(&self, headers: &HashMap<String, String>) -> bool {
        headers
            .iter()
            .any(|(key, value)| self.regex.is_match(key) || self.regex.is_match(value))
    }

    fn response_body_matches(&self, record: &FilterRecord) -> bool {
        if !record.has_response {
            return false;
        }
        let encoding = header_value(&record.response_headers, "content-encoding");
        let decoded = decode_body(
            record.response_body.as_deref().unwrap_or_default(),
            &encoding,
        );
        self.regex.is_match(&String::from_utf8_lossy(&decoded))
    }
}

fn has_selected_field(config: &AdvancedSearchConfig) -> bool {
    let fields = &config.fields;
    fields.url
        || fields.request_headers
        || fields.response_headers
        || fields.request_body
        || fields.response_body
        || fields.note
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config(term: &str) -> AdvancedSearchConfig {
        AdvancedSearchConfig {
            term: term.to_string(),
            ..AdvancedSearchConfig::default()
        }
    }

    fn record() -> FilterRecord {
        FilterRecord {
            url: "https://example.com/a.b".to_string(),
            ..FilterRecord::default()
        }
    }

    #[test]
    fn literal_search_escapes_regex_and_ignores_case() {
        let matcher = SearchMatcher::compile(&config("A.B")).unwrap().unwrap();
        assert!(matcher.matches(&record()));
        assert!(!matcher.matches(&FilterRecord {
            url: "https://example.com/aXb".to_string(),
            ..FilterRecord::default()
        }));
    }

    #[test]
    fn whole_word_and_negative_apply_to_the_field_disjunction() {
        let mut search = config("token");
        search.whole_word = true;
        search.fields.request_headers = true;
        let matcher = SearchMatcher::compile(&search).unwrap().unwrap();
        let mut value = record();
        value.url = "https://example.com/".to_string();
        value
            .request_headers
            .insert("X-Token".to_string(), "other".to_string());
        assert!(matcher.matches(&value));
        value.request_headers.clear();
        value.note = "tokenizer".to_string();
        assert!(!matcher.matches(&value));

        search.negative = true;
        let negative = SearchMatcher::compile(&search).unwrap().unwrap();
        assert!(negative.matches(&value));
    }

    #[test]
    fn invalid_regex_empty_negative_and_missing_fields_are_errors() {
        let mut invalid = config("[");
        invalid.regex = true;
        assert!(SearchMatcher::compile(&invalid).is_err());
        let mut negative = config("");
        negative.negative = true;
        assert!(SearchMatcher::compile(&negative).is_err());
        let mut fields = config("x");
        fields.fields.url = false;
        assert!(SearchMatcher::compile(&fields).is_err());
        assert!(SearchMatcher::compile(&config("")).unwrap().is_none());
    }
}
