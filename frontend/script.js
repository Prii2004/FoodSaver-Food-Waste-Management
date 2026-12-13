const API_URL = "http://127.0.0.1:8080/api/food";
const AUTH_URL = "http://127.0.0.1:8080/api/auth";

let foods = [];

const $ = (id) => document.getElementById(id);

/* API HELPER */

async function apiFetch(url, options = {}) {
    return fetch(url, {
        ...options,
        credentials: "include"
    });
}

/* LOGIN CHECK */

async function checkLogin() {
    try {
        const response = await apiFetch(`${AUTH_URL}/me`);

        if (!response.ok) {
            window.location.href = "login.html";
            return false;
        }

        return true;
    } catch (error) {
        console.error("Login check failed:", error);
        showToast("Could not verify login. Check backend connection.", "error");
        return false;
    }
}

/* HELPERS */

function getToday() {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function getDateOnly(value) {
    if (!value) return "";
    return String(value).slice(0, 10);
}

function formatDisplayDate(value) {
    const date = getDateOnly(value);
    if (!date) return "—";

    const parts = date.split("-");
    if (parts.length !== 3) return date;

    return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

function formatQuantity(value) {
    return Number(Number(value || 0).toFixed(2)).toString();
}

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function sameFood(first, second) {
    return (
        String(first.name).trim().toLowerCase() === String(second.name).trim().toLowerCase() &&
        String(first.unit).trim().toLowerCase() === String(second.unit).trim().toLowerCase()
    );
}

/* ALERT POPUP */

function showToast(message, type = "success") {
    const container = $("toastContainer");
    if (!container) return;

    container.innerHTML = "";

    const isError = type === "error";

    const overlay = document.createElement("div");
    overlay.className = "alert-overlay";

    const modal = document.createElement("div");
    modal.className = `alert-modal ${isError ? "alert-error" : "alert-success"}`;

    const icon = document.createElement("div");
    icon.className = "alert-icon";
    icon.textContent = isError ? "!" : "✓";

    const heading = document.createElement("h3");
    heading.textContent = isError ? "Please Check!" : "Success!";

    const description = document.createElement("p");
    description.textContent = message;

    const button = document.createElement("button");
    button.className = "alert-button";
    button.type = "button";
    button.textContent = "OK, Got it";

    button.addEventListener("click", () => overlay.remove());

    overlay.addEventListener("click", event => {
        if (event.target === overlay) {
            overlay.remove();
        }
    });

    modal.append(icon, heading, description, button);
    overlay.appendChild(modal);
    container.appendChild(overlay);
}

/* EXPIRY STATUS */

function getExpiryStatus(expiryDate) {
    if (!expiryDate) return "Unknown";

    const todayDate = new Date(`${getToday()}T00:00:00`);
    const expiry = new Date(`${getDateOnly(expiryDate)}T00:00:00`);

    const days = Math.ceil(
        (expiry - todayDate) / (1000 * 60 * 60 * 24)
    );

    if (Number.isNaN(days)) return "Unknown";
    if (days < 0) return "Expired";
    if (days <= 3) return "Near Expiry";

    return "Fresh";
}

function getStatusClass(status) {
    if (status === "Expired") return "expired";
    if (status === "Near Expiry") return "warning";
    if (status === "Used") return "used";

    return "";
}

/* PAGE NAVIGATION */

function setPage(pageId) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.toggle("active", page.id === pageId);
    });

    document.querySelectorAll(".nav-link").forEach(button => {
        button.classList.toggle("active", button.dataset.page === pageId);
    });

    const selectedButton = document.querySelector(
        `.nav-link[data-page="${pageId}"] span`
    );

    $("pageTitle").textContent = selectedButton?.textContent || "Dashboard";

    if (pageId === "inventory" || pageId === "dashboard" || pageId === "history") {
        loadFoods();
    }

    if (pageId === "history") {
        loadUsageHistory();
    }

    if (pageId === "profile") {
        loadProfile();
    }
}

document.querySelectorAll("[data-page]").forEach(button => {
    button.addEventListener("click", () => setPage(button.dataset.page));
});

document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () => setPage(button.dataset.go));
});

/* PROFILE: LOAD CURRENT USER */

async function loadProfile() {
    const message = $("profileMessage");

    try {
        const response = await apiFetch(`${AUTH_URL}/me`);

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            throw new Error("Could not load profile.");
        }

        const user = await response.json();

        $("profileName").value = user.name || "";
        $("profileEmail").value = user.email || "";

        message.hidden = true;

    } catch (error) {
        showToast("Could not load profile details.", "error");
        console.error("Load profile error:", error);
    }
}

