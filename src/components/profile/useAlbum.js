import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { photosService } from "@/services/api";
import { preparePhoto } from "./profilePhoto";

export const LIMITE_FOTOS = 6;
const LADO_DA_FOTO = 1080; // grande o bastante para a tela cheia

// Álbum do tutor: carrega separado do resto, para uma falha aqui não derrubar o perfil.
const useAlbum = () => {
  const [photos, setPhotos] = useState([]);
  const [status, setStatus] = useState("loading");
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(false);
  const isMountedRef = useRef(true);

  const reload = useCallback(async () => {
    setStatus("loading");
    try {
      const lista = await photosService.list();
      if (!isMountedRef.current) return;
      setPhotos(Array.isArray(lista) ? lista : []);
      setStatus(Array.isArray(lista) ? "ok" : "error");
    } catch (err) {
      console.error("Erro ao carregar o álbum:", err);
      if (isMountedRef.current) setStatus("error");
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    reload();
    return () => {
      isMountedRef.current = false;
    };
  }, [reload]);

  // Envia uma de cada vez: se uma falhar, as que já entraram continuam no álbum.
  const add = async (files) => {
    const vagas = LIMITE_FOTOS - photos.length;
    if (!files.length) return;
    if (files.length > vagas) {
      toast.error(`Cabem só mais ${vagas} no álbum.`, {
        description: vagas === 1 ? "Entrou a primeira que você escolheu." : `Entraram as ${vagas} primeiras.`,
      });
    }

    setAdding(true);
    let salvas = 0;
    try {
      for (const file of files.slice(0, vagas)) {
        const foto = await preparePhoto(file, LADO_DA_FOTO);
        if (!foto) continue;
        const nova = await photosService.add(foto);
        if (!isMountedRef.current) return;
        setPhotos((atuais) => [...atuais, nova]);
        salvas += 1;
      }
      if (salvas) toast.success(salvas === 1 ? "Foto adicionada!" : `${salvas} fotos adicionadas!`);
    } catch (err) {
      console.error("Erro ao salvar no álbum:", err);
      toast.error("Não foi possível salvar a foto.", { description: "Tente de novo em instantes." });
    } finally {
      if (isMountedRef.current) setAdding(false);
    }
  };

  const remove = async (id) => {
    setRemoving(true);
    try {
      await photosService.remove(id);
      if (!isMountedRef.current) return false;
      setPhotos((atuais) => atuais.filter((foto) => foto.id !== id));
      toast.success("Foto apagada.");
      return true;
    } catch (err) {
      console.error("Erro ao apagar a foto:", err);
      toast.error("Não foi possível apagar a foto.", { description: "Tente de novo em instantes." });
      return false;
    } finally {
      if (isMountedRef.current) setRemoving(false);
    }
  };

  return { photos, status, adding, removing, reload, add, remove };
};

export default useAlbum;
