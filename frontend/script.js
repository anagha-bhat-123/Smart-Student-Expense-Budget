
// ==========================================
// STUDENT EXPENSE TRACKER
// Frontend connected to Java Backend
// ==========================================

const API_BASE = "https://spendwise-backend-7bwf.onrender.com/api";

const categories = [
    "Food",
    "Travel",
    "Shopping",
    "Entertainment",
    "Others"
];

let monthlyBudget = 0;

let budgets = {
    Food: 0,
    Travel: 0,
    Shopping: 0,
    Entertainment: 0,
    Others: 0
};

let expenses = [];
let expenseChart = null;
let currentSearch = "";

// ==========================================
// API HELPER
// ==========================================

async function apiRequest(endpoint, options = {}) {
    const response = await fetch(API_BASE + endpoint, options);

    const text = await response.text();

    let data = {};
    try {
        data = text ? JSON.parse(text) : {};
    } catch {
        data = { message: text };
    }

    if (!response.ok) {
        throw new Error(data.message || "Server request failed.");
    }

    return data;
}

function formOptions(values) {
    return {
        method: "POST",
        headers: {
            "Content-Type": "application/x-www-form-urlencoded"
        },
        body: new URLSearchParams(values)
    };
}

// ==========================================
// LOAD DATA FROM JAVA BACKEND
// ==========================================

async function loadData() {
    try {
        const [expenseData, budgetData] = await Promise.all([
            apiRequest("/expenses"),
            apiRequest("/budget")
        ]);

        expenses = Array.isArray(expenseData)
            ? expenseData
            : (expenseData.expenses || []);

        expenses = expenses.map(expense => ({
            ...expense,
            amount: Number(expense.amount),
            note: expense.note || ""
        }));

        monthlyBudget = Number(budgetData.monthlyBudget || 0);

        budgets = {
            Food: 0,
            Travel: 0,
            Shopping: 0,
            Entertainment: 0,
            Others: 0,
            ...(budgetData.allocations || {})
        };

        // Show saved budget in the form
        document.getElementById("monthlyBudget").value =
            monthlyBudget || "";

        categories.forEach(category => {
            const id = category.toLowerCase() + "Budget";

            document.getElementById(id).value =
                budgets[category] || "";
        });

        updateDashboard();
        updateBudgetProgress();
        updateReports();

        console.log("Data loaded successfully from Java backend.");

    } catch (error) {
        console.error("Backend connection error:", error);

        alert(
            "Could not load data from Java backend. " +
            "Please make sure your Java server is running."
        );
    }
}

// ==========================================
// NAVIGATION
// ==========================================

function showPage(pageName) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.remove("active");
    });

    document.querySelectorAll(".nav-link").forEach(button => {
        button.classList.remove("active");
    });

    document.getElementById(pageName).classList.add("active");

    const selectedButton = document.querySelector(
        `.nav-link[data-page="${pageName}"]`
    );

    if (selectedButton) {
        selectedButton.classList.add("active");
    }

    updateDashboard();
    updateReports();
    updateBudgetProgress();
}

document.querySelectorAll(".nav-link").forEach(button => {
    button.addEventListener("click", () => {
        showPage(button.dataset.page);
    });
});

// ==========================================
// DATE SETUP
// ==========================================

function getLocalDate() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

const today = new Date();
const currentMonth = getLocalDate().slice(0, 7);

document.getElementById("expenseDate").value = getLocalDate();
document.getElementById("homeMonth").value = currentMonth;
document.getElementById("reportMonth").value = currentMonth;

// ==========================================
// HELPER FUNCTIONS
// ==========================================

function formatCurrency(amount) {
    return "₹" + Number(amount).toLocaleString("en-IN", {
        maximumFractionDigits: 2
    });
}

function getSelectedMonth() {
    return document.getElementById("homeMonth").value;
}

function getMonthExpenses(month) {
    return expenses.filter(expense =>
        expense.date.startsWith(month)
    );
}

function getTotalSpent(list) {
    return list.reduce((total, expense) =>
        total + Number(expense.amount), 0
    );
}

function getSavings(month) {
    return monthlyBudget - getTotalSpent(getMonthExpenses(month));
}

// ==========================================
// SAVE BUDGET TO JAVA BACKEND
// ==========================================

document.getElementById("saveBudget").addEventListener("click", async () => {
    const newBudget = Number(
        document.getElementById("monthlyBudget").value
    );

    const newAllocations = {};

    categories.forEach(category => {
        const id = category.toLowerCase() + "Budget";

        newAllocations[category] =
            Number(document.getElementById(id).value);
    });

    const allocated = Object.values(newAllocations)
        .reduce((total, value) => total + value, 0);

    const message = document.getElementById("budgetMessage");

    if (!Number.isFinite(newBudget) || newBudget <= 0) {
        message.textContent = "Please enter a valid monthly budget.";
        return;
    }

    if (Object.values(newAllocations).some(value =>
        !Number.isFinite(value) || value < 0
    )) {
        message.textContent = "Please enter valid category amounts.";
        return;
    }

    if (allocated > newBudget) {
        message.textContent =
            "Category allocations cannot exceed your monthly budget.";
        return;
    }

    const formData = {
        monthlyBudget: newBudget,
        ...newAllocations
    };

    try {
        await apiRequest("/budget", formOptions(formData));

        monthlyBudget = newBudget;
        budgets = newAllocations;

        message.textContent = "Budget saved successfully! 🎉";

        updateDashboard();
        updateBudgetProgress();
        updateReports();

    } catch (error) {
        message.textContent = "Could not save budget: " + error.message;
    }
});

// ==========================================
// BUDGET PROGRESS
// ==========================================

