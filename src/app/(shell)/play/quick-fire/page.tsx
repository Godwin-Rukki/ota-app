import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import QuickFireGame from "./game";

export default async function QuickFirePage() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  return <QuickFireGame />;
}
