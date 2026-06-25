package com.company.logistics.productivity;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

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

    /**
     * Récupère toutes les instances historiques de tâches.
     * Cette méthode mappe manuellement les entités Hibernate vers une structure Map JSON standard
     * afin d'extraire proprement la relation 'taskId' sans exposer les Proxies ou provoquer
     * d'erreurs de sérialisation cyclique.
     *
     * @return Une liste de structures clés/valeurs représentant l'état des tâches par date.
     */
    @GetMapping("/instances")
    public List<Map<String, Object>> getAllInstances() {
        return taskInstanceRepository.findAll().stream().map(instance -> {
            Map<String, Object> map = new HashMap<>();
            map.put("id", instance.getId());
            map.put("taskId", instance.getTask() != null ? instance.getTask().getId() : null);
            map.put("date", instance.getDate().toString());
            map.put("done", instance.getDone());
            map.put("timeInMinutes", instance.getTimeInMinutes());
            return map;
        }).collect(Collectors.toList());
    }

    /**
     * Met à jour ou crée le statut d'une tâche récurrente pour une date spécifique.
     * * Cette méthode vérifie d'abord si un enregistrement existe déjà en base de données pour
     * le combo (tâche, date).
     * - Si l'instance n'existe pas, un nouvel objet TaskInstance est instancié SANS forcer d'ID,
     * permettant à Hibernate d'exécuter un INSERT propre (génération de clé automatique).
     * - Si elle existe, l'objet est mis à jour (exécution d'un UPDATE).
     *
     * Le champ 'timeInMinutes' est utilisé de manière hybride selon la configuration de la tâche
     * parente (suivi du temps minuté ou déclenchement du système d'images récompenses).
     *
     * @param id L'identifiant de la tâche parente.
     * @param dateStr La date ciblée au format ISO (AAAA-MM-JJ).
     * @param payload Corps de la requête contenant les clés "done" (Boolean) et/ou "timeInMinutes" (Number).
     * @return La map de l'instance sauvegardée nettoyée pour traitement synchrone côté JavaScript.
     */
    @PutMapping("/{id}/date/{dateStr}")
    public Map<String, Object> updateTaskStatusForDate(
            @PathVariable Long id,
            @PathVariable String dateStr,
            @RequestBody Map<String, Object> payload) {

        LocalDate targetDate = LocalDate.parse(dateStr);

        Task parentTask = taskRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Tâche introuvable avec l'id : " + id));

        TaskInstance instance = taskInstanceRepository.findByTaskIdAndDate(id, targetDate)
                .orElse(null);

        if (instance == null || !targetDate.equals(instance.getDate())) {
            instance = new TaskInstance();
            instance.setDate(targetDate);
            instance.setTask(parentTask);
        }

        if (payload.containsKey("done")) {
            instance.setDone((Boolean) payload.get("done"));
        }

        if (payload.containsKey("timeInMinutes")) {
            Number timeNum = (Number) payload.get("timeInMinutes");
            instance.setTimeInMinutes(timeNum != null ? timeNum.intValue() : 0);
        }

        TaskInstance saved = taskInstanceRepository.save(instance);

        Map<String, Object> response = new HashMap<>();
        response.put("id", saved.getId());
        response.put("taskId", parentTask.getId());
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