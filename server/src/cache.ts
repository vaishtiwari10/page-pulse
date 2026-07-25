interface CacheEntry {
  data: any;
  expiresAt: number;
}

export class AuditCache {
  private cache = new Map<string, CacheEntry>();

  /**
   * Retrieves a cached report if it exists and has not expired.
   */
  public get(url: string): any | null {
    const entry = this.cache.get(url);
    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(url); // Evict expired entry
      return null;
    }

    return entry.data;
  }

  /**
   * Stores a report with a specific Time To Live (TTL) in milliseconds.
   */
  public set(url: string, data: any, ttlMs: number = 300000): void {
    this.cache.set(url, {
      data,
      expiresAt: Date.now() + ttlMs,
    });
  }

  /**
   * Clears all cache entries. Useful for testing.
   */
  public clear(): void {
    this.cache.clear();
  }
}

// Export a singleton instance
export const auditCache = new AuditCache();
