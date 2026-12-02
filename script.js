
/* =========================================================
   FOCUSFLOW v1
   PERSONAL PRODUCTIVITY WORKSPACE
   No authentication | Local browser storage
========================================================= */

"use strict";

/* =========================================================
   01. DOM UTILITIES
========================================================= */

const $ = (selector) => document.querySelector(selector);

const $$ = (selector) =>
    Array.from(document.querySelectorAll(selector));

const byId = (id) => document.getElementById(id);

function setText(id, value) {
    const element = byId(id);

    if (element) {
        element.textContent = value;
    }
}

function setHidden(selector, hidden) {
    const element = $(selector);

    if (element) {
        element.hidden = hidden;
    }
}

function refreshIcons() {
    if (window.lucide) {
        window.lucide.createIcons();
    }
}

function escapeHTML(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        (character) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]
    );
}

function createId() {
    return window.crypto?.randomUUID?.() ||
        Date.now().toString(36) +
        Math.random().toString(36).slice(2);
}

function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}

/* =========================================================
   02. STORAGE
========================================================= */

const STORAGE = {
    tasks: "focusflow_tasks",
    sessions: "focusflow_sessions",
    habits: "focusflow_v1_habits",
    profile: "focusflow_v1_profile",
    settings: "focusflow_v1_settings",
    quotes: "focusflow_v1_quotes",
    timer: "focusflow_v1_timer",
    theme: "focusflow_theme"
};

function readStorage(key, fallback) {
    try {
        const value = localStorage.getItem(key);

        if (value === null) {
            return fallback;
        }

        return JSON.parse(value);

    } catch {
        return fallback;
    }
}

function writeStorage(key, value) {
    try {
        localStorage.setItem(
            key,
            JSON.stringify(value)
        );

        return true;

    } catch (error) {
        console.error("Storage error:", error);

        showToast(
            "Unable to save. Browser storage may be full."
        );

        return false;
    }
}

function readLegacyArray(keys) {
    for (const key of keys) {
        const value = readStorage(key, null);

        if (Array.isArray(value)) {
            return value;
        }
    }

    return [];
}

/* =========================================================
   03. DATE UTILITIES
========================================================= */

function dateKey(date = new Date()) {
    const year = date.getFullYear();

    const month = String(
        date.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
        date.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function parseDate(value) {
    if (
        typeof value === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
        const [year, month, day] =
            value.split("-").map(Number);

        return new Date(year, month - 1, day);
    }

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? new Date()
        : date;
}

function normalizeDate(value) {
    return value ? dateKey(parseDate(value)) : dateKey();
}

function addDays(date, amount) {
    const result = new Date(date);

    result.setDate(result.getDate() + amount);

    return result;
}

function startOfWeek(date = new Date()) {
    const result = new Date(date);

    const day = (result.getDay() + 6) % 7;

    result.setDate(result.getDate() - day);

    result.setHours(0, 0, 0, 0);

    return result;
}

function getWeek(offset = 0) {
    const start = addDays(
        startOfWeek(),
        offset * 7
    );

    return Array.from(
        { length: 7 },
        (_, index) => addDays(start, index)
    );
}

function formatDate(value, options = {}) {
    return parseDate(value).toLocaleDateString(
        "en-US",
        {
            month: "short",
            day: "numeric",
            ...options
        }
    );
}

function formatWeek(dates) {
    return `${formatDate(dates[0])} – ${
        formatDate(dates[6], { year: "numeric" })
    }`;
}

function formatDuration(minutes) {
    const total = Math.max(
        0,
        Math.round(minutes || 0)
    );

    const hours = Math.floor(total / 60);

    const remaining = total % 60;

    if (!hours) {
        return `${remaining}m`;
    }

    return remaining
        ? `${hours}h ${remaining}m`
        : `${hours}h`;
}

/* =========================================================
   04. DATA NORMALIZATION
========================================================= */

const CATEGORIES = [
    "personal",
    "work",
    "study",
    "health",
    "other"
];

const PRIORITIES = [
    "low",
    "medium",
    "high"
];

function normalizeTask(task) {
    if (!task || typeof task !== "object") {
        return null;
    }

    const text = String(
        task.text ??
        task.title ??
        task.name ??
        ""
    ).trim().slice(0, 150);

    if (!text) {
        return null;
    }

    const category = String(
        task.category || "personal"
    ).toLowerCase();

    const priority = String(
        task.priority || "medium"
    ).toLowerCase();

    const completed =
        task.completed === true ||
        task.done === true ||
        task.status === "completed";

    return {
        id: String(task.id || createId()),

        text,
        description: String(task.description ?? "").trim().slice(0, 1000),
        effort: ["light", "moderate", "deep"].includes(task.effort) ? task.effort : "moderate",
        date: normalizeDate(
            task.date ||
            task.dueDate ||
            task.scheduledDate ||
            task.createdAt
        ),

        category: CATEGORIES.includes(category)
            ? category
            : "other",

        priority: PRIORITIES.includes(priority)
            ? priority
            : "medium",

        completed,

        createdAt:
            task.createdAt ||
            new Date().toISOString(),

        completedAt: completed
            ? (
                task.completedAt ||
                task.completedDate ||
                task.date ||
                task.dueDate ||
                new Date().toISOString()
            )
            : null
    };
}

function normalizeHabit(habit) {
    if (!habit || typeof habit !== "object") {
        return null;
    }

    const name = String(
        habit.name || habit.title || ""
    ).trim().slice(0, 80);

    if (!name) {
        return null;
    }

    const checks = {};

    if (habit.checks && typeof habit.checks === "object") {
        Object.entries(habit.checks).forEach(
            ([key, value]) => {
                if (
                    /^\d{4}-\d{2}-\d{2}$/.test(key) &&
                    value === true
                ) {
                    checks[key] = true;
                }
            }
        );
    }

    return {
        id: String(habit.id || createId()),
        name,
        createdAt: normalizeDate(habit.createdAt),
        checks
    };
}

function normalizeSession(session) {
    if (!session || typeof session !== "object") {
        return null;
    }

    const minutes = Number(
        session.minutes ??
        session.duration ??
        session.focusMinutes ??
        0
    );

    if (!Number.isFinite(minutes) || minutes <= 0) {
        return null;
    }

    return {
        id: String(session.id || createId()),
        date: normalizeDate(
            session.date || session.completedAt
        ),
        minutes: clamp(minutes, 1, 180)
    };
}

function normalizeProfile(profile) {
    return {
        name: String(
            profile?.name || ""
        ).trim().slice(0, 60),

        image:
            typeof profile?.image === "string" &&
            /^data:image\/(png|jpeg|webp);base64,/i.test(
                profile.image
            ) &&
            profile.image.length < 1500000
                ? profile.image
                : ""
    };
}

/* =========================================================
   05. APPLICATION STATE
========================================================= */

let tasks = readLegacyArray([
    STORAGE.tasks,
    "focusflow-tasks",
    "focusflowTasks",
    "focusflow_tasks_v2",
    "focusflow-tasks-v2",
    "focusTasks",
    "tasks"
]).map(normalizeTask).filter(Boolean);

let sessions = readLegacyArray([
    STORAGE.sessions,
    "focusflow-sessions",
    "focusflowSessions",
    "focusSessions"
]).map(normalizeSession).filter(Boolean);

let habits = readLegacyArray([
    STORAGE.habits
]).map(normalizeHabit).filter(Boolean);

let profile = normalizeProfile(
    readStorage(STORAGE.profile, {})
);

const DEFAULT_SETTINGS = {
    focus: 25,
    short: 5,
    long: 15,
    autoStart: false,
    sound: true
};

function normalizeSettings(value = {}) {
    return {
        focus: clamp(
            Math.round(Number(value.focus) || 25),
            1,
            180
        ),

        short: clamp(
            Math.round(Number(value.short) || 5),
            1,
            180
        ),

        long: clamp(
            Math.round(Number(value.long) || 15),
            1,
            180
        ),

        autoStart: value.autoStart === true,

        sound: value.sound !== false
    };
}

let settings = normalizeSettings(
    readStorage(
        STORAGE.settings,
        DEFAULT_SETTINGS
    )
);

let currentView = "dashboard";

let currentFilter = "all";

let currentDateFilter = "today";

let selectedDate = dateKey();

let editingTaskId = null;

let habitWeekOffset = 0;

let calendarDate = new Date();

let calendarSelectedDate = dateKey();

let toastTimeout = null;

/* =========================================================
   06. SAVE FUNCTIONS
========================================================= */

function saveTasks() {
    return writeStorage(STORAGE.tasks, tasks);
}

function saveSessions() {
    return writeStorage(STORAGE.sessions, sessions);
}

function saveHabits() {
    return writeStorage(STORAGE.habits, habits);
}

function saveProfile() {
    return writeStorage(STORAGE.profile, profile);
}

function saveSettings() {
    return writeStorage(STORAGE.settings, settings);
}

/* =========================================================
   07. TOAST NOTIFICATIONS
========================================================= */

function showToast(message) {
    const toast = byId("toast");

    if (!toast) return;

    clearTimeout(toastTimeout);

    toast.textContent = message;

    toast.classList.add("show");

    toastTimeout = setTimeout(() => {
        toast.classList.remove("show");
    }, 3200);
}

/* =========================================================
   08. THEME MANAGEMENT
========================================================= */

function getTheme() {
    try {
        const keys = [
            STORAGE.theme,
            "focusflow-theme",
            "focusflowTheme",
            "theme"
        ];

        for (const key of keys) {
            const raw = localStorage.getItem(key);

            if (raw === null) continue;

            let value = raw;

            try {
                value = JSON.parse(raw);
            } catch {}

            if (value === "dark" || value === "light") {
                return value;
            }
        }

    } catch {}

    return "dark";
}

let currentTheme = getTheme();

function applyTheme(theme) {
    currentTheme = theme === "light"
        ? "light"
        : "dark";

    document.body.classList.toggle(
        "dark-mode",
        currentTheme === "dark"
    );

    document.documentElement.dataset.theme =
        currentTheme;

    const button = byId("theme-toggle");

    if (button) {
        const dark = currentTheme === "dark";

        button.innerHTML = `
            <i data-lucide="${dark ? "sun" : "moon"}"></i>
        `;

        button.setAttribute(
            "aria-label",
            dark
                ? "Switch to light mode"
                : "Switch to dark mode"
        );

        button.title = dark
            ? "Light mode"
            : "Dark mode";
    }

    writeStorage(STORAGE.theme, currentTheme);

    refreshIcons();
}

function toggleTheme() {
    applyTheme(
        currentTheme === "dark"
            ? "light"
            : "dark"
    );
}

/* =========================================================
   09. MOBILE SIDEBAR
========================================================= */

function openSidebar() {
    byId("sidebar").classList.add("open");

    byId("sidebar-overlay").hidden = false;

    byId("menu-toggle").setAttribute(
        "aria-expanded",
        "true"
    );

    document.body.classList.add("sidebar-open");
}

function closeSidebar() {
    byId("sidebar").classList.remove("open");

    byId("sidebar-overlay").hidden = true;

    byId("menu-toggle").setAttribute(
        "aria-expanded",
        "false"
    );

    document.body.classList.remove("sidebar-open");
}

/* =========================================================
   10. PAGE NAVIGATION
========================================================= */

const PAGE_TITLES = {
    overview: [
        "Your overview.",
        "Understand your progress and build momentum."
    ],

    dashboard: [
        "Make today count.",
        "A little progress every day goes a long way."
    ],

    all: [
        "My tasks.",
        "Make space for what matters."
    ],

    pending: [
        "Pending tasks.",
        "One step closer to your goals."
    ],

    completed: [
        "Completed tasks.",
        "Celebrate every little victory."
    ],

    focus: [
        "Find your focus.",
        "Give your attention to one thing at a time."
    ],

    habits: [
        "Build better habits.",
        "Consistency creates lasting change."
    ],

    analytics: [
        "Your progress.",
        "See how far you have come."
    ],

    profile: [
        "Your workspace.",
        "Make FocusFlow your own."
    ]
};

function navigate(view, preserveFilters = false) {
    if (view === "calendar") {
        openCalendar();
        closeSidebar();
        return;
    }

    if (!PAGE_TITLES[view]) {
        view = "dashboard";
    }

    currentView = view;
    if (view === "habits") habitWeekOffset = 0;

    const taskViews = [
        "dashboard",
        "all",
        "pending",
        "completed"
    ];

    const showTasks = taskViews.includes(view);

    const showFocus =
        view === "dashboard" ||
        view === "focus";

    const showAnalytics =
        view === "dashboard" ||
        view === "analytics";

    setHidden(
        "#overview-page",
        view !== "overview"
    );

    setHidden(
        "#habits-page",
        view !== "habits"
    );

    setHidden(
        "#profile-page",
        view !== "profile"
    );

    setHidden(
        ".stats-grid",
        view !== "dashboard"
    );

    setHidden(
        "#tasks-section",
        !showTasks
    );

    setHidden(
        "#focus-section",
        !showFocus
    );

    setHidden(
        ".bento-grid",
        !showTasks && !showFocus
    );

    setHidden(
        "#analytics-section",
        !showAnalytics
    );

    setHidden(
        ".reminder-card",
        view !== "dashboard"
    );

    $$(".nav-item").forEach(button => {
        const active = button.dataset.view === view;

        button.classList.toggle("active", active);

        if (active) {
            button.setAttribute("aria-current", "page");
        } else {
            button.removeAttribute("aria-current");
        }
    });

    if (!preserveFilters) {
        if (view === "dashboard") {
            currentFilter = "all";
            currentDateFilter = "today";
        }

        if (view === "all") {
            currentFilter = "all";
            currentDateFilter = "all";
        }

        if (view === "pending") {
            currentFilter = "pending";
            currentDateFilter = "all";
        }

        if (view === "completed") {
            currentFilter = "completed";
            currentDateFilter = "all";
        }
    }

    const [title, subtitle] = PAGE_TITLES[view];

    $(".header-content h2").textContent = title;

    $(".header-content .subtitle").textContent =
        subtitle;

    closeSidebar();

    renderAll();

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });
}

