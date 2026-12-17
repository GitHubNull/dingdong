//! 文本长图绘制原语：高亮调色板、字符着色映射、矩形填充与字形栅格混合。

use ab_glyph::{point, Font, FontArc, PxScale};

use super::ShotTokenRange;

/// 与前端 TOKEN_VARS_LIGHT 同序的 12 色高亮调色板
pub(super) const TOKEN_COLORS: [[u8; 3]; 12] = [
    [29, 78, 216],
    [21, 128, 61],
    [180, 83, 9],
    [100, 116, 139],
    [79, 70, 229],
    [4, 120, 87],
    [71, 85, 105],
    [100, 116, 139],
    [31, 41, 55],
    [14, 116, 144],
    [107, 33, 168],
    [220, 38, 38],
];

/// 逐字符映射高亮颜色索引（token 偏移为 JS UTF-16 下标）
pub(super) fn token_colors(chars: &[char], tokens: &[ShotTokenRange]) -> Vec<u8> {
    let mut colors = vec![u8::MAX; chars.len()];
    if tokens.is_empty() {
        return colors;
    }
    let mut tok_idx = 0usize;
    let mut utf16 = 0u32;
    for (ci, ch) in chars.iter().enumerate() {
        let start = utf16;
        let end = utf16 + ch.len_utf16() as u32;
        while tok_idx < tokens.len() && tokens[tok_idx].to <= start {
            tok_idx += 1;
        }
        if let Some(token) = tokens.get(tok_idx) {
            if token.from < end && token.to > start && (token.c as usize) < TOKEN_COLORS.len() {
                colors[ci] = token.c;
            }
        }
        utf16 = end;
    }
    colors
}

#[allow(clippy::too_many_arguments)]
pub(super) fn fill_rect(
    buf: &mut [u8],
    stride: usize,
    height: i64,
    x0: i64,
    y0: i64,
    w: i64,
    h: i64,
    color: [u8; 3],
) {
    let out_w = stride as i64 / 3;
    let y_start = y0.max(0);
    let y_end = (y0 + h).min(height);
    let x_start = x0.max(0);
    let x_end = (x0 + w).min(out_w);
    if x_end <= x_start || y_end <= y_start {
        return;
    }
    for y in y_start..y_end {
        let base = y as usize * stride + x_start as usize * 3;
        for x in x_start..x_end {
            let i = base + (x - x_start) as usize * 3;
            buf[i..i + 3].copy_from_slice(&color);
        }
    }
}

#[allow(clippy::too_many_arguments)]
pub(super) fn draw_glyph(
    buf: &mut [u8],
    stride: usize,
    out_w: i64,
    height: i64,
    font: &FontArc,
    px_scale: PxScale,
    ch: char,
    pen_x: f32,
    baseline: f32,
    color: [u8; 3],
) {
    if ch == ' ' || ch == '\t' {
        return;
    }
    let glyph = font
        .glyph_id(ch)
        .with_scale_and_position(px_scale, point(pen_x, baseline));
    let Some(outlined) = font.outline_glyph(glyph) else {
        return;
    };
    let bounds = outlined.px_bounds();
    let min_x = bounds.min.x.floor() as i64;
    let min_y = bounds.min.y.floor() as i64;
    outlined.draw(|gx, gy, coverage| {
        let x = min_x + gx as i64;
        let y = min_y + gy as i64;
        if x < 0 || y < 0 || x >= out_w || y >= height {
            return;
        }
        let a = coverage.clamp(0.0, 1.0);
        if a <= 0.0 {
            return;
        }
        let idx = y as usize * stride + x as usize * 3;
        for k in 0..3 {
            let dst = buf[idx + k] as f32;
            let src = color[k] as f32;
            buf[idx + k] = (dst + (src - dst) * a).round().clamp(0.0, 255.0) as u8;
        }
    });
}
