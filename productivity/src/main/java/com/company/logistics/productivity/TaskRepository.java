package com.company.logistics.productivity;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface TaskRepository extends JpaRepository<Task, Long> {
    // Cette méthode magique permettra de filtrer tes tâches par date !
    List<Task> findByDate(LocalDate date);
}