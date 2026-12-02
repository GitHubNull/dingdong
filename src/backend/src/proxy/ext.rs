//! URL 文件扩展名识别：只认常见真实扩展名（白名单），
//! 末段里的 UUID、长串等伪扩展名一律按未知处理。
//! 白名单与前端 `src/frontend/src/utils/fileExtension.ts` 保持一致，改动需同步。

/// 小写常见扩展名白名单（前后端各持一份镜像）。
const KNOWN_EXTENSIONS: &[&str] = &[
    // 文档/网页
    "html", "htm", "shtml", "xhtml", "css", "js", "mjs", "cjs", "json", "map", "xml", "txt", "csv",
    "tsv", "md", "yaml", "yml", "pdf", "rtf", "epub", "doc", "docx", "xls", "xlsx", "ppt", "pptx",
    "odt", "ods", "odp", // 压缩包
    "zip", "rar", "7z", "tar", "gz", "tgz", "bz2", "xz", "zst", // 图片
    "png", "jpg", "jpeg", "gif", "webp", "svg", "ico", "bmp", "avif", "tif", "tiff", "heic",
    // 音视频
    "mp3", "m4a", "aac", "ogg", "wav", "flac", "mp4", "m4v", "webm", "avi", "mov", "mkv", "mpg",
    "mpeg", "flv", // 字体
    "woff", "woff2", "ttf", "otf", "eot", // 程序/二进制
    "wasm", "apk", "ipa", "exe", "msi", "dmg", "deb", "rpm", "iso", "bin", "jar", "class", "swf",
];

const MAX_EXTENSION_LEN: usize = 10;

/// 取 URL 路径末段最后一个点后的扩展名；不在白名单（或含非字母数字、超长）返回 `None`。
pub fn file_extension(path: &str) -> Option<String> {
    let name = path.rsplit('/').next()?;
    let (_, extension) = name.rsplit_once('.')?;
    if extension.is_empty()
        || extension.len() > MAX_EXTENSION_LEN
        || !extension.bytes().all(|byte| byte.is_ascii_alphanumeric())
    {
        return None;
    }
    let lowered = extension.to_ascii_lowercase();
    KNOWN_EXTENSIONS
        .contains(&lowered.as_str())
        .then_some(lowered)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn known_extension_is_lowercased() {
        assert_eq!(file_extension("/a/b/photo.PNG"), Some("png".to_string()));
        assert_eq!(file_extension("/index.html"), Some("html".to_string()));
    }

    #[test]
    fn uuid_like_extension_is_unknown() {
        let path = "/th/id/ODLS.A2450BEC-5595-40BA-9F13-D9EC6AB74B9F";
        assert_eq!(file_extension(path), None);
    }

    #[test]
    fn multi_dot_uses_last_segment() {
        assert_eq!(file_extension("/pkg/app.tar.gz"), Some("gz".to_string()));
        assert_eq!(file_extension("/.gitignore"), None);
    }

    #[test]
    fn missing_extension_is_none() {
        assert_eq!(file_extension("/a/b"), None);
        assert_eq!(file_extension("/a/b."), None);
        assert_eq!(file_extension(""), None);
    }

    #[test]
    fn overlong_or_non_alnum_is_none() {
        assert_eq!(file_extension("/a/file.abcdefghijk"), None);
        assert_eq!(file_extension("/a/file.js%20"), None);
        assert_eq!(file_extension("/a/file.ht-ml"), None);
    }
}
