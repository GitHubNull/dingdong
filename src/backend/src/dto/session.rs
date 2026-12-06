//! 会话模块 IPC 返回结构：解析候选、四态差异、手动替换试算与 YAML 导入结果。

use serde::Serialize;

use crate::session::{CandidateField, FieldDiff, MatchSource, ParseOutcome, SessionLocation};

use super::ScopedSettingsDto;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionCandidateDto {
    pub name: String,
    pub value: String,
    pub location: SessionLocation,
    pub expression: String,
    pub auto_selected: bool,
}

impl From<CandidateField> for SessionCandidateDto {
    fn from(candidate: CandidateField) -> Self {
        Self {
            name: candidate.name,
            value: candidate.value,
            location: candidate.location,
            expression: candidate.expression,
            auto_selected: candidate.auto_selected,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionParseResultDto {
    pub match_source: Option<String>,
    pub plan_name: Option<String>,
    pub fallback_to_all: bool,
    pub candidates: Vec<SessionCandidateDto>,
}

impl SessionParseResultDto {
    pub fn new(outcome: ParseOutcome) -> Self {
        Self {
            match_source: outcome.match_source.map(source_key),
            plan_name: outcome.plan_name,
            fallback_to_all: outcome.fallback_to_all,
            candidates: outcome
                .candidates
                .into_iter()
                .map(SessionCandidateDto::from)
                .collect(),
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionDiffItemDto {
    pub field_index: Option<usize>,
    pub name: String,
    pub location: SessionLocation,
    pub expression: String,
    pub old_value: Option<String>,
    pub new_value: Option<String>,
    pub status: String,
    pub selected: bool,
}

impl From<FieldDiff> for SessionDiffItemDto {
    fn from(diff: FieldDiff) -> Self {
        Self {
            field_index: diff.existing_index,
            name: diff.name().to_string(),
            location: diff.location(),
            expression: diff.expression().to_string(),
            old_value: diff.old_value().map(str::to_string),
            new_value: diff.new_value,
            status: diff.status.key().to_string(),
            selected: diff.selected,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionDiffDto {
    pub session_id: String,
    pub session_name: String,
    pub diffs: Vec<SessionDiffItemDto>,
}

impl SessionDiffDto {
    pub fn new(session_id: String, session_name: String, diffs: Vec<FieldDiff>) -> Self {
        Self {
            session_id,
            session_name,
            diffs: diffs.into_iter().map(SessionDiffItemDto::from).collect(),
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionApplyResultDto {
    pub session_name: String,
    pub applied: usize,
    pub request: serde_json::Value,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionImportOutcomeDto {
    pub imported: usize,
    pub skipped: usize,
    pub config: ScopedSettingsDto,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionTabImportOutcomeDto {
    pub imported: usize,
    pub skipped: usize,
    pub imported_field_defs: usize,
}

fn source_key(source: MatchSource) -> String {
    source.key().to_string()
}
