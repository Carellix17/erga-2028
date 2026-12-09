import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

const materials = [
  ["action", "Azioni principali"],
  ["focus", "Focus"],
  ["plan", "Piano"],
  ["study", "Studio"],
  ["core", "Core"],
  ["practice", "Pratica"],
] as const;

export function MateriaGallery() {
  return (
    <section className="space-y-6 py-6" aria-labelledby="materia-gallery-title">
      <h1 id="materia-gallery-title" className="text-3xl font-medium">Materiali Erga</h1>
      <div className="grid gap-3 min-[400px]:grid-cols-2 md:grid-cols-3">
        {materials.map(([material, label]) => (
          <section key={material} className="materia-surface flex min-h-32 items-end p-3" data-material={material}>
            <h2 className="materia-well px-3 py-1.5 text-sm">{label}</h2>
          </section>
        ))}
      </div>
      <div className="materia-well flex flex-wrap items-center gap-3 p-4">
        <Button className="materia-control materia-press" data-emphasis="primary">Azione primaria</Button>
        <Button className="materia-control materia-press" disabled>Indisponibile</Button>
        <label className="grid gap-1">
          <span className="text-sm">Titolo</span>
          <Input className="materia-well" defaultValue="Minilezione" />
        </label>
        <span className="materia-display text-3xl">25:00</span>
        <Skeleton className="h-8 w-24" role="status" aria-busy="true" aria-label="Caricamento" />
        <Dialog>
          <DialogTrigger asChild><Button className="materia-control materia-press">Apri pannello</Button></DialogTrigger>
          <DialogContent data-materia="" className="materia-portal">
            <DialogTitle>Conferma</DialogTitle>
            <DialogDescription>Esempio di pannello in un portal Radix.</DialogDescription>
            <DialogClose asChild><Button className="materia-control materia-press">Chiudi</Button></DialogClose>
          </DialogContent>
        </Dialog>
      </div>
    </section>
  );
}
