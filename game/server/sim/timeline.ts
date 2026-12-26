// Timed tables are written in full-run seconds. These convert to and from the run being played,
// so a 5 minute test run goes through the same stages three times as fast.
import { FULL_RUN_SECONDS } from '../../shared/data/rules';

export const tableSeconds = (runSeconds: number, time: number) => (time * FULL_RUN_SECONDS) / runSeconds;
export const runTime = (runSeconds: number, seconds: number) => (seconds * runSeconds) / FULL_RUN_SECONDS;
