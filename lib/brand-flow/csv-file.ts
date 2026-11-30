/** drop 으로 받은 파일이 CSV 인지 — 확장자 .csv 이거나 MIME 이 text/csv */
export function isCsvFile(file: { name: string; type: string }): boolean {
  return file.name.toLowerCase().endsWith(".csv") || file.type === "text/csv";
}
