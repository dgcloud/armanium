/** The message centre keeps at most this many messages. */
export const MAX_MESSAGES = 10;

/** A notice that left the screen joins the message centre: newest (highest id) first, the oldest dropped past the cap. */
export function keepMessages<T extends { id: number }>(messages: T[], added: T[]): T[] {
  return [...added, ...messages.filter((m) => !added.some((a) => a.id === m.id))].sort((a, b) => b.id - a.id).slice(0, MAX_MESSAGES);
}
