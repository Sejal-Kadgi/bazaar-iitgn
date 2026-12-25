import bcrypt
import jwt
import pytest

import config
from database import users
from routes.auth import MAX_FAILED_LOGINS


def password_login(api, email, password):
    return api.post("/auth/login", json={"email": email, "password": password})


def set_password(api, headers, new, current=""):
    return api.post("/auth/set-password", headers=headers,
                    json={"new_password": new, "current_password": current})


def test_old_forged_login_no_longer_works(api):
    response = api.post("/auth/firebase-login", json={"email": "boss@example.com", "name": "x"})
    assert response.status_code == 422
    assert api.post("/auth/register", json={"email": "a@iitgn.ac.in", "password": "secret123"}).status_code == 404


@pytest.mark.parametrize("email,verified,status", [
    ("a@iitgn.ac.in", True, 200),
    ("a@iitgn.ac.in", False, 403),
    ("a@gmail.com", True, 403),
    ("a@evil-iitgn.ac.in.example.com", True, 403),
    ("a@notiitgn.ac.in", True, 403),
    ("BOSS@example.com", True, 200),
])
def test_who_may_sign_in(api, google, email, verified, status):
    assert google(api, email, verified).status_code == status


def test_personal_admin_email_gets_admin_role(api, google):
    assert google(api, "boss@example.com").json()["user"]["role"] == "admin"
    assert google(api, "a@iitgn.ac.in").json()["user"]["role"] == "user"


def test_password_can_be_added_and_used(api, login):
    headers = login("a@iitgn.ac.in")
    assert set_password(api, headers, "short").status_code == 400
    assert set_password(api, headers, "my new password").status_code == 200

    response = password_login(api, "A@iitgn.ac.in", "my new password")
    assert response.status_code == 200
    token = {"Authorization": f"Bearer {response.json()['token']}"}
    assert api.get("/auth/me", headers=token).json()["email"] == "a@iitgn.ac.in"
    assert password_login(api, "a@iitgn.ac.in", "wrong").status_code == 401


def test_changing_password_needs_current_one_and_ends_other_sessions(api, login):
    google_session = login("a@iitgn.ac.in")
    set_password(api, google_session, "first password")
    assert api.get("/auth/me", headers=google_session).status_code == 401

    token = password_login(api, "a@iitgn.ac.in", "first password").json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert set_password(api, headers, "second password", "wrong").status_code == 400
    assert set_password(api, headers, "second password", "first password").status_code == 200
    assert password_login(api, "a@iitgn.ac.in", "first password").status_code == 401
    assert password_login(api, "a@iitgn.ac.in", "second password").status_code == 200


def test_old_unconfirmed_password_is_not_trusted_but_is_kept(api, google):
    old_hash = bcrypt.hashpw(b"set by anyone", bcrypt.gensalt()).decode()
    users.insert_one({"email": "old@iitgn.ac.in", "password": old_hash, "auth_provider": "local"})

    assert password_login(api, "old@iitgn.ac.in", "set by anyone").status_code == 401
    assert google(api, "old@iitgn.ac.in").status_code == 200
    assert password_login(api, "old@iitgn.ac.in", "set by anyone").status_code == 401
    assert users.find_one({"email": "old@iitgn.ac.in"})["password"] == old_hash


def test_login_does_not_reveal_which_accounts_exist(api, login):
    set_password(api, login("a@iitgn.ac.in"), "my new password")
    known = password_login(api, "a@iitgn.ac.in", "wrong")
    unknown = password_login(api, "nobody@iitgn.ac.in", "wrong")
    assert (known.status_code, known.json()) == (unknown.status_code, unknown.json())


def test_repeated_wrong_passwords_are_blocked(api, login):
    set_password(api, login("a@iitgn.ac.in"), "my new password")
    for _ in range(MAX_FAILED_LOGINS):
        assert password_login(api, "a@iitgn.ac.in", "wrong").status_code == 401
    assert password_login(api, "a@iitgn.ac.in", "my new password").status_code == 429


def test_forged_and_expired_sessions_are_rejected(api, login):
    login("a@iitgn.ac.in")
    claims = {"sub": "a@iitgn.ac.in", "version": 0, "exp": 9999999999}
    good = jwt.encode(claims, config.SESSION_SECRET, algorithm="HS256")
    forged = jwt.encode(claims, "x" * 40, algorithm="HS256")
    unsigned = jwt.encode(claims, None, algorithm="none")
    expired = jwt.encode({**claims, "exp": 1}, config.SESSION_SECRET, algorithm="HS256")

    def status(token):
        return api.get("/auth/me", headers={"Authorization": f"Bearer {token}"}).status_code

    assert [status(t) for t in (good, forged, unsigned, expired, "junk")] == [200, 401, 401, 401, 401]


def test_suspended_person_loses_access_until_restored(api, people):
    person = users.find_one({"email": "stranger@iitgn.ac.in"})
    path = str(person["_id"])
    assert api.put(f"/admin/user/flag/{path}", headers=people["admin"]).status_code == 200
    assert api.get("/auth/me", headers=people["stranger"]).status_code == 403
    assert api.put(f"/admin/user/unflag/{path}", headers=people["admin"]).status_code == 200
    assert api.get("/auth/me", headers=people["stranger"]).status_code == 200


def test_old_admin_role_is_not_trusted_but_promotion_works_and_lasts(api, login, people):
    users.update_one({"email": "stranger@iitgn.ac.in"}, {"$set": {"role": "admin"}})
    assert api.get("/admin/users", headers=people["stranger"]).status_code == 403

    buyer = users.find_one({"email": "buyer@iitgn.ac.in"})
    assert api.put(f"/admin/user/promote/{buyer['_id']}", headers=people["admin"]).status_code == 200
    assert api.get("/admin/users", headers=login("buyer@iitgn.ac.in")).status_code == 200


def test_admins_named_in_settings_cannot_be_suspended(api, people, login):
    login("second@example.com")
    second = users.find_one({"email": "second@example.com"})
    assert api.put(f"/admin/user/flag/{second['_id']}", headers=people["admin"]).status_code == 403