/* =========================================================
   11. TASK MANAGEMENT
========================================================= */

function addTask(event) {
    event.preventDefault();

    const input = byId("task-input");

    const text = input.value.trim();

    if (!text) {
        showToast("Enter a task first.");
        return;
    }

    const task = normalizeTask({
        id: createId(),

        text,
        description: byId("task-description").value,
        effort: byId("task-effort").value,

        date:
            byId("task-date").value ||
            dateKey(),

        category:
            byId("task-category").value,

        priority:
            byId("task-priority").value,

        completed: false,

        createdAt: new Date().toISOString()
    });

    tasks.unshift(task);

    saveTasks();

    input.value = "";
    byId("task-description").value = "";
    byId("task-effort").value = "moderate";

    if (
        currentFilter === "completed" ||
        currentDateFilter === "overdue"
    ) {
        currentFilter = "all";
        currentDateFilter = "all";

        navigate("all", true);

    } else if (
        currentDateFilter === "today" &&
        task.date !== dateKey()
    ) {
        currentDateFilter = "selected";

        selectedDate = task.date;
    }

    renderAll();

    showToast("Task added successfully.");

    input.focus();
}

function toggleTask(id) {
    const task = tasks.find(
        item => item.id === id
    );

    if (!task) return;

    task.completed = !task.completed;

    task.completedAt = task.completed
        ? new Date().toISOString()
        : null;

    saveTasks();

    renderAll();

    showToast(
        task.completed
            ? "Task completed. Great work!"
            : "Task marked as pending."
    );
}

function deleteTask(id) {
    const task = tasks.find(
        item => item.id === id
    );

    if (!task) return;

    if (!window.confirm(`Delete "${task.text}"?`)) {
        return;
    }

    tasks = tasks.filter(
        item => item.id !== id
    );

    saveTasks();

    renderAll();

    showToast("Task deleted.");
}

/* =========================================================
   12. EDIT TASK
========================================================= */

function openEditModal(id) {
    const task = tasks.find(
        item => item.id === id
    );

    if (!task) return;

    editingTaskId = id;

    byId("edit-input").value = task.text;
    byId("edit-description").value = task.description;
    byId("edit-effort").value = task.effort;

    byId("edit-date").value = task.date;

    byId("edit-category").value =
        task.category;

    byId("edit-priority").value =
        task.priority;

    const modal = byId("edit-modal");

    if (!modal.open) {
        modal.showModal();
    }

    byId("edit-input").focus();
}

function closeEditModal() {
    const modal = byId("edit-modal");

    if (modal.open) {
        modal.close();
    }

    editingTaskId = null;
}

function saveEditedTask(event) {
    event.preventDefault();

    const task = tasks.find(
        item => item.id === editingTaskId
    );

    if (!task) return;

    const text = byId("edit-input").value.trim();

    if (!text) return;

    task.text = text.slice(0, 150);
    task.description = byId("edit-description").value.trim().slice(0, 1000);
    task.effort = byId("edit-effort").value;

    task.date =
        byId("edit-date").value || dateKey();

    task.category =
        byId("edit-category").value;

    task.priority =
        byId("edit-priority").value;

    saveTasks();

    closeEditModal();

    renderAll();

    showToast("Task updated successfully.");
}

/* =========================================================
   13. TASK FILTERING
========================================================= */

function getFilteredTasks() {
    const today = dateKey();

    return tasks.filter(task => {
        if (
            currentFilter === "pending" &&
            task.completed
        ) {
            return false;
        }

        if (
            currentFilter === "completed" &&
            !task.completed
        ) {
            return false;
        }

        switch (currentDateFilter) {
            case "today":
                return task.date === today;

            case "upcoming":
                return task.date > today;

            case "overdue":
                return (
                    task.date < today &&
                    !task.completed
                );

            case "selected":
                return task.date === selectedDate;

            default:
                return true;
        }

    }).sort((a, b) => {
        if (a.completed !== b.completed) {
            return Number(a.completed) -
                Number(b.completed);
        }

        if (a.date !== b.date) {
            return a.date.localeCompare(b.date);
        }

        const priority = {
            high: 0,
            medium: 1,
            low: 2
        };

        return priority[a.priority] -
            priority[b.priority];
    });
}

