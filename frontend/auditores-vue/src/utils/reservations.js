import { CONFIG } from "../stores/app.js";

export function localDay(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatDate(value, options) {
  return value
    ? new Date(`${value}T12:00:00`).toLocaleDateString(
        undefined,
        options || { year: "numeric", month: "short", day: "numeric" },
      )
    : "";
}

export function formatTime(value) {
  const [hours, minutes] = value.split(":").map(Number);
  const date = new Date();
  date.setHours(hours, minutes, 0, 0);
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export function reservationHasEnded(reservation) {
  const end = new Date(`${reservation.date}T${reservation.endTime}:00`);
  return end.getTime() <= Date.now();
}

export function isQueueReservation(reservation) {
  const today = localDay(new Date());
  if (reservation.status === "Pending") return reservation.date >= today;
  if (reservation.status === "Approved")
    return (
      reservation.date > today ||
      (reservation.date === today && !reservationHasEnded(reservation))
    );
  return false;
}

export function reservationDuration(reservation) {
  const [startHour, startMinute] = reservation.startTime.split(":").map(Number);
  const [endHour, endMinute] = reservation.endTime.split(":").map(Number);
  return Math.max(
    0,
    Math.round(
      (endHour * 60 + endMinute - (startHour * 60 + startMinute)) / 60,
    ),
  );
}

export function cancellationWarnings() {
  return [
    `Cancellation is available for ${CONFIG.CANCEL_WINDOW_MINUTES} minutes after you submit your request.`,
    ...CONFIG.CANCELLATION_WARNINGS.map((warning) =>
      warning.replace("{BAN_LENGTH_MONTHS}", CONFIG.BAN_LENGTH_MONTHS),
    ),
  ];
}
