import { Request, Response, NextFunction } from 'express';

interface RateLimitData {
  count: number;
  resetTime: number;
}

export class InMemoryRateLimiter {
  private tracker = new Map<string, RateLimitData>();
  
  constructor(
    private maxRequests: number = 15,
    private windowMs: number = 15 * 60 * 1000 // 15 minutes
  ) {}

  /**
   * Express middleware handler to check and enforce rate limits.
   */
  public limit = (req: Request, res: Response, next: NextFunction) => {
    // In testing or environments behind proxies, trust headers or fallback to standard ip
    const ip = req.ip || req.headers['x-forwarded-for'] as string || 'anonymous';
    const now = Date.now();

    let clientData = this.tracker.get(ip);

    if (!clientData) {
      // First request from this IP
      clientData = {
        count: 1,
        resetTime: now + this.windowMs,
      };
      this.tracker.set(ip, clientData);
      return next();
    }

    if (now > clientData.resetTime) {
      // Window expired, reset counter
      clientData.count = 1;
      clientData.resetTime = now + this.windowMs;
      return next();
    }

    if (clientData.count >= this.maxRequests) {
      // Limit exceeded
      const remainingSeconds = Math.ceil((clientData.resetTime - now) / 1000);
      return res.status(429).json({
        error: `Rate Limit Exceeded: Too many diagnostics from this IP. Please wait ${remainingSeconds} seconds.`,
      });
    }

    // Increment count and proceed
    clientData.count++;
    return next();
  };

  /**
   * Resets the tracker database. Useful for unit testing.
   */
  public reset(): void {
    this.tracker.clear();
  }
}

export const rateLimiter = new InMemoryRateLimiter();
