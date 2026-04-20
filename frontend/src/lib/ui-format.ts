export function formatDurationLabel(seconds: number | null | undefined): string {
  if (seconds == null) return "未计算";
  const rounded = Math.round(seconds);
  const hours = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;

  if (hours > 0) {
    return `${hours}小时 ${mins.toString().padStart(2, "0")}分`;
  }
  if (mins > 0) {
    return `${mins}分 ${secs.toString().padStart(2, "0")}秒`;
  }
  return `${secs}秒`;
}

export function formatUsdLabel(value: number | null | undefined): string {
  if (value == null) return "未计算";
  return `US$${value.toFixed(2)}`;
}
