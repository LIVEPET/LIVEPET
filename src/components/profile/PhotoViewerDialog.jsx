import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const ARRASTO_MINIMO = 50; // px para o gesto do dedo contar como "passar a foto"

// Foto em tela cheia: passa com o dedo, com as setas ou com o teclado. Apagar pede confirmação.
const PhotoViewerDialog = ({ photos, index, removing, onChange, onRemove, onClose }) => {
  const [confirmando, setConfirmando] = useState(false);
  const inicio = useRef(null);
  const foto = index === null ? null : photos[index];
  const total = photos.length;

  const passar = (passo) => {
    setConfirmando(false);
    onChange((index + passo + total) % total);
  };

  const fechar = () => {
    setConfirmando(false);
    onClose();
  };

  const tecla = (e) => {
    if (total < 2) return;
    if (e.key === "ArrowLeft") passar(-1);
    if (e.key === "ArrowRight") passar(1);
  };

  const soltar = (e) => {
    if (inicio.current === null || total < 2) return;
    const distancia = e.changedTouches[0].clientX - inicio.current;
    inicio.current = null;
    if (Math.abs(distancia) >= ARRASTO_MINIMO) passar(distancia < 0 ? 1 : -1);
  };

  const apagar = async () => {
    if (await onRemove(foto.id)) setConfirmando(false);
  };

  const seta =
    "absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full superficie-clara bg-white/90 text-foreground shadow-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <Dialog open={Boolean(foto)} onOpenChange={(aberto) => !aberto && !removing && fechar()}>
      {foto && (
        <DialogContent
          onKeyDown={tecla}
          className="flex h-[100dvh] max-w-none flex-col gap-3 border-0 bg-black p-3 text-white sm:h-[92vh] sm:max-w-4xl sm:rounded-3xl sm:p-5 [&>button]:right-4 [&>button]:top-4 [&>button]:flex [&>button]:h-11 [&>button]:w-11 [&>button]:items-center [&>button]:justify-center [&>button]:rounded-full [&>button]:bg-white/15 [&>button]:opacity-100 [&>button>svg]:h-5 [&>button>svg]:w-5"
        >
          <div className="flex h-11 items-center pr-14">
            <DialogTitle className="font-display text-lg font-bold">
              Foto {index + 1} de {total}
            </DialogTitle>
            <DialogDescription className="sr-only">
              Use as setas ou passe o dedo para ver as outras fotos.
            </DialogDescription>
          </div>

          <div
            className="relative min-h-0 flex-1 touch-pan-y"
            onTouchStart={(e) => (inicio.current = e.touches[0].clientX)}
            onTouchEnd={soltar}
            data-testid="foto-em-tela-cheia"
          >
            <img src={foto.foto} alt={`Foto ${index + 1} do álbum`} className="h-full w-full object-contain" />
            {total > 1 && (
              <>
                <button type="button" onClick={() => passar(-1)} aria-label="Foto anterior" className={`${seta} left-1`}>
                  <ChevronLeft className="h-6 w-6" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => passar(1)} aria-label="Próxima foto" className={`${seta} right-1`}>
                  <ChevronRight className="h-6 w-6" aria-hidden="true" />
                </button>
              </>
            )}
          </div>

          {confirmando ? (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <p className="w-full text-center text-base sm:w-auto">Apagar esta foto?</p>
              <Button type="button" variant="ghost" onClick={() => setConfirmando(false)} disabled={removing} className="h-11 rounded-full px-6 text-base text-white hover:bg-white/15 hover:text-white">
                Cancelar
              </Button>
              <Button type="button" variant="destructive" onClick={apagar} disabled={removing} className="h-11 rounded-full px-6 text-base font-bold">
                {removing && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Sim, apagar
              </Button>
            </div>
          ) : (
            <div className="flex justify-center">
              <Button type="button" variant="ghost" onClick={() => setConfirmando(true)} className="h-11 rounded-full px-6 text-base text-white hover:bg-white/15 hover:text-white">
                <Trash2 className="mr-2 h-4 w-4" aria-hidden="true" />
                Apagar foto
              </Button>
            </div>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
};

export default PhotoViewerDialog;
