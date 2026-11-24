
"use strict";

// ==========================================
// FOCUSFLOW 2.0
// ==========================================

const $ = (id) => document.getElementById(id);
const $$ = (selector) => document.querySelectorAll(selector);

function refreshIcons() {
    if (window.lucide) {
        window.lucide.createIcons();
    }
}

// ==========================================
// 01. LOCAL STORAGE
// ==========================================

const STORAGE = {
    tasks: "focusflow-v2-tasks",
    theme: "focusflow-v2-theme",
    sessions: "focusflow-v2-sessions"
};

function readStorage(key, fallback) {
    try {
        const value = localStorage.getItem(key);
        return value ? JSON.parse(value) : fallback;
    } catch {
        return fallback;
    }
}

function writeStorage(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        showToast("Unable to save data in this browser.");
    }
}

let tasks = readStorage(STORAGE.tasks, []);
let sessions = readStorage(STORAGE.sessions, {});

if (!Array.isArray(tasks)) tasks = [];
if (!sessions || typeof sessions !== "object") sessions = {};

function saveTasks() {
    writeStorage(STORAGE.tasks, tasks);
}

// ==========================================
// 02. DATE UTILITIES
// ==========================================

function dateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function parseDate(value) {
    return new Date(`${value}T00:00:00`);
}

function formatDate(value, options = {}) {
    return parseDate(value).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        ...options
    });
}

function addDays(date, amount) {
    const result = new Date(date);
    result.setDate(result.getDate() + amount);
    return result;
}

function today() {
    return dateKey();
}

function capitalize(value) {
    return value.charAt(0).toUpperCase() + value.slice(1);
}

function padNumber(value) {
    return String(value).padStart(2, "0");
}

function taskCountText(count) {
    return `${count} ${count === 1 ? "task" : "tasks"}`;
}

function updateDate() {
    $("current-date").textContent =
        new Date().toLocaleDateString("en-US", {
            weekday: "short",
            month: "short",
            day: "numeric"
        });
}

// ==========================================
// 03. APPLICATION STATE
// ==========================================

let currentFilter = "all";
let currentDateFilter = "today";
let selectedDate = today();
let editingTaskId = null;

let calendarDate = new Date();
calendarDate.setDate(1);

// ==========================================
// 04. TOAST NOTIFICATIONS
// ==========================================

let toastTimeout;

function showToast(message) {
    const toast = $("toast");

    toast.textContent = message;
    toast.classList.add("show", "visible", "active");

    clearTimeout(toastTimeout);

    toastTimeout = setTimeout(() => {
        toast.classList.remove("show", "visible", "active");
    }, 2800);
}

// ==========================================
// 05. LIGHT AND DARK MODE
// ==========================================

let currentTheme = readStorage(STORAGE.theme, "light");

function applyTheme(theme) {
    currentTheme = theme === "dark" ? "dark" : "light";

    const dark = currentTheme === "dark";

    document.documentElement.setAttribute(
        "data-theme",
        currentTheme
    );

    document.body.setAttribute(
        "data-theme",
        currentTheme
    );

    document.body.classList.toggle("dark-mode", dark);
    document.body.classList.toggle("dark", dark);

    $("theme-toggle").innerHTML = dark
        ? '<i data-lucide="sun"></i>'
        : '<i data-lucide="moon"></i>';

    $("theme-toggle").setAttribute(
        "aria-label",
        dark ? "Switch to light mode" : "Switch to dark mode"
    );

    refreshIcons();
}

$("theme-toggle").addEventListener("click", () => {
    const nextTheme =
        currentTheme === "dark" ? "light" : "dark";

    applyTheme(nextTheme);
    writeStorage(STORAGE.theme, nextTheme);
});

// ==========================================
// 06. ADD NEW TASK
// ==========================================

