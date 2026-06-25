const API_URL = 'http://localhost:8080/api/tasks';
let currentCtxDate = new Date();
let selectedDateStr = "";
let allTasks = [];
let allInstances = [];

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
    if (viewId === 'day-view') {
        renderDayTasks();
    }
}

/**
 * Enregistre une nouvelle tâche sur le serveur.
 * Utilise une astuce de mapping sur le champ 'timeInMinutes' pour stocker la feature active :
 * 0 = Tâche classique sans option.
 * 1 = Suivi du temps passé activé.
 * 2 = Système de récompenses par image (Série / Streak) activé.
 *
 * @param {Event} event - L'événement de soumission du formulaire HTML.
 */
async function saveTask(event) {
    event.preventDefault();
    const title = document.getElementById('task-title').value;
    const period = document.getElementById('task-period').value;
    const requiresTime = document.getElementById('task-requires-time').checked;
    const hasReward = document.getElementById('task-has-reward').checked;

    let featureType = 0;
    if (requiresTime) featureType = 1;
    else if (hasReward && period !== 'ponctuel') featureType = 2;

    const newTask = {
        title,
        period,
        done: false,
        timeInMinutes: featureType,
        date: selectedDateStr
    };

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newTask)
        });

        if (response.ok) {
            document.getElementById('task-form').reset();
            await loadDataFromServer();
            showView('day-view');
        }
    } catch (error) {
        console.error(error);
    }
}

/**
 * Bascule l'état (Fait / À faire) d'une tâche pour la journée sélectionnée.
 * Si le suivi du temps est requis et que la tâche passe à "Fait", ouvre une invite de commande
 * (prompt) pour collecter la durée avant de mettre à jour l'UI locale (Optimistic UI) et la BDD.
 *
 * @param {number} taskId - L'ID de la tâche parente.
 * @param {boolean} currentDone - L'état actuel de complétion de la tâche.
 * @param {boolean} taskRequiresTime - True si la tâche nécessite un suivi en minutes.
 */
async function toggleTaskStatus(taskId, currentDone, taskRequiresTime) {
    const nextState = !currentDone;
    let timeInMinutes = 0;

    if (nextState === true && taskRequiresTime) {
        const userInput = prompt("Combien de minutes avez-vous passé sur cette tâche aujourd'hui ?", "30");
        if (userInput === null) {
            renderDayTasks();
            return;
        }
        timeInMinutes = parseInt(userInput) || 0;
    }

    const currentSelectedTime = new Date(selectedDateStr).setHours(0,0,0,0);
    let instanceLocal = allInstances.find(i => {
        const instTime = new Date(i.date).setHours(0,0,0,0);
        return i.taskId == taskId && instTime === currentSelectedTime;
    });

    if (instanceLocal) {
        instanceLocal.done = nextState;
        instanceLocal.timeInMinutes = timeInMinutes;
    } else {
        allInstances.push({
            taskId: Number(taskId),
            date: selectedDateStr,
            done: nextState,
            timeInMinutes: timeInMinutes
        });
    }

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

        if (!response.ok) throw new Error("Erreur serveur");

        const resInstances = await fetch(`${API_URL}/instances`);
        const freshInstances = await resInstances.json();
        allInstances = freshInstances.map(inst => ({
            ...inst,
            taskId: Number(inst.taskId),
            done: inst.done === true || inst.done === 1 || inst.done === "true"
        }));

        renderDayTasks();
    } catch (error) {
        console.error(error);
        await loadDataFromServer();
        renderDayTasks();
    }
}

async function deleteTask(taskId) {
    if (confirm("Supprimer cette tâche et son historique ?")) {
        try {
            await fetch(`${API_URL}/${taskId}`, { method: 'DELETE' });
            await loadDataFromServer();
            renderDayTasks();
        } catch (error) {
            console.error(error);
        }
    }
}

