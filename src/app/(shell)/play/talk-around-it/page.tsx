import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import TalkAroundItGame from "./game";

export default async function TalkAroundItPage() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  return <TalkAroundItGame />;
}