$("task-form").addEventListener("submit", (event) => {
    event.preventDefault();

    const text = $("task-input").value.trim();
    const date = $("task-date").value;

    if (!text || !date) {
        showToast("Enter a task and select a date.");
        return;
    }

    const task = {
        id: crypto.randomUUID
            ? crypto.randomUUID()
            : Date.now().toString() + Math.random(),

        text: text,
        date: date,
        category: $("task-category").value,
        priority: $("task-priority").value,
        completed: false,
        createdAt: new Date().toISOString(),
        completedAt: null
    };

    tasks.unshift(task);

    saveTasks();

    $("task-input").value = "";

    selectedDate = date;
    currentDateFilter = date === today()
        ? "today"
        : "selected";

    currentFilter = "all";

    renderAll();

    showToast("Task added successfully!");

    $("task-input").focus();
});

// ==========================================
// 07. TASK FILTERING
// ==========================================

function getFilteredTasks() {
    let result = [...tasks];

    if (currentFilter === "pending") {
        result = result.filter(task => !task.completed);
    }

    if (currentFilter === "completed") {
        result = result.filter(task => task.completed);
    }

    if (currentDateFilter === "today") {
        result = result.filter(task => task.date === today());
    }

    if (currentDateFilter === "selected") {
        result = result.filter(task => task.date === selectedDate);
    }

    if (currentDateFilter === "upcoming") {
        result = result.filter(task => task.date > today());
    }

    if (currentDateFilter === "overdue") {
        result = result.filter(task =>
            task.date < today() && !task.completed
        );
    }

    const priorityOrder = {
        high: 0,
        medium: 1,
        low: 2
    };

    return result.sort((a, b) => {
        return Number(a.completed) - Number(b.completed)
            || a.date.localeCompare(b.date)
            || priorityOrder[a.priority] - priorityOrder[b.priority];
    });
}

$$(".filter-btn").forEach(button => {
    button.addEventListener("click", () => {
        currentFilter = button.dataset.filter;
        renderTasks();
    });
});

$("date-filter").addEventListener("change", (event) => {
    currentDateFilter = event.target.value;
    renderTasks();
});

$("clear-date-filter").addEventListener("click", () => {
    currentDateFilter = "today";
    selectedDate = today();
    $("task-date").value = today();

    renderTasks();
});

// ==========================================
// 08. RENDER TASK LIST
// ==========================================

function renderTasks() {
    const list = $("task-list");
    const filteredTasks = getFilteredTasks();

    list.innerHTML = "";

    $("total-count").textContent =
        taskCountText(filteredTasks.length);

    $("empty-state").hidden = filteredTasks.length > 0;

    $("empty-state").style.display =
        filteredTasks.length ? "none" : "";

    $("date-filter").value = currentDateFilter;

    const isSelected = currentDateFilter === "selected";

    $("selected-date-banner").hidden = !isSelected;

    $("selected-date-banner").style.display =
        isSelected ? "" : "none";

    $("selected-date-label").textContent =
        formatDate(selectedDate, {
            weekday: "long",
            year: "numeric"
        });

    $("task-section-subtitle").textContent =
        isSelected
            ? `Your tasks for ${formatDate(selectedDate)}.`
            : "Organize your day, your way.";

    $$(".filter-btn").forEach(button => {
        const active = button.dataset.filter === currentFilter;

        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    });

    if (!filteredTasks.length) {
        $("empty-state").querySelector("h3").textContent =
            tasks.length ? "No tasks found." : "A fresh start.";

        $("empty-state").querySelector("p").textContent =
            tasks.length
                ? "Try another filter or schedule a new task."
                : "Add your first task and make today count.";
    }

    filteredTasks.forEach(task => {
        const fragment =
            $("task-template").content.cloneNode(true);

        const item = fragment.querySelector(".task-item");

        const checkbox =
            fragment.querySelector(".task-checkbox");

        const text =
            fragment.querySelector(".task-text");

        const category =
            fragment.querySelector(".task-category");

        const dueDate =
            fragment.querySelector(".task-due-date");

        const priority =
            fragment.querySelector(".priority-badge");

        item.dataset.id = task.id;

        item.classList.toggle("completed", task.completed);
        checkbox.classList.toggle("checked", task.completed);

        checkbox.setAttribute(
            "aria-pressed",
            String(task.completed)
        );

        checkbox.setAttribute(
            "aria-label",
            task.completed
                ? "Mark task as pending"
                : "Mark task as completed"
        );

        text.textContent = task.text;

        category.textContent = capitalize(task.category);

        category.classList.add(
            task.category,
            `category-${task.category}`
        );

        dueDate.textContent =
            task.date === today()
                ? "Today"
                : formatDate(task.date);

        if (task.date < today() && !task.completed) {
            dueDate.classList.add("overdue");
            dueDate.textContent += " · Overdue";
        }

        priority.textContent = capitalize(task.priority);

        priority.classList.add(
            task.priority,
            `priority-${task.priority}`
        );

        checkbox.addEventListener("click", () => {
            toggleTask(task.id);
        });

        fragment.querySelector(".edit-task")
            .addEventListener("click", () => {
                openEditModal(task.id);
            });

        fragment.querySelector(".delete-task")
            .addEventListener("click", () => {
                deleteTask(task.id);
            });

        list.appendChild(fragment);
    });

    refreshIcons();
}

