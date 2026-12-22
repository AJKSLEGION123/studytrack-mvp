import { formatHours } from "../domain/dates.js";

const STEP = 0.5;
const MIN = 0.5;
const MAX = 16;

export function HoursStepper({ label, value, onChange, disabled }) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label="Меньше на полчаса" disabled={disabled || value <= MIN} onClick={() => onChange(value - STEP)}>
        −
      </button>
      <output>{formatHours(value)}</output>
      <button type="button" aria-label="Больше на полчаса" disabled={disabled || value >= MAX} onClick={() => onChange(value + STEP)}>
        +
      </button>
    </div>
  );
}
