const getStorageService = () => {
  const props = PropertiesService.getScriptProperties();
  const clientEmail = props.getProperty('GCS_CLIENT_EMAIL');
  const privateKey  = props.getProperty('GCS_PRIVATE_KEY');

  return OAuth2.createService('CloudStorage')
    .setPrivateKey(privateKey)
    .setIssuer(clientEmail)
    .setPropertyStore(PropertiesService.getUserProperties())
    .setCache(CacheService.getUserCache())
    .setTokenUrl('https://oauth2.googleapis.com/token')
    .setScope('https://www.googleapis.com/auth/devstorage.read_write');
};

function verifyCredentials() {
  const props = PropertiesService.getScriptProperties();
  const email = props.getProperty('GCS_CLIENT_EMAIL');
  const key   = props.getProperty('GCS_PRIVATE_KEY');
  // Verify immediately, same store:
  console.log('Client email:', props.getProperty('GCS_CLIENT_EMAIL'));
  console.log('Key stored:', Boolean(props.getProperty('GCS_PRIVATE_KEY')));
  console.log('Key length:', props.getProperty('GCS_PRIVATE_KEY').length);         // ✅ console.log handles multiple args
}


function setupCredentials() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty('GCS_CLIENT_EMAIL', 'gdrive-uploader-sa@<project>.iam.gserviceaccount.com')
  props.setProperty('GCS_PRIVATE_KEY', `-----BEGIN PRIVATE KEY----- -----END PRIVATE KEY-----
`);
 verifyCredentials()
}

// =====================================================================================
// KEYLESS AUTHENTICATION (recommended)
// =====================================================================================
// Workload Identity Federation is not available to Apps Script, but a service account
// key is not required either. Two keyless options are provided below; both remove the
// need for GCS_PRIVATE_KEY and unblock enforcing
// constraints/iam.disableServiceAccountKeyCreation.
//
// -------------------------------------------------------------------------------------
// Option A (default): authenticate as the user who owns the trigger
// -------------------------------------------------------------------------------------
// Add to appsscript.json:
//   "oauthScopes": [
//     "https://www.googleapis.com/auth/devstorage.read_write",
//     "https://www.googleapis.com/auth/script.external_request"
//   ]
//
// Then grant that user (see terraform variable `apps_script_user_email`):
//   roles/storage.objectCreator on the unprocessed receipts bucket
//
// A time-driven trigger runs as the account that created it, so the grant must go to
// that specific account.
//
// To switch over, replace in Code.js:
//   const service = getStorageService();
//   const accessToken = service.getAccessToken();
// with:
//   const accessToken = getStorageAccessToken();

/**
 * Returns an OAuth token for the user running the script. No key material involved.
 * @returns {string} access token carrying the devstorage scope
 */
function getStorageAccessToken() {
  return ScriptApp.getOAuthToken();
}

/**
 * Smoke test for Option A — run manually from the editor, then read the execution log.
 * Confirms the manifest actually granted the Cloud Storage scope. Bucket IAM is not
 * covered here; verify that with `gcloud storage buckets get-iam-policy`.
 */
function verifyKeylessScopes() {
  const response = UrlFetchApp.fetch(
    `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(getStorageAccessToken())}`,
    { muteHttpExceptions: true }
  );
  const body = JSON.parse(response.getContentText());
  if (response.getResponseCode() !== 200) {
    console.log(`tokeninfo failed: HTTP ${response.getResponseCode()} — ${response.getContentText()}`);
    return;
  }
  const hasScope = (body.scope || '').includes('https://www.googleapis.com/auth/devstorage.read_write');
  console.log('Token identity:', body.email || body.issued_to || '(none reported)');
  console.log('devstorage.read_write granted:', hasScope);
  if (!hasScope) {
    console.log('Add the devstorage.read_write scope to appsscript.json, then re-authorize the script.');
  }
}

// -------------------------------------------------------------------------------------
// Option B: keep the service account identity, still without a key
// -------------------------------------------------------------------------------------
// Impersonates gdrive-uploader-sa through the IAM Credentials API using the user's own
// token. Requires:
//   * IAM Credentials API enabled on the project;
//   * the running user granted roles/iam.serviceAccountTokenCreator on gdrive-uploader-sa;
//   * "https://www.googleapis.com/auth/cloud-platform" in appsscript.json oauthScopes.

/**
 * Mints a short-lived token for the uploader service account. No key material involved.
 * @returns {string} access token issued to the service account
 */
function getStorageAccessTokenViaImpersonation() {
  const props = PropertiesService.getScriptProperties();
  const clientEmail = props.getProperty('GCS_CLIENT_EMAIL');

  const response = UrlFetchApp.fetch(
    `https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${clientEmail}:generateAccessToken`,
    {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}` },
      payload: JSON.stringify({
        scope: ['https://www.googleapis.com/auth/devstorage.read_write'],
        lifetime: '3600s',
      }),
      muteHttpExceptions: true,
    }
  );

  const body = JSON.parse(response.getContentText());
  if (!body.accessToken) {
    throw new Error(
      `Impersonation of ${clientEmail} failed (HTTP ${response.getResponseCode()}): ${response.getContentText()}`
    );
  }
  return body.accessToken;
}