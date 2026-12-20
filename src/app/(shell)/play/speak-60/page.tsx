import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Speak60Game from "./game";

export default async function Speak60Page() {
  const sb = await createClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  return <Speak60Game />;
}
