/** What a request knows about who is signed in. Never the password hash. */
export interface SignedInUser {
  id: string;
  email: string;
  organizationId: string;
}
