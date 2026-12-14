// Used both for Deskfolk's isolated project branches and the optional local Git hooks.
export function privatePath(path) {
  return /(?:^|\/)(?:\.deskfolk[^/]*|\.codex|\.agents|\.ssh|\.aws|\.env(?:\..*)?|\.npmrc|\.netrc|\.pypirc|credentials(?:\..*)?|secrets?(?:\..*)?|id_rsa|id_ed25519|office(?:-[^/]*)?\.json(?:\.[^/]*)?|deskfolk-[^/]*\.md)(?:$|\/)|\.(?:pem|pfx|p12|key|keystore|jks)$/i.test(
    path,
  );
}

export function privateRecord(body) {
  const text = body.trimStart();
  if (/^(?:# Deskfolk team report\b|<!-- Deskfolk private export -->)/i.test(text)) return true;
  if (!text.startsWith('{')) return false;
  try {
    const record = JSON.parse(text);
    return (
      Array.isArray(record.people) &&
      Array.isArray(record.jobs) &&
      ('nextLook' in record ||
        'breaks' in record ||
        record.people.some((p) => Array.isArray(p?.messages)))
    );
  } catch {
    return false;
  }
}
