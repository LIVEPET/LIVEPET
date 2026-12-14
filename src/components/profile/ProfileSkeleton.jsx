import { Skeleton } from "@/components/ui/skeleton";

// Esqueleto com o formato da tela de perfil, mostrado enquanto os dados carregam.
const ProfileSkeleton = () => (
  <div className="min-h-screen bg-background pb-20" role="status" aria-busy="true">
    <span className="sr-only">Carregando seu perfil...</span>
    <div aria-hidden="true">
      <div className="container max-w-5xl px-4 pt-3 sm:px-8 sm:pt-8">
        <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-card">
          <Skeleton className="h-24 rounded-none sm:h-40" />
          <div className="flex flex-col items-center gap-3 px-4 pb-4 sm:flex-row sm:items-start sm:gap-5 sm:px-8 sm:pb-6">
            <Skeleton className="-mt-12 h-24 w-24 shrink-0 rounded-full border-4 border-card sm:-mt-16 sm:h-36 sm:w-36" />
            <div className="flex w-full flex-1 flex-col items-center gap-2 sm:items-start sm:pt-4">
              <Skeleton className="h-8 w-52" />
              <Skeleton className="h-5 w-64" />
            </div>
          </div>
          <Skeleton className="h-16 rounded-none" />
        </div>
      </div>

      <div className="container mt-5 grid max-w-5xl grid-cols-3 gap-2 px-4 sm:grid-cols-6 sm:gap-3 sm:px-8">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="aspect-square rounded-2xl" />
        ))}
      </div>

      <div className="container grid max-w-5xl gap-6 px-4 pt-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-3">
          <Skeleton className="h-8 w-40" />
          <Skeleton className="h-44 rounded-2xl" />
        </div>
        <Skeleton className="h-64 rounded-3xl" />
      </div>
    </div>
  </div>
);

export default ProfileSkeleton;
