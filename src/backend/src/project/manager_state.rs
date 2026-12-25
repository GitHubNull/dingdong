use std::path::PathBuf;

use serde_json::Value;

use super::super::state_file::{BookmarksStateFile, HighlightsStateFile, RepeaterStateFile};
use super::ProjectService;

impl ProjectService {
    pub fn repeater_state_path(&self) -> PathBuf {
        self.work_dir()
            .join(super::super::state_file::REPEATER_STATE_FILE)
    }

    pub fn read_repeater_state(&self) -> Result<Option<Value>, String> {
        RepeaterStateFile::read(&self.repeater_state_path())
            .map(|state| state.map(|state| state.data))
    }

    pub fn write_repeater_state(&self, data: Value) -> Result<(), String> {
        RepeaterStateFile::write(&self.repeater_state_path(), data)?;
        self.inner.dirty.mark();
        Ok(())
    }

    pub fn highlights_state_path(&self) -> PathBuf {
        self.work_dir()
            .join(super::super::state_file::HIGHLIGHTS_STATE_FILE)
    }

    pub fn read_highlights_state(&self) -> Result<Option<Value>, String> {
        HighlightsStateFile::read(&self.highlights_state_path())
            .map(|state| state.map(|state| state.data))
    }

    pub fn write_highlights_state(&self, data: Value) -> Result<(), String> {
        HighlightsStateFile::write(&self.highlights_state_path(), data)?;
        self.inner.dirty.mark();
        Ok(())
    }

    pub fn bookmarks_state_path(&self) -> PathBuf {
        self.work_dir()
            .join(super::super::state_file::BOOKMARKS_STATE_FILE)
    }

    pub fn read_bookmarks_state(&self) -> Result<Option<Value>, String> {
        BookmarksStateFile::read(&self.bookmarks_state_path())
            .map(|state| state.map(|state| state.data))
    }

    pub fn write_bookmarks_state(&self, data: Value) -> Result<(), String> {
        BookmarksStateFile::write(&self.bookmarks_state_path(), data)?;
        self.inner.dirty.mark();
        Ok(())
    }
}