// ==========================================
// 09. COMPLETE OR REOPEN TASK
// ==========================================

function toggleTask(id) {
    const task = tasks.find(item => item.id === id);

    if (!task) return;

    task.completed = !task.completed;

    task.completedAt = task.completed
        ? new Date().toISOString()
        : null;

    saveTasks();
    renderAll();

    showToast(
        task.completed
            ? "Great work! Task completed."
            : "Task marked as pending."
    );
}

// ==========================================
// 10. DELETE TASK
// ==========================================

function deleteTask(id) {
    const task = tasks.find(item => item.id === id);

    if (!task) return;

    const confirmed = window.confirm(
        `Delete "${task.text}"?`
    );

    if (!confirmed) return;

    tasks = tasks.filter(item => item.id !== id);

    saveTasks();
    renderAll();

    showToast("Task deleted.");
}

// ==========================================
// 11. EDIT TASK
// ==========================================

function openEditModal(id) {
    const task = tasks.find(item => item.id === id);

    if (!task) return;

    editingTaskId = id;

    $("edit-input").value = task.text;
    $("edit-date").value = task.date;
    $("edit-category").value = task.category;
    $("edit-priority").value = task.priority;

    $("edit-modal").showModal();
    $("edit-input").focus();
}

function closeEditModal() {
    $("edit-modal").close();
    editingTaskId = null;
}

$("close-modal").addEventListener("click", closeEditModal);
$("cancel-edit").addEventListener("click", closeEditModal);

$("edit-modal").addEventListener("close", () => {
    editingTaskId = null;
});

$("edit-form").addEventListener("submit", (event) => {
    event.preventDefault();

    const task = tasks.find(item => item.id === editingTaskId);

    if (!task) return;

    const text = $("edit-input").value.trim();
    const date = $("edit-date").value;

    if (!text || !date) {
        showToast("Task name and date are required.");
        return;
    }

    task.text = text;
    task.date = date;
    task.category = $("edit-category").value;
    task.priority = $("edit-priority").value;

    saveTasks();

    closeEditModal();
    renderAll();

    showToast("Task updated successfully.");
});

// ==========================================
// 12. DAILY PRODUCTIVITY
// ==========================================

function renderStatistics() {
    const dailyTasks = tasks.filter(task => task.date === today());

    const total = dailyTasks.length;

    const completed = dailyTasks.filter(
        task => task.completed
    ).length;

    const pending = total - completed;

    const percentage = total
        ? Math.round((completed / total) * 100)
        : 0;

    $("progress-percent").textContent = `${percentage}%`;

    $("progress-fill").style.width = `${percentage}%`;

    $("progress-bar").setAttribute(
        "aria-valuenow",
        String(percentage)
    );

    $("progress-details").textContent =
        `${completed} of ${total} tasks completed`;

    $("completed-count").textContent = padNumber(completed);

    $("pending-count").textContent = padNumber(pending);

    let message = "Every small step counts.";

    if (percentage === 100 && total > 0) {
        message = "Amazing! You've completed everything.";
    } else if (percentage >= 75) {
        message = "Almost there. Keep going!";
    } else if (percentage >= 50) {
        message = "You're making great progress.";
    } else if (percentage > 0) {
        message = "A great start. Keep the momentum.";
    }

    $("progress-message").textContent = message;

    renderStreak();
}

