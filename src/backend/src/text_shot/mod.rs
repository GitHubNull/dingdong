//! 文本报文长图渲染：后端直接用内置 Sarasa 等宽字体栅格化并流式写 PNG，
//! 绕开 WebView canvas 尺寸/SVG foreignObject 限制，前端只传文本与高亮配色区间。

mod draw;
#[cfg(test)]
#[path = "tests.rs"]
mod tests;

use std::io::Write;
use std::sync::OnceLock;

use ab_glyph::{Font, FontArc, PxScale, ScaleFont};
use draw::{draw_glyph, fill_rect, token_colors, TOKEN_COLORS};
use serde::Deserialize;
use tauri::AppHandle;
use tauri_plugin_clipboard_manager::ClipboardExt;

const FONT_BYTES: &[u8] =
    include_bytes!("../../../frontend/src/assets/fonts/sarasa/SarasaMonoSC-Regular.ttf");

const MAX_OUTPUT_PIXELS: f64 = 120_000_000.0 * 0.98;
const MAX_SCALE: f64 = 2.0;
const MIN_SCALE: f64 = 0.25;
const MAX_LINES: usize = 20_000;
const MAX_DISPLAY_ROWS: usize = 100_000;
const MAX_TEXT_BYTES: usize = 8 * 1024 * 1024;
const PADDING_X: f32 = 12.0;
const BAND_TARGET_BYTES: usize = 24 * 1024 * 1024;
const TOO_LARGE: &str = "报文过大，无法生成完整截图，请改用下载";

const BG: [u8; 3] = [255, 255, 255];
const TEXT: [u8; 3] = [55, 65, 81];
const GUTTER_BG: [u8; 3] = [248, 250, 252];
const GUTTER_FG: [u8; 3] = [148, 163, 184];
const GUTTER_BORDER: [u8; 3] = [226, 232, 240];
const EOL_FG: [u8; 3] = [148, 163, 184];
const EOL_MARK: char = '¶';

#[derive(Debug, Clone, Deserialize)]
pub struct ShotTokenRange {
    pub from: u32,
    pub to: u32,
    pub c: u8,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TextShotRequest {
    pub text: String,
    pub width: f32,
    #[serde(default = "default_font_size")]
    pub font_size: f32,
    #[serde(default = "default_line_height")]
    pub line_height: f32,
    #[serde(default = "default_true")]
    pub show_line_numbers: bool,
    #[serde(default = "default_true")]
    pub soft_wrap: bool,
    #[serde(default)]
    pub show_eol: bool,
    #[serde(default)]
    pub tokens: Vec<ShotTokenRange>,
}

fn default_font_size() -> f32 {
    13.0
}
fn default_line_height() -> f32 {
    1.4
}
fn default_true() -> bool {
    true
}

#[tauri::command]
pub async fn render_text_shot_file(path: String, request: TextShotRequest) -> Result<(), String> {
    if path.trim().is_empty() {
        return Err("保存路径为空".to_string());
    }
    tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        let png = render_png(&request)?;
        std::fs::write(&path, png).map_err(|error| format!("写入文件失败: {error}"))
    })
    .await
    .map_err(|error| format!("渲染线程失败: {error}"))?
}

#[tauri::command]
pub async fn render_text_shot_clipboard(
    app: AppHandle,
    request: TextShotRequest,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || -> Result<(), String> {
        let png = render_png(&request)?;
        let image = tauri::image::Image::from_bytes(&png)
            .map_err(|error| format!("截图数据解码失败: {error}"))?;
        app.clipboard()
            .write_image(&image)
            .map_err(|error| format!("写入剪贴板失败: {error}"))
    })
    .await
    .map_err(|error| format!("渲染线程失败: {error}"))?
}

fn font() -> &'static FontArc {
    static FONT: OnceLock<FontArc> = OnceLock::new();
    FONT.get_or_init(|| FontArc::try_from_slice(FONT_BYTES).expect("embedded Sarasa font is valid"))
}

fn em_scale(font: &FontArc, em_px: f32) -> PxScale {
    let units = font.units_per_em().unwrap_or(1000.0);
    PxScale::from(em_px * font.height_unscaled() / units)
}

fn compute_scale(width_css: f32, total_css_h: f32) -> Option<f32> {
    let area = (width_css as f64 * total_css_h as f64).max(1.0);
    let raw = (MAX_OUTPUT_PIXELS / area).sqrt();
    if raw < MIN_SCALE {
        None
    } else {
        Some(raw.min(MAX_SCALE) as f32)
    }
}

