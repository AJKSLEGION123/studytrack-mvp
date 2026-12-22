import { useEffect } from "react";

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} — StudyTrack` : "StudyTrack — планировщик учебных дедлайнов";
  }, [title]);
}
