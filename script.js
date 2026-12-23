
const API = "";

// Helper function
async function api(url, method = "GET", data = null) {
    const options = {
        method: method,
        headers: {
            "Content-Type": "application/json"
        },
        credentials: "same-origin"
    };

    if (data) {
        options.body = JSON.stringify(data);
    }

    const response = await fetch(API + url, options);
    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.error || "Something went wrong");
    }

    return result;
}

function message(id, text) {
    const element = document.getElementById(id);
    if (element) element.textContent = text;
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}


// REGISTER
async function register() {
    try {
        const name = document.getElementById("name").value.trim();
        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;

        const result = await api("/register", "POST", {
            name, email, password
        });

        message("authMessage", result.message);
    } catch (error) {
        message("authMessage", error.message);
    }
}


// USER LOGIN
async function login() {
    try {
        const email = document.getElementById("email").value.trim();
        const password = document.getElementById("password").value;

        const result = await api("/login", "POST", {
            email, password
        });

        if (result.is_admin) {
            window.location.href = "/admin";
            return;
        }

        showUserDashboard(result.name);
    } catch (error) {
        message("authMessage", error.message);
    }
}


// SHOW USER DASHBOARD
function showUserDashboard(name) {
    document.getElementById("auth").classList.add("hidden");
    document.getElementById("booking").classList.remove("hidden");
    document.getElementById("dashboard").classList.remove("hidden");

    message("welcome", "Welcome, " + name + "!");
    loadApplications();
}


// BOOK BUS PASS
async function bookPass() {
    try {
        const source = document.getElementById("source").value.trim();
        const destination = document.getElementById("destination").value.trim();
        const pass_type = document.getElementById("passType").value;

        const result = await api("/book", "POST", {
            source, destination, pass_type
        });

        message("bookingMessage", result.message);

        document.getElementById("source").value = "";
        document.getElementById("destination").value = "";

        loadApplications();
    } catch (error) {
        message("bookingMessage", error.message);
    }
}


// USER APPLICATIONS
async function loadApplications() {
    try {
        const applications = await api("/my-applications");
        const container = document.getElementById("applications");

        if (!container) return;

        if (applications.length === 0) {
            container.textContent = "No applications found.";
            return;
        }

        container.innerHTML = applications.map(app => `
            <div class="application">
                <h3>Bus Pass #${app.id}</h3>
                <p><b>From:</b> ${escapeHTML(app.source)}</p>
                <p><b>To:</b> ${escapeHTML(app.destination)}</p>
                <p><b>Duration:</b> ${escapeHTML(app.pass_type)}</p>
                <p><b>Date:</b> ${escapeHTML(app.booking_date)}</p>
                <p><b>Status:</b>
                    <span class="status ${escapeHTML(app.status)}">
                        ${escapeHTML(app.status)}
                    </span>
                </p>
            </div>
        `).join("");

    } catch (error) {
        message("applications", error.message);
    }
}


// LOGOUT
async function logout() {
    try {
        await api("/logout", "POST");
        window.location.href = "/";
    } catch (error) {
        alert(error.message);
    }
}


// ADMIN LOGIN
async function adminLogin() {
    try {
        const email = document.getElementById("adminEmail").value.trim();
        const password = document.getElementById("adminPassword").value;

        const result = await api("/login", "POST", {
            email, password
        });

        if (!result.is_admin) {
            message("adminMessage", "Admin account required.");
            await api("/logout", "POST");
            return;
        }

        showAdminDashboard();
    } catch (error) {
        message("adminMessage", error.message);
    }
}


// ADMIN DASHBOARD
async function showAdminDashboard() {
    document.getElementById("adminLogin").classList.add("hidden");
    document.getElementById("adminDashboard").classList.remove("hidden");

    loadAdminApplications();
}


// LOAD ALL APPLICATIONS
async function loadAdminApplications() {
    try {
        const applications = await api("/admin/applications");

        document.getElementById("total").textContent = applications.length;

        document.getElementById("pending").textContent =
            applications.filter(a => a.status === "Pending").length;

        document.getElementById("approved").textContent =
            applications.filter(a => a.status === "Approved").length;

        const container = document.getElementById("adminApplications");

        if (applications.length === 0) {
            container.textContent = "No applications available.";
            return;
        }

        container.innerHTML = applications.map(app => `
            <div class="application">
                <h3>Application #${app.id}</h3>
                <p><b>Student:</b> ${escapeHTML(app.name)}</p>
                <p><b>Email:</b> ${escapeHTML(app.email)}</p>
                <p><b>Source:</b> ${escapeHTML(app.source)}</p>
                <p><b>Destination:</b> ${escapeHTML(app.destination)}</p>
                <p><b>Pass:</b> ${escapeHTML(app.pass_type)}</p>
                <p><b>Date:</b> ${escapeHTML(app.booking_date)}</p>
                <p><b>Status:</b>
                    <span class="status ${escapeHTML(app.status)}">
                        ${escapeHTML(app.status)}
                    </span>
                </p>

                ${app.status === "Pending" ? `
                    <button onclick="updateStatus(${app.id}, 'Approved')">
                        Approve
                    </button>

                    <button class="danger"
                        onclick="updateStatus(${app.id}, 'Rejected')">
                        Reject
                    </button>
                ` : ""}
            </div>
        `).join("");

    } catch (error) {
        message("adminMessage", error.message);
    }
}


// UPDATE APPLICATION STATUS
async function updateStatus(id, status) {
    try {
        const result = await api(
            "/admin/update/" + id,
            "POST",
            { status }
        );

        alert(result.message);
        loadAdminApplications();
    } catch (error) {
        alert(error.message);
    }
}


// CHECK LOGIN SESSION ON PAGE LOAD
document.addEventListener("DOMContentLoaded", async () => {
    if (document.getElementById("auth")) {
        try {
            const user = await api("/me");

            if (user.is_admin) {
                window.location.href = "/admin";
            } else {
                showUserDashboard(user.name);
            }
        } catch (error) {
            // User is not logged in.
        }
    }

    if (document.getElementById("adminLogin")) {
        try {
            const user = await api("/me");

            if (user.is_admin) {
                showAdminDashboard();
            } else {
                await api("/logout", "POST");
            }
        } catch (error) {
            // Admin needs to login.
        }
    }
});