/* PROFILE: SAVE CHANGES */

$("profileForm").addEventListener("submit", async function(event) {
    event.preventDefault();

    const name = $("profileName").value.trim();
    const email = $("profileEmail").value.trim();
    const currentPassword = $("currentPassword").value;

    if (!name || !email || !currentPassword.trim()) {
        showToast("Please enter your name, email and current password.", "error");
        return;
    }

    const button = $("saveProfileBtn");
    const message = $("profileMessage");

    button.disabled = true;
    button.textContent = "Saving...";
    message.hidden = true;

    try {
        const response = await apiFetch(`${AUTH_URL}/profile`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                name,
                email,
                currentPassword
            })
        });

        const result = await response.json();

        if (!response.ok) {
            if (response.status === 401) {
                throw new Error("Current password is incorrect. Please try again.");
            }

            throw new Error(
                result.message || result.detail || "Could not update profile."
            );
        }

        $("profileName").value = result.name;
        $("profileEmail").value = result.email;
        $("currentPassword").value = "";

        message.textContent = "Profile updated successfully!";
        message.hidden = false;

        showToast("Profile updated successfully!");

    } catch (error) {
        message.textContent = error.message;
        message.hidden = false;

        showToast(error.message, "error");
        console.error("Update profile error:", error);

    } finally {
        button.disabled = false;
        button.textContent = "Save Changes";
    }
});


/* LOGOUT - CUSTOM CONFIRMATION MODAL */