struct Row {
    start: usize,
    end: usize,
    line_number: Option<u32>,
    eol: bool,
}

fn char_advance<F: Font, S: ScaleFont<F>>(scaled: &S, ch: char, ascii_w: f32) -> f32 {
    if ch == '\t' {
        4.0 * ascii_w
    } else {
        scaled.h_advance(scaled.glyph_id(ch)).max(0.0)
    }
}

fn render_png(req: &TextShotRequest) -> Result<Vec<u8>, String> {
    if req.text.len() > MAX_TEXT_BYTES {
        return Err(TOO_LARGE.to_string());
    }
    let line_count = req.text.matches('\n').count() + 1;
    if line_count > MAX_LINES {
        return Err(TOO_LARGE.to_string());
    }
    let font = font();
    let font_size = if req.font_size > 0.0 {
        req.font_size
    } else {
        13.0
    };
    let line_height = if req.line_height > 0.0 {
        req.line_height
    } else {
        1.4
    };
    let width_css = req.width.max(64.0);

    let css_scaled = font.as_scaled(em_scale(font, font_size));
    let ascii_w = css_scaled.h_advance(css_scaled.glyph_id('0')).max(1.0);
    let digits = line_count.to_string().len() as f32;
    let gutter_w_css = if req.show_line_numbers {
        (digits + 1.0) * ascii_w + 13.0
    } else {
        0.0
    };
    let text_x_css = gutter_w_css + PADDING_X;
    let max_text_w = (width_css - text_x_css - PADDING_X).max(ascii_w);

    let chars: Vec<char> = req.text.chars().collect();
    let colors = token_colors(&chars, &req.tokens);

    let mut rows: Vec<Row> = Vec::new();
    let mut line_no = 0u32;
    let mut idx = 0usize;
    loop {
        let mut line_end = idx;
        while line_end < chars.len() && chars[line_end] != '\n' {
            line_end += 1;
        }
        line_no += 1;
        let is_last = line_end >= chars.len();
        let eol_allowed = req.show_eol && !is_last;
        if !req.soft_wrap || line_end == idx {
            rows.push(Row {
                start: idx,
                end: line_end,
                line_number: Some(line_no),
                eol: eol_allowed,
            });
        } else {
            let mut seg_start = idx;
            let mut seg_w = 0.0f32;
            let mut first = true;
            let mut ci = idx;
            while ci < line_end {
                let advance = char_advance(&css_scaled, chars[ci], ascii_w);
                if seg_w > 0.0 && seg_w + advance > max_text_w {
                    rows.push(Row {
                        start: seg_start,
                        end: ci,
                        line_number: first.then_some(line_no),
                        eol: false,
                    });
                    first = false;
                    seg_start = ci;
                    seg_w = 0.0;
                }
                seg_w += advance;
                ci += 1;
            }
            rows.push(Row {
                start: seg_start,
                end: line_end,
                line_number: first.then_some(line_no),
                eol: eol_allowed,
            });
        }
        if rows.len() > MAX_DISPLAY_ROWS {
            return Err(TOO_LARGE.to_string());
        }
        if is_last {
            break;
        }
        idx = line_end + 1;
    }

    let line_px_css = font_size * line_height;
    let total_css_h = rows.len().max(1) as f32 * line_px_css;
    let scale = compute_scale(width_css, total_css_h).ok_or_else(|| TOO_LARGE.to_string())?;
    let line_px = line_px_css * scale;
    let out_w = ((width_css * scale).round() as u32).max(1);
    let out_scale = em_scale(font, font_size * scale);
    let out_scaled = font.as_scaled(out_scale);
    let ascent = out_scaled.ascent();
    let descent = out_scaled.descent();
    let baseline_offset = (line_px - (ascent - descent)) / 2.0 + ascent;
    let ascii_out = out_scaled.h_advance(out_scaled.glyph_id('0')).max(1.0);
    let gutter_w = gutter_w_css * scale;
    let text_x = text_x_css * scale;
    let border_w = scale.max(1.0).round() as i64;

    let stride = out_w as usize * 3;
    let rows_per_band = ((BAND_TARGET_BYTES / stride).max(1) as f32 / line_px)
        .floor()
        .max(1.0) as usize;
    let mut bands: Vec<(usize, usize, u32)> = Vec::new();
    let mut total_h: u64 = 0;
    let mut start = 0usize;
    while start < rows.len() {
        let end = (start + rows_per_band).min(rows.len());
        let band_h = ((end - start) as f32 * line_px).ceil().max(1.0) as u32;
        bands.push((start, end, band_h));
        total_h += u64::from(band_h);
        start = end;
    }
    let total_h = u32::try_from(total_h).map_err(|_| TOO_LARGE.to_string())?;
    let overlap = (ascent.max(-descent) + 2.0).ceil().max(0.0) as i64;

    let mut out: Vec<u8> = Vec::new();
    {
        let mut encoder = png::Encoder::new(&mut out, out_w, total_h);
        encoder.set_color(png::ColorType::Rgb);
        encoder.set_depth(png::BitDepth::Eight);
        encoder.set_compression(png::Compression::Fast);
        let mut writer = encoder
            .write_header()
            .map_err(|error| format!("PNG 编码失败: {error}"))?;
        let mut stream = writer
            .stream_writer_with_size(64 * 1024)
            .map_err(|error| format!("PNG 流写入失败: {error}"))?;
        for (band_start, band_end, band_h) in bands {
            let buf_h = band_h as i64 + overlap * 2;
            let mut buf = vec![BG[0]; buf_h as usize * stride];
            let band_top = band_start as f32 * line_px;
            let draw_from = band_start.saturating_sub(1);
            let draw_to = (band_end + 1).min(rows.len());
            for (r, row) in rows.iter().enumerate().take(draw_to).skip(draw_from) {
                let row_top = r as f32 * line_px - band_top + overlap as f32;
                let top_i = row_top.floor() as i64;
                let row_h = line_px.ceil() as i64 + 1;
                let baseline = row_top + baseline_offset;
                if req.show_line_numbers && gutter_w > 0.0 {
                    fill_rect(
                        &mut buf,
                        stride,
                        buf_h,
                        0,
                        top_i,
                        gutter_w.round() as i64,
                        row_h,
                        GUTTER_BG,
                    );
                    fill_rect(
                        &mut buf,
                        stride,
                        buf_h,
                        gutter_w.round() as i64 - border_w,
                        top_i,
                        border_w,
                        row_h,
                        GUTTER_BORDER,
                    );
                    if let Some(number) = row.line_number {
                        let text = number.to_string();
                        let num_w = text.chars().count() as f32 * ascii_out;
                        let mut nx = gutter_w - 6.0 * scale - num_w;
                        for ch in text.chars() {
                            draw_glyph(
                                &mut buf,
                                stride,
                                out_w as i64,
                                buf_h,
                                font,
                                out_scale,
                                ch,
                                nx,
                                baseline,
                                GUTTER_FG,
                            );
                            nx += char_advance(&out_scaled, ch, ascii_out);
                        }
                    }
                }
                let mut pen_x = text_x;
                for ci in row.start..row.end {
                    let ch = chars[ci];
                    if ch == ' ' {
                        pen_x += ascii_out;
                        continue;
                    }
                    if ch == '\t' {
                        pen_x += 4.0 * ascii_out;
                        continue;
                    }
                    let c = colors[ci];
                    let color = if (c as usize) < TOKEN_COLORS.len() {
                        TOKEN_COLORS[c as usize]
                    } else {
                        TEXT
                    };
                    draw_glyph(
                        &mut buf,
                        stride,
                        out_w as i64,
                        buf_h,
                        font,
                        out_scale,
                        ch,
                        pen_x,
                        baseline,
                        color,
                    );
                    pen_x += char_advance(&out_scaled, ch, ascii_out);
                }
                if row.eol {
                    draw_glyph(
                        &mut buf,
                        stride,
                        out_w as i64,
                        buf_h,
                        font,
                        out_scale,
                        EOL_MARK,
                        pen_x,
                        baseline,
                        EOL_FG,
                    );
                }
            }
            for line in 0..band_h as usize {
                let off = (overlap as usize + line) * stride;
                stream
                    .write_all(&buf[off..off + stride])
                    .map_err(|error| format!("PNG 流写入失败: {error}"))?;
            }
        }
        stream
            .finish()
            .map_err(|error| format!("PNG 收尾失败: {error}"))?;
    }
    Ok(out)
}
