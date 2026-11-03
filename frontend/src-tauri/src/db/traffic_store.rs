use super::queries;
use super::writer::WriteJob;
use super::Db;
use crate::dto::RequestDto;

impl Db {
    pub async fn list_traffic_requests(
        &self,
        before_id: Option<i64>,
        limit: i64,
    ) -> Result<(Vec<RequestDto>, i64, bool), String> {
        self.read(move |connection| queries::list_traffic_requests(connection, before_id, limit))
            .await
    }

    pub async fn remove_traffic_entries(&self, ids: Vec<i64>) -> Result<i64, String> {
        self.send_job(|reply| WriteJob::RemoveTrafficEntries { ids, reply })
            .await
    }

    pub async fn clear_traffic(&self) -> Result<i64, String> {
        self.send_job(|reply| WriteJob::ClearTraffic { reply })
            .await
    }
}