function updateFilters() {
    $$(".filter-btn").forEach(button => {
        const active =
            button.dataset.filter === currentFilter;

        button.classList.toggle("active", active);

        button.setAttribute(
            "aria-pressed",
            String(active)
        );
    });

    byId("date-filter").value =
        currentDateFilter;

    byId("selected-date-banner").hidden =
        currentDateFilter !== "selected";

    setText(
        "selected-date-label",
        formatDate(selectedDate, {
            weekday: "long",
            year: "numeric"
        })
    );

    const labels = {
        today: "Your tasks scheduled for today.",
        all: "All your scheduled tasks.",
        upcoming: "Plan ahead and stay prepared.",
        overdue: "Give unfinished tasks another chance.",
        selected: `Tasks for ${formatDate(selectedDate)}.`
    };

    setText(
        "task-section-subtitle",
        labels[currentDateFilter]
    );
}

/* =========================================================
   14. RENDER TASKS
========================================================= */

function renderTasks() {
    const list = byId("task-list");

    const template = byId("task-template");

    const filtered = getFilteredTasks();

    list.replaceChildren();

    setText(
        "total-count",
        `${filtered.length} ${
            filtered.length === 1 ? "task" : "tasks"
        }`
    );

    byId("empty-state").hidden =
        filtered.length > 0;

    if (!filtered.length) {
        const empty = byId("empty-state");

        empty.querySelector("h3").textContent =
            tasks.length
                ? "Nothing here."
                : "A fresh start.";

        empty.querySelector("p").textContent =
            tasks.length
                ? "No tasks match your current filters."
                : "Add your first task and make today count.";
    }

    filtered.forEach(task => {
        const fragment =
            template.content.cloneNode(true);

        const item =
            fragment.querySelector(".task-item");

        item.dataset.id = task.id;

        item.classList.toggle(
            "completed",
            task.completed
        );

        const checkbox =
            item.querySelector(".task-checkbox");

        checkbox.classList.toggle(
            "checked",
            task.completed
        );

        checkbox.setAttribute(
            "aria-pressed",
            String(task.completed)
        );

        checkbox.setAttribute(
            "aria-label",
            task.completed
                ? "Mark as pending"
                : "Complete task"
        );

        item.querySelector(".task-text")
            .textContent = task.text;
        const description = item.querySelector(".task-description");
        description.textContent = task.description;
        description.hidden = !task.description;
        item.querySelector(".task-effort").textContent = EFFORT_LABELS[task.effort];

        const category =
            item.querySelector(".task-category");

        category.textContent =
            task.category.charAt(0).toUpperCase() +
            task.category.slice(1);

        category.classList.add(
            `category-${task.category}`
        );

        const dueDate =
            item.querySelector(".task-due-date");

        const today = dateKey();

        const tomorrow = dateKey(
            addDays(new Date(), 1)
        );

        dueDate.textContent =
            task.date === today
                ? "Today"
                : task.date === tomorrow
                    ? "Tomorrow"
                    : formatDate(task.date);

        dueDate.classList.toggle(
            "overdue",
            task.date < today &&
            !task.completed
        );

        const priority =
            item.querySelector(".priority-badge");

        priority.textContent =
            task.priority.charAt(0).toUpperCase() +
            task.priority.slice(1);

        priority.classList.add(
            `priority-${task.priority}`
        );

        checkbox.addEventListener(
            "click",
            () => toggleTask(task.id)
        );

        item.querySelector(".edit-task")
            .addEventListener(
                "click",
                () => openEditModal(task.id)
            );

        item.querySelector(".delete-task")
            .addEventListener(
                "click",
                () => deleteTask(task.id)
            );

        list.appendChild(fragment);
    });

    updateFilters();

    refreshIcons();
}


/* =========================================================
   15. PRODUCTIVITY STATISTICS
========================================================= */

function getCompletedDate(task) {
    return task.completedAt
        ? normalizeDate(task.completedAt)
        : task.date;
}

function getCompletionMap() {
    const map = {};

    tasks.forEach(task => {
        if (!task.completed) return;

        const day = getCompletedDate(task);

        map[day] = (map[day] || 0) + 1;
    });

    return map;
}

function getTaskStreak() {
    const completed = getCompletionMap();

    let date = new Date();

    let streak = 0;

    if (!completed[dateKey(date)]) {
        date = addDays(date, -1);
    }

    while (completed[dateKey(date)]) {
        streak++;

        date = addDays(date, -1);
    }

    return streak;
}


function renderStats() {
    const today = dateKey();

    const todayTasks = tasks.filter(
        task => task.date === today
    );

    const completedToday = tasks.filter(
        task =>
            task.completed &&
            getCompletedDate(task) === today
    );

    const pendingToday = todayTasks.filter(
        task => !task.completed
    );

    const completed = completedToday.length;

    const pending = pendingToday.length;

    const total = completed + pending;

    const percentage = total
        ? Math.round((completed / total) * 100)
        : 0;

    setText("progress-percent", `${percentage}%`);

    setText(
        "completed-count",
        String(completed).padStart(2, "0")
    );

    setText(
        "pending-count",
        String(pending).padStart(2, "0")
    );

    setText(
        "progress-details",
        `${completed} of ${total} tasks completed`
    );

    byId("progress-fill").style.width =
        `${percentage}%`;

    byId("progress-bar").setAttribute(
        "aria-valuenow",
        String(percentage)
    );

    let message = "Every small step counts.";

    if (percentage === 100) {
        message = "You made today count!";
    } else if (percentage >= 75) {
        message = "You're almost there.";
    } else if (percentage >= 50) {
        message = "Keep the momentum going.";
    } else if (percentage > 0) {
        message = "Progress is happening.";
    }

    setText("progress-message", message);

    const streak = getTaskStreak();

    setText(
        "streak-count",
        String(streak).padStart(2, "0")
    );

    setText(
        "streak-message",
        streak
            ? `${streak} ${streak === 1 ? "day" : "days"} of consistency.`
            : "Build your consistency."
    );
}


/* =========================================================
   16. INTERACTIVE CALENDAR
========================================================= */

function openCalendar() {
    calendarSelectedDate =
        selectedDate || dateKey();

    calendarDate = parseDate(
        calendarSelectedDate
    );

    renderCalendar();

    const modal = byId("calendar-modal");

    if (!modal.open) {
        modal.showModal();
    }
}

function closeCalendar() {
    const modal = byId("calendar-modal");

    if (modal.open) {
        modal.close();
    }
}

function changeCalendarMonth(amount) {
    calendarDate = new Date(
        calendarDate.getFullYear(),
        calendarDate.getMonth() + amount,
        1
    );

    renderCalendar();
}

function renderCalendar() {
    const year = calendarDate.getFullYear();

    const month = calendarDate.getMonth();

    const first = new Date(year, month, 1);

    const start = startOfWeek(first);

    setText(
        "calendar-month-year",
        first.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric"
        })
    );

    const grid = byId("calendar-grid");

    grid.replaceChildren();

    for (let index = 0; index < 42; index++) {
        const date = addDays(start, index);

        const key = dateKey(date);

        const dayTasks = tasks.filter(
            task => task.date === key
        );

        const button =
            document.createElement("button");

        button.type = "button";

        button.className = "calendar-day";

        if (date.getMonth() !== month) {
            button.classList.add("outside-month");
        }

        if (key === dateKey()) {
            button.classList.add("today");
        }

        if (key === calendarSelectedDate) {
            button.classList.add("selected");
        }

        button.setAttribute(
            "aria-label",
            `${formatDate(key, {
                weekday: "long",
                year: "numeric"
            })}, ${dayTasks.length} tasks`
        );

        const number =
            document.createElement("span");

        number.textContent = date.getDate();

        button.appendChild(number);

        const dots =
            document.createElement("span");

        dots.className = "calendar-dots";

        if (dayTasks.some(task => !task.completed)) {
            dots.innerHTML += `
                <span class="calendar-dot pending-dot"></span>
            `;
        }

        if (dayTasks.some(task => task.completed)) {
            dots.innerHTML += `
                <span class="calendar-dot completed-dot"></span>
            `;
        }

        button.appendChild(dots);

        button.addEventListener("click", () => {
            calendarSelectedDate = key;

            if (date.getMonth() !== month) {
                calendarDate = new Date(
                    date.getFullYear(),
                    date.getMonth(),
                    1
                );
            }

            renderCalendar();
        });

        grid.appendChild(button);
    }

    renderCalendarDetails();
}

function renderCalendarDetails() {
    const dayTasks = tasks.filter(
        task => task.date === calendarSelectedDate
    );

    setText(
        "calendar-selected-date",
        calendarSelectedDate === dateKey()
            ? "Today's tasks"
            : formatDate(calendarSelectedDate, {
                weekday: "long"
            })
    );

    setText(
        "calendar-task-count",
        `${dayTasks.length} ${
            dayTasks.length === 1 ? "task" : "tasks"
        }`
    );

    const list = byId("calendar-task-list");

    list.replaceChildren();

    byId("calendar-empty").hidden =
        dayTasks.length > 0;

    dayTasks.forEach(task => {
        const item = document.createElement("li");

        item.className = "calendar-task-item";

        if (task.completed) {
            item.classList.add("completed");
        }

        item.innerHTML = `
            <i data-lucide="${
                task.completed
                    ? "circle-check"
                    : "circle"
            }"></i>
            <span>${escapeHTML(task.text)}</span>
        `;

        list.appendChild(item);
    });

    refreshIcons();
}