// ==========================================
// 13. PRODUCTIVITY STREAK
// ==========================================

function getCompletionActivity() {
    const activity = {};

    tasks.forEach(task => {
        if (!task.completed || !task.completedAt) return;

        const date = dateKey(new Date(task.completedAt));

        activity[date] = (activity[date] || 0) + 1;
    });

    return activity;
}

function renderStreak() {
    const activity = getCompletionActivity();

    let cursor = new Date();
    let streak = 0;

    // Preserve yesterday's streak until today ends.
    if (!activity[dateKey(cursor)]) {
        cursor = addDays(cursor, -1);
    }

    while (activity[dateKey(cursor)] > 0) {
        streak++;
        cursor = addDays(cursor, -1);
    }

    $("streak-count").textContent = padNumber(streak);

    $("streak-message").textContent =
        streak === 0
            ? "Build your consistency."
            : streak === 1
                ? "Your streak has started!"
                : `${streak} days of showing up.`;
}

// ==========================================
// 14. INTERACTIVE CALENDAR
// ==========================================

function openCalendar() {
    calendarDate = parseDate(selectedDate);
    calendarDate.setDate(1);

    renderCalendar();

    if (!$("calendar-modal").open) {
        $("calendar-modal").showModal();
    }
}

function closeCalendar() {
    $("calendar-modal").close();
}

$("calendar-toggle").addEventListener("click", openCalendar);

$("calendar-close").addEventListener("click", closeCalendar);

$("calendar-prev").addEventListener("click", () => {
    calendarDate.setMonth(calendarDate.getMonth() - 1);
    renderCalendar();
});

$("calendar-next").addEventListener("click", () => {
    calendarDate.setMonth(calendarDate.getMonth() + 1);
    renderCalendar();
});

function renderCalendar() {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    $("calendar-month-year").textContent =
        calendarDate.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric"
        });

    const firstDay = new Date(year, month, 1);

    // Convert Sunday-first to Monday-first.
    const offset = (firstDay.getDay() + 6) % 7;

    const grid = $("calendar-grid");

    grid.innerHTML = "";

    for (let index = 0; index < 42; index++) {
        const date = new Date(
            year,
            month,
            index - offset + 1
        );

        const key = dateKey(date);

        const button = document.createElement("button");

        button.type = "button";
        button.className = "calendar-day";
        button.dataset.date = key;

        if (date.getMonth() !== month) {
            button.classList.add("outside-month", "other-month");
        }

        if (key === today()) {
            button.classList.add("today");
        }

        if (key === selectedDate) {
            button.classList.add("selected");
        }

        button.setAttribute(
            "aria-pressed",
            String(key === selectedDate)
        );

        const dayNumber = document.createElement("span");

        dayNumber.className = "calendar-day-number";
        dayNumber.textContent = date.getDate();

        button.appendChild(dayNumber);

        const dailyTasks = tasks.filter(task => task.date === key);

        const pending = dailyTasks.some(task => !task.completed);

        const completed = dailyTasks.some(task => task.completed);

        const dots = document.createElement("span");

        dots.className = "calendar-dots";

        if (pending) {
            const dot = document.createElement("span");
            dot.className = "calendar-dot pending-dot";
            dots.appendChild(dot);
        }

        if (completed) {
            const dot = document.createElement("span");
            dot.className = "calendar-dot completed-dot";
            dots.appendChild(dot);
        }

        button.appendChild(dots);

        button.title =
            `${formatDate(key)}: ${taskCountText(dailyTasks.length)}`;

        button.setAttribute("aria-label", button.title);

        button.addEventListener("click", () => {
            selectedDate = key;

            calendarDate = new Date(
                date.getFullYear(),
                date.getMonth(),
                1
            );

            renderCalendar();
        });

        grid.appendChild(button);
    }

    renderCalendarTasks();
}

