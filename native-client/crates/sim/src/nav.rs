use crate::{
    map::{GameMap, WALL_BODY},
    math::Vec2,
};
use std::sync::Arc;

const CELL: f32 = 0.4;
const STRAIGHT: u32 = 10;
const DIAGONAL: u32 = 14;
const RING: usize = DIAGONAL as usize + 1;
const FAR: u32 = u32::MAX;
const NONE: u32 = u32::MAX;
const NEIGHBOURS: [(i32, i32); 8] = [
    (1, 0),
    (-1, 0),
    (0, 1),
    (0, -1),
    (1, 1),
    (1, -1),
    (-1, 1),
    (-1, -1),
];

pub struct Ground {
    pub map: Arc<GameMap>,
    wall_free: bool,
    columns: i32,
    open: Vec<bool>,
    moves: Vec<u8>,
    exits: Vec<u32>,
    goal: u32,
    cost: Vec<u32>,
    from: Vec<u32>,
    aim: Vec<u32>,
    ring: [Vec<u32>; RING],
    builds: u32,
}

impl Ground {
    pub fn new(map: Arc<GameMap>) -> Self {
        let columns = (map.half * 2.0 / CELL).ceil() as i32;
        let cells = (columns * columns) as usize;
        let mut ground = Self {
            wall_free: map.props.iter().all(|prop| prop.solid.is_none()),
            columns,
            open: Vec::new(),
            moves: Vec::new(),
            exits: vec![NONE; cells],
            goal: NONE,
            cost: vec![FAR; cells],
            from: vec![NONE; cells],
            aim: vec![NONE; cells],
            ring: Default::default(),
            builds: 0,
            map,
        };
        ground.open = (0..cells as u32)
            .map(|cell| !ground.map.blocked(ground.centre(cell), WALL_BODY))
            .collect();
        ground.moves = (0..cells as u32)
            .map(|cell| ground.legal_moves(cell))
            .collect();
        ground.find_exits();
        ground
    }

    pub fn open(half: f32) -> Self {
        Self::new(Arc::new(GameMap::open(half)))
    }

    pub fn builds(&self) -> u32 {
        self.builds
    }

    fn find_exits(&mut self) {
        let mut queue: Vec<u32> = (0..self.open.len() as u32)
            .filter(|&cell| self.open[cell as usize])
            .collect();
        for &cell in &queue {
            self.exits[cell as usize] = cell;
        }
        let mut head = 0;
        while head < queue.len() {
            let cell = queue[head];
            head += 1;
            for (dx, dy) in &NEIGHBOURS[..4] {
                if let Some(next) = self.neighbour(cell, *dx, *dy)
                    && self.exits[next as usize] == NONE
                {
                    self.exits[next as usize] = self.exits[cell as usize];
                    queue.push(next);
                }
            }
        }
    }

    fn cell_of(&self, at: Vec2) -> u32 {
        let index = |v: f32| (((v + self.map.half) / CELL) as i32).clamp(0, self.columns - 1);
        (index(at.y) * self.columns + index(at.x)) as u32
    }

    fn place(&self, cell: u32) -> (i32, i32) {
        (cell as i32 % self.columns, cell as i32 / self.columns)
    }

    fn centre(&self, cell: u32) -> Vec2 {
        let (column, row) = self.place(cell);
        let half = Vec2::new(self.map.half, self.map.half);
        Vec2::new(column as f32 + 0.5, row as f32 + 0.5) * CELL - half
    }

    fn neighbour(&self, cell: u32, dx: i32, dy: i32) -> Option<u32> {
        let (column, row) = self.place(cell);
        let (column, row) = (column + dx, row + dy);
        let inside = 0..self.columns;
        (inside.contains(&column) && inside.contains(&row))
            .then(|| (row * self.columns + column) as u32)
    }

