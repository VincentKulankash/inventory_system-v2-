from flask import Flask, jsonify
from flask_wtf.csrf import CSRFError

from app.extensions import cors, csrf, db, limiter, login_manager, migrate
from app.routes.auth import auth_bp
from app.services.auth_service import enforce_session_policy
from config import Config


def create_app(test_config: dict | None = None):
    app = Flask(__name__)
    app.config.from_object(Config)

    if test_config:
        app.config.update(test_config)

    db.init_app(app)
    from app import models  # noqa: F401

    migrate.init_app(app, db)
    login_manager.init_app(app)
    login_manager.login_view = "auth.login"

    @login_manager.unauthorized_handler
    def unauthorized():
        return jsonify({"error": "Authentication required"}), 401

    @login_manager.user_loader
    def load_user(user_id):
        from app.models import User

        try:
            return db.session.get(User, int(user_id))
        except (TypeError, ValueError):
            return None

    csrf.init_app(app)
    limiter.init_app(app)

    cors.init_app(
        app,
        resources={r"/api/*": {"origins": app.config.get("CORS_ORIGINS", [])}},
        supports_credentials=True,
        allow_headers=["Content-Type", "X-CSRFToken", "X-CSRF-Token", "X-Background-Poll"],
        expose_headers=["Content-Type"],
    )

    @app.before_request
    def check_session_policy():
        return enforce_session_policy()

    @app.errorhandler(CSRFError)
    def handle_csrf_error(error):
        return jsonify({"error": "CSRF validation failed", "details": error.description}), 400

    @app.errorhandler(429)
    def handle_rate_limit_error(_error):
        return jsonify({"error": "Too many requests. Please try again later."}), 429

    @app.route("/api/health", methods=["GET"])
    def health():
        return jsonify({"status": "healthy"}), 200

    app.register_blueprint(auth_bp)

    return app