function viewCalendarTasks(schedule = false) {
    selectedDate = calendarSelectedDate;

    currentDateFilter = "selected";

    currentFilter = "all";

    closeCalendar();

    navigate("all", true);

    byId("task-date").value = selectedDate;

    if (schedule) {
        byId("task-input").focus();
    }
}

/* =========================================================
   17. ADVANCED FOCUS TIMER
========================================================= */

const TIMER_MODES = {
    focus: {
        label: "Time to focus",
        start: "Start focus"
    },

    short: {
        label: "Take a short break",
        start: "Start break"
    },

    long: {
        label: "Time to recharge",
        start: "Start break"
    }
};

let timerMode = "focus";

let timerTotal = settings.focus * 60;

let timerRemaining = timerTotal;

let timerRunning = false;

let timerDeadline = null;

let timerInterval = null;

let completedFocusCycles = 0;

let audioContext = null;

function saveTimerState() {
    writeStorage(STORAGE.timer, {
        mode: timerMode,
        total: timerTotal,
        remaining: timerRemaining,
        running: timerRunning,
        deadline: timerDeadline,
        cycles: completedFocusCycles
    });
}

function restoreTimer() {
    const saved = readStorage(
        STORAGE.timer,
        null
    );

    if (!saved || !TIMER_MODES[saved.mode]) {
        return;
    }

    timerMode = saved.mode;

    timerTotal = clamp(
        Number(saved.total) ||
        settings[timerMode] * 60,
        60,
        10800
    );

    timerRemaining = clamp(
        Number(saved.remaining) || 0,
        0,
        timerTotal
    );

    completedFocusCycles = Math.max(
        0,
        Math.floor(Number(saved.cycles) || 0)
    );

    if (
        saved.running === true &&
        Number.isFinite(saved.deadline)
    ) {
        timerDeadline = saved.deadline;

        timerRunning = true;

        timerRemaining = Math.max(
            0,
            Math.ceil(
                (timerDeadline - Date.now()) / 1000
            )
        );

        if (timerRemaining <= 0) {
            finishTimer(true);
        } else {
            startTimerInterval();
        }
    }
}

function renderTimer() {
    const minutes = Math.floor(
        timerRemaining / 60
    );

    const seconds = timerRemaining % 60;

    const display = `${
        String(minutes).padStart(2, "0")
    }:${
        String(seconds).padStart(2, "0")
    }`;

    setText("timer-display", display);

    setText(
        "timer-label",
        TIMER_MODES[timerMode].label
    );

    const circumference = 2 * Math.PI * 96;

    const ratio = timerTotal
        ? timerRemaining / timerTotal
        : 0;

    const progress = byId("timer-progress");

    progress.style.strokeDasharray =
        circumference;

    progress.style.strokeDashoffset =
        circumference * (1 - ratio);

    progress.style.stroke =
        timerMode === "focus"
            ? "#ddf4b3"
            : "#c5b2fa";

    let label = TIMER_MODES[timerMode].start;

    if (timerRunning) {
        label = "Pause";
    } else if (
        timerRemaining < timerTotal &&
        timerRemaining > 0
    ) {
        label = "Resume";
    }

    const button = byId("timer-start");

    button.innerHTML = `
        <i data-lucide="${
            timerRunning ? "pause" : "play"
        }"></i>
        <span id="timer-start-label">
            ${label}
        </span>
    `;

    $$(".timer-mode").forEach(mode => {
        const active =
            mode.dataset.mode === timerMode;

        mode.classList.toggle("active", active);

        mode.setAttribute(
            "aria-pressed",
            String(active)
        );
    });

    document.title = timerRunning
        ? `${display} — ${
            timerMode === "focus"
                ? "Focus"
                : "Break"
        } | FocusFlow`
        : "FocusFlow v1 — Make Today Count";

    refreshIcons();
}

function initializeAudio() {
    if (!settings.sound) return;

    try {
        const AudioClass =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioClass) return;

        if (!audioContext) {
            audioContext = new AudioClass();
        }

        if (audioContext.state === "suspended") {
            audioContext.resume().catch(() => {});
        }

    } catch {}
}

function playTimerSound() {
    if (!settings.sound || !audioContext) {
        return;
    }

    try {
        const now = audioContext.currentTime;

        [523.25, 659.25, 783.99].forEach(
            (frequency, index) => {
                const oscillator =
                    audioContext.createOscillator();

                const gain =
                    audioContext.createGain();

                const start = now + index * 0.2;

                oscillator.type = "sine";

                oscillator.frequency.value =
                    frequency;

                gain.gain.setValueAtTime(
                    0.0001,
                    start
                );

                gain.gain.exponentialRampToValueAtTime(
                    0.12,
                    start + 0.03
                );

                gain.gain.exponentialRampToValueAtTime(
                    0.0001,
                    start + 0.5
                );

                oscillator.connect(gain);

                gain.connect(
                    audioContext.destination
                );

                oscillator.start(start);

                oscillator.stop(start + 0.55);
            }
        );

    } catch {}
}

function startTimerInterval() {
    clearInterval(timerInterval);

    timerInterval = setInterval(() => {
        if (!timerRunning) return;

        const remaining = Math.max(
            0,
            Math.ceil(
                (timerDeadline - Date.now()) / 1000
            )
        );

        if (remaining === timerRemaining) {
            return;
        }

        timerRemaining = remaining;

        if (timerRemaining <= 0) {
            finishTimer();
            return;
        }

        renderTimer();

    }, 250);
}

function startTimer() {
    if (timerRunning) return;

    initializeAudio();

    if (timerRemaining <= 0) {
        timerRemaining = timerTotal;
    }

    timerDeadline =
        Date.now() + timerRemaining * 1000;

    timerRunning = true;

    startTimerInterval();

    saveTimerState();

    renderTimer();
}

function pauseTimer() {
    if (!timerRunning) return;

    timerRemaining = Math.max(
        0,
        Math.ceil(
            (timerDeadline - Date.now()) / 1000
        )
    );

    if (timerRemaining === 0) {
        finishTimer();
        return;
    }

    timerRunning = false;

    timerDeadline = null;

    clearInterval(timerInterval);

    saveTimerState();

    renderTimer();
}

function toggleTimer() {
    if (timerRunning) {
        pauseTimer();
    } else {
        startTimer();
    }
}

function resetTimer(notify = true) {
    clearInterval(timerInterval);

    timerRunning = false;

    timerDeadline = null;

    timerTotal = settings[timerMode] * 60;

    timerRemaining = timerTotal;

    saveTimerState();

    renderTimer();

    if (notify) {
        showToast("Timer reset.");
    }
}

function switchTimerMode(mode) {
    if (!TIMER_MODES[mode]) return;

    if (mode === timerMode) return;

    if (
        timerRunning &&
        !window.confirm("Switch mode and reset the current timer?")
    ) {
        return;
    }

    timerMode = mode;

    resetTimer(false);
}

function finishTimer(restoring = false) {
    clearInterval(timerInterval);

    const finishedMode = timerMode;

    const finishedMinutes = timerTotal / 60;

    const finishedAt = timerDeadline
        ? new Date(timerDeadline)
        : new Date();

    timerRunning = false;

    timerDeadline = null;

    timerRemaining = 0;

    if (finishedMode === "focus") {
        sessions.push({
            id: createId(),
            date: dateKey(finishedAt),
            minutes: finishedMinutes
        });

        saveSessions();

        completedFocusCycles++;

        timerMode =
            completedFocusCycles % 4 === 0
                ? "long"
                : "short";

        showToast(
            "Focus session completed. Time for a break!"
        );

    } else {
        timerMode = "focus";

        showToast(
            "Break completed. Ready to focus?"
        );
    }

    if (!restoring) {
        playTimerSound();
    }

    timerTotal = settings[timerMode] * 60;

    timerRemaining = timerTotal;

    saveTimerState();

    renderTimer();

    renderSessionStats();

    renderOverview();

    if (settings.autoStart && !restoring) {
        startTimer();
    }
}



/* =========================================================
   18. CUSTOM TIMER SETTINGS
========================================================= */

function renderTimerSettings() {
    byId("duration-focus").value =
        settings.focus;

    byId("duration-short").value =
        settings.short;

    byId("duration-long").value =
        settings.long;

    byId("timer-auto").checked =
        settings.autoStart;

    byId("timer-sound").checked =
        settings.sound;
}

function applyTimerSettings() {
    const focus = Number(
        byId("duration-focus").value
    );

    const short = Number(
        byId("duration-short").value
    );

    const long = Number(
        byId("duration-long").value
    );

    const values = [focus, short, long];

    const valid = values.every(
        value =>
            Number.isInteger(value) &&
            value >= 1 &&
            value <= 180
    );

    if (!valid) {
        showToast(
            "Enter whole numbers from 1 to 180 minutes."
        );

        return;
    }

    if (
        timerRunning &&
        !window.confirm("Apply durations and reset the current timer?")
    ) {
        return;
    }

    settings.focus = focus;

    settings.short = short;

    settings.long = long;

    saveSettings();

    resetTimer(false);

    showToast("Custom timer durations saved.");
}

