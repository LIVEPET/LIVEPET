import { useCallback, useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { authService, petsService } from "@/services/api";
import ProfileHeader from "@/components/profile/ProfileHeader";
import PhoneAlert from "@/components/profile/PhoneAlert";
import MyPets from "@/components/profile/MyPets";
import ProfilePhotos from "@/components/profile/ProfilePhotos";
import MyData from "@/components/profile/MyData";
import AccountCard from "@/components/profile/AccountCard";
import DeleteAccount from "@/components/profile/DeleteAccount";
import ProfileSkeleton from "@/components/profile/ProfileSkeleton";
import LoadErrorAlert from "@/components/profile/LoadErrorAlert";
import PhotoPreviewDialog from "@/components/profile/PhotoPreviewDialog";
import useAlbum from "@/components/profile/useAlbum";
import { preparePhoto } from "@/components/profile/profilePhoto";

// Quem precisa entrar de novo para excluir a conta volta ao perfil depois de entrar.
const VOLTA_PARA_EXCLUIR = { from: { pathname: "/perfil" }, voltarParaExcluir: true };

// Página /perfil: guarda o estado (tutor e pets) e repassa para os componentes por props.
const Profile = () => {
  const navigate = useNavigate();
  const location = useLocation();
  // Voltou da tela de entrar para excluir a conta: a janela de exclusão abre sozinha, uma vez só.
  const [abrirExclusao, setAbrirExclusao] = useState(() => location.state?.excluirConta === true);
  const [currentUser, setCurrentUser] = useState(null);
  const [pets, setPets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userError, setUserError] = useState(false);
  const [petsError, setPetsError] = useState(false);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [savingPhoto, setSavingPhoto] = useState(false);
  const album = useAlbum();
  const fileInputRef = useRef(null);
  const isMountedRef = useRef(true);

  // Carrega tutor e pets separadamente: a falha de um não esconde a do outro.
  const loadProfile = useCallback(async () => {
    setLoading(true);
    const [userResult, petsResult] = await Promise.allSettled([
      authService.getMe().catch(() => authService.getCurrentUser()),
      petsService.list(),
    ]);
    if (!isMountedRef.current) return;

    const userData = userResult.status === "fulfilled" ? userResult.value : null;
    if (userData) setCurrentUser(userData);
    else console.error("Erro ao carregar dados do tutor:", userResult.reason);
    setUserError(!userData);

    const petsOk = petsResult.status === "fulfilled" && Array.isArray(petsResult.value);
    if (!petsOk) console.error("Erro ao carregar pets do tutor:", petsResult.reason);
    setPets(petsOk ? petsResult.value : []);
    setPetsError(!petsOk);
    setLoading(false);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    loadProfile();
    return () => {
      isMountedRef.current = false;
    };
  }, [loadProfile]);

  // O aviso de "abrir a exclusão" vale uma vez: recarregar a página não abre a janela de novo.
  useEffect(() => {
    if (!location.state?.excluirConta) return;
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: null });
  }, [location, navigate]);

  useEffect(() => {
    if (!loading && abrirExclusao) setAbrirExclusao(false);
  }, [loading, abrirExclusao]);

  // Conta excluída ou sessão encerrada em outra aba: este perfil não vale mais e dá lugar à tela de entrar.
  useEffect(() => {
    const aoMudarEmOutraAba = () => {
      if (!authService.isAuthenticated()) navigate("/login", { replace: true });
    };
    window.addEventListener("storage", aoMudarEmOutraAba);
    return () => window.removeEventListener("storage", aoMudarEmOutraAba);
  }, [navigate]);

  // Abre a janela "Seus dados" (/perfil/editar) por cima do perfil
  const openEdit = (campo = null) => {
    navigate("/perfil/editar", {
      state: { focusField: typeof campo === "string" ? campo : null },
    });
  };

  // Foto escolhida no cabeçalho: primeiro mostra a prévia; só salva em "Salvar foto".
  const handlePhotoPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite escolher o mesmo arquivo de novo depois de cancelar
    const preview = await preparePhoto(file);
    if (preview && isMountedRef.current) setPhotoPreview(preview);
  };

  const confirmPhoto = async () => {
    setSavingPhoto(true);
    try {
      // updateMe também atualiza o usuário guardado, então o avatar do menu do topo muda junto.
      const updated = await authService.updateMe({ foto_url: photoPreview });
      setCurrentUser(updated);
      setPhotoPreview(null);
      toast.success("Foto de perfil atualizada!");
    } catch (err) {
      console.error("Erro ao salvar a foto:", err);
      toast.error("Não foi possível salvar a foto.", { description: "Tente de novo em instantes." });
    } finally {
      setSavingPhoto(false);
    }
  };

  const signOut = () => {
    authService.logout();
    toast.success("Sessão encerrada");
    navigate("/login");
  };

  let content;
  if (loading) {
    content = <ProfileSkeleton />;
  } else if (userError) {
    content = (
      <div className="container max-w-5xl py-16">
        <LoadErrorAlert title="Não foi possível carregar seu perfil" onRetry={loadProfile} />
      </div>
    );
  } else {
    content = (
        <div className="min-h-screen bg-background pb-20">
          <ProfileHeader
            currentUser={currentUser}
            pets={pets}
            fileInputRef={fileInputRef}
            onPhotoChange={handlePhotoPick}
            onEdit={() => openEdit()}
            photoCount={album.status === "ok" ? album.photos.length : null}
          />

          <div className="container mt-5 max-w-5xl space-y-6 px-4 sm:px-8">
            <ProfilePhotos album={album} />
            <PhoneAlert user={currentUser} onAdd={() => openEdit("telefone")} />

            {/* Computador: pets à esquerda, dados e conta à direita. Celular: uma coluna só. */}
            <div className="grid items-start gap-6 pt-2 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <MyPets pets={pets} error={petsError} onRetry={loadProfile} />
              <div className="space-y-5">
                <MyData user={currentUser} onComplete={openEdit} />
                <AccountCard
                  email={currentUser?.email ?? ""}
                  temSenha={currentUser?.tem_senha !== false}
                  onSignOut={signOut}
                />
              </div>
            </div>

            {/* Sozinho no fim da página, longe dos botões do dia a dia. */}
            <div className="pt-10">
              <DeleteAccount
                nome={currentUser?.nome || currentUser?.email}
                onDeleted={() => navigate("/login", { replace: true, state: { contaExcluida: true } })}
                abrirAoChegar={abrirExclusao}
                onEntrarDeNovo={() => {
                  authService.logout();
                  navigate("/login", { state: VOLTA_PARA_EXCLUIR });
                }}
                onSessionEnded={(mensagem, { voltar } = {}) => {
                  // Com `voltar`, a própria tela de entrar mostra o motivo e traz a pessoa de volta.
                  if (voltar) {
                    navigate("/login", { state: VOLTA_PARA_EXCLUIR });
                    return;
                  }
                  toast.error(mensagem);
                  navigate("/login");
                }}
              />
            </div>
          </div>

          <PhotoPreviewDialog
            photo={photoPreview}
            nome={currentUser?.nome}
            saving={savingPhoto}
            onConfirm={confirmPhoto}
            onCancel={() => setPhotoPreview(null)}
          />
        </div>
    );
  }

  // A janela fica sempre no mesmo lugar: não recomeça quando o perfil termina de carregar.
  return (
    <>
      {content}
      <Outlet context={{ onSaved: setCurrentUser }} />
    </>
  );
};

export default Profile;