function renderCalendarTasks() {
    const dailyTasks = tasks.filter(
        task => task.date === selectedDate
    );

    $("calendar-selected-date").textContent =
        selectedDate === today()
            ? "Today's tasks"
            : formatDate(selectedDate, {
                weekday: "long"
            });

    $("calendar-task-count").textContent =
        taskCountText(dailyTasks.length);

    const list = $("calendar-task-list");

    list.innerHTML = "";

    $("calendar-empty").hidden = dailyTasks.length > 0;

    $("calendar-empty").style.display =
        dailyTasks.length ? "none" : "";

    dailyTasks.forEach(task => {
        const item = document.createElement("li");

        item.className = "calendar-task-item";

        item.classList.toggle("completed", task.completed);

        const status = document.createElement("span");

        status.className = task.completed
            ? "legend-dot completed-dot"
            : "legend-dot pending-dot";

        const text = document.createElement("span");

        text.textContent = task.text;

        item.append(status, text);
        list.appendChild(item);
    });
}

$("calendar-today").addEventListener("click", () => {
    selectedDate = today();

    calendarDate = new Date();
    calendarDate.setDate(1);

    renderCalendar();
});

function viewSelectedDate(focusInput = false) {
    currentFilter = "all";
    currentDateFilter = "selected";

    $("task-date").value = selectedDate;

    closeCalendar();
    renderTasks();

    $("tasks-section").scrollIntoView({
        behavior: "smooth",
        block: "start"
    });

    if (focusInput) {
        $("task-input").focus({
            preventScroll: true
        });
    }
}

$("calendar-view-tasks").addEventListener("click", () => {
    viewSelectedDate(false);
});

$("calendar-add-task").addEventListener("click", () => {
    viewSelectedDate(true);
});

// ==========================================
// 15. POMODORO FOCUS TIMER
// ==========================================

const TIMER_DURATIONS = {
    focus: 25 * 60,
    short: 5 * 60,
    long: 15 * 60
};

const TIMER_LABELS = {
    focus: "Time to focus",
    short: "Take a short break",
    long: "Enjoy a longer break"
};

let timerMode = "focus";
let remainingSeconds = TIMER_DURATIONS.focus;
let timerRunning = false;
let timerInterval = null;
let timerDeadline = null;

function renderTimer() {
    const minutes = Math.floor(remainingSeconds / 60);
    const seconds = remainingSeconds % 60;

    $("timer-display").textContent =
        `${padNumber(minutes)}:${padNumber(seconds)}`;

    $("timer-label").textContent = TIMER_LABELS[timerMode];

    const circumference = 2 * Math.PI * 96;

    const fraction =
        remainingSeconds / TIMER_DURATIONS[timerMode];

    $("timer-progress").style.strokeDasharray =
        circumference;

    $("timer-progress").style.strokeDashoffset =
        circumference * (1 - fraction);

    const label = timerRunning
        ? "Pause"
        : remainingSeconds < TIMER_DURATIONS[timerMode]
            ? "Resume"
            : timerMode === "focus"
                ? "Start focus"
                : "Start break";

    $("timer-start-label").textContent = label;

    const icon = $("timer-start").querySelector("i, svg");

    if (icon) {
        const newIcon = document.createElement("i");

        newIcon.setAttribute(
            "data-lucide",
            timerRunning ? "pause" : "play"
        );

        icon.replaceWith(newIcon);
    }

    refreshIcons();
}

function stopTimer() {
    clearInterval(timerInterval);

    timerInterval = null;
    timerRunning = false;
    timerDeadline = null;
}

function startTimer() {
    if (timerRunning) return;

    timerRunning = true;

    timerDeadline = Date.now() + remainingSeconds * 1000;

    timerInterval = setInterval(updateTimer, 250);

    renderTimer();
}

