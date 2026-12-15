// =====================================================================================
// Google Cloud Storage authentication — keyless
// =====================================================================================
// The script authenticates as the user who owns the trigger. There is no service account
// and no key: Workload Identity Federation is not available to Apps Script, but the script's
// own OAuth token is sufficient because the upload needs only storage.objects.create.
//
// Requires appsscript.json to declare:
//   "oauthScopes": [
//     "https://www.googleapis.com/auth/devstorage.read_write",
//     "https://www.googleapis.com/auth/script.external_request"
//   ]
//
// The account running the trigger must hold storage.objects.create on the source bucket.
// For the project owner this is inherited from project ownership, so no extra binding is
// needed; a non-owner would need roles/storage.objectCreator.
//
// A time-driven trigger runs as the account that created it, and cannot prompt for consent,
// so authorize interactively once (run verifyKeylessScopes) before relying on the schedule.

/**
 * Returns an OAuth token for the user running the script. No key material involved.
 * @returns {string} access token carrying the devstorage scope
 */
function getStorageAccessToken() {
  return ScriptApp.getOAuthToken();
}

/**
 * Smoke test — run manually from the editor, then read the execution log.
 * Confirms the manifest actually granted the Cloud Storage scope.
 * Bucket IAM is not covered here; that is inherited from project ownership.
 */
function verifyKeylessScopes() {
  const response = UrlFetchApp.fetch(
    `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(getStorageAccessToken())}`,
    { muteHttpExceptions: true }
  );

  if (response.getResponseCode() !== 200) {
    console.log(`tokeninfo failed: HTTP ${response.getResponseCode()} — ${response.getContentText()}`);
    return;
  }

  const body = JSON.parse(response.getContentText());
  const hasScope = (body.scope || '').includes('https://www.googleapis.com/auth/devstorage.read_write');

  console.log('Token identity:', body.email || body.issued_to || '(none reported)');
  console.log('devstorage.read_write granted:', hasScope);

  if (!hasScope) {
    console.log('Add the devstorage.read_write scope to appsscript.json, then re-authorize the script.');
  }
}
