use std::path::Path;

use rusqlite::Connection;

use super::open_writer;

pub(super) fn switch_database(
    connection: &mut Connection,
    path: &Path,
    next_sequence: &mut i64,
) -> Result<(), String> {
    let next = open_writer(path)?;
    let sequence: i64 = next
        .query_row(
            "SELECT COALESCE(MAX(sequence_number), 0) FROM requests",
            [],
            |row| row.get(0),
        )
        .map_err(|error| error.to_string())?;
    let previous = std::mem::replace(connection, next);
    let _ = previous.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
    drop(previous);
    *next_sequence = sequence;
    Ok(())
}
