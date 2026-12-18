use std::sync::Arc;
use std::time::{Duration, Instant};

use crate::cert::CertManager;
use crate::db::Db;
use crate::dto::RequestDto;
use crate::environment::EnvironmentService;
use crate::events::EventSink;
use crate::intercept::{InterceptState, ModifiedResponse};
use crate::mock::MockService;
use crate::plugin::{PluginRuntime, RequestHook};
use crate::proxy_auto::ProxyAutoState;
use crate::scope::ScopeStore;
use crate::session::SessionService;
use crate::traffic::{CaptureFilterSnapshot, TrafficService};

pub struct CaptureState {
    pub db: Db,
    pub network_bridge: Arc<super::network_bridge::NetworkBridge>,
    pub emit: EventSink,
    pub cert: Arc<CertManager>,
    pub intercept: Arc<InterceptState>,
    pub plugins: Arc<PluginRuntime>,
    pub traffic: Arc<TrafficService>,
    pub mock: Arc<MockService>,
    pub proxy_auto: Arc<ProxyAutoState>,
    pub scope: Arc<ScopeStore>,
    pub session: Arc<SessionService>,
    pub environment: Arc<EnvironmentService>,
    pub pipeline: Arc<crate::pipeline::PipelineService>,
    /// 权限测试服务（自动化越权钩子；测试夹具可为 None）
    pub authz: Option<Arc<crate::authz::AuthzService>>,
    pub proxy_port: u16,
    pub ws_sessions: super::super::ws_handler::WsSessionRegistry,
    pub ws_intercept_wait: Duration,
}

#[derive(Clone)]
pub struct Pending {
    pub request_id: i64,
    pub start: Instant,
    pub modified_response: Option<ModifiedResponse>,
    pub request_view: RequestHook,
    pub request_dto: RequestDto,
    pub traffic_pending: Option<CaptureFilterSnapshot>,
    pub request_was_intercepted: bool,
    pub request_was_modified: bool,
    pub client_ip: String,
    pub listener_port: u16,
}
