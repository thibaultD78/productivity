const API_URL = 'http://localhost:8080/api/tasks';
let currentCtxDate = new Date();
let selectedDateStr = "";
let allTasks = [];
let allInstances = []; // Stocke l'état d'avancement par date

window.onload = async () => {
    await loadDataFromServer();
    renderCalendar();
};

async function loadDataFromServer() {
    try {
        const resTasks = await fetch(API_URL);
        allTasks = await resTasks.json();

        const resInstances = await fetch(`${API_URL}/instances`);
        allInstances = await resInstances.json();

        // Sécurité : On s'assure que les IDs et statuts soient au bon format
        allInstances = allInstances.map(inst => ({
            ...inst,
            taskId: Number(inst.taskId),
            done: inst.done === true || inst.done === 1 || inst.done === "true"
        }));
    } catch (error) {
        console.error("Erreur API :", error);
    }
}

function showView(viewId) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById(viewId).classList.add('active');
    if(viewId === 'day-view') {
        renderDayTasks();
    }
}

function toggleOptionalFields() {
    const checkbox = document.getElementById('toggle-optional');
    document.getElementById('optional-fields').style.display = checkbox.checked ? 'block' : 'none';
}

async function saveTask(event) {
    event.preventDefault();
    const title = document.getElementById('task-title').value;
    const period = document.getElementById('task-period').value;
    const showOptional = document.getElementById('toggle-optional').checked;
    const timeInMinutes = showOptional ? parseInt(document.getElementById('task-time').value) : 0;

    const newTask = { title, period, done: false, timeInMinutes: 0, date: selectedDateStr };

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newTask)
        });

        if(response.ok) {
            // Si du temps passé a été saisi dès la création, on l'ajoute dans l'instance du jour
            if (timeInMinutes > 0) {
                const createdTask = await response.json();
                await toggleTaskStatus(createdTask.id, false, timeInMinutes);
            }
            document.getElementById('task-form').reset();
            document.getElementById('optional-fields').style.display = 'none';
            await loadDataFromServer();
            showView('day-view');
        }
    } catch (error) {
        console.error(error);
    }
}

