declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by `requireAuth`. Every data query must be scoped with this id. */
      userId?: string;
    }
  }
}

export {};
