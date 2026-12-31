import { MIN } from "./engine";

export function stepInstant(ms: number, minutes: number) {
  return ms + minutes * MIN;
}

// Relative labels keep the historical 365-day decomposition. Itineraries use 24h days.
export function elapsedText(minutes: number, cn: boolean, itinerary = false) {
  const value = Math.abs(minutes),
    totalDays = Math.floor(value / 1440),
    years = itinerary ? 0 : Math.floor(totalDays / 365),
    days = totalDays - years * 365,
    hours = Math.floor(value / 60) % 24,
    mins = value % 60;
  const parts: string[] = [];
  if (years) parts.push(years + (cn ? "年" : "y"));
  if (days)
    parts.push(String(days).padStart(years ? 3 : 1) + (cn ? "天" : "d"));
  if (hours)
    parts.push(String(hours).padStart(totalDays ? 2 : 1) + (cn ? "时" : "h"));
  if (mins || !parts.length || itinerary)
    parts.push(String(mins).padStart(2, "0") + (cn ? "分" : "m"));
  return (
    (itinerary || minutes === 0 ? "" : minutes < 0 ? "−" : "+") +
    parts.join(cn || itinerary ? "" : " ")
  );
}
