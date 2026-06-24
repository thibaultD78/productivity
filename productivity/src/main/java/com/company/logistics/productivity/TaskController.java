package com.company.logistics.productivity;

import com.company.logistics.productivity.Task;
import com.company.logistics.productivity.TaskInstance;
import com.company.logistics.productivity.TaskRepository;
import com.company.logistics.productivity.TaskInstanceRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import java.util.Map;
import java.util.HashMap;
import java.util.List;
import java.util.stream.Collectors;


import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/tasks")
@CrossOrigin(origins = "*")
public class TaskController {

    @Autowired
    private TaskRepository taskRepository;

    @Autowired
    private TaskInstanceRepository taskInstanceRepository;

    @GetMapping
    public List<Task> getAllTasks() {
        return taskRepository.findAll();
    }

    // 1. CORRECTION ICI : On doit renvoyer le taskId de la tâche, pas l'id de l'instance !
    @GetMapping("/instances")
    public List<Map<String, Object>> getAllInstances() {
        return taskInstanceRepository.findAll().stream().map(instance -> {
            Map<String, Object> map = new HashMap<>();
            map.put("id", instance.getId());

            // CORRECTION : On passe par getTask() pour récupérer l'ID en toute sécurité
            map.put("taskId", instance.getTask() != null ? instance.getTask().getId() : null);

            map.put("date", instance.getDate().toString());
            map.put("done", instance.getDone());
            map.put("timeInMinutes", instance.getTimeInMinutes());
            return map;
        }).collect(Collectors.toList());
    }

    // 2. Mise à jour de la route pour créer des lignes distinctes
    @PutMapping("/{id}/date/{dateStr}")
    public Map<String, Object> updateTaskStatusForDate(
            @PathVariable Long id,
            @PathVariable String dateStr,
            @RequestBody Map<String, Object> payload) {

        LocalDate targetDate = LocalDate.parse(dateStr);

        Task parentTask = taskRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Tâche introuvable avec l'id : " + id));

        // Recherche de l'instance existante
        TaskInstance instance = taskInstanceRepository.findByTaskIdAndDate(id, targetDate)
                .orElse(null);

        // Si l'instance n'existe pas pour ce jour précis, on crée un tout nouvel objet
        if (instance == null || !targetDate.equals(instance.getDate())) {
            instance = new TaskInstance();
            // On NE touche PAS à instance.setId(), la BDD va l'auto-incrémenter
            instance.setDate(targetDate);
            instance.setTask(parentTask); // Lie l'instance à la tâche parente
        }

        if (payload.containsKey("done")) {
            instance.setDone((Boolean) payload.get("done"));
        }
        if (payload.containsKey("timeInMinutes")) {
            Number timeNum = (Number) payload.get("timeInMinutes");
            instance.setTimeInMinutes(timeNum != null ? timeNum.intValue() : 0);
        }

        TaskInstance saved = taskInstanceRepository.save(instance);

        // Construction de la réponse pour le JavaScript
        Map<String, Object> response = new HashMap<>();
        response.put("id", saved.getId());
        response.put("taskId", parentTask.getId()); // Renvoie l'ID de la tâche parente
        response.put("date", saved.getDate().toString());
        response.put("done", saved.getDone());
        response.put("timeInMinutes", saved.getTimeInMinutes());

        return response;
    }

    @PostMapping
    public Task createTask(@RequestBody Task task) {
        return taskRepository.save(task);
    }

    @DeleteMapping("/{id}")
    public String deleteTask(@PathVariable Long id) {
        taskRepository.deleteById(id);
        return "Tâche supprimée avec succès !";
    }
}