function updateTimer() {
    if (!timerRunning) return;

    const nextSeconds = Math.max(
        0,
        Math.ceil((timerDeadline - Date.now()) / 1000)
    );

    if (nextSeconds !== remainingSeconds) {
        remainingSeconds = nextSeconds;
        renderTimer();
    }

    if (remainingSeconds === 0) {
        finishTimer();
    }
}

function pauseTimer() {
    updateTimer();

    if (!timerRunning) return;

    stopTimer();
    renderTimer();
}

function resetTimer() {
    stopTimer();

    remainingSeconds = TIMER_DURATIONS[timerMode];

    renderTimer();
}

function finishTimer() {
    stopTimer();

    if (timerMode === "focus") {
        const key = today();

        if (!sessions[key]) {
            sessions[key] = {
                count: 0,
                minutes: 0
            };
        }

        sessions[key].count += 1;
        sessions[key].minutes += 25;

        writeStorage(STORAGE.sessions, sessions);

        renderSessionStats();

        showToast("Focus session completed! Take a break.");

        setTimerMode(
            sessions[key].count % 4 === 0
                ? "long"
                : "short"
        );

    } else {
        showToast("Break completed. Ready to focus?");

        setTimerMode("focus");
    }
}

function setTimerMode(mode) {
    if (!(mode in TIMER_DURATIONS)) return;

    stopTimer();

    timerMode = mode;
    remainingSeconds = TIMER_DURATIONS[mode];

    $$(".timer-mode").forEach(button => {
        const active = button.dataset.mode === mode;

        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
    });

    renderTimer();
}

$$(".timer-mode").forEach(button => {
    button.addEventListener("click", () => {
        setTimerMode(button.dataset.mode);
    });
});

$("timer-start").addEventListener("click", () => {
    if (timerRunning) {
        pauseTimer();
    } else {
        startTimer();
    }
});

$("timer-reset").addEventListener("click", resetTimer);

document.addEventListener("visibilitychange", () => {
    if (!document.hidden && timerRunning) {
        updateTimer();
    }
});

function renderSessionStats() {
    const daily = sessions[today()] || {
        count: 0,
        minutes: 0
    };

    $("session-count").textContent = daily.count;

    $("focus-minutes").textContent = `${daily.minutes}m`;
}

// ==========================================
// 16. ACTIVITY HEATMAP
// ==========================================

function renderHeatmap() {
    const grid = $("heatmap-grid");
    const months = $("heatmap-months");

    const activity = getCompletionActivity();

    grid.innerHTML = "";
    months.innerHTML = "";

    const weeks = 16;

    const now = new Date();

    const mondayOffset = (now.getDay() + 6) % 7;

    const currentMonday = addDays(now, -mondayOffset);

    const start = addDays(
        currentMonday,
        -(weeks - 1) * 7
    );

    grid.style.gridTemplateRows = "repeat(7, 1fr)";
    grid.style.gridTemplateColumns = `repeat(${weeks}, 1fr)`;
    grid.style.gridAutoFlow = "column";

    months.style.display = "grid";
    months.style.gridTemplateColumns =
        `repeat(${weeks}, 1fr)`;

    let previousMonth = -1;
    let totalCompleted = 0;

    for (let week = 0; week < weeks; week++) {
        const weekDate = addDays(start, week * 7);

        const monthLabel = document.createElement("span");

        if (weekDate.getMonth() !== previousMonth) {
            monthLabel.textContent =
                weekDate.toLocaleDateString("en-US", {
                    month: "short"
                });

            previousMonth = weekDate.getMonth();
        }

        months.appendChild(monthLabel);
    }

    for (let index = 0; index < weeks * 7; index++) {
        const date = addDays(start, index);
        const key = dateKey(date);

        const count = activity[key] || 0;

        let level = 0;

        if (count === 1) level = 1;
        else if (count === 2) level = 2;
        else if (count <= 4 && count > 2) level = 3;
        else if (count >= 5) level = 4;

        const cell = document.createElement("button");

        cell.type = "button";

        cell.className = `heat-cell level-${level}`;

        cell.style.border = "0";
        cell.style.padding = "0";

        cell.title =
            `${formatDate(key, { year: "numeric" })}: `
            + `${count} completed`;

        cell.setAttribute("aria-label", cell.title);

        if (key > today()) {
            cell.style.opacity = "0.25";
            cell.disabled = true;
        } else {
            totalCompleted += count;

            cell.addEventListener("click", () => {
                selectedDate = key;
                openCalendar();
            });
        }

        grid.appendChild(cell);
    }

    $("heatmap-summary").textContent =
        `${totalCompleted} tasks completed`;
}