function renderSessionStats() {
    const todaySessions = sessions.filter(
        session => session.date === dateKey()
    );

    const minutes = todaySessions.reduce(
        (sum, session) =>
            sum + session.minutes,
        0
    );

    setText(
        "session-count",
        todaySessions.length
    );

    setText(
        "focus-minutes",
        formatDuration(minutes)
    );
}

/* =========================================================
   19. HABIT TRACKER
========================================================= */

function addHabit(event) {
    event.preventDefault();

    const input = byId("habit-name");

    const name = input.value.trim();

    if (!name) {
        showToast("Enter a habit name.");
        return;
    }

    const duplicate = habits.some(
        habit =>
            habit.name.toLowerCase() ===
            name.toLowerCase()
    );

    if (duplicate) {
        showToast("This habit already exists.");
        return;
    }

    habits.push({
        id: createId(),
        name: name.slice(0, 80),
        createdAt: dateKey(),
        checks: {}
    });

    saveHabits();

    input.value = "";

    habitWeekOffset = 0;

    renderHabits();

    renderOverview();

    showToast("New habit added.");
}

function toggleHabit(id, day = dateKey()) {
    const habit = habits.find(
        item => item.id === id
    );

    if (!habit) return;

    if (
        day > dateKey() ||
        day < habit.createdAt
    ) {
        return;
    }

    if (habit.checks[day]) {
        delete habit.checks[day];
    } else {
        habit.checks[day] = true;
    }

    saveHabits();

    renderHabits();

    renderOverview();
}

function editHabit(id) {
    const habit = habits.find(
        item => item.id === id
    );

    if (!habit) return;

    const value = window.prompt(
        "Edit habit name:",
        habit.name
    );

    if (value === null) return;

    const name = value.trim().slice(0, 80);

    if (!name) return;

    if (
        habits.some(
            item =>
                item.id !== id &&
                item.name.toLowerCase() ===
                name.toLowerCase()
        )
    ) {
        showToast("This habit already exists.");
        return;
    }

    habit.name = name;

    saveHabits();

    renderHabits();

    renderOverview();

    showToast("Habit updated.");
}

function deleteHabit(id) {
    const habit = habits.find(
        item => item.id === id
    );

    if (!habit) return;

    if (
        !window.confirm(
            `Delete "${habit.name}" and its history?`
        )
    ) {
        return;
    }

    habits = habits.filter(
        item => item.id !== id
    );

    saveHabits();

    renderHabits();

    renderOverview();

    showToast("Habit deleted.");
}

/* =========================================================
   20. HABIT STREAKS
========================================================= */

function getHabitStreak(habit) {
    let date = new Date();

    let streak = 0;

    if (!habit.checks[dateKey(date)]) {
        date = addDays(date, -1);
    }

    while (
        dateKey(date) >= habit.createdAt &&
        habit.checks[dateKey(date)]
    ) {
        streak++;

        date = addDays(date, -1);
    }

    return streak;
}

function getHabitWeeklyStats(dates) {
    let possible = 0;

    let completed = 0;

    habits.forEach(habit => {
        dates.forEach(date => {
            const key = dateKey(date);

            if (
                key > dateKey() ||
                key < habit.createdAt
            ) {
                return;
            }

            possible++;

            if (habit.checks[key]) {
                completed++;
            }
        });
    });

    return {
        possible,
        completed,

        percentage: possible
            ? Math.round(
                completed / possible * 100
            )
            : 0
    };
}

function getTodayHabitStats() {
    const today = dateKey();

    const active = habits.filter(
        habit => habit.createdAt <= today
    );

    const completed = active.filter(
        habit => habit.checks[today]
    ).length;

    return {
        total: active.length,

        completed,

        percentage: active.length
            ? Math.round(
                completed / active.length * 100
            )
            : 0
    };
}

/* =========================================================
   21. HABIT TRACKER RENDERING
========================================================= */

function metricCard(label, value, description, icon) {
    return `
        <article>
            <div style="
                display:flex;
                align-items:center;
                justify-content:space-between;
                gap:8px;
            ">
                <span>${escapeHTML(label)}</span>
                <i data-lucide="${icon}"></i>
            </div>

            <strong>${escapeHTML(value)}</strong>

            <p>${escapeHTML(description)}</p>
        </article>
    `;
}

