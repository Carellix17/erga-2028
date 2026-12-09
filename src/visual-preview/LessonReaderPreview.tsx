import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FullscreenLesson } from "@/components/studio/FullscreenLesson";

const lesson = {
  id: "visual-lesson-reader",
  title: "Velocità media e istantanea",
  concept: "La velocità media descrive quanto cambia la posizione in un intervallo di tempo.",
  explanation: JSON.stringify([
    {
      part_title: "Come si misura la velocità",
      content: String.raw`La velocità media è il rapporto tra lo spazio percorso e il tempo impiegato.

$$
v_{\mathrm{media}} = \frac{s_2 - s_1}{t_2 - t_1} = \frac{120\,\mathrm{m}}{10\,\mathrm{s}} = 12\,\mathrm{m}/\mathrm{s}
$$

[FIG:0]

A parità di intervallo, la curva con la pendenza più alta rappresenta una velocità maggiore.`,
    },
  ]),
  example: "Un ciclista percorre 30 km in un'ora: la sua velocità media è 30 km/h.",
  exercises: [{ type: "true_false" as const, statement: "La pendenza della retta in un grafico spazio-tempo rappresenta la velocità.", correct: true }],
};

/** Isolated, deterministic fixture for the lesson reader's responsive layout. */
export function LessonReaderPreview() {
  const [open, setOpen] = useState(true);
  if (!open) return <Button onClick={() => setOpen(true)}>Apri lezione demo</Button>;
  return (
    <FullscreenLesson
      lesson={lesson}
      lessonNumber={2}
      totalLessons={8}
      onClose={() => setOpen(false)}
      onComplete={() => {}}
      isLastLesson={false}
    />
  );
}
