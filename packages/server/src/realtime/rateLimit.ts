/** Simple token bucket used to rate-limit socket events per connection. */
export class TokenBucket {
  private tokens: number;
  private last = Date.now();
  constructor(
    private capacity: number,
    private refillPerSecond: number,
  ) {
    this.tokens = capacity;
  }
  take(n = 1): boolean {
    const now = Date.now();
    this.tokens = Math.min(this.capacity, this.tokens + ((now - this.last) / 1000) * this.refillPerSecond);
    this.last = now;
    if (this.tokens < n) return false;
    this.tokens -= n;
    return true;
  }
}

export const RATE_LIMITS: Record<string, [capacity: number, perSecond: number]> = {
  default: [20, 10],
  'game:action': [10, 5],
  'game:chat': [5, 1],
  'room:create': [3, 0.2],
  'room:join': [6, 1],
  'room:quick-play': [3, 0.5],
  'room:invite': [5, 0.5],
};
