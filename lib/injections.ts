/**
 * Message injection system for automatic reminders based on conditions
 */

/**
 * Check if a reminder should be injected based on time since last message
 */
export function shouldInjectReminder(
  lastMessageTime: Date,
  reminderThresholdMinutes: number | null | undefined
): boolean {
  if (reminderThresholdMinutes === null || reminderThresholdMinutes === undefined || reminderThresholdMinutes <= 0) {
    return false;
  }

  const thresholdMs = reminderThresholdMinutes * 60 * 1000;
  const timeSince = Date.now() - lastMessageTime.getTime();

  return timeSince > thresholdMs;
}

/**
 * Generate reminder message content with human-readable time formatting
 */
export function generateReminderMessage(
  lastMessageTime: Date,
  customTemplate?: string | null
): string {
  const now = new Date();
  const timePassed = formatTimePassed(now.getTime() - lastMessageTime.getTime());
  const nowStr = now.toLocaleString();

  const template = customTemplate ||
    "It is now {now}. {timePassed} have passed since your last message. " +
    "Review the conversation history and consider if you should respond differently due to the time passed.";

  return template
    .replace('{now}', nowStr)
    .replace('{timePassed}', timePassed);
}

/**
 * Format milliseconds to human-readable string (minutes/hours/days)
 */
function formatTimePassed(ms: number): string {
  const minutes = Math.floor(ms / 60000);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) {
    return `${days} day${days > 1 ? 's' : ''}`;
  }
  if (hours > 0) {
    return `${hours} hour${hours > 1 ? 's' : ''}`;
  }
  return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
}
