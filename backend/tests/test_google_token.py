"""Checks real token signatures, using a key made for the test."""
from datetime import datetime, timedelta, timezone

import jwt
import pytest
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from fastapi import HTTPException

import auth

NOW = datetime.now(timezone.utc)


def new_key():
    return rsa.generate_private_key(public_exponent=65537, key_size=2048)


def certificate(key):
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "test")])
    cert = (
        x509.CertificateBuilder().subject_name(name).issuer_name(name)
        .public_key(key.public_key()).serial_number(1)
        .not_valid_before(NOW - timedelta(days=1)).not_valid_after(NOW + timedelta(days=1))
        .sign(key, hashes.SHA256())
    )
    return cert.public_bytes(serialization.Encoding.PEM).decode()


GOOGLE_KEY = new_key()


def make_token(key=GOOGLE_KEY, **changes):
    claims = {
        "iss": "https://securetoken.google.com/bazaar-test", "aud": "bazaar-test",
        "sub": "1", "email": "a@iitgn.ac.in", "email_verified": True,
        "iat": NOW - timedelta(minutes=1), "exp": NOW + timedelta(hours=1), **changes,
    }
    return jwt.encode(claims, key, algorithm="RS256", headers={"kid": "k1"})


@pytest.fixture(autouse=True)
def google_certificates(monkeypatch):
    monkeypatch.setattr(
        auth.google_id_token, "_fetch_certs", lambda *args: {"k1": certificate(GOOGLE_KEY)}
    )


def test_genuine_token_is_accepted():
    assert auth.verify_google_login(make_token())["email"] == "a@iitgn.ac.in"


@pytest.mark.parametrize("token", [
    "not-a-token",
    make_token(key=new_key()),
    make_token(aud="another-project"),
    make_token(iss="https://securetoken.google.com/another-project"),
    make_token(iat=NOW - timedelta(hours=3), exp=NOW - timedelta(hours=2)),
    jwt.encode({"email": "a@iitgn.ac.in"}, "secret" * 8, algorithm="HS256", headers={"kid": "k1"}),
], ids=["garbage", "wrong-key", "wrong-project", "wrong-issuer", "expired", "wrong-algorithm"])
def test_forged_tokens_are_rejected(token):
    with pytest.raises(HTTPException) as error:
        auth.verify_google_login(token)
    assert error.value.status_code == 401
