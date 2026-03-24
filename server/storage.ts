import type { Lead } from "@shared/schema";

interface CacheEntry {
  data: Lead[];
  timestamp: number;
}

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

class InMemoryCache {
  private leadsCache: CacheEntry | null = null;

  getLeads(): Lead[] | null {
    if (
      this.leadsCache &&
      Date.now() - this.leadsCache.timestamp < CACHE_TTL
    ) {
      return this.leadsCache.data;
    }
    return null;
  }

  setLeads(leads: Lead[]): void {
    this.leadsCache = {
      data: leads,
      timestamp: Date.now(),
    };
  }

  invalidate(): void {
    this.leadsCache = null;
  }
}

export const cache = new InMemoryCache();
