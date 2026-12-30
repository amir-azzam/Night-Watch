import { DIFFICULTY, type Difficulty } from '../shared/data/rules';

export const DIFFICULTY_LABEL: Record<Difficulty, string> = { story: 'Story', hard: 'Hard', extreme: 'Extreme' };

export const difficultySummary = (id: Difficulty) => `${DIFFICULTY[id].hp}x HP · ${DIFFICULTY[id].gold}x gold`;

export const difficultyBadge = (id: Difficulty) => (id === 'story' ? null : DIFFICULTY_LABEL[id]);
