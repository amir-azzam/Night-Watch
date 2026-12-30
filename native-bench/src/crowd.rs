use bevy::math::{IVec2, Vec2};

pub const ENEMY_RADIUS: f32 = 0.3;
pub const PLAYER_RADIUS: f32 = 1.2;

const WALK_SPEED: f32 = 1.5;
const SWIRL: f32 = 0.35;
const MAX_STEP_SECONDS: f32 = 0.05;
const GOLDEN_ANGLE: f32 = 2.399_963;

pub struct SpatialHash {
    cell: f32,
    starts: Vec<u32>,
    items: Vec<(u32, Vec2)>,
}

impl SpatialHash {
    pub fn new(cell: f32) -> Self {
        Self {
            cell,
            starts: Vec::new(),
            items: Vec::new(),
        }
    }

    fn cell_of(&self, point: Vec2) -> IVec2 {
        (point / self.cell).floor().as_ivec2()
    }

    fn bucket(&self, cell: IVec2) -> usize {
        let mixed = cell.x.wrapping_mul(73_856_093) ^ cell.y.wrapping_mul(19_349_663);
        mixed as usize & (self.starts.len() - 2)
    }

    pub fn rebuild(&mut self, points: &[Vec2]) {
        let buckets = (points.len() * 2).next_power_of_two().max(16);
        self.starts.clear();
        self.starts.resize(buckets + 1, 0);
        for &point in points {
            let bucket = self.bucket(self.cell_of(point));
            self.starts[bucket] += 1;
        }
        let mut end = 0;
        for start in &mut self.starts {
            end += *start;
            *start = end;
        }
        self.items.clear();
        self.items.resize(points.len(), (0, Vec2::ZERO));
        for (index, &point) in points.iter().enumerate() {
            let bucket = self.bucket(self.cell_of(point));
            self.starts[bucket] -= 1;
            self.items[self.starts[bucket] as usize] = (index as u32, point);
        }
    }

    pub fn for_each_near(&self, at: Vec2, radius: f32, mut visit: impl FnMut(usize, Vec2)) {
        if self.items.is_empty() {
            return;
        }
        let low = self.cell_of(at - radius);
        let high = self.cell_of(at + radius);
        for y in low.y..=high.y {
            for x in low.x..=high.x {
                let cell = IVec2::new(x, y);
                let bucket = self.bucket(cell);
                let range = self.starts[bucket] as usize..self.starts[bucket + 1] as usize;
                for &(index, point) in &self.items[range] {
                    if self.cell_of(point) == cell && point.distance_squared(at) <= radius * radius
                    {
                        visit(index as usize, point);
                    }
                }
            }
        }
    }
}

pub fn spawn_position(index: usize) -> Vec2 {
    let ring = 2.0 + 0.33 * (index as f32).sqrt();
    Vec2::from_angle(index as f32 * GOLDEN_ANGLE) * ring
}

pub struct Crowd {
    pub positions: Vec<Vec2>,
    pub headings: Vec<Vec2>,
    hash: SpatialHash,
}

impl Default for Crowd {
    fn default() -> Self {
        Self::new(Vec::new(), Vec::new())
    }
}

impl Crowd {
    pub fn new(positions: Vec<Vec2>, headings: Vec<Vec2>) -> Self {
        Self {
            positions,
            headings,
            hash: SpatialHash::new(ENEMY_RADIUS * 2.0),
        }
    }

    pub fn resize(&mut self, count: usize) {
        let kept = self.positions.len().min(count);
        self.positions.truncate(kept);
        self.headings.truncate(kept);
        for index in kept..count {
            let position = spawn_position(index);
            self.positions.push(position);
            self.headings.push(-position.normalize_or(Vec2::X));
        }
    }

    pub fn step(&mut self, dt: f32) {
        let dt = dt.min(MAX_STEP_SECONDS);
        let reach = ENEMY_RADIUS * 2.0;
        self.hash.rebuild(&self.positions);
        for (index, position) in self.positions.iter_mut().enumerate() {
            let at = *position;
            let mut push = Vec2::ZERO;
            self.hash.for_each_near(at, reach, |other, point| {
                if other == index {
                    return;
                }
                let apart = at - point;
                let distance = apart.length();
                let away = if distance > 1e-5 {
                    apart / distance
                } else {
                    Vec2::from_angle(index as f32 * GOLDEN_ANGLE)
                };
                push += away * (reach - distance);
            });
            let inward = -at.normalize_or(Vec2::X);
            let walk = (inward + inward.perp() * SWIRL).normalize();
            let next = at + walk * WALK_SPEED * dt + (push * 0.5).clamp_length_max(ENEMY_RADIUS);
            *position = if next.length() < PLAYER_RADIUS {
                next.normalize_or(Vec2::X) * PLAYER_RADIUS
            } else {
                next
            };
            self.headings[index] = walk;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn near(hash: &SpatialHash, at: Vec2, radius: f32) -> Vec<usize> {
        let mut found = Vec::new();
        hash.for_each_near(at, radius, |i, _| found.push(i));
        found.sort_unstable();
        found
    }

    #[test]
    fn hash_query_matches_brute_force_without_duplicates() {
        let points: Vec<Vec2> = (0..500)
            .map(|i| spawn_position(i) - Vec2::splat(7.0))
            .collect();
        let mut hash = SpatialHash::new(1.0);
        hash.rebuild(&points);
        for &at in points.iter().step_by(37) {
            let expected: Vec<usize> = (0..points.len())
                .filter(|&i| points[i].distance(at) <= 1.0)
                .collect();
            assert_eq!(near(&hash, at, 1.0), expected);
        }
    }

    #[test]
    fn resize_grows_and_shrinks_with_matching_headings() {
        let mut crowd = Crowd::default();
        crowd.resize(50);
        crowd.resize(20);
        assert_eq!((crowd.positions.len(), crowd.headings.len()), (20, 20));
    }

    #[test]
    fn a_lone_enemy_approaches_the_player() {
        let mut crowd = Crowd::new(vec![Vec2::new(10.0, 0.0)], vec![Vec2::X]);
        crowd.step(0.5);
        assert!(crowd.positions[0].length() < 10.0);
        assert!(crowd.headings[0].x < 0.0);
    }

    #[test]
    fn overlapping_enemies_push_apart() {
        let mut crowd = Crowd::new(vec![Vec2::new(5.0, 0.0); 2], vec![Vec2::X; 2]);
        crowd.step(0.1);
        assert!(crowd.positions[0].distance(crowd.positions[1]) > 0.05);
        assert!(crowd.positions.iter().all(|p| p.is_finite()));
    }

    #[test]
    fn enemies_stay_outside_the_player() {
        let mut crowd = Crowd::default();
        crowd.resize(300);
        for _ in 0..600 {
            crowd.step(1.0 / 60.0);
        }
        assert!(
            crowd
                .positions
                .iter()
                .all(|p| p.is_finite() && p.length() >= PLAYER_RADIUS - 1e-4)
        );
    }
}
