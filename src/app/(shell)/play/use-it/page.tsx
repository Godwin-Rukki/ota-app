import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import UseItGame from "./game";

export default async function UseItPage() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  return <UseItGame />;
}
