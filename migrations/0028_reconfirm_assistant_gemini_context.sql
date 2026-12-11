-- Recollect athlete consent because the external AI processor changes to Google Gemini.
UPDATE athlete_profiles
SET assistant_context_consent_at = NULL
WHERE assistant_context_consent_at IS NOT NULL;
