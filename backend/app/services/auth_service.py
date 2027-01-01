from flask_login import login_user, logout_user
from werkzeug.security import check_password_hash

from app.models import User

def authenticate_user(email, password):
    """Verify user credentials and establish an authenticated session"""

    user = User.query.filter_by(email=email).first()

    if not user:
        return None

    if not check_password_hash(user.password_hash, password):
        return None

    login_user(user)

    return user

def logout_current_user():
    """End the current user authenticated session"""

    logout_user() 