import { STATUS_LABELS } from "../domain/planner.js";

export function StatusOptions() {
  return Object.entries(STATUS_LABELS).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
}
