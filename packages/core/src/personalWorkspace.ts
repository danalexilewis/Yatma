/** A deployment secret contains independent access and model-encryption keys. */
export function parseWorkspaceSetup(value: string) {
  const match = /^yatma1\.(user_[A-Za-z0-9_-]+)\.([a-f0-9]{64})\.([a-f0-9]{64})$/.exec(
    value.trim(),
  );
  if (!match) return null;
  return { owner: match[1]!, access: match[2]!, encryption: match[3]! };
}

/** Domain separation prevents a public server challenge from minting a client token. */
export function workspaceProofInput(role: "server" | "client", origin: string, challenge: string) {
  return new TextEncoder().encode(`yatma-personal-v1\n${role}\n${origin}\n${challenge}`);
}
