import motionChart from "../motion-chart.png";

export interface LessonFigure {
  id: string;
  page: number;
  bbox: { x: number; y: number; width: number; height: number };
  url: string;
  description: string;
}

export function prefetchLessonFigures() {}

const readerFigures: LessonFigure[] = [{
  id: "visual-motion-chart",
  page: 1,
  bbox: { x: 0, y: 0, width: 100, height: 100 },
  url: motionChart,
  description: "Grafico posizione-tempo con moto uniforme e accelerato",
}];

export function useLessonFigures(id: string) {
  return { figures: id === "visual-lesson-reader" ? readerFigures : [], loading: false, error: null };
}
