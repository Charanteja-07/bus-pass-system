
from flask import Flask, request, jsonify, send_from_directory, session
import sqlite3
from werkzeug.security import generate_password_hash, check_password_hash
from functools import wraps
from datetime import datetime
import os

app = Flask(__name__)
app.secret_key = "bus_pass_project_secret_key"

DB = "buspass.db"


def get_db():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()

    conn.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS applications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            source TEXT NOT NULL,
            destination TEXT NOT NULL,
            pass_type TEXT NOT NULL,
            status TEXT DEFAULT 'Pending',
            booking_date TEXT,
            FOREIGN KEY(user_id) REFERENCES users(id)
        )
    """)

    # Demo admin account
    admin = conn.execute(
        "SELECT id FROM users WHERE email=?",
        ("admin@bus.com",)
    ).fetchone()

    if not admin:
        conn.execute(
            "INSERT INTO users(name,email,password) VALUES(?,?,?)",
            ("Admin", "admin@bus.com",
             generate_password_hash("admin123"))
        )

    conn.commit()
    conn.close()


def login_required(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        if "user_id" not in session:
            return jsonify({"error": "Please login first"}), 401
        return f(*args, **kwargs)
    return wrapper


def admin_required(f):
    @wraps(f)
    def wrapper(*args, **kwargs):
        if not session.get("is_admin"):
            return jsonify({"error": "Admin access required"}), 403
        return f(*args, **kwargs)
    return wrapper


@app.route("/")
def home():
    return send_from_directory(".", "index.html")


@app.route("/admin")
def admin_page():
    return send_from_directory(".", "admin.html")


@app.route("/style.css")
def css():
    return send_from_directory(".", "style.css")


@app.route("/script.js")
def js():
    return send_from_directory(".", "script.js")


@app.route("/register", methods=["POST"])
def register():
    data = request.json or {}

    name = data.get("name", "").strip()
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    if not name or not email or len(password) < 6:
        return jsonify({"error": "Enter valid details. Password must be at least 6 characters."}), 400

    conn = get_db()

    try:
        conn.execute(
            "INSERT INTO users(name,email,password) VALUES(?,?,?)",
            (name, email, generate_password_hash(password))
        )
        conn.commit()
        return jsonify({"message": "Registration successful"})
    except sqlite3.IntegrityError:
        return jsonify({"error": "Email already registered"}), 409
    finally:
        conn.close()


@app.route("/login", methods=["POST"])
def login():
    data = request.json or {}
    email = data.get("email", "").strip().lower()
    password = data.get("password", "")

    conn = get_db()
    user = conn.execute(
        "SELECT * FROM users WHERE email=?", (email,)
    ).fetchone()
    conn.close()

    if user and check_password_hash(user["password"], password):
        session.clear()
        session["user_id"] = user["id"]
        session["name"] = user["name"]
        session["is_admin"] = email == "admin@bus.com"

        return jsonify({
            "message": "Login successful",
            "name": user["name"],
            "is_admin": session["is_admin"]
        })

    return jsonify({"error": "Invalid email or password"}), 401


@app.route("/logout", methods=["POST"])
def logout():
    session.clear()
    return jsonify({"message": "Logged out"})


@app.route("/me")
@login_required
def me():
    return jsonify({
        "name": session["name"],
        "is_admin": session.get("is_admin", False)
    })


@app.route("/book", methods=["POST"])
@login_required
def book():
    if session.get("is_admin"):
        return jsonify({"error": "Admin cannot book a pass"}), 403

    data = request.json or {}

    source = data.get("source", "").strip()
    destination = data.get("destination", "").strip()
    pass_type = data.get("pass_type", "")

    if not source or not destination or source == destination:
        return jsonify({"error": "Select valid source and destination"}), 400

    if pass_type not in ["Monthly", "Quarterly", "Yearly"]:
        return jsonify({"error": "Invalid pass type"}), 400

    conn = get_db()
    conn.execute("""
        INSERT INTO applications
        (user_id, source, destination, pass_type, booking_date)
        VALUES (?, ?, ?, ?, ?)
    """, (
        session["user_id"], source, destination,
        pass_type, datetime.now().strftime("%Y-%m-%d")
    ))

    conn.commit()
    conn.close()

    return jsonify({"message": "Bus pass application submitted successfully"})


@app.route("/my-applications")
@login_required
def my_applications():
    conn = get_db()

    rows = conn.execute("""
        SELECT id, source, destination, pass_type,
               status, booking_date
        FROM applications
        WHERE user_id=?
        ORDER BY id DESC
    """, (session["user_id"],)).fetchall()

    conn.close()
    return jsonify([dict(row) for row in rows])


@app.route("/admin/applications")
@admin_required
def all_applications():
    conn = get_db()

    rows = conn.execute("""
        SELECT applications.*, users.name, users.email
        FROM applications
        JOIN users ON applications.user_id=users.id
        ORDER BY applications.id DESC
    """).fetchall()

    conn.close()
    return jsonify([dict(row) for row in rows])


@app.route("/admin/update/<int:app_id>", methods=["POST"])
@admin_required
def update_application(app_id):
    data = request.json or {}
    status = data.get("status")

    if status not in ["Approved", "Rejected"]:
        return jsonify({"error": "Invalid status"}), 400

    conn = get_db()

    cursor = conn.execute(
        "UPDATE applications SET status=? WHERE id=?",
        (status, app_id)
    )

    conn.commit()
    conn.close()

    if cursor.rowcount == 0:
        return jsonify({"error": "Application not found"}), 404

    return jsonify({"message": "Application updated successfully"})


if __name__ == "__main__":
    init_db()
    app.run(debug=True)
