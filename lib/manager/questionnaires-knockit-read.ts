import { supabase } from "./browser-supabase";
import type { QuestionnaireItem } from "./questionnaires-api";

export type KnockitQuestionnaireItem = QuestionnaireItem & {
  site?: string;
  stage?: number | null;
  item_key?: string | null;
  ages?: string | null;
};

type DataClient = Pick<import("./browser-supabase").ManagerClient, "from">;

/** 노크잇 문항을 읽기만 한다. 쓰기 호출은 이 파일에 두지 않는다. */
export async function getKnockitQuestionnaireItems(
  client: DataClient = supabase
): Promise<KnockitQuestionnaireItem[]> {
  const { data, error } = await client
    .from("questionnaire_items")
    .select("*")
    .eq("site", "knockit")
    .order("stage", { ascending: true })
    .order("type", { ascending: true })
    .order("question_number", { ascending: true });

  if (error) {
    throw error;
  }
  return (data || []) as KnockitQuestionnaireItem[];
}
