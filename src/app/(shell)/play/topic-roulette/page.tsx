import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import TopicRouletteGame from "./game";

export default async function TopicRoulettePage() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  return <TopicRouletteGame />;
}
