#!/usr/bin/env python3
"""
Kahaniyaa Auth Service
Accounts, log in, and guest passes for trying the app without an account
"""

import getpass
import logging
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

import bcrypt
import jwt
import psycopg
from fastapi import Depends, FastAPI, Header, HTTPException
from psycopg.rows import dict_row
from pydantic import BaseModel, EmailStr, Field, field_validator

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Kahaniyaa Auth Service",
    description="Authentication and Authorization Service",
    version="1.0.0"
)

SECRET_KEY = os.getenv("JWT_SECRET_KEY", "")
if len(SECRET_KEY) < 32 or SECRET_KEY.startswith("your"):
    # A known secret would let anyone log in as anybody
    raise SystemExit("Set JWT_SECRET_KEY in .env to a random value: openssl rand -hex 32")

ALGORITHM = "HS256"
USER_TOKEN_DAYS = 30
GUEST_TOKEN_DAYS = 365

MAX_FAILED_LOGINS = 10
FAILED_LOGIN_WINDOW = timedelta(minutes=15)

DATABASE_URL = os.getenv("DATABASE_URL") or os.getenv("POSTGRES_URL")
if not DATABASE_URL:
    raise SystemExit("Set DATABASE_URL to a Postgres database")


def connect():
    """Open a connection that commits when its block ends, and rolls back on an error"""
    # Prepared statements do not work through the connection poolers of hosted databases
    return psycopg.connect(DATABASE_URL, prepare_threshold=None, connect_timeout=10, row_factory=dict_row)


def lock(db, name: str) -> None:
    """Let one request at a time through until the transaction ends"""
    db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (name,))


with connect() as db:
    lock(db, "create-auth-tables")
    db.execute("""CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        hashed_password BYTEA NOT NULL,
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        created_at TIMESTAMPTZ NOT NULL
    )""")
    db.execute("CREATE TABLE IF NOT EXISTS failed_logins (email TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())")
    db.execute("CREATE INDEX IF NOT EXISTS failed_logins_email ON failed_logins (email, created_at)")


def check_password_length(password: str) -> str:
    if len(password) < 8:
        raise ValueError("Use at least 8 characters")
    if len(password.encode()) > 72:  # bcrypt ignores everything after 72 bytes
        raise ValueError("Use a shorter password")
    return password


class UserCreate(BaseModel):
    email: EmailStr
    password: str
    full_name: str = Field(min_length=1, max_length=100)

    _password = field_validator("password")(check_password_length)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class User(BaseModel):
    id: str
    email: str
    full_name: str
    is_active: bool = True
    created_at: datetime


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: Optional[User] = None


def hash_password(password: str) -> bytes:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt())


def create_token(owner_id: str, guest: bool, days: int, user: Optional[User] = None) -> Token:
    lifetime = timedelta(days=days)
    payload = {"sub": owner_id, "guest": guest, "exp": datetime.now(timezone.utc) + lifetime}
    return Token(
        access_token=jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM),
        expires_in=int(lifetime.total_seconds()),
        user=user
    )


def find_user(column: str, value: str) -> Optional[dict]:
    with connect() as db:
        return db.execute(f"SELECT * FROM users WHERE {column} = %s", (value,)).fetchone()


def to_user(row: dict) -> User:
    return User(**{key: row[key] for key in User.model_fields})


# Compared against when the email is unknown, so that both cases take equally long
NO_USER_HASH = hash_password(uuid.uuid4().hex)

@app.get("/")
def root():
    """Auth service health check"""
    return {"service": "Kahaniyaa Auth Service", "status": "healthy", "version": "1.0.0"}


@app.get("/health")
def health_check():
    """Health check endpoint"""
    return {"status": "healthy", "service": "auth-service"}


# These are plain functions, not async, because hashing a password would block the server

@app.post("/v1/auth/guest", response_model=Token)
def guest():
    """Give a visitor a pass, so that their trial stories are kept private to them"""
    return create_token(f"guest_{uuid.uuid4().hex}", guest=True, days=GUEST_TOKEN_DAYS)


@app.post("/v1/auth/register", response_model=Token)
def register(data: UserCreate):
    """Create an account and log in"""
    user = User(
        id=f"user_{uuid.uuid4().hex}",
        email=data.email.lower(),
        full_name=data.full_name.strip(),
        created_at=datetime.now(timezone.utc)
    )
    try:
        hashed_password = hash_password(data.password)
        with connect() as db:
            db.execute(
                "INSERT INTO users (id, email, full_name, hashed_password, created_at) VALUES (%s, %s, %s, %s, %s)",
                (user.id, user.email, user.full_name, hashed_password, user.created_at)
            )
    except psycopg.errors.UniqueViolation:
        raise HTTPException(status_code=400, detail="This email already has an account. Log in instead.")
    return create_token(user.id, guest=False, days=USER_TOKEN_DAYS, user=user)


@app.post("/v1/auth/login", response_model=Token)
def login(data: UserLogin):
    """Log in with email and password"""
    email = data.email.lower()
    with connect() as db:
        db.execute("DELETE FROM failed_logins WHERE created_at < now() - %s", (FAILED_LOGIN_WINDOW,))
        failures = db.execute("SELECT COUNT(*) AS n FROM failed_logins WHERE email = %s", (email,)).fetchone()["n"]
    if failures >= MAX_FAILED_LOGINS:
        raise HTTPException(status_code=429, detail="Too many attempts. Wait 15 minutes and try again.")

    row = find_user("email", email)
    matches = bcrypt.checkpw(data.password.encode()[:72], row["hashed_password"] if row else NO_USER_HASH)
    if not row or not matches or not row["is_active"]:
        with connect() as db:
            db.execute("INSERT INTO failed_logins (email) VALUES (%s)", (email,))
        raise HTTPException(status_code=401, detail="The email or password is wrong.")

    with connect() as db:
        db.execute("DELETE FROM failed_logins WHERE email = %s", (email,))
    return create_token(row["id"], guest=False, days=USER_TOKEN_DAYS, user=to_user(row))


def current_user(authorization: str = Header("")) -> User:
    try:
        payload = jwt.decode(authorization.removeprefix("Bearer "), SECRET_KEY, algorithms=[ALGORITHM])
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Please log in again.")
    row = find_user("id", payload["sub"])
    if not row or not row["is_active"]:
        raise HTTPException(status_code=401, detail="Please log in again.")
    return to_user(row)


@app.get("/v1/auth/me", response_model=User)
def get_me(user: User = Depends(current_user)):
    """Get current user information"""
    return user


def reset_password(email: str) -> None:
    """Run by the site owner: python main.py reset-password someone@example.com"""
    password = check_password_length(getpass.getpass("New password: "))
    with connect() as db:
        changed = db.execute("UPDATE users SET hashed_password = %s WHERE email = %s",
                             (hash_password(password), email.lower())).rowcount
    print("Password changed" if changed else "No account has this email")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "reset-password":
        reset_password(sys.argv[2])
    else:
        import uvicorn
        uvicorn.run(app, host="0.0.0.0", port=8001)
