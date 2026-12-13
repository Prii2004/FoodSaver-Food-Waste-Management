
const API_URL = "http://127.0.0.1:8080/api/auth";

const $ = (id) => document.getElementById(id);

const loginTab = $("loginTab");
const signupTab = $("signupTab");
const loginSection = $("loginSection");
const signupSection = $("signupSection");
const loginForm = $("loginForm");
const signupForm = $("signupForm");
const message = $("message");

function showMessage(text, isError = true) {
    message.textContent = text;
    message.style.color = isError ? "#c0392b" : "#287a45";
}

function showLogin() {
    loginSection.classList.remove("hidden");
    signupSection.classList.add("hidden");

    loginTab.classList.add("active");
    signupTab.classList.remove("active");

    showMessage("");
}

function showSignup() {
    signupSection.classList.remove("hidden");
    loginSection.classList.add("hidden");

    signupTab.classList.add("active");
    loginTab.classList.remove("active");

    showMessage("");
}

loginTab.addEventListener("click", showLogin);
signupTab.addEventListener("click", showSignup);

$("showSignup").addEventListener("click", showSignup);
$("showLogin").addEventListener("click", showLogin);

signupForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = $("signupName").value.trim();
    const email = $("signupEmail").value.trim();
    const password = $("signupPassword").value;
    const confirmPassword = $("confirmPassword").value;

    if (password !== confirmPassword) {
        showMessage("Passwords do not match.");
        return;
    }

    try {
        const response = await fetch(`${API_URL}/signup`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ name, email, password })
        });

        const data = await response.json();

        if (!response.ok) {
            showMessage(data.message || "Signup failed.");
            return;
        }

        signupForm.reset();
        showLogin();
        showMessage("Account created successfully! Please login.", false);

    } catch (error) {
        showMessage("Server connection failed. Please start the backend.");
    }
});

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = $("loginEmail").value.trim();
    const password = $("loginPassword").value;

    try {
        const response = await fetch(`${API_URL}/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (!response.ok) {
            showMessage(data.message || "Login failed.");
            return;
        }

        window.location.href = "index.html";

    } catch (error) {
        showMessage("Server connection failed. Please start the backend.");
    }
});