function renderHabits() {
    const dates = getWeek(habitWeekOffset);

    const today = getTodayHabitStats();

    const week = getHabitWeeklyStats(dates);

    const bestStreak = Math.max(
        0,
        ...habits.map(getHabitStreak)
    );

    byId("habit-stats").innerHTML = [
        metricCard(
            "TODAY'S HABITS",
            `${today.completed}/${today.total}`,
            "Daily habit completion",
            "target"
        ),

        metricCard(
            "WEEKLY CONSISTENCY",
            `${week.percentage}%`,
            "Selected week",
            "chart-no-axes-column-increasing"
        ),

        metricCard(
            "BEST ACTIVE STREAK",
            `${bestStreak}d`,
            "Keep showing up",
            "flame"
        )
    ].join("");

    setText(
        "habit-week",
        formatWeek(dates)
    );

    byId("habit-next").disabled =
        habitWeekOffset >= 0;

    const list = byId("habit-list");

    if (!habits.length) {
        list.innerHTML = `
            <p>
                Your habits start here.
                Add a daily habit to build your routine.
            </p>
        `;

        refreshIcons();

        return;
    }

    const headers = dates.map(date => `
        <th>
            ${date.toLocaleDateString("en-US", {
                weekday: "short"
            })}
            <br>
            ${date.getDate()}
        </th>
    `).join("");

    const rows = habits.map(habit => {
        const cells = dates.map(date => {
            const day = dateKey(date);

            const checked = !!habit.checks[day];

            const disabled =
                day > dateKey() ||
                day < habit.createdAt;

            return `
                <td>
                    <button
                        type="button"
                        class="habit-check ${
                            checked ? "checked" : ""
                        }"
                        data-habit-id="${escapeHTML(habit.id)}"
                        data-habit-date="${day}"
                        aria-pressed="${checked}"
                        aria-label="${escapeHTML(
                            habit.name
                        )} on ${day}"
                        ${disabled ? "disabled" : ""}
                    >
                        ${
                            checked
                                ? '<i data-lucide="check"></i>'
                                : "·"
                        }
                    </button>
                </td>
            `;
        }).join("");

        return `
            <tr>
                <td>
                    <span class="habit-name">
                        ${escapeHTML(habit.name)}
                    </span>
                </td>

                ${cells}

                <td>
                    <span class="habit-streak">
                        ${getHabitStreak(habit)} days
                    </span>
                </td>

                <td>
                    <div class="habit-actions">
                        <button
                            type="button"
                            data-edit-habit="${escapeHTML(habit.id)}"
                            title="Edit habit"
                            aria-label="Edit habit"
                        >
                            <i data-lucide="pencil"></i>
                        </button>

                        <button
                            type="button"
                            data-delete-habit="${escapeHTML(habit.id)}"
                            title="Delete habit"
                            aria-label="Delete habit"
                        >
                            <i data-lucide="trash-2"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");

    list.innerHTML = `
        <table class="v1-habit-table">
            <thead>
                <tr>
                    <th>Daily habit</th>
                    ${headers}
                    <th>Streak</th>
                    <th>Actions</th>
                </tr>
            </thead>

            <tbody>
                ${rows}
            </tbody>
        </table>
    `;

    list.querySelectorAll("[data-habit-date]")
        .forEach(button => {
            button.addEventListener("click", () => {
                toggleHabit(
                    button.dataset.habitId,
                    button.dataset.habitDate
                );
            });
        });

    list.querySelectorAll("[data-edit-habit]")
        .forEach(button => {
            button.addEventListener("click", () => {
                editHabit(
                    button.dataset.editHabit
                );
            });
        });

    list.querySelectorAll("[data-delete-habit]")
        .forEach(button => {
            button.addEventListener("click", () => {
                deleteHabit(
                    button.dataset.deleteHabit
                );
            });
        });

    refreshIcons();
}

/* =========================================================
   22. OVERVIEW DASHBOARD
========================================================= */

function getGreeting() {
    const hour = new Date().getHours();

    if (hour < 12) {
        return "Good morning";
    }

    if (hour < 17) {
        return "Good afternoon";
    }

    return "Good evening";
}

function renderOverview() {
    const today = dateKey();

    const completedToday = tasks.filter(
        task =>
            task.completed &&
            getCompletedDate(task) === today
    ).length;

    const focusToday = sessions
        .filter(session => session.date === today)
        .reduce(
            (sum, session) =>
                sum + session.minutes,
            0
        );

    const habitStats = getTodayHabitStats();

    const streak = getTaskStreak();

    setText(
        "overview-greeting",
        `${getGreeting()}${
            profile.name
                ? `, ${profile.name}`
                : ""
        }. Here's how your day is shaping up.`
    );

    byId("overview-stats").innerHTML = [
        metricCard(
            "TASKS COMPLETED",
            completedToday,
            "Completed today",
            "circle-check"
        ),

        metricCard(
            "FOCUS TIME",
            formatDuration(focusToday),
            "Time invested today",
            "timer"
        ),

        metricCard(
            "HABIT SCORE",
            `${habitStats.percentage}%`,
            `${habitStats.completed} of ${
                habitStats.total
            } habits completed`,
            "target"
        ),

        metricCard(
            "CURRENT STREAK",
            `${streak}d`,
            "Productive days",
            "flame"
        )
    ].join("");

    renderOverviewChart();

    renderOverviewBalance();

    renderOverviewHabits();

    renderProductivityInsight();
    renderFlowState();

    refreshIcons();
}

/* =========================================================
   23. OVERVIEW FOCUS ACTIVITY
========================================================= */

function renderOverviewChart() {
    const dates = Array.from(
        { length: 7 },
        (_, index) =>
            addDays(new Date(), index - 6)
    );

    const values = dates.map(date => {
        const day = dateKey(date);

        return sessions
            .filter(session => session.date === day)
            .reduce(
                (sum, session) =>
                    sum + session.minutes,
                0
            );
    });

    const max = Math.max(1, ...values);

    byId("overview-chart").innerHTML =
        dates.map((date, index) => {
            const value = values[index];

            const percentage =
                value / max * 100;

            return `
                <div>
                    <strong>${Math.round(value)}m</strong>

                    <div class="v1-bar-track">
                        <div
                            class="v1-bar"
                            style="height:${percentage}%"
                            title="${Math.round(value)} minutes"
                        ></div>
                    </div>

                    <span>
                        ${date.toLocaleDateString("en-US", {
                            weekday: "short"
                        })}
                    </span>
                </div>
            `;
        }).join("");
}

/* =========================================================
   24. OVERVIEW TASK BALANCE
========================================================= */

function renderOverviewBalance() {
    const todayTasks = tasks.filter(
        task => task.date === dateKey()
    );

    const completed = todayTasks.filter(
        task => task.completed
    ).length;

    const percentage = todayTasks.length
        ? Math.round(
            completed / todayTasks.length * 100
        )
        : 0;

    const donut = byId("overview-balance");

    donut.style.setProperty(
        "--percentage",
        `${percentage}%`
    );

    donut.innerHTML = `
        <strong>${percentage}%</strong>
    `;

    setText(
        "overview-balance-label",
        `${completed} completed · ${
            todayTasks.length - completed
        } pending today`
    );
}

/* =========================================================
   25. OVERVIEW HABITS
========================================================= */

function renderOverviewHabits() {
    const container = byId("overview-habits");

    const today = dateKey();

    const activeHabits = habits.filter(
        habit => habit.createdAt <= today
    );

    if (!activeHabits.length) {
        container.innerHTML = `
            <p>No habits added yet.</p>

            <button
                type="button"
                class="v1-secondary"
                id="overview-add-habit"
            >
                <i data-lucide="plus"></i>
                Create your first habit
            </button>
        `;

        byId("overview-add-habit")
            .addEventListener(
                "click",
                () => navigate("habits")
            );

        return;
    }

    container.innerHTML =
        activeHabits.slice(0, 5).map(habit => `
            <label class="${
                habit.checks[today]
                    ? "completed"
                    : ""
            }">
                <input
                    type="checkbox"
                    data-overview-habit="${escapeHTML(habit.id)}"
                    ${habit.checks[today] ? "checked" : ""}
                >

                <span>
                    ${escapeHTML(habit.name)}
                </span>
            </label>
        `).join("");

    container.querySelectorAll(
        "[data-overview-habit]"
    ).forEach(input => {
        input.addEventListener("change", () => {
            toggleHabit(
                input.dataset.overviewHabit,
                today
            );
        });
    });

    if (activeHabits.length > 5) {
        const button =
            document.createElement("button");

        button.type = "button";

        button.className = "v1-secondary";

        button.textContent = "View all habits";

        button.addEventListener(
            "click",
            () => navigate("habits")
        );

        container.appendChild(button);
    }
}



/* =========================================================
   26. PRODUCTIVITY INSIGHTS
========================================================= */

function renderProductivityInsight() {
    const today = dateKey();

    const pending = tasks.filter(
        task =>
            task.date === today &&
            !task.completed
    );

    const highPriority = pending.filter(
        task => task.priority === "high"
    );

    const overdue = tasks.filter(
        task =>
            task.date < today &&
            !task.completed
    );

    const habitStats = getTodayHabitStats();

    const todayTasks = tasks.filter(
        task => task.date === today
    );

    let insight;

    if (highPriority.length) {
        insight =
            `You have ${highPriority.length} high-priority ${
                highPriority.length === 1
                    ? "task"
                    : "tasks"
            } remaining today. Start with the most important one and give it your full attention.`;

    } else if (overdue.length) {
        insight =
            `You have ${overdue.length} overdue ${
                overdue.length === 1
                    ? "task"
                    : "tasks"
            }. Review your schedule and decide what to complete or reschedule.`;

    } else if (
        todayTasks.length &&
        !pending.length
    ) {
        insight =
            "You've completed every scheduled task today. Take a moment to appreciate your progress and make time to recharge.";

    } else if (
        habitStats.total &&
        habitStats.percentage < 100
    ) {
        insight =
            `You've completed ${habitStats.percentage}% of today's habits. Keep building consistency, one small action at a time.`;

    } else if (!todayTasks.length) {
        insight =
            "Your day is a blank canvas. Add one meaningful task and start with a focused work session.";

    } else {
        insight =
            "You're making progress. Try working in focused sessions and taking intentional breaks to maintain your energy.";
    }

    setText("overview-insight", insight);
}

/* =========================================================
   27. ACTIVITY HEATMAP
========================================================= */

function renderHeatmap() {
    const completionMap = getCompletionMap();

    const today = dateKey();

    const currentWeek = startOfWeek();

    const start = addDays(
        currentWeek,
        -19 * 7
    );

    const grid = byId("heatmap-grid");

    const months = byId("heatmap-months");

    grid.replaceChildren();

    months.replaceChildren();

    let previousMonth = -1;

    let total = 0;

    for (let week = 0; week < 20; week++) {
        const weekStart = addDays(
            start,
            week * 7
        );

        const month = weekStart.getMonth();

        const label =
            document.createElement("span");

        label.style.width = "18px";

        label.style.flexShrink = "0";

        if (month !== previousMonth) {
            label.textContent =
                weekStart.toLocaleDateString(
                    "en-US",
                    { month: "short" }
                );

            previousMonth = month;
        }

        months.appendChild(label);

        for (let day = 0; day < 7; day++) {
            const date = addDays(
                weekStart,
                day
            );

            const key = dateKey(date);

            const count = completionMap[key] || 0;

            const level = Math.min(4, count);

            const cell =
                document.createElement("span");

            cell.className =
                `heat-cell level-${level}`;

            if (key > today) {
                cell.classList.add("future");
            } else {
                total += count;
            }

            cell.title = `${
                formatDate(key, { year: "numeric" })
            }: ${count} completed ${
                count === 1 ? "task" : "tasks"
            }`;

            cell.setAttribute(
                "aria-label",
                cell.title
            );

            grid.appendChild(cell);
        }
    }

    setText(
        "heatmap-summary",
        `${total} tasks completed in this period`
    );
}

/* =========================================================
   28. WEEKLY PRODUCTIVITY CHART
========================================================= */

function renderWeeklyChart() {
    const dates = getWeek();

    const completionMap = getCompletionMap();

    const values = dates.map(
        date =>
            completionMap[dateKey(date)] || 0
    );

    const total = values.reduce(
        (sum, value) => sum + value,
        0
    );

    const max = Math.max(1, ...values);

    const best = Math.max(...values);

    const bestIndex = values.indexOf(best);

    const chart = byId("weekly-chart");

    const template =
        byId("chart-bar-template");

    chart.replaceChildren();

    dates.forEach((date, index) => {
        const fragment =
            template.content.cloneNode(true);

        const column =
            fragment.querySelector(".chart-column");

        const value = values[index];

        column.querySelector(".chart-value")
            .textContent = value;

        column.querySelector(".chart-bar")
            .style.height =
                `${value / max * 100}%`;

        column.querySelector(".chart-day")
            .textContent =
                date.toLocaleDateString("en-US", {
                    weekday: "short"
                });

        column.classList.toggle(
            "today",
            dateKey(date) === dateKey()
        );

        chart.appendChild(fragment);
    });

    setText(
        "week-range",
        formatWeek(dates)
    );

    setText(
        "weekly-total",
        `${total} ${total === 1 ? "task" : "tasks"}`
    );

    setText(
        "best-day",
        best > 0
            ? dates[bestIndex].toLocaleDateString(
                "en-US",
                { weekday: "long" }
            )
            : "—"
    );
}

/* =========================================================
   29. MOTIVATIONAL QUOTE LIBRARY

   73 original opening phrases × 5 endings
   = 365 distinct motivational combinations.
========================================================= */

const QUOTE_OPENINGS = [
    "Progress begins",
    "Great things grow",
    "Confidence is built",
    "Momentum starts",
    "Discipline develops",
    "A better tomorrow begins",
    "Meaningful change happens",
    "Success takes shape",
    "Your potential grows",
    "Focus becomes stronger",
    "Every journey begins",
    "Good habits develop",
    "Clarity emerges",
    "Courage grows",
    "Resilience is built",
    "Consistency develops",
    "Purpose becomes clearer",
    "Your future takes shape",
    "Strength is discovered",
    "Creativity comes alive",
    "A fresh start begins",
    "Personal growth happens",
    "Lasting improvement grows",
    "Your best work begins",
    "A meaningful life is built",
    "Better decisions emerge",
    "New possibilities unfold",
    "Mastery develops",
    "Self-belief grows",
    "Real achievement begins",
    "Your vision takes shape",
    "Positive change starts",
    "Patience develops",
    "Productivity improves",
    "A stronger mindset grows",
    "Learning becomes meaningful",
    "Determination develops",
    "Your ambitions take shape",
    "Better routines begin",
    "Small victories accumulate",
    "Self-discipline grows",
    "Your abilities develop",
    "Balance is created",
    "A focused mind develops",
    "Inspiration grows",
    "Personal excellence develops",
    "A brighter future is built",
    "Meaningful results emerge",
    "Inner strength grows",
    "A new chapter begins",
    "Your dreams take shape",
    "A productive day begins",
    "Intentional living starts",
    "Real transformation happens",
    "Better outcomes emerge",
    "Your journey continues",
    "A sense of purpose grows",
    "A healthier routine begins",
    "Your character develops",
    "A stronger foundation is built",
    "Fresh opportunities emerge",
    "Your skills improve",
    "A peaceful mindset develops",
    "Good work takes shape",
    "A sense of achievement grows",
    "Your direction becomes clearer",
    "A fulfilling journey begins",
    "Sustainable progress happens",
    "A thoughtful life is built",
    "Your perspective expands",
    "A better rhythm develops",
    "Your story unfolds",
    "Something remarkable begins"
];

const QUOTE_ENDINGS = [
    "one intentional step at a time.",
    "when you choose to keep showing up.",
    "through small actions repeated consistently.",
    "when effort becomes a daily habit.",
    "by focusing on what you can do today."
];

const QUOTE_DESCRIPTIONS = [
    "You don't need to do everything. Just begin.",
    "Give yourself credit for showing up.",
    "Small efforts can create meaningful results.",
    "Consistency matters more than perfection.",
    "Make room for progress, not pressure.",
    "Focus on the next meaningful action.",
    "Your pace is allowed to be your own.",
    "Take a moment to appreciate your effort.",
    "Build a routine that supports your goals.",
    "A little progress is still progress.",
    "Rest is part of a sustainable routine.",
    "Be intentional with your time and energy.",
    "Keep your goals clear and your steps simple.",
    "Make today a day worth remembering.",
    "Celebrate the work you have already done."
];

const QUOTES = QUOTE_OPENINGS.flatMap(
    (opening, openingIndex) =>
        QUOTE_ENDINGS.map((ending, endingIndex) => ({
            opening,
            ending,

            description:
                QUOTE_DESCRIPTIONS[
                    (
                        openingIndex * 5 +
                        endingIndex
                    ) % QUOTE_DESCRIPTIONS.length
                ]
        }))
);

/* =========================================================
   30. NON-REPEATING QUOTE ROTATION
========================================================= */

function shuffle(array) {
    const result = [...array];

    for (
        let index = result.length - 1;
        index > 0;
        index--
    ) {
        const random = Math.floor(
            Math.random() * (index + 1)
        );

        [
            result[index],
            result[random]
        ] = [
            result[random],
            result[index]
        ];
    }

    return result;
}

function createQuoteState(previous = null) {
    const order = shuffle(
        QUOTES.map((_, index) => index)
    );

    if (
        order.length > 1 &&
        order[0] === previous
    ) {
        [order[0], order[1]] =
            [order[1], order[0]];
    }

    return {
        order,
        position: 0,
        date: dateKey()
    };
}

function validQuoteState(state) {
    return (
        state &&
        Array.isArray(state.order) &&
        state.order.length === QUOTES.length &&
        new Set(state.order).size === QUOTES.length &&
        state.order.every(
            value =>
                Number.isInteger(value) &&
                value >= 0 &&
                value < QUOTES.length
        ) &&
        Number.isInteger(state.position) &&
        state.position >= 0 &&
        state.position < QUOTES.length
    );
}

let quoteState = readStorage(
    STORAGE.quotes,
    null
);

if (!validQuoteState(quoteState)) {
    quoteState = createQuoteState();
}

function advanceQuote() {
    const previous =
        quoteState.order[quoteState.position];

    quoteState.position++;

    if (
        quoteState.position >=
        quoteState.order.length
    ) {
        quoteState = createQuoteState(previous);
    }

    quoteState.date = dateKey();

    writeStorage(
        STORAGE.quotes,
        quoteState
    );
}

function renderQuote() {
    if (quoteState.date !== dateKey()) {
        advanceQuote();
    }

    const quote =
        QUOTES[
            quoteState.order[quoteState.position]
        ];

    const heading = byId("daily-quote");

    heading.innerHTML = `
        ${escapeHTML(quote.opening)}
        <span>${escapeHTML(quote.ending)}</span>
    `;

    setText(
        "daily-quote-description",
        quote.description
    );

    writeStorage(
        STORAGE.quotes,
        quoteState
    );
}

function refreshQuote() {
    advanceQuote();

    renderQuote();

    showToast("A fresh reminder for your day.");
}

/* =========================================================
   31. PERSONAL PROFILE
========================================================= */

function renderProfile() {
    byId("profile-name").value =
        profile.name;

    const avatar = byId("profile-avatar");

    avatar.replaceChildren();

    if (profile.image) {
        const image =
            document.createElement("img");

        image.src = profile.image;

        image.alt = "Your profile picture";

        avatar.appendChild(image);

    } else {
        avatar.textContent = (
            profile.name.trim().charAt(0) ||
            "F"
        ).toUpperCase();
    }

    byId("profile-remove").hidden =
        !profile.image;
}

function updateProfile(event) {
    event.preventDefault();

    profile.name = byId("profile-name")
        .value.trim().slice(0, 60);

    saveProfile();

    renderProfile();

    renderOverview();

    showToast("Your profile has been saved.");
}

/* =========================================================
   32. PROFILE IMAGE UPLOAD
========================================================= */

function resizeImage(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.onerror = reject;

        reader.onload = () => {
            const image = new Image();

            image.onerror = reject;

            image.onload = () => {
                const canvas =
                    document.createElement("canvas");

                const size = 320;

                canvas.width = size;

                canvas.height = size;

                const context =
                    canvas.getContext("2d");

                if (!context) {
                    reject(new Error("Canvas unavailable"));
                    return;
                }

                const crop = Math.min(
                    image.width,
                    image.height
                );

                const x =
                    (image.width - crop) / 2;

                const y =
                    (image.height - crop) / 2;

                context.fillStyle = "#252525";

                context.fillRect(
                    0,
                    0,
                    size,
                    size
                );

                context.drawImage(
                    image,
                    x,
                    y,
                    crop,
                    crop,
                    0,
                    0,
                    size,
                    size
                );

                resolve(
                    canvas.toDataURL(
                        "image/jpeg",
                        0.85
                    )
                );
            };

            image.src = reader.result;
        };

        reader.readAsDataURL(file);
    });
}