$("logoutBtn").addEventListener("click", function () {

    if (document.getElementById("logoutModal")) return;

    const style = document.createElement("style");

    style.textContent = `
        .logout-overlay {
            position: fixed;
            inset: 0;
            background: rgba(20, 40, 30, 0.45);
            backdrop-filter: blur(4px);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 9999;
            padding: 20px;
        }

        .logout-box {
            background: #ffffff;
            width: 100%;
            max-width: 390px;
            padding: 30px;
            border-radius: 18px;
            text-align: center;
            box-shadow: 0 15px 45px rgba(0,0,0,0.16);
            animation: logoutAppear 0.2s ease;
        }

        .logout-icon {
            width: 58px;
            height: 58px;
            margin: 0 auto 16px;
            border-radius: 50%;
            background: #fceeee;
            color: #c45b5b;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 27px;
        }

        .logout-box h3 {
            margin: 0 0 10px;
            color: #244d3b;
            font-size: 21px;
        }

        .logout-box p {
            color: #718078;
            font-size: 14px;
            line-height: 1.6;
            margin-bottom: 25px;
        }

        .logout-actions {
            display: flex;
            gap: 12px;
        }

        .logout-actions button {
            flex: 1;
            padding: 12px;
            border: none;
            border-radius: 9px;
            font-size: 14px;
            font-weight: 600;
            cursor: pointer;
        }

        .logout-cancel {
            background: #edf3ef;
            color: #315b47;
        }

        .logout-confirm {
            background: #c45b5b;
            color: white;
        }

        .logout-actions button:disabled {
            opacity: 0.6;
            cursor: not-allowed;
        }

        @keyframes logoutAppear {
            from { opacity: 0; transform: translateY(10px) scale(0.97); }
            to { opacity: 1; transform: translateY(0) scale(1); }
        }
    `;

    if (!document.getElementById("logoutModalStyles")) {
        style.id = "logoutModalStyles";
        document.head.appendChild(style);
    }

    const modal = document.createElement("div");
    modal.id = "logoutModal";
    modal.className = "logout-overlay";

    modal.innerHTML = `
        <div class="logout-box">
            <div class="logout-icon">↪</div>
            <h3>Confirm Logout</h3>
            <p>Are you sure you want to logout from your FoodSaver account?</p>

            <div class="logout-actions">
                <button class="logout-cancel" type="button">Cancel</button>
                <button class="logout-confirm" type="button">Logout</button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    const cancelBtn = modal.querySelector(".logout-cancel");
    const confirmBtn = modal.querySelector(".logout-confirm");

    function closeModal() {
        modal.remove();
    }

    cancelBtn.addEventListener("click", closeModal);

    modal.addEventListener("click", function(event) {
        if (event.target === modal) closeModal();
    });

    confirmBtn.addEventListener("click", async function() {

        const button = $("logoutBtn");

        confirmBtn.disabled = true;
        cancelBtn.disabled = true;
        confirmBtn.textContent = "Logging out...";

        button.disabled = true;

        try {
            const response = await apiFetch(`${AUTH_URL}/logout`, {
                method: "POST"
            });

            if (!response.ok) {
                throw new Error("Logout failed.");
            }

            window.location.href = "login.html";

        } catch (error) {

            closeModal();

            showToast(
                "Could not logout. Please check backend connection.",
                "error"
            );

            console.error("Logout error:", error);
            button.disabled = false;
        }
    });
});


/* LOAD FOOD ITEMS */

async function loadFoods() {
    try {
        const response = await apiFetch(API_URL);

        if (!response.ok) {
            if (response.status === 401) {
                window.location.href = "login.html";
                return;
            }

            throw new Error(await response.text());
        }

        foods = await response.json();

        renderFoods();
        updateDashboardStats();
        updateUsageFoodOptions();

    } catch (error) {
        $("foodList").innerHTML = `
            <tr><td colspan="6" class="muted">
                Could not load inventory. Check whether backend is running.
            </td></tr>`;

        if ($("expiredFoodList")) {
            $("expiredFoodList").innerHTML = `
                <tr><td colspan="5" class="muted">Could not load expired items.</td></tr>`;
        }

        if ($("usedFoodList")) {
            $("usedFoodList").innerHTML = `
                <tr><td colspan="5" class="muted">Could not load used items.</td></tr>`;
        }

        $("dashboardFoodList").innerHTML = `
            <tr><td colspan="4" class="muted">
                Could not load inventory.
            </td></tr>`;

        showToast("Could not connect to FoodSaver backend.", "error");
        console.error("Load foods error:", error);
    }
}

/* INVENTORY: SEPARATE AVAILABLE, EXPIRED AND USED */

function renderFoods() {
    const availableFoods = foods.filter(food =>
        Number(food.quantity) > 0 &&
        getExpiryStatus(food.expiry_date) !== "Expired"
    );

    const expiredFoods = foods.filter(food =>
        Number(food.quantity) > 0 &&
        getExpiryStatus(food.expiry_date) === "Expired"
    );

    const usedFoods = foods.filter(food =>
        Number(food.quantity) <= 0
    );

    /* AVAILABLE FOOD */

    $("foodList").innerHTML = availableFoods.map(food => {
        const status = getExpiryStatus(food.expiry_date);

        return `
            <tr>
                <td><strong>${escapeHtml(food.name)}</strong></td>
                <td>
                    <strong>${formatQuantity(food.quantity)}</strong>
                    ${escapeHtml(food.unit)}
                </td>
                <td>${escapeHtml(formatDisplayDate(food.expiry_date))}</td>
                <td>
                    <span class="status-pill ${getStatusClass(status)}">${status}</span>
                </td>
                <td>
                    <div class="use-control">
                        <button class="step-btn stock-minus" data-id="${food.id}"
                            type="button">−</button>

                        <input type="number" step="0.01" value="0"
                            class="row-stock-qty" data-id="${food.id}"
                            aria-label="Quantity to adjust">

                        <button class="step-btn stock-plus" data-id="${food.id}"
                            type="button">+</button>

                        <button class="use-btn stock-ok" data-id="${food.id}"
                            type="button" disabled>OK</button>
                    </div>
                    <small class="muted">Positive adds; negative reduces</small>
                </td>
                <td>
                    <button class="delete-btn" data-delete="${food.id}"
                        type="button">Delete batch</button>
                </td>
            </tr>
        `;
    }).join("") || `
        <tr><td colspan="6" class="muted">No available food items.</td></tr>
    `;

    /* EXPIRED FOOD */

    if ($("expiredFoodList")) {
        $("expiredFoodList").innerHTML = expiredFoods.map(food => `
            <tr>
                <td><strong>${escapeHtml(food.name)}</strong></td>
                <td>${formatQuantity(food.quantity)} ${escapeHtml(food.unit)}</td>
                <td>${escapeHtml(formatDisplayDate(food.expiry_date))}</td>
                <td><span class="status-pill expired">Expired</span></td>
                <td>
                    <button class="delete-btn" data-delete="${food.id}"
                        type="button">Delete batch</button>
                </td>
            </tr>
        `).join("") || `
            <tr><td colspan="5" class="muted">No expired items.</td></tr>
        `;
    }

    /* USED FOOD */

    if ($("usedFoodList")) {
        $("usedFoodList").innerHTML = usedFoods.map(food => `
            <tr>
                <td><strong>${escapeHtml(food.name)}</strong></td>
                <td>0 ${escapeHtml(food.unit)}</td>
                <td>${escapeHtml(formatDisplayDate(food.expiry_date))}</td>
                <td><span class="status-pill used">Used</span></td>
                <td>
                    <button class="delete-btn" data-delete="${food.id}"
                        type="button">Delete batch</button>
                </td>
            </tr>
        `).join("") || `
            <tr><td colspan="5" class="muted">No used items.</td></tr>
        `;
    }

    $("emptyMessage").hidden = availableFoods.length > 0;

    renderDashboardFoods();

    /* STOCK BUTTON EVENTS */

    document.querySelectorAll(".stock-minus").forEach(button => {
        button.addEventListener("click", () => changeStockInput(button.dataset.id, "reduce"));
    });

    document.querySelectorAll(".stock-plus").forEach(button => {
        button.addEventListener("click", () => changeStockInput(button.dataset.id, "add"));
    });

    document.querySelectorAll(".row-stock-qty").forEach(input => {
        input.addEventListener("input", () => {
            const okButton = document.querySelector(
                `.stock-ok[data-id="${CSS.escape(input.dataset.id)}"]`
            );

            if (okButton) {
                const quantity = Number(input.value);

                okButton.disabled =
                    input.value.trim() === "" ||
                    !Number.isFinite(quantity) ||
                    quantity === 0;
            }
        });
    });

    document.querySelectorAll(".stock-ok").forEach(button => {
        button.addEventListener("click", () => saveStockAdjustment(button.dataset.id));
    });

    document.querySelectorAll("[data-delete]").forEach(button => {
        button.addEventListener("click", () => deleteFood(button.dataset.delete));
    });
}

/* INVENTORY + / - */

function changeStockInput(id, action) {
    const food = foods.find(item => String(item.id) === String(id));

    if (!food || getExpiryStatus(food.expiry_date) === "Expired") return;

    const input = document.querySelector(
        `.row-stock-qty[data-id="${CSS.escape(String(id))}"]`
    );

    const okButton = document.querySelector(
        `.stock-ok[data-id="${CSS.escape(String(id))}"]`
    );

    if (!input || !okButton) return;

    let quantity = Number(input.value) || 0;

    quantity += action === "add" ? 1 : -1;

    input.value = formatQuantity(quantity);
    okButton.disabled = quantity === 0;
}

/* SAVE STOCK ADJUSTMENT */

async function saveStockAdjustment(id) {
    const food = foods.find(item => String(item.id) === String(id));

    if (!food || getExpiryStatus(food.expiry_date) === "Expired") return;

    const input = document.querySelector(
        `.row-stock-qty[data-id="${CSS.escape(String(id))}"]`
    );

    const enteredQuantity = Number(input?.value);

    if (
        input?.value.trim() === "" ||
        !Number.isFinite(enteredQuantity) ||
        enteredQuantity === 0
    ) {
        showToast("Please enter a valid quantity.", "error");
        return;
    }

    const action = enteredQuantity > 0 ? "add" : "reduce";
    const quantity = Math.abs(enteredQuantity);

    if (action === "reduce" && quantity > Number(food.quantity)) {
        showToast(`This batch has only ${formatQuantity(food.quantity)} ${food.unit}.`, "error");
        return;
    }

    try {
        const response = action === "add"
            ? await apiFetch(`${API_URL}/${id}/add-stock`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ quantity })
            })
            : await apiFetch(`${API_URL}/consume`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    foodName: food.name,
                    quantity,
                    unit: food.unit
                })
            });

        if (!response.ok) {
            const errorText = await response.text();
            let errorMessage = errorText;

            try {
                const errorData = JSON.parse(errorText);
                errorMessage = errorData.detail || errorData.message || errorData.title || errorText;
            } catch (e) {
                // Keep original error message
            }

            throw new Error(errorMessage);
        }

        showToast(action === "add"
            ? "Batch quantity increased successfully."
            : "Usage recorded successfully."
        );

        await loadFoods();

        if (action === "reduce") {
            await loadUsageHistory();
        }

    } catch (error) {
        showToast("Could not update batch quantity.", "error");
        console.error(error);
    }
}

/* DASHBOARD LIST */

function renderDashboardFoods() {
    const recentFoods = [...foods]
        .sort((a, b) => Number(b.id) - Number(a.id))
        .slice(0, 5);

    $("dashboardFoodList").innerHTML = recentFoods.map(food => {
        const status = Number(food.quantity) <= 0
            ? "Used"
            : getExpiryStatus(food.expiry_date);

        return `
            <tr>
                <td>${escapeHtml(food.name)}</td>
                <td>${formatQuantity(food.quantity)} ${escapeHtml(food.unit)}</td>
                <td>${escapeHtml(formatDisplayDate(food.expiry_date))}</td>
                <td>
                    <span class="status-pill ${getStatusClass(status)}">${status}</span>
                </td>
            </tr>
        `;
    }).join("") || `
        <tr><td colspan="4" class="muted">No food items added yet.</td></tr>
    `;
}

/* DASHBOARD COUNTS */

function updateDashboardStats() {
    const availableFoods = foods.filter(food =>
        Number(food.quantity) > 0 &&
        getExpiryStatus(food.expiry_date) !== "Expired"
    );

    $("totalCount").textContent = availableFoods.length;

    $("freshCount").textContent = availableFoods.filter(
        food => getExpiryStatus(food.expiry_date) === "Fresh"
    ).length;

    $("nearExpiryCount").textContent = availableFoods.filter(
        food => getExpiryStatus(food.expiry_date) === "Near Expiry"
    ).length;

    $("expiredCount").textContent = foods.filter(
        food => Number(food.quantity) > 0 &&
        getExpiryStatus(food.expiry_date) === "Expired"
    ).length;
}

/* ADD FOOD */

$("foodForm").addEventListener("submit", async function(event) {
    event.preventDefault();

    const purchaseDate = $("purchaseDate").value;
    const expiryDate = $("expiryDate").value;
    const quantity = Number($("quantity").value);

    if (!Number.isFinite(quantity) || quantity <= 0) {
        showToast("Quantity must be greater than zero.", "error");
        return;
    }

    if (expiryDate < purchaseDate) {
        showToast("Expiry date cannot be before purchase date.", "error");
        return;
    }

    const foodData = {
        name: $("foodName").value.trim(),
        category: $("category").value,
        quantity,
        unit: $("unit").value,
        purchaseDate,
        expiryDate
    };

    try {
        const response = await apiFetch(API_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(foodData)
        });

        if (!response.ok) {
            const errorText = await response.text();
            let message = errorText;

            try {
                const errorData = JSON.parse(errorText);

                if (response.status === 409 || errorData.status === 409) {
                    message = "This item is already available in your inventory. Please use the existing stock instead.";
                } else {
                    message = errorData.detail || errorData.message || errorData.title || errorText;
                }
            } catch (e) {
                // Keep original error message
            }

            throw new Error(message);
        }

        $("foodForm").reset();
        $("purchaseDate").value = getToday();

        showToast("Food batch added successfully.");

        await loadFoods();
        setPage("inventory");

    } catch (error) {
        showToast(error.message || "Something went wrong.", "error");
        console.error("Food save error:", error);
    }
});

/* DELETE BATCH */

async function deleteFood(id) {
    if (!window.confirm("Delete this food batch? This action cannot be undone.")) {
        return;
    }

    try {
        const response = await apiFetch(`${API_URL}/${encodeURIComponent(id)}`, {
            method: "DELETE"
        });

        if (!response.ok) throw new Error(await response.text());

        showToast("Food batch deleted.");
        await loadFoods();

    } catch (error) {
        showToast("Could not delete this batch.", "error");
        console.error(error);
    }
}

/* USAGE FOOD OPTIONS */

function updateUsageFoodOptions() {
    const select = $("usageFood");
    if (!select) return;

    const previousValue = select.value;

    const availableFoods = foods.filter(food =>
        Number(food.quantity) > 0 &&
        getDateOnly(food.expiry_date) >= getToday()
    );

    const options = new Map();

    availableFoods.forEach(food => {
        const key = `${food.name.trim().toLowerCase()}|${food.unit.trim().toLowerCase()}`;

        if (!options.has(key)) {
            options.set(key, {
                name: food.name,
                unit: food.unit,
                available: 0
            });
        }

        options.get(key).available += Number(food.quantity);
    });

    select.innerHTML = `
        <option value="">Select food</option>
        ${Array.from(options.entries()).map(([key, item]) => `
            <option value="${escapeHtml(key)}">
                ${escapeHtml(item.name)} (${escapeHtml(item.unit)})
            </option>
        `).join("")}
    `;

    if (options.has(previousValue)) {
        select.value = previousValue;
    }

    updateUsageSelection();
}

/* SELECT FOOD DETAILS */

function updateUsageSelection() {
    const selectedKey = $("usageFood").value;

    if (!selectedKey) {
        $("usageAvailable").value = "";
        $("usageUnit").value = "";
        return;
    }

    const [name, unit] = selectedKey.split("|");

    const selectedFoods = foods.filter(food =>
        food.name.trim().toLowerCase() === name &&
        food.unit.trim().toLowerCase() === unit &&
        Number(food.quantity) > 0 &&
        getDateOnly(food.expiry_date) >= getToday()
    );

    const available = selectedFoods.reduce(
        (total, food) => total + Number(food.quantity),
        0
    );

    $("usageAvailable").value = `${formatQuantity(available)} ${unit}`;
    $("usageUnit").value = unit;
    $("usageQuantity").max = available;
}

$("usageFood").addEventListener("change", updateUsageSelection);

/* RECORD FOOD USAGE */

$("usageForm").addEventListener("submit", async function(event) {
    event.preventDefault();

    const selectedKey = $("usageFood").value;
    const quantity = Number($("usageQuantity").value);

    if (!selectedKey) {
        showToast("Please select a food item.", "error");
        return;
    }

    if (!Number.isFinite(quantity) || quantity <= 0) {
        showToast("Enter a valid quantity greater than zero.", "error");
        return;
    }

    const [foodName, unit] = selectedKey.split("|");

    const available = foods
        .filter(food =>
            food.name.trim().toLowerCase() === foodName &&
            food.unit.trim().toLowerCase() === unit &&
            Number(food.quantity) > 0 &&
            getDateOnly(food.expiry_date) >= getToday()
        )
        .reduce((total, food) => total + Number(food.quantity), 0);

    if (quantity > available) {
        showToast(`Only ${formatQuantity(available)} ${unit} available.`, "error");
        return;
    }

    const selectedFood = foods.find(food =>
        food.name.trim().toLowerCase() === foodName
    );

    const button = $("recordUsageBtn");
    button.disabled = true;
    button.textContent = "Recording...";

    try {
        const response = await apiFetch(`${API_URL}/consume`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                foodName: selectedFood.name,
                quantity,
                unit
            })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || result.detail || "Could not record usage.");
        }

        showToast("Food usage recorded successfully!");

        $("usageForm").reset();
        $("usageAvailable").value = "";
        $("usageUnit").value = "";

        await loadFoods();
        await loadUsageHistory();

    } catch (error) {
        showToast(error.message || "Could not record food usage.", "error");
        console.error("Record usage error:", error);

    } finally {
        button.disabled = false;
        button.textContent = "Record Usage";
    }
});

/* USAGE HISTORY */

async function loadUsageHistory() {
    const historyList = $("historyList");
    if (!historyList) return;

    try {
        const response = await apiFetch(`${API_URL}/usage-history`);

        if (!response.ok) {
            if (response.status === 401) {
                window.location.href = "login.html";
                return;
            }

            throw new Error(await response.text());
        }

        const history = await response.json();
        const grouped = new Map();

        history.forEach((item, index) => {
            const key = item.transaction_id || `legacy-${item.id || index}`;

            if (!grouped.has(key)) {
                grouped.set(key, []);
            }

            grouped.get(key).push(item);
        });

        let html = "";

        grouped.forEach((items, transactionId) => {
            items.forEach((item, index) => {
                const usedOn = item.used_at
                    ? new Date(item.used_at).toLocaleString("en-IN")
                    : "—";

                const remaining = item.remaining_quantity_after == null
                    ? "—"
                    : `${formatQuantity(item.remaining_quantity_after)} ${escapeHtml(item.unit)}`;

                const batchExpiry = formatDisplayDate(item.batch_expiry_date);

                const status = item.remaining_quantity_after != null &&
                    Number(item.remaining_quantity_after) <= 0
                    ? "Batch Used"
                    : "Recorded";

                const actions = index === 0 && item.transaction_id
                    ? `<button type="button" class="history-edit-btn"
                            data-edit-usage="${escapeHtml(transactionId)}"
                            data-food="${escapeHtml(item.food_name)}"
                            data-unit="${escapeHtml(item.unit)}">Edit</button>

                       <button type="button" class="history-delete-btn"
                            data-delete-usage="${escapeHtml(transactionId)}">Delete</button>`
                    : (item.transaction_id ? "Same entry" : "Legacy record");

                html += `
                    <tr>
                        <td>${escapeHtml(item.food_name)}</td>
                        <td>${formatQuantity(item.quantity_used)} ${escapeHtml(item.unit)}</td>
                        <td>${remaining}</td>
                        <td>${escapeHtml(batchExpiry)}</td>
                        <td>${escapeHtml(usedOn)}</td>
                        <td>
                            <span class="status-pill ${status === "Batch Used" ? "used" : ""}">
                                ${status}
                            </span>
                        </td>
                        <td>${actions}</td>
                    </tr>
                `;
            });
        });

        historyList.innerHTML = html || `
            <tr><td colspan="7" class="muted">No usage recorded yet.</td></tr>
        `;

        if ($("historyEmptyMessage")) {
            $("historyEmptyMessage").hidden = history.length > 0;
        }

        historyList.querySelectorAll("[data-edit-usage]").forEach(button => {
            button.addEventListener("click", () => {
                editUsage(
                    button.dataset.editUsage,
                    button.dataset.food,
                    button.dataset.unit
                );
            });
        });

        historyList.querySelectorAll("[data-delete-usage]").forEach(button => {
            button.addEventListener("click", () => {
                deleteUsage(button.dataset.deleteUsage);
            });
        });

    } catch (error) {
        historyList.innerHTML = `
            <tr><td colspan="7" class="muted">Could not load usage history.</td></tr>
        `;

        console.error("Usage history error:", error);
    }
}


/* EDIT USAGE HISTORY - CUSTOM MODAL */

async function editUsage(transactionId, foodName, unit) {
    try {
        const currentRows = await apiFetch(`${API_URL}/usage-history`);

        if (!currentRows.ok) {
            showToast("Could not load this usage entry.", "error");
            return;
        }

        const history = await currentRows.json();

        const rows = history.filter(item =>
            String(item.transaction_id) === String(transactionId)
        );

        const currentTotal = rows.reduce(
            (sum, item) => sum + Number(item.quantity_used || 0),
            0
        );

        if (!rows.length) {
            showToast("Usage entry not found.", "error");
            return;
        }

        // Remove an already-open modal, if any
        document.getElementById("usageEditOverlay")?.remove();

        // Add modal styles
        if (!document.getElementById("usageEditStyles")) {
            const style = document.createElement("style");
            style.id = "usageEditStyles";
            style.textContent = `
                .usage-edit-overlay {
                    position: fixed;
                    inset: 0;
                    background: rgba(20, 35, 25, 0.48);
                    backdrop-filter: blur(4px);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    z-index: 999999;
                    padding: 20px;
                }

                .usage-edit-modal {
                    width: 100%;
                    max-width: 420px;
                    background: #ffffff;
                    border-radius: 18px;
                    padding: 28px;
                    box-shadow: 0 20px 60px rgba(0,0,0,0.18);
                    animation: usageModalIn 0.2s ease;
                    font-family: inherit;
                }

                @keyframes usageModalIn {
                    from { opacity: 0; transform: translateY(12px) scale(.98); }
                    to { opacity: 1; transform: translateY(0) scale(1); }
                }

                .usage-edit-modal h3 {
                    margin: 0 0 7px;
                    color: #244b36;
                    font-size: 21px;
                }

                .usage-edit-modal .usage-subtitle {
                    color: #78847c;
                    font-size: 13px;
                    margin: 0 0 22px;
                    line-height: 1.5;
                }

                .usage-edit-modal .usage-food-name {
                    background: #f1f7f2;
                    border: 1px solid #e1ece3;
                    border-radius: 10px;
                    padding: 12px 14px;
                    margin-bottom: 18px;
                    color: #315b40;
                    font-weight: 600;
                }

                .usage-edit-modal label {
                    display: block;
                    color: #34483a;
                    font-size: 13px;
                    font-weight: 600;
                    margin-bottom: 8px;
                }

                .usage-edit-modal input {
                    width: 100%;
                    box-sizing: border-box;
                    padding: 12px 13px;
                    border: 1px solid #dce5de;
                    border-radius: 9px;
                    outline: none;
                    font-size: 15px;
                    margin-bottom: 22px;
                }

                .usage-edit-modal input:focus {
                    border-color: #4d9364;
                    box-shadow: 0 0 0 3px rgba(77,147,100,.12);
                }

                .usage-edit-actions {
                    display: flex;
                    justify-content: flex-end;
                    gap: 10px;
                }

                .usage-edit-actions button {
                    border: none;
                    border-radius: 9px;
                    padding: 11px 17px;
                    cursor: pointer;
                    font-size: 13px;
                    font-weight: 600;
                }

                .usage-cancel-btn {
                    background: #f0f2f0;
                    color: #536057;
                }

                .usage-save-btn {
                    background: #397b50;
                    color: white;
                }

                .usage-save-btn:disabled {
                    opacity: .6;
                    cursor: not-allowed;
                }
            `;
            document.head.appendChild(style);
        }

        // Create modal
        const overlay = document.createElement("div");
        overlay.id = "usageEditOverlay";
        overlay.className = "usage-edit-overlay";

        overlay.innerHTML = `
            <div class="usage-edit-modal" role="dialog"
                aria-modal="true" aria-labelledby="usageEditTitle">

                <h3 id="usageEditTitle">Edit Usage</h3>
                <p class="usage-subtitle">
                    Update the quantity you consumed.
                </p>

                <div class="usage-food-name">
                    ${escapeHtml(foodName)} · ${escapeHtml(unit)}
                </div>

                <label for="editUsageQuantity">
                    Total Quantity Used
                </label>

                <input
                    type="number"
                    id="editUsageQuantity"
                    min="0.01"
                    step="0.01"
                    value="${formatQuantity(currentTotal)}"
                    autocomplete="off"
                >

                <div class="usage-edit-actions">
                    <button type="button" class="usage-cancel-btn"
                        id="cancelUsageEdit">Cancel</button>

                    <button type="button" class="usage-save-btn"
                        id="saveUsageEdit">Save Changes</button>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);

        const quantityInput = document.getElementById("editUsageQuantity");
        const cancelButton = document.getElementById("cancelUsageEdit");
        const saveButton = document.getElementById("saveUsageEdit");

        const closeModal = () => overlay.remove();

        cancelButton.addEventListener("click", closeModal);

        overlay.addEventListener("click", event => {
            if (event.target === overlay) closeModal();
        });

        quantityInput.focus();
        quantityInput.select();

        saveButton.addEventListener("click", async () => {
            const quantity = Number(quantityInput.value);

            if (
                quantityInput.value.trim() === "" ||
                !Number.isFinite(quantity) ||
                quantity <= 0
            ) {
                showToast("Enter a valid quantity greater than zero.", "error");
                quantityInput.focus();
                return;
            }

            saveButton.disabled = true;
            saveButton.textContent = "Saving...";

            try {
                const response = await apiFetch(
                    `${API_URL}/usage-history/${encodeURIComponent(transactionId)}`,
                    {
                        method: "PUT",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            foodName,
                            quantity,
                            unit
                        })
                    }
                );

                const message = await response.text();

                if (!response.ok) {
                    throw new Error(message || "Could not edit usage entry.");
                }

                closeModal();
                showToast("Usage entry updated successfully.");

                await loadFoods();
                await loadUsageHistory();

            } catch (error) {
                showToast(error.message || "Could not edit usage entry.", "error");
                console.error("Edit usage error:", error);

                saveButton.disabled = false;
                saveButton.textContent = "Save Changes";
            }
        });

    } catch (error) {
        showToast("Could not open the edit window.", "error");
        console.error("Edit usage modal error:", error);
    }
}

