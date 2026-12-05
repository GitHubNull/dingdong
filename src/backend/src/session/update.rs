//! 「从报文更新」差异计算，对齐参考 SessionUpdateService：
//! 两轮匹配（位置+表达式，再位置+字段名，Header 名称忽略大小写），一个会话字段最多被一个候选消费；
//! 行序为会话原字段在前、新增候选在后；更新与新增默认勾选，缺失保留。

use super::extract::CandidateField;
use super::model::{SessionField, SessionLocation, UserSession};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DiffStatus {
    Updated,
    Unchanged,
    New,
    Missing,
}

impl DiffStatus {
    pub fn key(self) -> &'static str {
        match self {
            Self::Updated => "updated",
            Self::Unchanged => "unchanged",
            Self::New => "new",
            Self::Missing => "missing",
        }
    }
}

#[derive(Debug, Clone)]
pub struct FieldDiff {
    pub existing_index: Option<usize>,
    pub existing: Option<SessionField>,
    pub candidate: Option<CandidateField>,
    pub status: DiffStatus,
    pub selected: bool,
    pub new_value: Option<String>,
}

impl FieldDiff {
    pub fn name(&self) -> &str {
        match (&self.existing, &self.candidate) {
            (Some(field), _) => &field.name,
            (None, Some(candidate)) => &candidate.name,
            (None, None) => "",
        }
    }

    pub fn location(&self) -> SessionLocation {
        match (&self.existing, &self.candidate) {
            (Some(field), _) => field.location,
            (None, Some(candidate)) => candidate.location,
            (None, None) => SessionLocation::Header,
        }
    }

    pub fn expression(&self) -> &str {
        match (&self.candidate, &self.existing) {
            (Some(candidate), _) => &candidate.expression,
            (None, Some(field)) => &field.path,
            (None, None) => "",
        }
    }

    pub fn old_value(&self) -> Option<&str> {
        self.existing.as_ref().map(|field| field.value.as_str())
    }
}

pub fn diff(session: &UserSession, candidates: &[CandidateField]) -> Vec<FieldDiff> {
    let existing = &session.fields;
    let mut candidate_match: Vec<Option<usize>> = vec![None; candidates.len()];
    let mut consumed = vec![false; existing.len()];

    for (candidate_index, candidate) in candidates.iter().enumerate() {
        if candidate.expression.is_empty() {
            continue;
        }
        for (index, field) in existing.iter().enumerate() {
            if consumed[index] {
                continue;
            }
            if field.location == candidate.location && candidate.expression == field.path {
                candidate_match[candidate_index] = Some(index);
                consumed[index] = true;
                break;
            }
        }
    }

    for (candidate_index, candidate) in candidates.iter().enumerate() {
        if candidate_match[candidate_index].is_some() {
            continue;
        }
        for (index, field) in existing.iter().enumerate() {
            if consumed[index] {
                continue;
            }
            if field.location == candidate.location
                && names_equal(&field.name, &candidate.name, candidate.location)
            {
                candidate_match[candidate_index] = Some(index);
                consumed[index] = true;
                break;
            }
        }
    }

    let mut existing_match: Vec<Option<usize>> = vec![None; existing.len()];
    for (candidate_index, matched) in candidate_match.iter().enumerate() {
        if let Some(index) = matched {
            existing_match[*index] = Some(candidate_index);
        }
    }

    let mut diffs = Vec::new();
    for (index, field) in existing.iter().enumerate() {
        match existing_match[index] {
            Some(candidate_index) => {
                let candidate = &candidates[candidate_index];
                let status = if field.value == candidate.value {
                    DiffStatus::Unchanged
                } else {
                    DiffStatus::Updated
                };
                diffs.push(FieldDiff {
                    existing_index: Some(index),
                    existing: Some(field.clone()),
                    candidate: Some(candidate.clone()),
                    status,
                    selected: status == DiffStatus::Updated,
                    new_value: Some(candidate.value.clone()),
                });
            }
            None => diffs.push(FieldDiff {
                existing_index: Some(index),
                existing: Some(field.clone()),
                candidate: None,
                status: DiffStatus::Missing,
                selected: false,
                new_value: None,
            }),
        }
    }
    for (candidate_index, candidate) in candidates.iter().enumerate() {
        if candidate_match[candidate_index].is_none() {
            diffs.push(FieldDiff {
                existing_index: None,
                existing: None,
                candidate: Some(candidate.clone()),
                status: DiffStatus::New,
                selected: true,
                new_value: Some(candidate.value.clone()),
            });
        }
    }
    diffs
}

fn names_equal(a: &str, b: &str, location: SessionLocation) -> bool {
    if location == SessionLocation::Header {
        a.eq_ignore_ascii_case(b)
    } else {
        a == b
    }
}

#[cfg(test)]
#[path = "update_tests.rs"]
mod tests;