/**
 * Détermine si une tâche doit s'afficher à une date cible donnée selon sa récurrence.
 * Gère les filtres temporels : ponctuel, quotidien, hebdomadaire, mensuel et annuel.
 *
 * @param {Object} task - L'objet Tâche.
 * @param {string} targetDateStr - La date du calendrier à tester (AAAA-MM-JJ).
 * @return {boolean} True si la tâche est planifiée/active pour ce jour.
 */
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
        dayCell.onclick = async () => {
            selectedDateStr = dStr;
            document.getElementById('day-title').innerText = `Tâches du ${day} ${monthNames[month]} ${year}`;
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

/**
 * Calcule la série de jours consécutifs (streak) validés pour une tâche en remontant dans le temps.
 * La recherche s'arrête dès qu'un jour d'activité théorique ne possède pas d'instance validée ("done").
 *
 * @param {Object} task - L'objet Tâche concerné.
 * @param {string} targetDateStr - La date de départ du calcul (généralement le jour sélectionné).
 * @return {number} Le nombre de jours consécutifs complétés (streak).
 */
function calculateStreak(task, targetDateStr) {
    let streak = 0;
    let checkDate = new Date(targetDateStr);

    while (true) {
        const checkTime = checkDate.setHours(0,0,0,0);
        const inst = allInstances.find(i => {
            const instTime = new Date(i.date).setHours(0,0,0,0);
            return i.taskId == task.id && instTime === checkTime;
        });

        if (inst && (inst.done === true || inst.done === "true" || inst.done === 1)) {
            streak++;
            checkDate.setDate(checkDate.getDate() - 1);
        } else {
            break;
        }
    }
    return streak;
}

function renderDayTasks() {
    const listDiv = document.getElementById('tasks-list');
    listDiv.innerHTML = "";
    const filtered = allTasks.filter(t => isTaskActiveOnDate(t, selectedDateStr));

    if (filtered.length === 0) {
        listDiv.innerHTML = "<p style='color:var(--text-light); font-style: italic'>Aucune tâche enregistrée pour ce jour.</p>";
        return;
    }

    const selectedTime = new Date(selectedDateStr).setHours(0,0,0,0);

    filtered.forEach(task => {
        const instance = allInstances.find(i => {
            const instTime = new Date(i.date).setHours(0,0,0,0);
            return i.taskId == task.id && instTime === selectedTime;
        });

        const isDone = instance ? (instance.done === true || instance.done === "true") : false;
        const timeInMinutes = instance ? instance.timeInMinutes : 0;
        const requiresTime = task.timeInMinutes === 1;
        const hasReward = task.timeInMinutes === 2;
        let streakCount = 0;

        if (hasReward) {
            streakCount = calculateStreak(task, selectedDateStr);
        }

        const item = document.createElement('div');
        item.classList.add('task-item');
        item.style.flexDirection = "column";
        item.style.alignItems = "flex-start";
        let rewardImageHtml = "";

        if (hasReward && streakCount > 0) {
            const imgSrc = `/images/rewards/${streakCount}.png`;
            rewardImageHtml = `
                <div class="reward-zone" style="margin-top:10px; padding:10px; background:#f0fdf4; border:1px dashed #22c55e; border-radius:8px; width:100%;">
                    <span style="color:#15803d; font-weight:bold;">Série de ${streakCount} jour(s) ! Récompense débloquée :</span>
                    <div style="margin-top:5px;">
                        <img src="${imgSrc}" alt="Récompense Jour ${streakCount}" 
                             class="reward-preview-img"
                             onerror="this.src='/images/rewards/default.png'; this.onerror=null;" 
                             onclick="openImageModal('${imgSrc}')"
                             style="max-width:150px; border-radius:6px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                    </div>
                </div>
            `;
        } else if (hasReward && isDone === false) {
            rewardImageHtml = `
                <div style="margin-top:5px; font-size:0.85em; color:var(--text-light)">
                     Cochez cette tâche pour continuer votre série d'images !
                </div>
            `;
        }

        item.innerHTML = `
            <div style="display:flex; justify-content:space-between; width:100%; align-items:center;">
                <div>
                    <div class="task-info">
                        <input type="checkbox" ${isDone ? 'checked' : ''} onchange="toggleTaskStatus(${task.id}, ${isDone}, ${requiresTime})">
                        <span style="${isDone ? 'text-decoration: line-through; color: var(--text-light)' : 'font-weight:600'}">${task.title}</span>
                    </div>
                    <div class="task-details">
                        Type: <b>${task.period}</b> 
                        ${requiresTime ? `| Temps passé ce jour: <b>${timeInMinutes} mins</b>` : ''}
                    </div>
                </div>
                <button style="background-color:#ef4444" onclick="deleteTask(${task.id})">Supprimer</button>
            </div>
            ${rewardImageHtml}
        `;
        listDiv.appendChild(item);
    });
}

function openImageModal(imgSrc) {
    let modal = document.getElementById('global-image-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'global-image-modal';
        modal.classList.add('image-modal');
        modal.onclick = () => modal.style.display = 'none';
        document.body.appendChild(modal);
    }
    modal.innerHTML = `<img src="${imgSrc}" onerror="this.src='/images/rewards/default.png'; this.onerror=null;">`;
    modal.style.display = 'flex';
}