async function uploadProfileImage(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    if (
        ![
            "image/png",
            "image/jpeg",
            "image/webp"
        ].includes(file.type)
    ) {
        showToast("Choose a JPG, PNG or WebP image.");

        event.target.value = "";

        return;
    }

    if (file.size > 10 * 1024 * 1024) {
        showToast("Choose an image smaller than 10 MB.");

        event.target.value = "";

        return;
    }

    try {
        profile.image = await resizeImage(file);

        if (saveProfile()) {
            showToast("Profile picture updated.");
        }

        renderProfile();

    } catch {
        showToast("Unable to process this image.");

    } finally {
        event.target.value = "";
    }
}

function removeProfileImage() {
    profile.image = "";

    saveProfile();

    renderProfile();

    showToast("Profile picture removed.");
}

/* =========================================================
   35. HEADER DATE
========================================================= */

function renderCurrentDate() {
    setText(
        "current-date",
        new Date().toLocaleDateString(
            "en-US",
            {
                weekday: "short",
                month: "short",
                day: "numeric"
            }
        )
    );
}

/* =========================================================
   36. MASTER RENDER FUNCTION
========================================================= */

function renderAll() {
    renderCurrentDate();

    renderTasks();

    renderStats();

    renderSessionStats();

    renderHeatmap();

    renderWeeklyChart();

    renderHabits();

    renderOverview();

    if (byId("calendar-modal").open) {
        renderCalendar();
    }

    refreshIcons();
}

/* =========================================================
   37. EVENT LISTENERS
========================================================= */

