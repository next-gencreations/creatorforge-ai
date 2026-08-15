import base64
import hashlib
from functools import lru_cache

from cryptography.fernet import Fernet

from app.core.config import settings


class EncryptionConfigError(RuntimeError):
    pass


@lru_cache
def _cipher() -> Fernet:
    if not settings.oauth_encryption_key:
        raise EncryptionConfigError("OAUTH_ENCRYPTION_KEY is not configured on the server")
    # Derive a valid 32-byte Fernet key from whatever string is configured,
    # so any passphrase works rather than requiring exact Fernet key formatting.
    derived = base64.urlsafe_b64encode(hashlib.sha256(settings.oauth_encryption_key.encode()).digest())
    return Fernet(derived)


def encrypt(value: str) -> str:
    return _cipher().encrypt(value.encode()).decode()


def decrypt(value: str) -> str:
    return _cipher().decrypt(value.encode()).decode()
