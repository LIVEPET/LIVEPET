import { Skeleton } from "@/components/ui/skeleton";

// Esqueleto com o formato da tela de perfil, mostrado enquanto os dados carregam.
const ProfileSkeleton = () => (
  <div className="min-h-screen bg-background pb-20" role="status" aria-busy="true">
    <span className="sr-only">Carregando seu perfil...</span>
    <div aria-hidden="true">
      <div className="gradient-soft">
        <div className="container grid max-w-5xl gap-6 px-4 pb-16 pt-6 sm:px-8 sm:pt-10 lg:grid-cols-[1.05fr_1fr] lg:items-center lg:gap-12">
          <div className="space-y-4">
            <Skeleton className="h-8 w-44 rounded-full" />
            <Skeleton className="h-24 w-full max-w-md" />
            <Skeleton className="h-14 w-56 rounded-full" />
          </div>
          <Skeleton className="aspect-[6/5] w-full rounded-3xl" />
        </div>
      </div>

      <div className="container grid max-w-5xl gap-6 px-4 pt-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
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
