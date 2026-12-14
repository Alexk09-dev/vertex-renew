#!/usr/bin/env bash
# Vertex Renew smoke test.
# Checks the deployed (or local) backend: health, signup, company bootstrap,
# contract write/read, and cross-company isolation.
#
# Usage:
#   ./scripts/smoke-test.sh https://<project>.supabase.co <anon_key> <service_role_key>
#   ./scripts/smoke-test.sh http://127.0.0.1:54321 <anon_key> <service_role_key>
set -euo pipefail

URL="${1:?Supabase URL required}"
ANON="${2:?anon key required}"
SERVICE="${3:?service role key required}"
STAMP="$(date +%s)"
A_EMAIL="smoke-a-${STAMP}@example.com"
B_EMAIL="smoke-b-${STAMP}@example.com"
PASSWORD="smoke-test-${STAMP}"

fail() { echo "FAIL: $1"; exit 1; }
pass() { echo "ok: $1"; }

# 1. health
HEALTH=$(curl -s -X POST "$URL/functions/v1/health" -H "Authorization: Bearer $ANON")
echo "$HEALTH" | grep -q '"database":true' || fail "health endpoint: $HEALTH"
pass "edge function health"

# 2. two signups (trigger creates a company per user)
for EMAIL in "$A_EMAIL" "$B_EMAIL"; do
  RESP=$(curl -s -X POST "$URL/auth/v1/signup" \
    -H "apikey: $ANON" -H "Content-Type: application/json" \
    -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\",\"data\":{\"company_name\":\"Smoke $EMAIL\"}}")
  echo "$RESP" | grep -q '"access_token"' || fail "signup $EMAIL: $RESP"
done
pass "two users signed up"

token_for() {
  curl -s -X POST "$URL/auth/v1/token?grant_type=password" \
    -H "apikey: $ANON" -H "Content-Type: application/json" \
    -d "{\"email\":\"$1\",\"password\":\"$PASSWORD\"}" | sed -n 's/.*"access_token":"\([^"]*\)".*/\1/p'
}

A_TOKEN=$(token_for "$A_EMAIL")
B_TOKEN=$(token_for "$B_EMAIL")
[ -n "$A_TOKEN" ] || fail "no token for A"
pass "password sign-in"

# 3. company rows exist (created by the signup trigger)
A_COMPANY=$(curl -s "$URL/rest/v1/profiles?select=company_id" -H "apikey: $ANON" -H "Authorization: Bearer $A_TOKEN" | sed -n 's/.*"company_id":"\([^"]*\)".*/\1/p')
[ -n "$A_COMPANY" ] || fail "no company for A"
pass "company bootstrap"

# 4. A creates a vendor and a contract
VENDOR=$(curl -s -X POST "$URL/rest/v1/vendors?select=id" \
  -H "apikey: $ANON" -H "Authorization: Bearer $A_TOKEN" -H "Content-Type: application/json" -H "Prefer: return=representation" \
  -d "{\"company_id\":\"$A_COMPANY\",\"name\":\"Smoke Vendor $STAMP\"}" | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
[ -n "$VENDOR" ] || fail "vendor insert"

END_DATE=$(date -v+90d +%Y-%m-%d 2>/dev/null || date -d "+90 days" +%Y-%m-%d)
START_DATE=$(date +%Y-%m-%d)
CONTRACT=$(curl -s -X POST "$URL/rest/v1/contracts?select=id" \
  -H "apikey: $ANON" -H "Authorization: Bearer $A_TOKEN" -H "Content-Type: application/json" -H "Prefer: return=representation" \
  -d "{\"company_id\":\"$A_COMPANY\",\"vendor_id\":\"$VENDOR\",\"product\":\"Smoke plan\",\"price_amount\":1200,\"currency\":\"EUR\",\"billing_cycle\":\"annual\",\"seats_purchased\":10,\"start_date\":\"$START_DATE\",\"end_date\":\"$END_DATE\",\"notice_days\":30}" \
  | sed -n 's/.*"id":"\([^"]*\)".*/\1/p')
[ -n "$CONTRACT" ] || fail "contract insert"
pass "contract created"

# 5. B must not see A's contract
LEAK=$(curl -s "$URL/rest/v1/contracts?select=id&id=eq.$CONTRACT" -H "apikey: $ANON" -H "Authorization: Bearer $B_TOKEN")
[ "$LEAK" = "[]" ] || fail "cross-company read leaked: $LEAK"
pass "cross-company read blocked"

# 6. B must not insert into A's company
CODE=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$URL/rest/v1/contracts" \
  -H "apikey: $ANON" -H "Authorization: Bearer $B_TOKEN" -H "Content-Type: application/json" \
  -d "{\"company_id\":\"$A_COMPANY\",\"vendor_id\":\"$VENDOR\",\"product\":\"Injected\",\"price_amount\":1,\"start_date\":\"$START_DATE\",\"end_date\":\"$END_DATE\"}")
[ "$CODE" = "403" ] || [ "$CODE" = "401" ] || fail "cross-company insert returned $CODE"
pass "cross-company insert blocked"

# 7. cleanup: delete the smoke companies (cascades to their rows)
for COMPANY in $(curl -s "$URL/rest/v1/companies?select=id&name=like.Smoke*" \
  -H "apikey: $SERVICE" -H "Authorization: Bearer $SERVICE" | sed -n 's/.*"id":"\([^"]*\)".*/\1/p'); do
  curl -s -o /dev/null -X DELETE "$URL/rest/v1/companies?id=eq.$COMPANY" \
    -H "apikey: $SERVICE" -H "Authorization: Bearer $SERVICE"
done

echo "SMOKE TEST PASSED"
