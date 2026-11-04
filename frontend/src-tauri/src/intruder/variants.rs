//! 攻击变体迭代器：四种攻击类型的惰性组合展开（对标 Burp Intruder）。
//! 每个变体是 `(位置下标, payload 值)` 列表，按位置从后往前应用可规避偏移漂移。

use crate::dto::AttackType;

pub fn variant_count(attack: AttackType, position_count: usize, set_sizes: &[usize]) -> usize {
    if set_sizes.is_empty() || set_sizes.contains(&0) {
        return 0;
    }
    match attack {
        AttackType::Sniper => position_count.saturating_mul(set_sizes[0]),
        AttackType::BatteringRam => set_sizes[0],
        AttackType::Pitchfork => set_sizes.iter().copied().min().unwrap_or(0),
        AttackType::ClusterBomb => set_sizes
            .iter()
            .fold(1usize, |product, size| product.saturating_mul(*size)),
    }
}

pub struct VariantIter<'a> {
    attack: AttackType,
    position_count: usize,
    sets: &'a [Vec<String>],
    cursor: usize,
}

impl<'a> VariantIter<'a> {
    pub fn new(attack: AttackType, position_count: usize, sets: &'a [Vec<String>]) -> Self {
        Self {
            attack,
            position_count,
            sets,
            cursor: 0,
        }
    }

    fn total(&self) -> usize {
        variant_count(self.attack, self.position_count, &self.sizes())
    }

    fn sizes(&self) -> Vec<usize> {
        self.sets.iter().map(Vec::len).collect()
    }

    fn sniper(&self, index: usize) -> Vec<(usize, String)> {
        let set_size = self.sets[0].len();
        let position = index / set_size;
        let payload = index % set_size;
        vec![(position, self.sets[0][payload].clone())]
    }

    fn cluster_bomb(&self, mut index: usize) -> Vec<(usize, String)> {
        let mut digits = vec![0usize; self.position_count];
        for position in (0..self.position_count).rev() {
            let size = self.sets[position].len();
            digits[position] = index % size;
            index /= size;
        }
        digits
            .into_iter()
            .enumerate()
            .map(|(position, digit)| (position, self.sets[position][digit].clone()))
            .collect()
    }
}

impl Iterator for VariantIter<'_> {
    type Item = Vec<(usize, String)>;

    fn next(&mut self) -> Option<Self::Item> {
        let index = self.cursor;
        if index >= self.total() {
            return None;
        }
        self.cursor += 1;
        match self.attack {
            AttackType::Sniper => Some(self.sniper(index)),
            AttackType::BatteringRam => Some(
                (0..self.position_count)
                    .map(|position| (position, self.sets[0][index].clone()))
                    .collect(),
            ),
            AttackType::Pitchfork => Some(
                (0..self.position_count)
                    .map(|position| (position, self.sets[position][index].clone()))
                    .collect(),
            ),
            AttackType::ClusterBomb => Some(self.cluster_bomb(index)),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sets(sizes: &[usize]) -> Vec<Vec<String>> {
        sizes
            .iter()
            .enumerate()
            .map(|(set_index, size)| {
                (0..*size)
                    .map(|item| format!("s{set_index}v{item}"))
                    .collect()
            })
            .collect()
    }

    fn render(items: Vec<Vec<(usize, String)>>) -> Vec<String> {
        items
            .into_iter()
            .map(|variant| {
                variant
                    .into_iter()
                    .map(|(position, value)| format!("{position}:{value}"))
                    .collect::<Vec<_>>()
                    .join(",")
            })
            .collect()
    }

    #[test]
    fn count_matches_attack_semantics() {
        assert_eq!(variant_count(AttackType::Sniper, 3, &[4]), 12);
        assert_eq!(variant_count(AttackType::BatteringRam, 2, &[5]), 5);
        assert_eq!(variant_count(AttackType::Pitchfork, 3, &[4, 2, 3]), 2);
        assert_eq!(variant_count(AttackType::ClusterBomb, 3, &[2, 3, 4]), 24);
        assert_eq!(variant_count(AttackType::Sniper, 2, &[]), 0);
        assert_eq!(variant_count(AttackType::ClusterBomb, 2, &[2, 0]), 0);
    }

    #[test]
    fn sniper_walks_positions_then_payloads() {
        let expanded = sets(&[2]);
        let variants: Vec<_> = VariantIter::new(AttackType::Sniper, 3, &expanded).collect();
        assert_eq!(
            render(variants),
            vec![
                "0:s0v0".to_string(),
                "0:s0v1".to_string(),
                "1:s0v0".to_string(),
                "1:s0v1".to_string(),
                "2:s0v0".to_string(),
                "2:s0v1".to_string(),
            ]
        );
    }

    #[test]
    fn battering_ram_reuses_single_set_for_all_positions() {
        let expanded = sets(&[2]);
        let variants: Vec<_> = VariantIter::new(AttackType::BatteringRam, 2, &expanded).collect();
        assert_eq!(
            render(variants),
            vec!["0:s0v0,1:s0v0".to_string(), "0:s0v1,1:s0v1".to_string(),]
        );
    }

    #[test]
    fn pitchfork_zips_sets_to_shortest() {
        let expanded = sets(&[3, 2]);
        let variants: Vec<_> = VariantIter::new(AttackType::Pitchfork, 2, &expanded).collect();
        assert_eq!(
            render(variants),
            vec!["0:s0v0,1:s1v0".to_string(), "0:s0v1,1:s1v1".to_string(),]
        );
    }

    #[test]
    fn cluster_bomb_produces_cartesian_product_last_position_fastest() {
        let expanded = sets(&[2, 3]);
        let variants: Vec<_> = VariantIter::new(AttackType::ClusterBomb, 2, &expanded).collect();
        assert_eq!(
            render(variants),
            vec![
                "0:s0v0,1:s1v0".to_string(),
                "0:s0v0,1:s1v1".to_string(),
                "0:s0v0,1:s1v2".to_string(),
                "0:s0v1,1:s1v0".to_string(),
                "0:s0v1,1:s1v1".to_string(),
                "0:s0v1,1:s1v2".to_string(),
            ]
        );
    }
}
