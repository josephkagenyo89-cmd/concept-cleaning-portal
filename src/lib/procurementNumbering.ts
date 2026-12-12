import { supabase } from "@/integrations/supabase/client";

export const generateLpoNumber = async (): Promise<string> => {
  const { count, error } = await supabase.from("lpos").select("id", { count: "exact", head: true });
  if (error) throw error;
  return `LPO-${String((count ?? 0) + 1).padStart(3, "0")}`;
};
