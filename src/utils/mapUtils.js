export const OLD_THRESHOLD = new Date("2020-01-01");

export function getColorByDate(date) {
  return new Date(date) < OLD_THRESHOLD ? "red" : "green";
}

export function getColorByAccuracy(accuracy) {
  return accuracy.toLowerCase() === "high" ? "green" : "red";
}
