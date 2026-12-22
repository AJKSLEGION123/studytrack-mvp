import { createDemoSubjects, createDemoTasks, isDemoSubject, isDemoTask } from "../data/demoTasks.js";
import { TASK_STATUS } from "../domain/planner.js";
import { changeStatus } from "../domain/repeat.js";
import { findSubject, missingSubjects, subjectKey } from "../domain/subjects.js";
import { findSubjectError, LIMITS, normalizeSubject, toStoredTask } from "../domain/validation.js";
import { createId as createRandomId } from "../utils/createId.js";

const entry = (record) => [record.id, record];
const removal = (record) => [record.id, null];

/** Действия пользователя. Каждое превращается в одно атомарное изменение хранилища. */
export function createPlannerActions(store, { createId = createRandomId, now = () => new Date() } = {}) {
  const findTask = (id) => store.getState().tasks.find((task) => task.id === id);

  /** Сохраняет задания. Новые предметы заводятся сами, а «ai core» становится «AI Core», если такой уже есть. */
  function saveTasks(tasks, newSubjects = []) {
    const known = [...store.getState().subjects, ...newSubjects];
    const added = [...newSubjects, ...missingSubjects(tasks, known, createId)];
    const all = [...store.getState().subjects, ...added];
    store.apply({
      tasks: tasks.map((task) => entry({ ...task, subject: findSubject(all, task.subject).name })),
      subjects: added.map(entry),
    });
  }

  /** Возвращает false, если задания уже нет: его могли удалить в соседней вкладке или на другом устройстве. */
  function updateTask(id, patch) {
    const task = findTask(id);
    if (!task) return false;
    saveTasks([toStoredTask({ ...task, ...patch })]);
    return true;
  }

  return {
    updateTask,

    createTask(payload) {
      const task = toStoredTask({ ...payload, id: createId(), status: TASK_STATUS.TODO });
      saveTasks([task]);
      return task;
    },

    /** Возвращает следующее задание серии (или null) и функцию отмены. */
    setStatus(id, status) {
      const previous = findTask(id);
      if (!previous) return { next: null, undo() {} };
      const { task, next } = changeStatus(previous, status, createId, now());
      saveTasks(next ? [task, next] : [task]);
      const untouchedNext = next && JSON.stringify(findTask(next.id));

      /** Отменяет только статус: время и оценка, записанные после него, остаются. */
      function undo() {
        // Следующее задание уже правили или сдали: повтор остаётся у него, иначе серий стало бы две.
        const canReturnSeries = next && JSON.stringify(findTask(next.id)) === untouchedNext;
        updateTask(id, {
          status: previous.status,
          completedAt: previous.completedAt,
          ...(canReturnSeries && { repeat: previous.repeat }),
        });
        if (canReturnSeries) store.apply({ tasks: [removal(next)] });
      }
      return { next, undo };
    },

    /** Записывает время. Если к заданию ещё не приступали, оно переходит в работу. */
    logTime(id, minutes) {
      const task = findTask(id);
      if (!task) return;
      updateTask(id, {
        spentMinutes: Math.min(Math.max(task.spentMinutes + minutes, 0), LIMITS.spentMinutes),
        status: task.status === TASK_STATUS.TODO ? TASK_STATUS.IN_PROGRESS : task.status,
      });
    },

    toggleStep(id, stepId) {
      const steps = findTask(id)?.steps ?? [];
      updateTask(id, { steps: steps.map((step) => (step.id === stepId ? { ...step, done: !step.done } : step)) });
    },

    /** Удаляет задание и возвращает функцию отмены. */
    deleteTask(id) {
      const task = findTask(id);
      if (!task) return () => {};
      store.apply({ tasks: [removal(task)] });
      return () => saveTasks([task]);
    },

    /** Переименование предмета переносит и его задания: они хранят название, а не id. */
    saveSubject(input) {
      const subject = normalizeSubject({ ...input, id: input.id ?? createId() });
      const previous = store.getState().subjects.find((item) => item.id === subject.id);
      const isRenamed = previous && previous.name !== subject.name;
      const own = isRenamed
        ? store.getState().tasks.filter((task) => subjectKey(task.subject) === subjectKey(previous.name))
        : [];
      store.apply({
        subjects: [entry(subject)],
        tasks: own.map((task) => entry({ ...task, subject: subject.name })),
      });
      return subject;
    },

    deleteSubject(id) {
      const subject = store.getState().subjects.find((item) => item.id === id);
      store.apply({ subjects: [removal(subject)] });
      return () => store.apply({ subjects: [entry(subject)] });
    },

    /** Добавляет готовые задания: из файла, по ссылке одногруппника или из режима без аккаунта. */
    importData({ tasks, subjects = [] }) {
      const fresh = subjects
        .map((subject) => normalizeSubject({ ...subject, id: createId() }))
        .filter((subject) => !findSubjectError(subject) && !findSubject(store.getState().subjects, subject.name))
        .filter((subject, index, list) => findSubject(list, subject.name) === list[index]);
      saveTasks(tasks, fresh);
    },

    clearAll() {
      const { tasks, subjects } = store.getState();
      store.apply({ tasks: tasks.map(removal), subjects: subjects.map(removal) });
      return () => store.apply({ tasks: tasks.map(entry), subjects: subjects.map(entry) });
    },

    /** Убирает примеры и их предметы, если в них нет своих заданий. */
    clearDemo() {
      const { tasks, subjects } = store.getState();
      const own = tasks.filter((task) => !isDemoTask(task));
      const demoTasks = tasks.filter(isDemoTask);
      const demoSubjects = subjects.filter((subject) => isDemoSubject(subject) && !own.some((task) => task.subject === subject.name));
      store.apply({ tasks: demoTasks.map(removal), subjects: demoSubjects.map(removal) });
      return () => store.apply({ tasks: demoTasks.map(entry), subjects: demoSubjects.map(entry) });
    },

    loadDemo() {
      const known = store.getState().subjects;
      saveTasks(createDemoTasks(now()), createDemoSubjects().filter((subject) => !findSubject(known, subject.name)));
    },
  };
}
