/**
 * Who manages something staff create on someone's behalf (an agency, a sales
 * partner): an existing account by id, or a person by phone or email — the API
 * finds their account or creates one. Mirrors `ManagedAccountDto`.
 */
export type ManagerPayload =
  | { userId: number }
  | {
      phone?: string;
      email?: string;
      firstName?: string;
      lastName?: string;
    };

/** One row of the account picker — a slice of `GET /users`. */
export interface ManagerCandidate {
  id: number;
  name?: string;
  phone?: string;
  email?: string;
  agencyMemberships: { agencyId: number; agencyName: string }[];
}

export interface ManagerCandidatesResponse {
  items: ManagerCandidate[];
}

/** A manager's account as the edit form reads it. Mirrors `ManagedAccountResponse`. */
export interface ManagerAccount {
  id: number;
  firstName?: string | null;
  lastName?: string | null;
  phone?: string | null;
  email?: string | null;
}

/**
 * A correction to a manager's account. Omitted keeps the stored value; an
 * empty string clears it (the API refuses to clear both phone and email).
 */
export interface UpdateManagerPayload {
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
}