async function toggleTaskStatus(taskId, currentDone, timeInMinutes) {
    const nextState = !currentDone;
    const currentSelectedTime = new Date(selectedDateStr).setHours(0,0,0,0);

    // CORRECTION : On cherche l'instance locale en comparant rigoureusement les dates temporelles
    let instanceLocal = allInstances.find(i => {
        const instTime = new Date(i.date).setHours(0,0,0,0);
        return i.taskId == taskId && instTime === currentSelectedTime;
    });

    if (instanceLocal) {
        instanceLocal.done = nextState;
    } else {
        allInstances.push({
            taskId: Number(taskId),
            date: selectedDateStr, // On garde la string pour l'envoi API
            done: nextState,
            timeInMinutes: timeInMinutes
        });
    }

    // On force l'affichage visuel instantané pour le jour actuel
    renderDayTasks();

    try {
        const updatedData = {
            taskId: Number(taskId),
            date: selectedDateStr,
            done: nextState,
            timeInMinutes: Number(timeInMinutes)
        };

        const response = await fetch(`${API_URL}/${taskId}/date/${selectedDateStr}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedData)
        });

        if (!response.ok) {
            throw new Error("Erreur serveur");
        }

        // On rafraîchit proprement les données depuis le serveur pour valider la BDD
        const resInstances = await fetch(`${API_URL}/instances`);
        const freshInstances = await resInstances.json();
        allInstances = freshInstances.map(inst => ({
            ...inst,
            taskId: Number(inst.taskId),
            done: inst.done === true || inst.done === 1 || inst.done === "true"
        }));

    } catch (error) {
        console.error("Erreur de synchronisation :", error);
        alert("Erreur de sauvegarde, retour à l'état précédent.");
        await loadDataFromServer();
        renderDayTasks();
    }
}

async function deleteTask(taskId) {
    if(confirm("Supprimer cette tâche et son historique ?")) {
        try {
            await fetch(`${API_URL}/${taskId}`, { method: 'DELETE' });
            await loadDataFromServer();
            renderDayTasks();
        } catch (error) {
            console.error(error);
        }
    }
}

function isTaskActiveOnDate(task, targetDateStr) {
    const taskDate = new Date(task.date);
    const targetDate = new Date(targetDateStr);
    taskDate.setHours(0,0,0,0);
    targetDate.setHours(0,0,0,0);

    if (targetDate < taskDate) return false;

    if (task.period === 'ponctuel') return task.date === targetDateStr;
    if (task.period === 'quotidien') return true;
    if (task.period === 'hebdo') return taskDate.getDay() === targetDate.getDay();
    if (task.period === 'mensuel') return taskDate.getDate() === targetDate.getDate();
    if (task.period === 'annuel') return taskDate.getDate() === targetDate.getDate() && taskDate.getMonth() === targetDate.getMonth();

    return false;
}

function renderCalendar() {
    const grid = document.getElementById('calendar-grid');
    grid.innerHTML = "";
    const year = currentCtxDate.getFullYear();
    const month = currentCtxDate.getMonth();

    const monthNames = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
    document.getElementById('month-title').innerText = `${monthNames[month]} ${year}`;

    let firstDayIndex = new Date(year, month, 1).getDay() - 1;
    if (firstDayIndex === -1) firstDayIndex = 6;
    const totalDays = new Date(year, month + 1, 0).getDate();

    for (let i = 0; i < firstDayIndex; i++) {
        const emptyCell = document.createElement('div');
        emptyCell.classList.add('calendar-day', 'empty');
        grid.appendChild(emptyCell);
    }

    for (let day = 1; day <= totalDays; day++) {
        const dayCell = document.createElement('div');
        dayCell.classList.add('calendar-day');
        const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

        const dayTasksCount = allTasks.filter(t => isTaskActiveOnDate(t, dStr)).length;

        dayCell.innerHTML = `
            <div class="day-number">${day}</div>
            <div style="margin-top:10px; font-size:0.8em; color:var(--primary); font-weight:bold;">
                ${dayTasksCount > 0 ? `${dayTasksCount} tâche(s)` : ''}
            </div>
        `;
        dayCell.onclick = async () => { // On ajoute async ici
            selectedDateStr = dStr;
            document.getElementById('day-title').innerText = `Tâches du ${day} ${monthNames[month]} ${year}`;

            // SOLUTION : On recharge les données de la BDD pour être SÛR d'avoir les statuts à jour (les 1 et les 0)
            await loadDataFromServer();

            showView('day-view');
        };
        grid.appendChild(dayCell);
    }
}

function changeMonth(direction) {
    currentCtxDate.setMonth(currentCtxDate.getMonth() + direction);
    renderCalendar();
}

function renderDayTasks() {
    const listDiv = document.getElementById('tasks-list');
    listDiv.innerHTML = "";

    const filtered = allTasks.filter(t => isTaskActiveOnDate(t, selectedDateStr));

    if(filtered.length === 0) {
        listDiv.innerHTML = "<p style='color:var(--text-light); font-style: italic'>Aucune tâche enregistrée pour ce jour.</p>";
        return;
    }

    // On prépare le timestamp du jour sélectionné (sans les heures) pour une comparaison parfaite
    const selectedTime = new Date(selectedDateStr).setHours(0,0,0,0);

    filtered.forEach(task => {
        // CORRECTION : On compare les dates en passant par des objets Date neutres
        const instance = allInstances.find(i => {
            const instTime = new Date(i.date).setHours(0,0,0,0);
            return i.taskId == task.id && instTime === selectedTime;
        });

        const isDone = instance ? (instance.done === true || instance.done === "true") : false;
        const timeInMinutes = instance ? instance.timeInMinutes : 0;

        const item = document.createElement('div');
        item.classList.add('task-item');

        item.innerHTML = `
            <div>
                <div class="task-info">
                    <input type="checkbox" ${isDone ? 'checked' : ''} onchange="toggleTaskStatus(${task.id}, ${isDone}, ${timeInMinutes})">
                    <span style="${isDone ? 'text-decoration: line-through; color: var(--text-light)' : 'font-weight:600'}">${task.title}</span>
                </div>
                <div class="task-details">
                    Type: <b>${task.period}</b> | Temps passé: <b>${timeInMinutes} mins</b>
                </div>
            </div>
            <button style="background-color:#ef4444" onclick="deleteTask(${task.id})">Supprimer</button>
        `;
        listDiv.appendChild(item);
    });
}