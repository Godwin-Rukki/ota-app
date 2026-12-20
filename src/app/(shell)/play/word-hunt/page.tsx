import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import WordHuntGame from "./game";

export default async function WordHuntPage() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  return <WordHuntGame />;
}
