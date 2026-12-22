import { useState } from "react";
import { api } from "../../api/client.js";
import { REMIND_HOURS, REMIND_LABELS, settingsError } from "../../domain/account.js";
import { useAsyncAction } from "../../hooks/useAsyncAction.js";
import { useSession } from "../../state/session.jsx";
import { useToast } from "../../state/toasts.jsx";
import { parseDecimal, toDecimalText } from "../../utils/number.js";
import { Field, FormError, TextField } from "../Field.jsx";
import { Section } from "./Section.jsx";

const deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const timeZones = [...new Set([...Intl.supportedValuesOf("timeZone"), deviceTimeZone])];

export function ProfileSection() {
  const { user, updateUser } = useSession();
  const showToast = useToast();
  const [form, setForm] = useState(() => ({
    name: user.name,
    group: user.group,
    dailyHours: toDecimalText(user.dailyHours),
    remindHours: user.remindHours,
    timeZone: user.timeZone,
  }));
  const set = (name) => (value) => setForm((previous) => ({ ...previous, [name]: value }));

  const save = useAsyncAction(async () => {
    const settings = { ...form, dailyHours: parseDecimal(form.dailyHours) };
    const problem = settingsError(settings);
    if (problem) throw new Error(problem);
    updateUser((await api.patch("/account", settings)).user);
    showToast("Настройки сохранены");
  });

  return (
    <Section title="Профиль и учёба" text={user.email}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save.run();
        }}
        noValidate
      >
        <div className="form-grid even">
          <TextField label="Имя" autoComplete="name" value={form.name} onChange={set("name")} maxLength={60} />
          <TextField label="Группа" placeholder="252/2Р" value={form.group} onChange={set("group")} maxLength={30} />
          <TextField
            label="Часов учёбы в день"
            hint="По ним строится план."
            inputMode="decimal"
            autoComplete="off"
            value={form.dailyHours}
            onChange={set("dailyHours")}
          />
          <Field label="Напоминать" hint="И ещё раз, когда пора начинать.">
            {(field) => (
              <select {...field} value={form.remindHours} onChange={(event) => set("remindHours")(Number(event.target.value))}>
                {REMIND_HOURS.map((hours) => (
                  <option key={hours} value={hours}>
                    {REMIND_LABELS[hours]}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <Field
          label="Часовой пояс"
          hint={
            form.timeZone === deviceTimeZone
              ? "Такой же, как на этом устройстве."
              : `На этом устройстве ${deviceTimeZone}. Напоминания приходят по поясу аккаунта.`
          }
        >
          {(field) => (
            <select {...field} value={form.timeZone} onChange={(event) => set("timeZone")(event.target.value)}>
              {!timeZones.includes(form.timeZone) && <option>{form.timeZone}</option>}
              {timeZones.map((zone) => (
                <option key={zone}>{zone}</option>
              ))}
            </select>
          )}
        </Field>
        <FormError>{save.error}</FormError>
        <button type="submit" className="btn btn-primary" disabled={save.isBusy}>
          {save.isBusy ? "Сохраняю…" : "Сохранить"}
        </button>
      </form>
    </Section>
  );
}
