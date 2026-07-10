export enum AgencyStatus {
  /** Registered but not yet verified (license check pending — E4-1). */
  PENDING = 'pending',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
}

/**
 * Where agency content comes from. Channels are provenance, not
 * architecture: every channel feeds the same tour store through the same
 * sink pattern (docs/engine/e1-extraction-engine.md §8).
 */
export enum AgencyChannelType {
  WEBSITE = 'website',
  TELEGRAM = 'telegram',
  INSTAGRAM = 'instagram',
  /** Packages forwarded to the dedicated bot (E1-5). */
  BOT = 'bot',
  /** Entered/edited in the panel form (E1-6). */
  MANUAL = 'manual',
}
