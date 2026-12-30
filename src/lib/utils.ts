const DEFAULT_JITSI_BASE = (
  import.meta.env.VITE_JITSI_BASE_URL || 'https://meet.ffmuc.net'
).replace(/\/+$/, '');

/**
 * Generates a unique 5-character alphanumeric ID for meeting links
 * Uses uppercase letters and numbers (excluding similar looking characters like 0/O, 1/I)
 */
export function generateMeetingId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 5; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Creates a clean Jitsi meeting link using an anonymous-friendly instance
 * (no deprecated #config.prejoinPageEnabled=false hash flags).
 */
export function createJitsiLink(meetingId: string): string {
  const cleanRoom = String(meetingId || '').trim().replace(/[^a-zA-Z0-9-_]/g, '');
  const roomName = cleanRoom.startsWith('medieasy-') ? cleanRoom : `medieasy-${cleanRoom}`;
  return `${DEFAULT_JITSI_BASE}/${roomName}`;
}

/**
 * Ensures a Jitsi meeting URL is clean and works without moderator-login gates
 * or deprecated hash fragments that cause blank screens.
 */
export function buildDirectJitsiUrl(baseUrl: string): string {
  if (!baseUrl) return '';
  const withoutHash = baseUrl.split('#')[0].trim();
  const legacyMatch = withoutHash.match(/^https?:\/\/meet\.jit\.si\/([a-zA-Z0-9-_]+)$/i);
  if (legacyMatch && !import.meta.env.VITE_JITSI_BASE_URL) {
    return createJitsiLink(legacyMatch[1]);
  }
  return withoutHash;
}

/**
 * Formats a date string to a readable format
 */
export function formatDate(date: string | Date): string {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

/**
 * Formats time from a date string
 */
export function formatTime(date: string | Date): string {
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit'
  });
}
