use super::*;

fn req(text: &str, width: f32) -> TextShotRequest {
    TextShotRequest {
        text: text.to_string(),
        width,
        font_size: 13.0,
        line_height: 1.4,
        show_line_numbers: true,
        soft_wrap: true,
        show_eol: false,
        tokens: Vec::new(),
    }
}

#[test]
fn renders_text_png_with_expected_dimensions() {
    let png = render_png(&req("hello\nworld", 400.0)).expect("render");
    let img = image::load_from_memory(&png).expect("decode").to_rgb8();
    assert_eq!(img.width(), 800);
    assert!(
        img.height() >= 70 && img.height() <= 80,
        "height {}",
        img.height()
    );
    assert_eq!(img.get_pixel(img.width() - 1, 0).0, BG);
    assert_eq!(img.get_pixel(2, 1).0, GUTTER_BG);
    let dark = img.pixels().filter(|p| p.0[0] < 200).count();
    assert!(dark > 50, "expected visible text pixels, got {dark}");
}

#[test]
fn applies_syntax_token_colors() {
    let mut request = req("ab", 200.0);
    request.tokens = vec![ShotTokenRange {
        from: 0,
        to: 2,
        c: 1,
    }];
    let png = render_png(&request).expect("render");
    let img = image::load_from_memory(&png).expect("decode").to_rgb8();
    let greenish = img
        .pixels()
        .filter(|p| p.0[1] as i32 > p.0[0] as i32 + 20 && p.0[1] as i32 > p.0[2] as i32 + 20)
        .count();
    assert!(greenish > 0, "expected green string token pixels");
}

#[test]
fn wraps_long_lines_into_multiple_rows() {
    let text = "a".repeat(400);
    let png = render_png(&req(&text, 120.0)).expect("render");
    let img = image::load_from_memory(&png).expect("decode").to_rgb8();
    assert!(img.height() > 36 * 3, "height {}", img.height());
}

#[test]
fn downscales_large_documents_within_pixel_budget() {
    let scale = compute_scale(700.0, 57000.0).expect("scale");
    assert!(scale > 1.0 && scale < 2.0);
    assert!((700.0 * 57000.0) * (scale as f64).powi(2) <= MAX_OUTPUT_PIXELS * 1.0001);
    assert_eq!(compute_scale(600.0, 2000.0), Some(2.0));
    assert!(compute_scale(2000.0, 10_000_000.0).is_none());
}

#[test]
fn rejects_documents_beyond_line_limits() {
    let text = "x\n".repeat(MAX_LINES);
    assert_eq!(render_png(&req(&text, 400.0)), Err(TOO_LARGE.to_string()));
}
