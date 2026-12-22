import { useRef, useState } from "react";
import { plural, toDateKey } from "../../domain/dates.js";
import { buildCalendarFile } from "../../domain/ics.js";
import { isDone } from "../../domain/planner.js";
import { CSV_TEMPLATE, decodeText, exportToJson, parseImport, tasksToCsv } from "../../domain/transfer.js";
import { useDialogs } from "../../state/dialogs.jsx";
import { usePlanner } from "../../state/planner.jsx";
import { useToast } from "../../state/toasts.jsx";
import { downloadFile } from "../../utils/clipboard.js";
import { createId } from "../../utils/createId.js";
import { Dialog } from "../Dialog.jsx";
import { FormError } from "../Field.jsx";
import { Section } from "./Section.jsx";

const MAX_FILE_BYTES = 2_000_000;
const PROBLEMS_SHOWN = 8;
const tasksText = (count) => plural(count, "задание", "задания", "заданий");

function ImportDialog({ tasks, problems, onImport, onClose }) {
  return (
    <Dialog title="Загрузить задания" onClose={onClose}>
      <p>{tasks.length ? `Готово к загрузке: ${tasksText(tasks.length)}.` : "В файле нет заданий, которые можно загрузить."}</p>
      {problems.length > 0 && (
        <div className="notice notice-warning">
          <strong>Не прошли проверку: {problems.length}</strong>
          <ul>
            {problems.slice(0, PROBLEMS_SHOWN).map(({ row, title, problem }) => (
              <li key={row}>
                Строка {row}
                {title && ` («${title}»)`}: {problem}
              </li>
            ))}
          </ul>
          {problems.length > PROBLEMS_SHOWN && <p>И ещё {problems.length - PROBLEMS_SHOWN}.</p>}
        </div>
      )}
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          {tasks.length ? "Отмена" : "Закрыть"}
        </button>
        {tasks.length > 0 && (
          <button type="button" className="btn btn-primary" onClick={onImport}>
            Загрузить {tasksText(tasks.length)}
          </button>
        )}
      </div>
    </Dialog>
  );
}

function ImportBlock() {
  const { importData } = usePlanner();
  const showToast = useToast();
  const fileInput = useRef(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  async function handleFile(event) {
    const [file] = event.target.files;
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError("Файл больше 2 МБ. Загрузите его частями.");
      return;
    }
    const parsed = parseImport(decodeText(await file.arrayBuffer()), file.name, createId);
    setError(parsed.error);
    if (!parsed.error) setResult(parsed);
  }

  return (
    <div className="setting-stack">
      <strong>Загрузить из файла</strong>
      <p className="muted small">
        CSV из Excel или Google Таблиц либо JSON из StudyTrack. В CSV нужны столбцы «Название» и «Дедлайн», остальные по желанию.
      </p>
      <FormError>{error}</FormError>
      <div className="button-row">
        <button type="button" className="btn btn-primary" onClick={() => fileInput.current.click()}>
          Выбрать файл
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => downloadFile("studytrack-obrazec.csv", CSV_TEMPLATE, "text/csv")}>
          Скачать образец CSV
        </button>
        <input ref={fileInput} type="file" accept=".csv,.json,text/csv,application/json" hidden aria-label="Файл с заданиями" onChange={handleFile} />
      </div>
      {result && (
        <ImportDialog
          tasks={result.tasks}
          problems={result.problems}
          onClose={() => setResult(null)}
          onImport={() => {
            importData(result);
            setResult(null);
            showToast(`Загружено: ${tasksText(result.tasks.length)}`);
          }}
        />
      )}
    </div>
  );
}

function ExportBlock() {
  const { tasks, subjects, settings } = usePlanner();
  const save = (extension, content, type) => downloadFile(`studytrack-${toDateKey(new Date())}.${extension}`, content, type);

  const formats = [
    { label: "CSV", run: () => save("csv", tasksToCsv(tasks), "text/csv") },
    { label: "JSON", run: () => save("json", exportToJson(tasks, subjects), "application/json") },
    {
      label: "ICS",
      run() {
        const active = tasks.filter((task) => !isDone(task)).map((task) => ({ ...task, deadlineAt: new Date(task.deadline) }));
        save("ics", buildCalendarFile(active, settings), "text/calendar");
      },
    },
  ];

  return (
    <div className="setting-stack">
      <strong>Скачать</strong>
      <p className="muted small">CSV откроется в Excel, JSON подходит для резервной копии, ICS добавляет сроки в любой календарь.</p>
      <div className="button-row">
        {formats.map(({ label, run }) => (
          <button key={label} type="button" className="btn btn-secondary" disabled={!tasks.length} onClick={run}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function ClearBlock() {
  const { tasks, clearAll } = usePlanner();
  const { confirm } = useDialogs();
  const showToast = useToast();

  async function handleClear() {
    const isConfirmed = await confirm({
      title: "Удалить все задания и предметы?",
      text: `Будет удалено: ${tasksText(tasks.length)}. Ссылки на предметы перестанут работать. Чтобы оставить копию, сначала скачайте JSON.`,
      confirmLabel: "Удалить всё",
    });
    if (isConfirmed) showToast("Задания и предметы удалены", { label: "Вернуть", run: clearAll() });
  }

  return (
    <div>
      <button type="button" className="btn btn-secondary btn-danger-text" disabled={!tasks.length} onClick={handleClear}>
        Удалить все задания
      </button>
    </div>
  );
}

export function DataSection() {
  return (
    <Section id="data" title="Данные" text="Перенесите задания из таблицы или заберите их с собой.">
      <ImportBlock />
      <ExportBlock />
      <ClearBlock />
    </Section>
  );
}