/* INITIAL SETUP */

async function initializeFoodSaver() {
    const loggedIn = await checkLogin();

    if (!loggedIn) return;

    $("todayLabel").textContent = new Date().toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
    });

    $("purchaseDate").value = getToday();
    $("purchaseDate").max = getToday();
    $("expiryDate").min = getToday();

    $("purchaseDate").addEventListener("change", function() {
        $("expiryDate").min = $("purchaseDate").value;
    });

    await loadFoods();
    await loadUsageHistory();
}

initializeFoodSaver();

/* FOOD SAVER AI CHATBOT */

const chatForm = $("chatForm");
const chatInput = $("chatInput");
const chatMessages = $("chatMessages");
const sendChatBtn = $("sendChatBtn");

function addChatMessage(sender, message) {
    const messageDiv = document.createElement("div");
    messageDiv.className = `chat-message ${sender}-message`;

    const avatar = document.createElement("div");
    avatar.className = "chat-avatar";
    avatar.textContent = sender === "user" ? "👤" : "🌿";

    const bubble = document.createElement("div");
    bubble.className = "chat-bubble";
    bubble.textContent = message;

    messageDiv.appendChild(avatar);
    messageDiv.appendChild(bubble);

    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;

    return bubble;
}

if (chatForm && chatInput && chatMessages && sendChatBtn) {
    chatForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const message = chatInput.value.trim();

        if (!message) {
            return;
        }

        addChatMessage("user", message);

        chatInput.value = "";
        chatInput.disabled = true;

        sendChatBtn.disabled = true;
        sendChatBtn.textContent = "Sending...";

        const loadingBubble = addChatMessage("ai", "Thinking...");

        try {
            const response = await apiFetch(
                "http://127.0.0.1:8080/api/chat/ask",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        message: message
                    })
                }
            );

            const result = await response.json().catch(() => ({}));

            if (response.status === 401) {
                window.location.href = "login.html";
                return;
            }

            if (!response.ok) {
                throw new Error(
                    result.detail ||
                    result.message ||
                    "AI assistant is temporarily unavailable."
                );
            }

            loadingBubble.textContent =
                result.answer || "I couldn't generate an answer. Please try again.";

        } catch (error) {
            loadingBubble.textContent =
                error.message || "Could not connect to FoodSaver AI.";

            console.error("Chatbot error:", error);

        } finally {
            chatInput.disabled = false;
            sendChatBtn.disabled = false;
            sendChatBtn.textContent = "Send ➤";

            chatInput.focus();
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }
    });

} else {
    console.warn("FoodSaver AI chat elements were not found in the HTML.");
}