// ==========================================
// 17. WEEKLY ANALYTICS
// ==========================================

function renderWeeklyAnalytics() {
    const activity = getCompletionActivity();

    const chart = $("weekly-chart");

    chart.innerHTML = "";

    const now = new Date();

    const offset = (now.getDay() + 6) % 7;

    const monday = addDays(now, -offset);
    const sunday = addDays(monday, 6);

    $("week-range").textContent =
        `${formatDate(dateKey(monday))} – `
        + `${formatDate(dateKey(sunday))}`;

    const days = [];

    for (let index = 0; index < 7; index++) {
        const date = addDays(monday, index);
        const key = dateKey(date);

        days.push({
            date: key,
            label: date.toLocaleDateString("en-US", {
                weekday: "short"
            }),
            count: activity[key] || 0
        });
    }

    const maxCount = Math.max(
        1,
        ...days.map(day => day.count)
    );

    let weeklyTotal = 0;
    let bestDay = null;

    days.forEach(day => {
        weeklyTotal += day.count;

        if (!bestDay || day.count > bestDay.count) {
            bestDay = day;
        }

        const fragment =
            $("chart-bar-template").content.cloneNode(true);

        const column = fragment.querySelector(".chart-column");

        const bar = fragment.querySelector(".chart-bar");

        fragment.querySelector(".chart-value").textContent =
            day.count;

        fragment.querySelector(".chart-day").textContent =
            day.label;

        bar.style.height =
            `${(day.count / maxCount) * 100}%`;

        bar.style.minHeight =
            day.count > 0 ? "5px" : "0px";

        column.classList.toggle(
            "today",
            day.date === today()
        );

        column.title =
            `${day.label}: ${day.count} completed tasks`;

        chart.appendChild(fragment);
    });

    $("weekly-total").textContent =
        taskCountText(weeklyTotal);

    $("best-day").textContent =
        bestDay && bestDay.count > 0
            ? formatDate(bestDay.date, {
                weekday: "long"
            }).split(",")[0]
            : "—";
}

// ==========================================
// 18. SIDEBAR NAVIGATION
// ==========================================