function updateBudgetProgress() {
    const container = document.getElementById("budgetProgress");

    container.innerHTML = "";

    categories.forEach(category => {
        const allocation = Number(budgets[category] || 0);

        const spent = getTotalSpent(
            expenses.filter(expense =>
                expense.category === category &&
                expense.date.startsWith(getSelectedMonth())
            )
        );

        const percentage = allocation > 0
            ? Math.min((spent / allocation) * 100, 100)
            : 0;

        const item = document.createElement("div");

        item.className = "progress-item";

        item.innerHTML = `
            <div class="progress-info">
                <span>${category}</span>
                <span>${formatCurrency(spent)} / ${formatCurrency(allocation)}</span>
            </div>

            <div class="progress-bar">
                <div class="progress-fill"
                     style="width:${percentage}%">
                </div>
            </div>
        `;

        container.appendChild(item);
    });
}

// ==========================================
// ADD EXPENSE TO JAVA BACKEND
// ==========================================

document.getElementById("addExpense").addEventListener("click", async () => {
    const date = document.getElementById("expenseDate").value;
    const category = document.getElementById("expenseCategory").value;
    const amount = Number(
        document.getElementById("expenseAmount").value
    );
    const note = document.getElementById("expenseNote").value.trim();

    const message = document.getElementById("expenseMessage");

    if (!date || !category || !Number.isFinite(amount) || amount <= 0) {
        message.textContent =
            "Please enter a valid date, category and amount.";
        return;
    }

    try {
        await apiRequest("/expenses", formOptions({
            date,
            category,
            amount,
            note
        }));

        message.textContent = "Expense added successfully! 💗";

        document.getElementById("expenseAmount").value = "";
        document.getElementById("expenseCategory").value = "";
        document.getElementById("expenseNote").value = "";

        await loadData();

    } catch (error) {
        message.textContent = "Could not add expense: " + error.message;
    }
});

// ==========================================
// UPDATE HOME DASHBOARD
// ==========================================

function updateDashboard() {
    const month = getSelectedMonth();

    const monthExpenses = getMonthExpenses(month);
    const spent = getTotalSpent(monthExpenses);
    const savings = getSavings(month);

    const alerts = categories.filter(category => {
        const categorySpent = getTotalSpent(
            monthExpenses.filter(expense =>
                expense.category === category
            )
        );

        return budgets[category] > 0 &&
            categorySpent > budgets[category];

    }).length;

    document.getElementById("homeBudget").textContent =
        formatCurrency(monthlyBudget);

    document.getElementById("homeSpent").textContent =
        formatCurrency(spent);

    document.getElementById("homeSavings").textContent =
        formatCurrency(savings);

    document.getElementById("homeAlerts").textContent = alerts;
}

// ==========================================
// REPORTS
// ==========================================

function updateReports() {
    const month = document.getElementById("reportMonth").value;

    const monthExpenses = getMonthExpenses(month);
    const spent = getTotalSpent(monthExpenses);

    document.getElementById("reportBudget").textContent =
        formatCurrency(monthlyBudget);

    document.getElementById("reportSpent").textContent =
        formatCurrency(spent);

    document.getElementById("reportSavings").textContent =
        formatCurrency(monthlyBudget - spent);

    // Apply search to transaction table
    const tableExpenses = currentSearch
        ? expenses.filter(matchesSearch)
        : monthExpenses;

    updateTransactionTable(tableExpenses);
    updateChart(monthExpenses);
}

// ==========================================
// TRANSACTION TABLE
// ==========================================

function updateTransactionTable(list) {
    const table = document.getElementById("transactionTable");

    table.innerHTML = "";

    if (list.length === 0) {
        table.innerHTML = `
            <tr>
                <td colspan="4">No expenses found.</td>
            </tr>
        `;
        return;
    }

    [...list].reverse().forEach(expense => {
        const row = document.createElement("tr");

        [
            expense.date,
            expense.category,
            formatCurrency(expense.amount),
            expense.note || "-"
        ].forEach(value => {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        });

        table.appendChild(row);
    });
}

// ==========================================
// CATEGORY CHART
// ==========================================

function updateChart(list) {
    const totals = categories.map(category =>
        list.filter(expense =>
            expense.category === category
        ).reduce((sum, expense) =>
            sum + Number(expense.amount), 0
        )
    );

    const canvas = document.getElementById("expenseChart");

    if (!canvas || typeof Chart === "undefined") {
        return;
    }

    if (expenseChart) {
        expenseChart.destroy();
    }

    expenseChart = new Chart(canvas, {
        type: "doughnut",

        data: {
            labels: categories,

            datasets: [{
                data: totals,
                backgroundColor: [
                    "#a99af5",
                    "#ffabc9",
                    "#9cdbb7",
                    "#ffd77e",
                    "#91c8ed"
                ],
                borderWidth: 2,
                borderColor: "#ffffff"
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: true,

            plugins: {
                legend: {
                    position: "bottom"
                }
            }
        }
    });
}

// ==========================================
// SEARCH EXPENSES
// ==========================================

function matchesSearch(expense) {
    const keyword = currentSearch;

    return (
        expense.category.toLowerCase().includes(keyword) ||
        (expense.note || "").toLowerCase().includes(keyword) ||
        expense.date.includes(keyword)
    );
}

document.getElementById("searchInput")
    .addEventListener("input", event => {
        currentSearch = event.target.value.trim().toLowerCase();

        showPage("reports");
    });

// ==========================================
// MONTH FILTERS
// ==========================================

document.getElementById("homeMonth")
    .addEventListener("change", () => {
        updateDashboard();
        updateBudgetProgress();
    });

document.getElementById("reportMonth")
    .addEventListener("change", updateReports);

// ==========================================
// INITIAL DISPLAY
// ==========================================

showPage("home");
loadData();
