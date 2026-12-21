import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "../../lib/supabase/server";
import { listAuthorizedWorkspaces } from "../../lib/auth/list-authorized-workspaces";
import WorkspacePicker from "../../components/workspace-picker";

export default async function SelectWorkspacePage(): Promise<React.ReactElement> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const workspaces = await listAuthorizedWorkspaces(user.id);
  if (workspaces.length === 0) {
    redirect("/account-type");
  }
  if (workspaces.length === 1 && workspaces[0]) {
    redirect(workspaces[0].href);
  }

  return (
    <main className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-10 dark:bg-[#0a1120]">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#0d1526]">
        <h1 className="text-xl font-semibold text-[#010a19] dark:text-white">Choisir un espace</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Votre compte a accès à plusieurs espaces. Sélectionnez celui à ouvrir. Vous pourrez changer d&apos;espace sans vous reconnecter.
        </p>
        <WorkspacePicker workspaces={workspaces} />
      </div>
    </main>
  );
}