const EFFORT_LABELS = { light: "Light", moderate: "Moderate", deep: "Deep work" };
const FLOW_PLANS = {
    light: { minutes: 10, message: "Small steps are enough." },
    moderate: { minutes: 25, message: "Find your rhythm." },
    deep: { minutes: 50, message: "Make the most of your momentum." }
};
const ENERGY_KEY = "focusflow_v1_energy";
function getEnergy() {
    const saved = readStorage(ENERGY_KEY, {});
    return saved?.date === dateKey() && Object.hasOwn(FLOW_PLANS, saved.level) ? saved.level : null;
}
function renderFlowState() {
    const level = getEnergy();
    $$("[data-energy]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.energy === level)));
    const list = byId("flow-tasks");
    list.replaceChildren();
    const button = byId("flow-focus");
    button.disabled = !level;
    if (!level) {
        setText("flow-message", "Choose your energy level to plan today.");
        button.textContent = "Set focus duration";
        return;
    }
    const plan = FLOW_PLANS[level];
    setText("flow-message", plan.message);
    button.textContent = `Set ${plan.minutes}-minute focus session`;
    const rank = { high: 0, medium: 1, low: 2 };
    const matches = tasks.filter(task => !task.completed && task.date <= dateKey() && task.effort === level)
        .sort((a,b) => rank[a.priority] - rank[b.priority] || a.date.localeCompare(b.date)).slice(0, 3);
    if (!matches.length) {
        const item = document.createElement("li");
        item.textContent = "No matching tasks due today or earlier. Add a task with this effort level, or choose another energy level.";
        list.append(item);
    }
    matches.forEach(task => {
        const item = document.createElement("li");
        const title = document.createElement("strong");
        title.textContent = task.text;
        const detail = document.createElement("span");
        detail.textContent = `${EFFORT_LABELS[task.effort]} · ${task.priority} priority · ${formatDate(task.date)}`;
        item.append(title, detail);
        list.append(item);
    });
}
function bindFlowState() {
    $$("[data-energy]").forEach(button => button.addEventListener("click", () => {
        writeStorage(ENERGY_KEY, { date: dateKey(), level: button.dataset.energy });
        renderFlowState();
    }));
    byId("flow-focus").addEventListener("click", () => {
        const level = getEnergy();
        if (!level) return;
        if ((timerRunning || timerRemaining < timerTotal) && !window.confirm("Replace your current timer session?")) return;
        settings.focus = FLOW_PLANS[level].minutes;
        saveSettings();
        timerMode = "focus";
        resetTimer(false);
        renderTimerSettings();
        navigate("focus");
        showToast("Focus duration ready. Press Start when ready.");
    });
}

function bindEvents() {
    bindFlowState();

    /* Navigation */

    $$(".nav-item").forEach(button => {
        button.addEventListener("click", () => {
            navigate(button.dataset.view);
        });
    });

    /* Theme */

    byId("theme-toggle").addEventListener(
        "click",
        toggleTheme
    );

    /* Mobile navigation */

    byId("menu-toggle").addEventListener(
        "click",
        () => {
            if (
                byId("sidebar")
                    .classList.contains("open")
            ) {
                closeSidebar();
            } else {
                openSidebar();
            }
        }
    );

    byId("sidebar-overlay").addEventListener(
        "click",
        closeSidebar
    );

    /* Tasks */

    byId("task-form").addEventListener(
        "submit",
        addTask
    );

    $$(".filter-btn").forEach(button => {
        button.addEventListener("click", () => {
            currentFilter =
                button.dataset.filter;

            renderTasks();
        });
    });

    byId("date-filter").addEventListener(
        "change",
        event => {
            currentDateFilter =
                event.target.value;

            renderTasks();
        }
    );

    byId("clear-date-filter").addEventListener(
        "click",
        () => {
            currentDateFilter = "all";

            renderTasks();
        }
    );

    /* Edit modal */

    byId("edit-form").addEventListener(
        "submit",
        saveEditedTask
    );

    byId("close-modal").addEventListener(
        "click",
        closeEditModal
    );

    byId("cancel-edit").addEventListener(
        "click",
        closeEditModal
    );

    byId("edit-modal").addEventListener(
        "close",
        () => {
            editingTaskId = null;
        }
    );

    /* Calendar */

    byId("calendar-toggle").addEventListener(
        "click",
        openCalendar
    );

    byId("calendar-close").addEventListener(
        "click",
        closeCalendar
    );

    byId("calendar-prev").addEventListener(
        "click",
        () => changeCalendarMonth(-1)
    );

    byId("calendar-next").addEventListener(
        "click",
        () => changeCalendarMonth(1)
    );

    byId("calendar-today").addEventListener(
        "click",
        () => {
            calendarDate = new Date();

            calendarSelectedDate = dateKey();

            renderCalendar();
        }
    );

    byId("calendar-view-tasks").addEventListener(
        "click",
        () => viewCalendarTasks(false)
    );

    byId("calendar-add-task").addEventListener(
        "click",
        () => viewCalendarTasks(true)
    );

    /* Timer */

    $$(".timer-mode").forEach(button => {
        button.addEventListener("click", () => {
            switchTimerMode(button.dataset.mode);
        });
    });

    byId("timer-start").addEventListener(
        "click",
        toggleTimer
    );

    byId("timer-reset").addEventListener(
        "click",
        () => resetTimer()
    );

    byId("duration-apply").addEventListener(
        "click",
        applyTimerSettings
    );

    byId("timer-auto").addEventListener(
        "change",
        event => {
            settings.autoStart =
                event.target.checked;

            saveSettings();
        }
    );

    byId("timer-sound").addEventListener(
        "change",
        event => {
            settings.sound =
                event.target.checked;

            if (settings.sound) {
                initializeAudio();
            }

            saveSettings();
        }
    );

    /* Habits */

    byId("habit-form").addEventListener(
        "submit",
        addHabit
    );

    byId("habit-prev").addEventListener(
        "click",
        () => {
            habitWeekOffset--;

            renderHabits();
        }
    );

    byId("habit-next").addEventListener(
        "click",
        () => {
            if (habitWeekOffset < 0) {
                habitWeekOffset++;

                renderHabits();
            }
        }
    );

    /* Quotes */

    byId("quote-refresh").addEventListener(
        "click",
        refreshQuote
    );

    /* Profile */

    byId("profile-form").addEventListener(
        "submit",
        updateProfile
    );

    byId("profile-image").addEventListener(
        "change",
        uploadProfileImage
    );

    byId("profile-remove").addEventListener(
        "click",
        removeProfileImage
    );

    /* Close dialogs on backdrop click */

    [
        byId("edit-modal"),
        byId("calendar-modal")
    ].forEach(modal => {
        modal.addEventListener("click", event => {
            if (event.target !== modal) return;

            const rect =
                modal.getBoundingClientRect();

            const outside =
                event.clientX < rect.left ||
                event.clientX > rect.right ||
                event.clientY < rect.top ||
                event.clientY > rect.bottom;

            if (outside) {
                modal.close();
            }
        });
    });

    /* Keyboard accessibility */

    document.addEventListener(
        "keydown",
        event => {
            if (event.key === "Escape") {
                closeSidebar();
            }
        }
    );

    /* Window resizing */

    window.addEventListener("resize", () => {
        if (window.innerWidth > 900) {
            closeSidebar();
        }
    });

    /* Restore accurate timer after background use */

    document.addEventListener(
        "visibilitychange",
        () => {
            if (
                !document.hidden &&
                timerRunning
            ) {
                timerRemaining = Math.max(
                    0,
                    Math.ceil(
                        (
                            timerDeadline -
                            Date.now()
                        ) / 1000
                    )
                );

                if (timerRemaining === 0) {
                    finishTimer();
                } else {
                    renderTimer();
                }
            }
        }
    );

    /* Save timer before leaving */

    window.addEventListener(
        "pagehide",
        saveTimerState
    );
}

/* =========================================================
   38. AUTOMATIC DAILY REFRESH
========================================================= */

let lastActiveDate = dateKey();

function checkDateChange() {
    const today = dateKey();

    if (today === lastActiveDate) {
        return;
    }

    lastActiveDate = today;

    selectedDate = today;

    calendarSelectedDate = today;

    calendarDate = new Date();

    byId("task-date").value = today;

    renderQuote();

    renderAll();
}

/* =========================================================
   39. APPLICATION INITIALIZATION
========================================================= */

function initializeFocusFlow() {
    console.log(
        "%c FocusFlow v1 ",
        "background:#252525;color:#ddf4b3;padding:10px;font-weight:bold;border-radius:6px;"
    );

    console.log(
        "Your personal productivity workspace."
    );

    applyTheme(currentTheme);

    byId("task-date").value = dateKey();

    renderCurrentDate();

    renderTimerSettings();

    renderProfile();

    renderQuote();

    bindEvents();

    restoreTimer();

    renderTimer();

    navigate("dashboard");

    setInterval(
        checkDateChange,
        30000
    );

    refreshIcons();

    console.log(
        "FocusFlow initialized successfully."
    );

    console.log(
        `Motivational quote library: ${QUOTES.length} combinations.`
    );
}

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeFocusFlow
    );
} else {
    initializeFocusFlow();
}

/* =========================================================
   END OF FOCUSFLOW v1

   PLAN. FOCUS. GROW. REPEAT.
========================================================= */
