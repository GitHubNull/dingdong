//! 简化 XPath 子集共享匹配器：路径解析（绝对/后代、`[n]`、`*`、末段 `@attr`）
//! 与元素链匹配；写入与读取共用。
//! 无 `/` 的裸点号写法（`a.b.c`、`a.item[2].@id`）按 `.` 分段，等价于 `/a/b/c`；
//! 需要匹配名字本身含 `.` 的元素时，用带前导 `/` 的写法按 `/` 分段。

pub(crate) enum PathKind {
    Absolute,
    Anywhere,
}

pub(crate) struct Segment {
    name: String,
    index: Option<usize>,
}

pub(crate) struct Expr {
    kind: PathKind,
    segments: Vec<Segment>,
    pub(crate) attr: Option<String>,
}

pub(crate) fn matches(expr: &Expr, chain: &[(&str, usize)]) -> bool {
    let segments = &expr.segments;
    let len = segments.len();
    if chain.len() < len {
        return false;
    }
    let last = chain.len() - 1;
    if !segment_matches(&segments[len - 1], chain[last]) {
        return false;
    }
    for index in (0..len - 1).rev() {
        let position = last - (len - 1 - index);
        if !segment_matches(&segments[index], chain[position])
            && !(index == 0 && matches!(expr.kind, PathKind::Anywhere))
        {
            return false;
        }
    }
    match expr.kind {
        PathKind::Absolute => chain.len() == len,
        PathKind::Anywhere => {
            let top = last - (len - 1);
            (0..=top).any(|position| segment_matches(&segments[0], chain[position]))
        }
    }
}

fn segment_matches(segment: &Segment, node: (&str, usize)) -> bool {
    (segment.name == "*" || segment.name == node.0)
        && segment.index.map_or(true, |index| index == node.1)
}

pub(crate) fn parse_expr(expr: &str) -> Option<Expr> {
    let expr = expr.trim();
    if expr.is_empty() {
        return None;
    }
    let (kind, rest, bare) = match expr.strip_prefix("//") {
        Some(rest) => (PathKind::Anywhere, rest, false),
        None => match expr.strip_prefix('/') {
            Some(rest) => (PathKind::Absolute, rest, false),
            None => (PathKind::Absolute, expr, !expr.contains('/')),
        },
    };
    if rest.is_empty() {
        return None;
    }
    let separator = if bare && rest.contains('.') { '.' } else { '/' };
    let mut parts: Vec<&str> = rest.split(separator).collect();
    if parts.iter().any(|part| part.is_empty()) {
        return None;
    }
    let attr = match parts.last().and_then(|part| part.strip_prefix('@')) {
        Some(name) if !name.is_empty() => {
            parts.pop();
            Some(name.to_string())
        }
        Some(_) => return None,
        None => None,
    };
    if parts.is_empty() {
        return None;
    }
    let segments = parts
        .iter()
        .map(|part| parse_segment(part))
        .collect::<Option<Vec<_>>>()?;
    Some(Expr {
        kind,
        segments,
        attr,
    })
}

fn parse_segment(text: &str) -> Option<Segment> {
    match text.find('[') {
        None => Some(Segment {
            name: text.to_string(),
            index: None,
        }),
        Some(open) => {
            if !text.ends_with(']') {
                return None;
            }
            let name = &text[..open];
            if name.is_empty() {
                return None;
            }
            let index = text[open + 1..text.len() - 1].parse::<usize>().ok()?;
            if index == 0 {
                return None;
            }
            Some(Segment {
                name: name.to_string(),
                index: Some(index),
            })
        }
    }
}

/// 在起始标签内定位属性值区间（不含引号）；属性名精确匹配。
pub(crate) fn find_attr_span(tag: &str, attr: &str) -> Option<(usize, usize)> {
    let bytes = tag.as_bytes();
    let mut i = 0usize;
    while i < bytes.len() && !bytes[i].is_ascii_whitespace() && bytes[i] != b'>' && bytes[i] != b'/'
    {
        i += 1;
    }
    loop {
        while i < bytes.len() && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        if i >= bytes.len() || bytes[i] == b'>' || bytes[i] == b'/' {
            return None;
        }
        let name_start = i;
        while i < bytes.len()
            && !bytes[i].is_ascii_whitespace()
            && bytes[i] != b'='
            && bytes[i] != b'>'
            && bytes[i] != b'/'
        {
            i += 1;
        }
        let name = &tag[name_start..i];
        while i < bytes.len() && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        if i >= bytes.len() || bytes[i] != b'=' {
            continue;
        }
        i += 1;
        while i < bytes.len() && bytes[i].is_ascii_whitespace() {
            i += 1;
        }
        let quote = *bytes.get(i)?;
        if quote != b'"' && quote != b'\'' {
            return None;
        }
        i += 1;
        let value_start = i;
        while i < bytes.len() && bytes[i] != quote {
            i += 1;
        }
        if i >= bytes.len() {
            return None;
        }
        if name == attr {
            return Some((value_start, i));
        }
        i += 1;
    }
}
