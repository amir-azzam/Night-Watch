pub const SET_NEED: usize = 3;
pub const MAX_ITEMS: usize = 6;

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Item {
    FuelCan,
    WideNozzle,
    LongFuse,
    HollowPoints,
    Whetstone,
    PlateCarrier,
    SpikedGuard,
    TraumaKit,
    RunningShoes,
    BatteryPack,
    SalvageMagnet,
    Scope,
    SteelCore,
    WeightedGrip,
    ExtraBarrel,
}

impl Item {
    pub const ALL: [Self; 15] = [
        Self::FuelCan,
        Self::WideNozzle,
        Self::LongFuse,
        Self::HollowPoints,
        Self::Whetstone,
        Self::PlateCarrier,
        Self::SpikedGuard,
        Self::TraumaKit,
        Self::RunningShoes,
        Self::BatteryPack,
        Self::SalvageMagnet,
        Self::Scope,
        Self::SteelCore,
        Self::WeightedGrip,
        Self::ExtraBarrel,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Self::FuelCan => "Fuel can",
            Self::WideNozzle => "Wide nozzle",
            Self::LongFuse => "Long fuse",
            Self::HollowPoints => "Hollow points",
            Self::Whetstone => "Whetstone",
            Self::PlateCarrier => "Plate carrier",
            Self::SpikedGuard => "Spiked guard",
            Self::TraumaKit => "Trauma kit",
            Self::RunningShoes => "Running shoes",
            Self::BatteryPack => "Battery pack",
            Self::SalvageMagnet => "Salvage magnet",
            Self::Scope => "Long scope",
            Self::SteelCore => "Steel core rounds",
            Self::WeightedGrip => "Weighted grip",
            Self::ExtraBarrel => "Extra barrel",
        }
    }

    pub fn line(self) -> &'static str {
        match self {
            Self::FuelCan => "Hits burn for 2 seconds",
            Self::WideNozzle => "Larger attacks",
            Self::LongFuse => "Timed effects last longer",
            Self::HollowPoints => "Every hit is harder",
            Self::Whetstone => "More damage within 2 m",
            Self::PlateCarrier => "Take less damage",
            Self::SpikedGuard => "Enemies that bite you are hurt",
            Self::TraumaKit => "20% more healing, and recover HP every second",
            Self::RunningShoes => "Move faster",
            Self::BatteryPack => "Attack more often",
            Self::SalvageMagnet => "Pull XP from farther away, and get 6% more",
            Self::Scope => "More damage beyond 4.5 m",
            Self::SteelCore => "More critical hits",
            Self::WeightedGrip => "Harder critical hits",
            Self::ExtraBarrel => "One more projectile, swing or robot",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum ItemSet {
    Firestorm,
    Brawler,
    HitAndRun,
    LongSight,
}

impl ItemSet {
    pub const ALL: [Self; 4] = [
        Self::Firestorm,
        Self::Brawler,
        Self::HitAndRun,
        Self::LongSight,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Self::Firestorm => "Firestorm",
            Self::Brawler => "Brawler",
            Self::HitAndRun => "Hit and run",
            Self::LongSight => "Long sight",
        }
    }

    pub fn bonus(self) -> &'static str {
        match self {
            Self::Firestorm => "every 3rd kill explodes for 90",
            Self::Brawler => "hit 4 or more: heal 1.5% HP",
            Self::HitAndRun => "damage grows with move speed",
            Self::LongSight => "damage grows with distance",
        }
    }

    pub fn items(self) -> [Item; 4] {
        match self {
            Self::Firestorm => [
                Item::FuelCan,
                Item::WideNozzle,
                Item::LongFuse,
                Item::HollowPoints,
            ],
            Self::Brawler => [
                Item::Whetstone,
                Item::PlateCarrier,
                Item::SpikedGuard,
                Item::TraumaKit,
            ],
            Self::HitAndRun => [
                Item::RunningShoes,
                Item::BatteryPack,
                Item::SalvageMagnet,
                Item::HollowPoints,
            ],
            Self::LongSight => [
                Item::Scope,
                Item::SteelCore,
                Item::WeightedGrip,
                Item::ExtraBarrel,
            ],
        }
    }
}
