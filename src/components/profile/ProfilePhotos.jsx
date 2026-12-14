import { useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import PhotoViewerDialog from "./PhotoViewerDialog";
import { LIMITE_FOTOS } from "./useAlbum";

// Álbum do tutor: todas as fotos à vista; tocar em uma abre em tela cheia.
const ProfilePhotos = ({ album }) => {
  const { photos, status, adding, removing, reload, add, remove } = album;
  const [aberta, setAberta] = useState(null); // posição da foto em tela cheia
  const inputRef = useRef(null);

  const escolher = (e) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ""; // permite escolher o mesmo arquivo de novo
    add(files);
  };

  const apagar = async (id) => {
    if (!(await remove(id))) return false;
    // Apagou a última da fila: volta uma; álbum vazio fecha a tela cheia.
    const restam = photos.length - 1;
    setAberta((i) => (restam === 0 || i === null ? null : Math.min(i, restam - 1)));
    return true;
  };

  return (
    <section aria-labelledby="minhas-fotos">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="minhas-fotos" className="scroll-mt-24 font-display text-2xl font-extrabold text-foreground sm:text-3xl">
          Minhas <span className="text-primary">fotos</span>
        </h2>
        {status === "ok" && (
          <p className="text-sm text-muted-foreground">
            {photos.length} de {LIMITE_FOTOS}
          </p>
        )}
      </div>

      {status === "error" ? (
        <div role="alert" className="mt-3 flex flex-col items-start gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-base text-foreground">Não foi possível carregar suas fotos.</p>
          <Button type="button" variant="outline" onClick={reload} className="h-11 rounded-full px-6 font-bold">
            Carregar fotos de novo
          </Button>
        </div>
      ) : (
        <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6 sm:gap-3">
          {status === "loading" &&
            [0, 1, 2].map((i) => (
              <li key={i} aria-hidden="true">
                <Skeleton className="aspect-square w-full rounded-2xl" />
              </li>
            ))}
          {photos.map((foto, i) => (
            <li key={foto.id}>
              <button
                type="button"
                onClick={() => setAberta(i)}
                aria-label={`Abrir foto ${i + 1} de ${photos.length}`}
                className="block w-full overflow-hidden rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <img src={foto.foto} alt="" className="aspect-square w-full object-cover" />
              </button>
            </li>
          ))}
          {status === "ok" && photos.length < LIMITE_FOTOS && (
            <li>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={adding}
                aria-label="Adicionar fotos ao álbum"
                className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-primary/40 bg-card text-sm font-bold text-primary hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-70"
              >
                {adding ? (
                  <>
                    <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                    Salvando...
                  </>
                ) : (
                  <>
                    <Camera className="h-6 w-6" aria-hidden="true" />
                    Adicionar
                  </>
                )}
              </button>
            </li>
          )}
        </ul>
      )}
      <input type="file" ref={inputRef} accept="image/*" multiple className="hidden" onChange={escolher} data-testid="foto-album-input" />

      {status === "ok" && photos.length === 0 && (
        <p className="mt-2 text-base text-muted-foreground">
          Coloque fotos suas com os seus pets. Só você vê este álbum.
        </p>
      )}

      <PhotoViewerDialog
        photos={photos}
        index={aberta}
        removing={removing}
        onChange={setAberta}
        onRemove={apagar}
        onClose={() => setAberta(null)}
      />
    </section>
  );
};

export default ProfilePhotos;
