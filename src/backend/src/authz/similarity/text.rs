//! 文本相似度：Jaccard 3-gram 与短值 Levenshtein 比率。
//! 对标 repeaterManger JaccardSimilarityCalculator/LevenshteinCalculator。

use std::collections::HashSet;

use super::normalize_noise;

/// Jaccard 3-gram 相似度（噪声归一化后按字符 trigram 集合计算）。
pub fn jaccard(a: &str, b: &str) -> f64 {
    let normalized_a = normalize_noise(a);
    let normalized_b = normalize_noise(b);
    if normalized_a == normalized_b {
        return 1.0;
    }
    let grams_a = trigrams(&normalized_a);
    let grams_b = trigrams(&normalized_b);
    if grams_a.is_empty() && grams_b.is_empty() {
        return 1.0;
    }
    let mut union: HashSet<[char; 3]> = grams_a.clone();
    union.extend(grams_b.iter().copied());
    if union.is_empty() {
        return 1.0;
    }
    let intersection = grams_a.intersection(&grams_b).count();
    intersection as f64 / union.len() as f64
}

/// 字符 trigram 集合；短于 3 字符的文本整体作为一个 gram 处理。
fn trigrams(text: &str) -> HashSet<[char; 3]> {
    let chars: Vec<char> = text.chars().collect();
    let mut grams = HashSet::new();
    if chars.len() < 3 {
        let mut pad = ['\0'; 3];
        for (index, c) in chars.iter().enumerate() {
            pad[index] = *c;
        }
        grams.insert(pad);
        return grams;
    }
    for window in chars.windows(3) {
        grams.insert([window[0], window[1], window[2]]);
    }
    grams
}

/// Levenshtein 编辑距离比率：1 - dist/max_len。用于短值（≤64 字符）精确比较。
pub fn levenshtein_ratio(a: &str, b: &str) -> f64 {
    let chars_a: Vec<char> = a.chars().collect();
    let chars_b: Vec<char> = b.chars().collect();
    let max = chars_a.len().max(chars_b.len());
    if max == 0 {
        return 1.0;
    }
    let distance = levenshtein(&chars_a, &chars_b);
    1.0 - distance as f64 / max as f64
}

/// 标准 DP 编辑距离（两行滚动数组）。
fn levenshtein(a: &[char], b: &[char]) -> usize {
    if a.is_empty() {
        return b.len();
    }
    if b.is_empty() {
        return a.len();
    }
    let mut previous: Vec<usize> = (0..=b.len()).collect();
    let mut current = vec![0usize; b.len() + 1];
    for (i, ca) in a.iter().enumerate() {
        current[0] = i + 1;
        for (j, cb) in b.iter().enumerate() {
            let cost = usize::from(ca != cb);
            current[j + 1] = (current[j] + 1)
                .min(previous[j + 1] + 1)
                .min(previous[j] + cost);
        }
        std::mem::swap(&mut previous, &mut current);
    }
    previous[b.len()]
}