function scrollToSection(id) {
    $(id).scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

$$(".nav-item").forEach(button => {
    button.addEventListener("click", () => {
        const view = button.dataset.view;

        if (view !== "calendar") {
            $$(".nav-item").forEach(item => {
                item.classList.remove("active");
            });

            button.classList.add("active");
        }

        closeMobileMenu();

        switch (view) {
            case "dashboard":
                currentFilter = "all";
                currentDateFilter = "today";
                renderTasks();

                window.scrollTo({
                    top: 0,
                    behavior: "smooth"
                });

                break;

            case "all":
                currentFilter = "all";
                currentDateFilter = "all";

                renderTasks();
                scrollToSection("tasks-section");

                break;

            case "pending":
                currentFilter = "pending";
                currentDateFilter = "all";

                renderTasks();
                scrollToSection("tasks-section");

                break;

            case "completed":
                currentFilter = "completed";
                currentDateFilter = "all";

                renderTasks();
                scrollToSection("tasks-section");

                break;

            case "calendar":
                openCalendar();
                break;

            case "focus":
                scrollToSection("focus-section");
                break;

            case "analytics":
                scrollToSection("analytics-section");
                break;
        }
    });
});

// ==========================================
// 19. MOBILE NAVIGATION
// ==========================================

let mobileMenuOpen = false;

function setMobileMenu(open) {
    mobileMenuOpen = open;

    $("sidebar").classList.toggle("open", open);
    $("sidebar").classList.toggle("active", open);
    $("sidebar").classList.toggle("mobile-open", open);

    document.body.classList.toggle("sidebar-open", open);

    $("sidebar-overlay").hidden = !open;

    $("sidebar-overlay").classList.toggle("active", open);
    $("sidebar-overlay").classList.toggle("show", open);

    $("menu-toggle").setAttribute(
        "aria-expanded",
        String(open)
    );

    $("menu-toggle").setAttribute(
        "aria-label",
        open ? "Close navigation" : "Open navigation"
    );

    $("menu-toggle").innerHTML = open
        ? '<i data-lucide="x"></i>'
        : '<i data-lucide="menu"></i>';

    refreshIcons();
}

function closeMobileMenu() {
    setMobileMenu(false);
}

$("menu-toggle").addEventListener("click", () => {
    setMobileMenu(!mobileMenuOpen);
});

$("sidebar-overlay").addEventListener(
    "click",
    closeMobileMenu
);

window.addEventListener("resize", () => {
    if (window.innerWidth > 1024 && mobileMenuOpen) {
        closeMobileMenu();
    }
});

// ==========================================
// 20. DAILY MOTIVATIONAL QUOTES
// ==========================================

const quotes = [
    {
        first: "Progress,",
        second: "not perfection.",
        description: "Small actions create big changes."
    },
    {
        first: "Less noise,",
        second: "more focus.",
        description: "Give your attention to what truly matters."
    },
    {
        first: "Start small.",
        second: "Stay consistent.",
        description: "Great results begin with simple habits."
    },
    {
        first: "One day.",
        second: "One step.",
        description: "You don't have to do everything at once."
    },
    {
        first: "Make time",
        second: "for what matters.",
        description: "Your priorities shape your future."
    },
    {
        first: "Keep going.",
        second: "Keep growing.",
        description: "Every effort brings you a little further."
    },
    {
        first: "Do more",
        second: "with intention.",
        description: "Being focused matters more than being busy."
    },
    {
        first: "Your pace.",
        second: "Your progress.",
        description: "Build a routine that works for you."
    }
];

let quoteIndex = Math.floor(
    Math.random() * quotes.length
);

function renderQuote() {
    const quote = quotes[quoteIndex];

    const heading = $("daily-quote");

    heading.textContent = quote.first + " ";

    const span = document.createElement("span");

    span.textContent = quote.second;

    heading.appendChild(span);

    $("daily-quote-description").textContent =
        quote.description;
}

$("quote-refresh").addEventListener("click", () => {
    quoteIndex = (quoteIndex + 1) % quotes.length;

    renderQuote();
});

// ==========================================
// 21. MODAL AND KEYBOARD CONTROLS
// ==========================================

["calendar-modal", "edit-modal"].forEach(id => {
    const modal = $(id);

    modal.addEventListener("click", event => {
        if (event.target !== modal) return;

        const rect = modal.getBoundingClientRect();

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

document.addEventListener("keydown", event => {
    if (event.key === "Escape" && mobileMenuOpen) {
        closeMobileMenu();
    }
});

// ==========================================
// 22. MASTER RENDER FUNCTION
// ==========================================

function renderAll() {
    updateDate();
    renderTasks();
    renderStatistics();
    renderCalendar();
    renderHeatmap();
    renderWeeklyAnalytics();
    renderSessionStats();
    refreshIcons();
}

// ==========================================
// 23. INITIALIZE FOCUSFLOW
// ==========================================

function initializeApp() {
    $("task-date").value = today();

    applyTheme(currentTheme);

    renderAll();
    renderTimer();
    renderQuote();

    console.log("FocusFlow 2.0 initialized successfully.");
}

initializeApp();

// Refresh daily statistics when the date changes.

let lastKnownDate = today();

setInterval(() => {
    const newDate = today();

    if (newDate !== lastKnownDate) {
        lastKnownDate = newDate;

        renderAll();
    }
}, 30000);

// ==========================================
// END OF FOCUSFLOW 2.0
// ==========================================