    fn legal_moves(&self, cell: u32) -> u8 {
        let passable = |dx, dy| {
            self.neighbour(cell, dx, dy)
                .is_some_and(|next| self.open[next as usize])
        };
        let legal = |&(dx, dy): &(i32, i32)| {
            passable(dx, dy) && (dx == 0 || dy == 0 || (passable(dx, 0) && passable(0, dy)))
        };
        NEIGHBOURS
            .iter()
            .enumerate()
            .filter(|(_, direction)| legal(direction))
            .fold(0, |mask, (bit, _)| mask | 1 << bit)
    }

    fn step(&self, cell: u32, direction: usize) -> Option<u32> {
        let (dx, dy) = NEIGHBOURS[direction];
        (self.moves[cell as usize] & 1 << direction != 0)
            .then(|| (cell as i32 + dy * self.columns + dx) as u32)
    }

    fn sees_corner(&self, cell: u32, corner: u32) -> bool {
        let (column, row) = self.place(cell);
        let (corner_column, corner_row) = self.place(corner);
        let (dx, dy) = (corner_column - column, corner_row - row);
        let leads = |dx, dy| {
            let direction = match (dx, dy) {
                (1, 0) => 0,
                (-1, 0) => 1,
                (0, 1) => 2,
                (0, -1) => 3,
                (1, 1) => 4,
                (1, -1) => 5,
                (-1, 1) => 6,
                _ => 7,
            };
            self.step(cell, direction)
                .is_some_and(|next| next == corner || self.aim[next as usize] == corner)
        };
        let (sx, sy) = (dx.signum(), dy.signum());
        if dx == 0 || dy == 0 || dx.abs() == dy.abs() {
            leads(sx, sy)
        } else if dx.abs() > dy.abs() {
            leads(sx, 0) && leads(sx, sy)
        } else {
            leads(0, sy) && leads(sx, sy)
        }
    }

    pub fn update(&mut self, target: Vec2) -> bool {
        if self.wall_free {
            return false;
        }
        let goal = self.exits[self.cell_of(target) as usize];
        if goal == self.goal || goal == NONE {
            return false;
        }
        self.goal = goal;
        self.builds += 1;
        self.cost.fill(FAR);
        self.aim.fill(NONE);
        self.cost[goal as usize] = 0;
        self.from[goal as usize] = goal;
        self.ring[0].push(goal);
        let mut waiting = 1;
        let mut reached = 0;
        while waiting > 0 {
            let slot = reached as usize % RING;
            while let Some(cell) = self.ring[slot].pop() {
                waiting -= 1;
                if self.cost[cell as usize] != reached {
                    continue;
                }
                self.settle(cell);
                for direction in 0..NEIGHBOURS.len() {
                    let Some(next) = self.step(cell, direction) else {
                        continue;
                    };
                    let toll = if direction < 4 { STRAIGHT } else { DIAGONAL };
                    let cost = reached + toll;
                    if cost < self.cost[next as usize] {
                        self.cost[next as usize] = cost;
                        self.from[next as usize] = cell;
                        self.ring[cost as usize % RING].push(next);
                        waiting += 1;
                    }
                }
            }
            reached += 1;
        }
        true
    }

    fn settle(&mut self, cell: u32) {
        let parent = self.from[cell as usize];
        let corner = self.aim[parent as usize];
        self.aim[cell as usize] = if corner != NONE && self.sees_corner(cell, corner) {
            corner
        } else {
            parent
        };
    }

    pub fn reaches(&self, at: Vec2) -> bool {
        self.wall_free || self.cost[self.cell_of(at) as usize] != FAR
    }

    pub fn heading(&self, at: Vec2, target: Vec2) -> Vec2 {
        let cell = self.cell_of(at);
        let aim = if self.open[cell as usize] {
            self.aim[cell as usize]
        } else {
            self.exits[cell as usize]
        };
        let to = if aim == NONE || aim == self.goal {
            target
        } else {
            self.centre(aim)
        };
        (to - at).normalize_or_zero()
    }
}
