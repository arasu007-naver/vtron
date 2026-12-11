// 설문 이미지(성향 값) 관리. 이미지 하나에 성향 값 하나를 붙인다.
export const STYLE_ID_TRAITS = [
  { value: 'I', label: 'Introverted' },
  { value: 'E', label: 'Expressive' },
  { value: 'C', label: 'Classic' },
  { value: 'T', label: 'Transformative' },
  { value: 'R', label: 'Relaxed' },
  { value: 'S', label: 'Structured' },
  { value: 'M', label: 'Minimal' },
  { value: 'D', label: 'Detailed' },
] as const;

export type StyleIdTrait = typeof STYLE_ID_TRAITS[number]['value'];

export interface StyleIdDecisionImage {
  id: string;
  image_url: string;
  storage_path: string;
  trait: StyleIdTrait;
  created_at: string;
  updated_at: string;
}

export function isStyleIdTrait(v: unknown): v is StyleIdTrait {
  return typeof v === 'string' && STYLE_ID_TRAITS.some((t) => t.value === v);
}
