package com.company.logistics.productivity;

import com.company.logistics.productivity.Task;
import com.company.logistics.productivity.TaskRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

        import java.util.List;

@RestController
@RequestMapping("/api/tasks")
@CrossOrigin(origins = "*") // Permet à ton fichier HTML d'appeler l'API sans blocage de sécurité
public class TaskController {

    @Autowired
    private TaskRepository taskRepository;

    // Récupérer toutes les tâches
    @GetMapping
    public List<Task> getAllTasks() {
        return taskRepository.findAll();
    }

    // Ajouter une nouvelle tâche
    @PostMapping
    public Task createTask(@RequestBody Task task) {
        return taskRepository.save(task);
    }

    // Modifier une tâche (cocher fait/temps passé)
    @PutMapping("/{id}")
    public Task updateTask(@PathVariable Long id, @RequestBody Task taskDetails) {
        Task task = taskRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Tâche introuvable avec l'id : " + id));

        task.setDone(taskDetails.getDone());
        task.setTimeInMinutes(taskDetails.getTimeInMinutes());

        return taskRepository.save(task);
    }

    // Supprimer une tâche
    @DeleteMapping("/{id}")
    public String deleteTask(@PathVariable Long id) {
        taskRepository.deleteById(id);
        return "Tâche supprimée avec succès !";
    }
}