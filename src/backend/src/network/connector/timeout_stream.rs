//! 空闲超时流包装：连接建立后若在 `timeout` 时长内没有任何读写活动则返回超时错误。
//! 对应 Burp 的 Normal 超时（0 = 永不超时）；流式响应的 Open-ended 空闲超时
//! 由响应流层（M6 streaming）单独施加。

use std::io;
use std::pin::Pin;
use std::task::{Context, Poll};
use std::time::{Duration, Instant};

use hyper_util::client::legacy::connect::{Connected, Connection};
use tokio::io::{AsyncRead, AsyncWrite, ReadBuf};
use tokio::net::TcpStream;

pub struct IdleTimeoutStream {
    inner: TcpStream,
    timeout: Option<Duration>,
    last_activity: Instant,
}

impl IdleTimeoutStream {
    pub fn new(inner: TcpStream, timeout: Option<Duration>) -> Self {
        Self {
            inner,
            timeout,
            last_activity: Instant::now(),
        }
    }

    fn touch(&mut self) {
        self.last_activity = Instant::now();
    }

    fn expired(&self) -> bool {
        self.timeout
            .is_some_and(|timeout| self.last_activity.elapsed() > timeout)
    }
}

impl AsyncRead for IdleTimeoutStream {
    fn poll_read(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &mut ReadBuf<'_>,
    ) -> Poll<io::Result<()>> {
        if self.expired() {
            return Poll::Ready(Err(io::Error::new(
                io::ErrorKind::TimedOut,
                "上游连接空闲超时",
            )));
        }
        self.touch();
        Pin::new(&mut self.inner).poll_read(cx, buf)
    }
}

impl AsyncWrite for IdleTimeoutStream {
    fn poll_write(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &[u8],
    ) -> Poll<io::Result<usize>> {
        if self.expired() {
            return Poll::Ready(Err(io::Error::new(
                io::ErrorKind::TimedOut,
                "上游连接空闲超时",
            )));
        }
        self.touch();
        Pin::new(&mut self.inner).poll_write(cx, buf)
    }

    fn poll_flush(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        Pin::new(&mut self.inner).poll_flush(cx)
    }

    fn poll_shutdown(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<io::Result<()>> {
        Pin::new(&mut self.inner).poll_shutdown(cx)
    }
}

impl Connection for IdleTimeoutStream {
    fn connected(&self) -> Connected {
        Connected::new()
    }
}
